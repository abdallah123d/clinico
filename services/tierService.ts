
import { getSupabaseClient } from './supabaseAuth';

// ── Types ────────────────────────────────────────────────────────────

export interface FeatureFlags {
    patient_profile: boolean;
    prescription_invoice: boolean;
    stats_dashboard: boolean;
    head_role: boolean;
    custom_drugs: boolean;
    whatsapp_notifications: boolean;
    audio_transcription: boolean;
    [key: string]: boolean;
}

export interface TierData {
    tier_id: string;
    tier_name: string;
    max_clinics: number;
    max_receptionists_per_clinic: number;
    max_transcriptions_per_day: number;
    max_custom_items: number;
    features: FeatureFlags;
    is_trial: boolean;
    trial_ends_at: string | null;
    is_active: boolean;
}

export interface ClinicLimitResult {
    allowed: boolean;
    current: number;
    max: number;
    tier_id: string;
}

// ── Default (Free tier) ──────────────────────────────────────────────

const DEFAULT_FEATURES: FeatureFlags = {
    patient_profile: false,
    prescription_invoice: true,
    stats_dashboard: true,
    head_role: false,
    custom_drugs: true,
    whatsapp_notifications: true,
    audio_transcription: true,
};

const DEFAULT_TIER: TierData = {
    tier_id: 'free',
    tier_name: 'Free',
    max_clinics: 2,
    max_receptionists_per_clinic: 2,
    max_transcriptions_per_day: 30,
    max_custom_items: 40,
    features: DEFAULT_FEATURES,
    is_trial: false,
    trial_ends_at: null,
    is_active: true,
};

// ── Cache ────────────────────────────────────────────────────────────

let _cachedTier: TierData | null = null;
let _cacheTimestamp = 0;
const CACHE_TTL = 5 * 60 * 1000; // 5 minutes

// ── Service ──────────────────────────────────────────────────────────

export const tierService = {
    /**
     * Fetch the doctor's tier data from Supabase.
     * Result is cached for 5 minutes.
     */
    async getDoctorTier(forceRefresh = false): Promise<TierData> {
        if (!forceRefresh && _cachedTier && Date.now() - _cacheTimestamp < CACHE_TTL) {
            return _cachedTier;
        }

        const supabase = getSupabaseClient();
        if (!supabase) return DEFAULT_TIER;

        try {
            const { data, error } = await supabase.rpc('get_doctor_tier');
            if (error || !data) {
                console.error('Failed to fetch tier:', error);
                return DEFAULT_TIER;
            }

            const tierData: TierData = typeof data === 'string' ? JSON.parse(data) : data;
            _cachedTier = tierData;
            _cacheTimestamp = Date.now();
            return tierData;
        } catch (e) {
            console.error('Tier service error:', e);
            return DEFAULT_TIER;
        }
    },

    /**
     * Quick check if a feature is enabled for the current doctor.
     * Uses cached tier data if available.
     */
    async isFeatureEnabled(featureKey: string): Promise<boolean> {
        const tier = await this.getDoctorTier();
        return tier.features[featureKey] ?? false;
    },

    /**
     * Check if the doctor can create another clinic.
     */
    async canCreateClinic(): Promise<ClinicLimitResult> {
        const supabase = getSupabaseClient();
        if (!supabase) {
            return { allowed: false, current: 0, max: 1, tier_id: 'free' };
        }

        try {
            const { data, error } = await supabase.rpc('check_clinic_limit');
            if (error || !data) {
                return { allowed: false, current: 0, max: 1, tier_id: 'free' };
            }
            return typeof data === 'string' ? JSON.parse(data) : data;
        } catch (e) {
            console.error('Clinic limit check error:', e);
            return { allowed: false, current: 0, max: 1, tier_id: 'free' };
        }
    },

    /**
     * Update a per-doctor feature flag override.
     */
    async setFeatureFlag(featureKey: string, enabled: boolean): Promise<boolean> {
        const supabase = getSupabaseClient();
        if (!supabase) return false;

        try {
            const { data: { user } } = await supabase.auth.getUser();
            if (!user) return false;

            const { error } = await supabase
                .from('feature_flags')
                .upsert(
                    { doctor_id: user.id, feature_key: featureKey, is_enabled: enabled, updated_at: new Date().toISOString() },
                    { onConflict: 'doctor_id,feature_key' }
                );

            if (error) {
                console.error('Failed to set feature flag:', error);
                return false;
            }

            // Invalidate cache
            _cachedTier = null;
            return true;
        } catch (e) {
            console.error('Feature flag error:', e);
            return false;
        }
    },

    /**
     * Clear the cached tier data (e.g., on logout).
     */
    clearCache() {
        _cachedTier = null;
        _cacheTimestamp = 0;
    },

    /**
     * Get the cached tier synchronously (returns null if not loaded yet).
     * Useful for non-async contexts.
     */
    getCachedTier(): TierData | null {
        if (_cachedTier && Date.now() - _cacheTimestamp < CACHE_TTL) {
            return _cachedTier;
        }
        return null;
    }
};
