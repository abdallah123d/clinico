import { Appointment, ReceptionistActionPayload } from '../types';
import { getSupabaseClient } from './supabaseAuth';
import { syncService } from './syncService';

export const appointmentService = {
    /**
     * Fetches daily appointments via Supabase RPC.
     */
    getDailyAppointments: async (doctorId: string, doctorEmail: string, userRole: string, clinicId?: string, date?: string): Promise<Appointment[]> => {
        // OFFLINE FALLBACK
        if (!navigator.onLine) {
            console.log("[Appointments] Offline: Loading from cache");
            return syncService.getCachedAppointments();
        }

        const supabase = getSupabaseClient();
        if (!supabase) {
            console.warn("Supabase client not initialized");
            return [];
        }

        try {
            const { data, error } = await supabase.rpc('get_appointments_for_role', {
                p_role: userRole,
                p_doctor_id: userRole === 'doctor' ? doctorId : null,
                p_clinic_id: clinicId || null,
                p_date: date || new Date().toLocaleDateString('en-CA', { timeZone: 'Africa/Cairo' })
            });

            if (error) {
                console.warn(`[Appointments] RPC failed: ${error.message}`);
                return [];
            }

            if (!data || !Array.isArray(data)) {
                console.warn("[Appointments] Invalid data returned from RPC:", data);
                return [];
            }

            const mapped = data.map((item: any) => {
                const rawTime = item.visit_date || item.time || "00:00";
                let displayTime = rawTime;

                if (typeof rawTime === 'string' && rawTime.includes(' ') && rawTime.length > 12) {
                    const parts = rawTime.split(' ');
                    if (parts.length >= 2) {
                        displayTime = parts.slice(1).join(' ');
                    }
                }

                const moneyPaidVal = item.checkout || item.money_paid || item.moneyPaid || "0";

                return {
                    id: item.id ? String(item.id) : `apt-${Math.random()}`,
                    patientId: item.patient_id || item.patientId || "0",
                    name: item.patient_name || item.name || "Unknown",
                    phoneNumber: item.patient_phone || item.phone_number || item.phoneNumber || "",
                    time: displayTime,
                    fullDateTime: rawTime,
                    status: (item.status === 'completed' || item.status === 'confirmed' || item.status === 'cancelled')
                        ? (item.status === 'confirmed' ? 'completed' : item.status)
                        : 'pending',
                    moneyPaid: moneyPaidVal !== undefined && moneyPaidVal !== null ? String(moneyPaidVal) : "",
                    clinicId: item.clinic_id || undefined
                };
            });

            // Cache the appointments (lightweight, always do it)
            syncService.cacheDailyAppointments(mapped);
            // NOTE: Patient profile/records prefetch is now manual — triggered by "Download for Offline" button

            return mapped;

        } catch (error) {
            console.error("[Appointments] Error:", error);
            return [];
        }
    },

    /**
     * Sends a Receptionist Action via Supabase RPC.
     */
    sendReceptionistAction: async (payload: ReceptionistActionPayload): Promise<boolean> => {
        const supabase = getSupabaseClient();
        if (!supabase) {
            throw new Error("Supabase client not initialized");
        }

        try {
            const { data, error } = await supabase.rpc('handle_receptionist_action', { payload: payload });

            if (error) {
                throw error;
            }
            return true;
        } catch (error) {
            console.error("❌ [Receptionist] Action Failed:", error);
            throw error;
        }
    }
};
