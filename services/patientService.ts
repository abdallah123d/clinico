import { PatientRecord } from '../types';
import { getSupabaseClient } from './supabaseAuth';
import { syncService } from './syncService';

export const patientService = {
    /**
     * Saves patient encounter to Supabase via RPC.
     * Upserts based on patient_id.
     */
    savePatientEncounter: async (record: PatientRecord): Promise<{ success: boolean; message: string }> => {
        const supabase = getSupabaseClient();
        if (!supabase) {
            return { success: false, message: "Supabase client not initialized" };
        }

        try {
            // UUID validation helper — prevents 22P02 errors
            const isUUID = (v: any) => typeof v === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);

            const { data, error } = await supabase.rpc('save_patient_encounter', {
                p_patient_id: Number(record.patientId),
                p_patient_name: record.patientName || 'Unknown Patient',
                p_doctor_id: record.doctorId,
                p_medications: record.medications,
                p_history: record.history,
                p_instructions: record.instructions,
                p_status: record.status,
                p_date: record.date,
                p_phone_number: record.phoneNumber,
                p_appointment_id: record.appointmentId ? Number(record.appointmentId) : null,
                p_clinic_id: isUUID(record.clinicId) ? record.clinicId : null,
                p_bp_systolic: (record as any).bp_systolic || null,
                p_bp_diastolic: (record as any).bp_diastolic || null,
                p_heart_rate: (record as any).heart_rate || null,
                p_temperature: (record as any).temperature || null,
                p_rbs: (record as any).rbs || null,
                p_respiratory_rate: (record as any).respiratory_rate || null,
                p_body_weight: (record as any).body_weight || null,
                p_hba1c: (record as any).hba1c || null
            });

            if (error) throw error;

            return { success: true, message: "Saved to Database" };
        } catch (error: any) {
            console.error("RPC Save Error:", error);
            return { success: false, message: `Database Save Failed: ${error.message}` };
        }
    },

    /**
     * Fetches patient history via Supabase RPC.
     * Supports search by Patient ID, Date, or Phone Number.
     */
    getRecordsByPatientId: async (patientId: string | number, doctorId?: string | null, date?: string, phoneNumber?: string, clinicId?: string, patientName?: string): Promise<PatientRecord[]> => {
        // OFFLINE FALLBACK
        if (!navigator.onLine && patientId) {
            console.log(`[History] Offline: Loading history for patient ${patientId} from cache`);
            return syncService.getCachedRecords(patientId);
        }

        const supabase = getSupabaseClient();
        if (!supabase) {
            console.warn("Supabase client not initialized");
            return [];
        }

        const params: any = {
            p_doctor_id: doctorId || null,
            p_patient_id: null,
            p_date: null,
            p_phone_number: null,
            p_clinic_id: clinicId || null,
            p_patient_name: null
        };

        if (patientId !== '' && patientId !== undefined && patientId !== null) {
            const parsed = typeof patientId === 'string' ? parseInt(patientId, 10) : patientId;
            if (!isNaN(parsed)) {
                params.p_patient_id = parsed;
            }
        }

        if (date) {
            params.p_date = date;
        }

        if (phoneNumber && phoneNumber.trim() !== '') {
            params.p_phone_number = phoneNumber.trim();
        }

        if (patientName && patientName.trim() !== '') {
            params.p_patient_name = patientName.trim();
        }

        if (!params.p_patient_id && !params.p_date && !params.p_phone_number && !params.p_patient_name) {
            return [];
        }

        try {
            const { data, error } = await supabase.rpc('get_patient_records', params);

            if (error) throw error;
            if (!data || !Array.isArray(data)) return [];

            const records: PatientRecord[] = data.map((item: any) => ({
                id: item.id ? String(item.id) : `ext-${Date.now()}-${Math.random()}`,
                patientId: item.patient_id?.toString() || item.pateint_id?.toString() || (params.p_patient_id ? params.p_patient_id.toString() : 'Unknown'),
                date: item.encounter_date || item.created_at || new Date().toISOString(),
                history: item.history || '',
                medications: item.medications || '',
                instructions: item.instructions || '',
                phoneNumber: item.phone_number || item.patient_phone || '',
                patientName: item.patient_name || '',
                doctorId: item.doctor_id || doctorId || '',
                doctorEmail: '',
                status: (item.status === 'confirmed' || item.status === 'draft') ? item.status : 'confirmed'
            }));

            return records;

        } catch (error) {
            console.error("❌ [History] Error:", error);
            throw error;
        }
    },

    /**
     * Get patient profile for a given patient_id.
     */
    getPatientProfile: async (patientId: number | string, doctorId?: string): Promise<any> => {
        // OFFLINE FALLBACK
        if (!navigator.onLine) {
            return syncService.getCachedProfile(patientId) || { found: false };
        }

        const supabase = getSupabaseClient();
        if (!supabase) return { found: false };
        try {
            const { data, error } = await supabase.rpc('get_patient_profile', {
                p_patient_id: typeof patientId === 'string' ? parseInt(patientId, 10) : patientId,
                p_doctor_id: doctorId || null
            });
            if (error) throw error;
            return data || { found: false };
        } catch (error) {
            console.error("RPC Get Patient Profile Error:", error);
            return { found: false };
        }
    },

    /**
     * Create or update patient profile (upsert).
     */
    upsertPatientProfile: async (profileData: Record<string, any>): Promise<{ success: boolean; id?: string; message: string }> => {
        const supabase = getSupabaseClient();
        if (!supabase) return { success: false, message: 'Supabase not initialized' };
        try {
            const { data, error } = await supabase.rpc('upsert_patient_profile', {
                p_data: profileData
            });
            if (error) throw error;
            return data;
        } catch (error: any) {
            console.error("RPC Upsert Patient Profile Error:", error);
            return { success: false, message: error.message };
        }
    },

    /**
     * Transfer (copy) all patient data to another doctor by email.
     * Copies encounters, profiles, appointments, and invoices.
     */
    transferPatientToDoctor: async (patientId: number | string, sourceDoctorId: string, targetDoctorEmail: string): Promise<{ success: boolean; message?: string; target_doctor_id?: string; records_transferred?: any }> => {
        const supabase = getSupabaseClient();
        if (!supabase) return { success: false, message: 'Supabase not initialized' };
        try {
            const { data, error } = await supabase.rpc('transfer_patient_to_doctor', {
                p_patient_id: typeof patientId === 'string' ? parseInt(patientId, 10) : patientId,
                p_source_doctor_id: sourceDoctorId,
                p_target_doctor_email: targetDoctorEmail
            });
            if (error) throw error;
            return data;
        } catch (error: any) {
            console.error("RPC Transfer Patient Error:", error);
            return { success: false, message: error.message };
        }
    }
};
