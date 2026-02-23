import { PatientRecord, Appointment, PatientProfile } from '../types';
import { dbService } from './api';

const CACHE_KEY_APPOINTMENTS = 'mediscribe_cache_appointments';
const CACHE_KEY_PROFILES = 'mediscribe_cache_profiles';
const CACHE_KEY_RECORDS = 'mediscribe_cache_records';
const CACHE_KEY_SYNC_QUEUE = 'mediscribe_sync_queue';
const CACHE_KEY_LAST_SYNC = 'mediscribe_last_sync_time';

export const syncService = {
    // --- 1. DAILY CACHING FOR OFFLINE AVAILABILITY ---

    /**
     * Save today's appointments to localStorage for offline viewing
     */
    cacheDailyAppointments: (appointments: Appointment[]) => {
        try {
            localStorage.setItem(CACHE_KEY_APPOINTMENTS, JSON.stringify(appointments));
        } catch (e) {
            console.warn("Could not cache appointments (storage full?)", e);
        }
    },

    /**
     * Get cached appointments when offline
     */
    getCachedAppointments: (): Appointment[] => {
        try {
            const stored = localStorage.getItem(CACHE_KEY_APPOINTMENTS);
            return stored ? JSON.parse(stored) : [];
        } catch (e) {
            return [];
        }
    },

    /**
     * Silently background fetch and cache profiles & history for today's patients.
     * Call this when the app loads or refreshes the appointment list online.
     */
    prefetchPatientData: async (appointments: Appointment[], doctorId: string | undefined) => {
        if (!navigator.onLine || !doctorId) return;

        // Get unique patient IDs from today's schedule
        const patientIds = [...new Set(appointments.map(a => a.patientId).filter(Boolean))];

        if (patientIds.length === 0) return;

        try {
            const cachedProfiles: Record<string, PatientProfile> = {};
            const cachedRecords: Record<string, PatientRecord[]> = {};

            // We load these one-by-one or in small batches to not overwhelm the network/DB
            for (const pId of patientIds) {
                // Fetch Profile
                try {
                    const profile = await dbService.getPatientProfile(Number(pId));
                    if (profile && profile.found) {
                        cachedProfiles[pId] = profile;
                    }
                } catch (e) { /* ignore individual failures */ }

                // Fetch Recent Encounter History
                try {
                    const records = await dbService.getRecordsByPatientId(Number(pId), doctorId);
                    if (records && records.length > 0) {
                        cachedRecords[pId] = records;
                    }
                } catch (e) { /* ignore individual failures */ }
            }

            // Save mapped data to localStorage
            localStorage.setItem(CACHE_KEY_PROFILES, JSON.stringify(cachedProfiles));
            localStorage.setItem(CACHE_KEY_RECORDS, JSON.stringify(cachedRecords));
            localStorage.setItem(CACHE_KEY_LAST_SYNC, new Date().toISOString());

            console.log(`[SyncService] Pre-fetched data for ${patientIds.length} patients.`);
        } catch (error) {
            console.warn("[SyncService] Failed to prefetch patient data", error);
        }
    },

    /**
     * Retrieve cached profile (fallback when offline)
     */
    getCachedProfile: (patientId: number | string): PatientProfile | null => {
        try {
            const stored = localStorage.getItem(CACHE_KEY_PROFILES);
            if (stored) {
                const dict = JSON.parse(stored);
                return dict[String(patientId)] || null;
            }
        } catch (e) { }
        return null;
    },

    /**
     * Retrieve cached records (fallback when offline)
     */
    getCachedRecords: (patientId: number | string): PatientRecord[] => {
        try {
            const stored = localStorage.getItem(CACHE_KEY_RECORDS);
            if (stored) {
                const dict = JSON.parse(stored);
                return dict[String(patientId)] || [];
            }
        } catch (e) { }
        return [];
    },


    // --- 2. RESILIENT OFFLINE UPLOAD QUEUE ---

    getSyncQueue: (): PatientRecord[] => {
        try {
            const stored = localStorage.getItem(CACHE_KEY_SYNC_QUEUE);
            // Try to merge old offlineService queue if it exists to prevent data loss during upgrade
            const oldStored = localStorage.getItem('mediscribe_offline_queue');

            let queue: PatientRecord[] = stored ? JSON.parse(stored) : [];

            if (oldStored) {
                const oldQueue = JSON.parse(oldStored);
                queue = [...queue, ...oldQueue];
                // deduplicate just in case
                const uniqueIds = new Set();
                queue = queue.filter(q => {
                    if (uniqueIds.has(q.id)) return false;
                    uniqueIds.add(q.id);
                    return true;
                });
                localStorage.removeItem('mediscribe_offline_queue');
                localStorage.setItem(CACHE_KEY_SYNC_QUEUE, JSON.stringify(queue));
            }

            return queue;
        } catch (error) {
            return [];
        }
    },

    addToQueue: (record: PatientRecord) => {
        try {
            const queue = syncService.getSyncQueue();
            // Ensure we don't duplicate the same interaction
            const existingIdx = queue.findIndex(item => item.id === record.id);

            if (existingIdx >= 0) {
                queue[existingIdx] = { ...record, status: 'offline-pending' };
            } else {
                queue.push({ ...record, status: 'offline-pending' });
            }

            localStorage.setItem(CACHE_KEY_SYNC_QUEUE, JSON.stringify(queue));
            // Dispatch event to update UI badges
            window.dispatchEvent(new Event('offline-queue-updated'));
        } catch (e) {
            console.error("Failed to add to sync queue. Storage might be full.", e);
        }
    },

    removeFromQueue: (recordId: string) => {
        try {
            const queue = syncService.getSyncQueue();
            const newQueue = queue.filter(item => item.id !== recordId);
            localStorage.setItem(CACHE_KEY_SYNC_QUEUE, JSON.stringify(newQueue));
            window.dispatchEvent(new Event('offline-queue-updated'));
        } catch (e) { }
    },

    getQueueCount: (): number => {
        return syncService.getSyncQueue().length;
    },

    /**
     * Attempt to flush the queue. 
     * If it fails, the items stay in the queue for the next retry.
     */
    processSyncQueue: async (): Promise<{ success: number; failed: number }> => {
        if (!navigator.onLine) return { success: 0, failed: syncService.getQueueCount() };

        const queue = syncService.getSyncQueue();
        if (queue.length === 0) return { success: 0, failed: 0 };

        let successCount = 0;
        let failCount = 0;

        console.log(`[SyncService] Attempting to sync ${queue.length} offline records...`);

        for (const record of queue) {
            try {
                // Attempt to save to DB
                const result = await dbService.savePatientEncounter(record);
                if (result.success) {
                    syncService.removeFromQueue(record.id);
                    successCount++;
                } else {
                    failCount++;
                }
            } catch (error) {
                console.error(`[SyncService] Sync failed for record ${record.id}:`, error);
                failCount++;
                // If it's a hard network error, we stop trying the rest to save time
                if (error instanceof TypeError && error.message.includes('fetch')) {
                    break;
                }
            }
        }

        if (successCount > 0) {
            console.log(`[SyncService] Successfully synced ${successCount} records!`);
        }

        return { success: successCount, failed: failCount };
    }
};
