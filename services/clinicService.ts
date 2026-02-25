import { getSupabaseClient } from './supabaseAuth';

export const clinicService = {
    /**
     * Get all clinics for the current doctor.
     */
    getClinics: async (): Promise<{ id: string; name: string; address?: string; phone?: string }[]> => {
        const supabase = getSupabaseClient();
        if (!supabase) return [];

        try {
            const { data, error } = await supabase.rpc('get_doctor_clinics');
            if (error) throw error;
            return data || [];
        } catch (error) {
            console.error("RPC Get Clinics Error:", error);
            return [];
        }
    },

    /**
     * Create a new clinic.
     */
    createClinic: async (name: string, address?: string, phone?: string, location?: string, activeDays?: string[], clinicType?: string): Promise<{ success: boolean; clinic_id?: string; message: string }> => {
        const supabase = getSupabaseClient();
        if (!supabase) return { success: false, message: 'Supabase not initialized' };

        try {
            const { data, error } = await supabase.rpc('create_clinic', {
                p_name: name,
                p_address: address || null,
                p_phone: phone || null,
                p_location: location || null,
                p_active_days: activeDays || null,
                p_clinic_type: clinicType || null
            });
            if (error) throw error;
            return data;
        } catch (error: any) {
            console.error("RPC Create Clinic Error:", error);
            return { success: false, message: error.message };
        }
    },

    /**
     * Assign a role (receptionist or head) to a clinic by email (Doctor only).
     */
    assignClinicRole: async (clinicId: string, email: string, role: 'receptionist' | 'head'): Promise<{ success: boolean; message: string }> => {
        const supabase = getSupabaseClient();
        if (!supabase) return { success: false, message: 'Supabase not initialized' };

        try {
            const { data, error } = await supabase.rpc('assign_clinic_role', {
                p_clinic_id: clinicId,
                p_user_email: email,
                p_role: role
            });
            if (error) throw error;
            return data;
        } catch (error: any) {
            console.error(`RPC Assign ${role.charAt(0).toUpperCase() + role.slice(1)} Error:`, error);
            return { success: false, message: error.message };
        }
    },

    /**
     * Get all staff assigned to a clinic (Doctor only).
     */
    getClinicStaff: async (clinicId: string): Promise<any[]> => {
        const supabase = getSupabaseClient();
        if (!supabase) return [];

        try {
            const { data, error } = await supabase.rpc('get_clinic_staff', {
                p_clinic_id: clinicId
            });
            if (error) throw error;
            // Handle if it returns { success: true, staff: [...] } or just [...]
            if (data && typeof data === 'object' && !Array.isArray(data) && 'staff' in data) {
                return data.staff || [];
            }
            return Array.isArray(data) ? data : [];
        } catch (error: any) {
            console.error("RPC Get Clinic Staff Error:", error);
            return [];
        }
    },

    /**
     * Remove a role from a clinic (Doctor only).
     */
    removeClinicRole: async (clinicId: string, userId: string, role: 'receptionist' | 'head'): Promise<{ success: boolean; message: string }> => {
        const supabase = getSupabaseClient();
        if (!supabase) return { success: false, message: 'Supabase not initialized' };

        try {
            const { data, error } = await supabase.rpc('remove_clinic_role', {
                p_clinic_id: clinicId,
                p_user_id: userId,
                p_role: role
            });
            if (error) throw error;
            return data;
        } catch (error: any) {
            console.error(`RPC Remove ${role.charAt(0).toUpperCase() + role.slice(1)} Error:`, error);
            return { success: false, message: error.message };
        }
    },

    // ── Head Management RPCs ──────────────────────────────────────────────



    /**
     * Get all heads assigned to a clinic (Doctor only).
     */
    getClinicHeads: async (clinicId: string): Promise<any[]> => {
        const supabase = getSupabaseClient();
        if (!supabase) return [];
        try {
            const { data, error } = await supabase.rpc('get_clinic_heads', { p_clinic_id: clinicId });
            if (error) throw error;
            // Handle if it returns { success: true, heads: [...] } or just [...]
            if (data && typeof data === 'object' && !Array.isArray(data) && 'heads' in data) {
                return data.heads || [];
            }
            return Array.isArray(data) ? data : [];
        } catch (error: any) {
            console.error("RPC Get Clinic Heads Error:", error);
            return [];
        }
    },

    /**
     * Updates the WhatsApp template for a clinic.
     */
    updateWhatsAppTemplate: async (clinicId: string, template: string): Promise<{ success: boolean; message: string }> => {
        const supabase = getSupabaseClient();
        if (!supabase) return { success: false, message: 'Supabase not initialized' };

        try {
            const { data, error } = await supabase.rpc('update_clinic_whatsapp_template', {
                p_clinic_id: clinicId,
                p_template: template
            });
            if (error) throw error;
            return data;
        } catch (err: any) {
            console.error('Error updating WhatsApp template:', err);
            return { success: false, message: err.message || 'An error occurred' };
        }
    },



    /**
     * Get Clinic Details for Printing Invoice
     */
    getClinicDetailsForInvoice: async (clinicId: string): Promise<{ success: boolean; address?: string; phone?: string; location?: string; active_days?: string[] }> => {
        const supabase = getSupabaseClient();
        if (!supabase) return { success: false };
        try {
            const { data, error } = await supabase.rpc('get_clinic_details_for_invoice', { p_clinic_id: clinicId });
            if (error) throw error;
            return data;
        } catch (e: any) {
            console.error("RPC Get Clinic Details For Invoice Error:", e);
            return { success: false };
        }
    },

    /**
     * Get patient count for a clinic by period (day/month/year).
     */
    getClinicPatientCount: async (clinicId: string, period: string = 'day', date?: string): Promise<{ count: number; period: string }> => {
        const supabase = getSupabaseClient();
        if (!supabase) return { count: 0, period };
        try {
            const { data, error } = await supabase.rpc('get_clinic_patient_count', {
                p_clinic_id: clinicId,
                p_period: period,
                p_date: date || new Date().toLocaleDateString('en-CA', { timeZone: 'Africa/Cairo' })
            });
            if (error) throw error;
            return data || { count: 0, period };
        } catch (error: any) {
            console.error("RPC Get Clinic Patient Count Error:", error);
            return { count: 0, period };
        }
    },

    /**
     * Fetches comprehensive analytics for the Head Dashboard.
     * Updated to support Custom Date Range and Net Profit calculations.
     */
    getClinicAnalytics: async (clinicId: string, startDate: string, endDate: string): Promise<any> => {
        const supabase = getSupabaseClient();
        if (!supabase) return { success: false, message: 'Supabase not initialized' };
        try {
            const { data, error } = await supabase.rpc('get_clinic_analytics', {
                p_clinic_id: clinicId,
                p_start_date: startDate,
                p_end_date: endDate
            });

            if (error) throw error;
            return data;
        } catch (error: any) {
            console.error("RPC Get Clinic Analytics Error:", error);
            return { success: false, message: error.message };
        }
    },

    // ── Accounting & Financial Features ───────────────────────────────────

    /**
     * Fetches pending payments / debtors list for a clinic.
     */
    getClinicDebtors: async (clinicId: string): Promise<any[]> => {
        const supabase = getSupabaseClient();
        if (!supabase) return [];
        try {
            const { data, error } = await supabase.rpc('get_clinic_debtors', {
                p_clinic_id: clinicId
            });
            if (error) throw error;
            return data || [];
        } catch (error: any) {
            console.error("RPC Get Clinic Debtors Error:", error);
            return [];
        }
    },

    /**
     * Fetches the expense ledger for a clinic.
     */
    getClinicExpenses: async (clinicId: string): Promise<any[]> => {
        const supabase = getSupabaseClient();
        if (!supabase) return [];
        try {
            const { data, error } = await supabase
                .from('clinic_expenses')
                .select('*')
                .eq('clinic_id', clinicId)
                .order('expense_date', { ascending: false })
                .order('created_at', { ascending: false });

            if (error) throw error;
            return data || [];
        } catch (error: any) {
            console.error("Get Clinic Expenses Error:", error);
            return [];
        }
    },

    /**
     * Adds a new expense (one-off or recurring).
     */
    addClinicExpense: async (clinicId: string, amount: number, description: string, expenseDate: string, isRecurring: boolean): Promise<{ success: boolean; data?: any; message?: string }> => {
        const supabase = getSupabaseClient();
        if (!supabase) return { success: false, message: 'Supabase not initialized' };
        try {
            const { data, error } = await supabase
                .from('clinic_expenses')
                .insert({
                    clinic_id: clinicId,
                    amount,
                    description,
                    expense_date: expenseDate,
                    is_recurring_monthly: isRecurring
                })
                .select()
                .single();

            if (error) throw error;
            return { success: true, data };
        } catch (error: any) {
            console.error("Add Clinic Expense Error:", error);
            return { success: false, message: error.message };
        }
    },

    /**
     * Deletes an expense record.
     */
    deleteClinicExpense: async (expenseId: string): Promise<{ success: boolean; message?: string }> => {
        const supabase = getSupabaseClient();
        if (!supabase) return { success: false, message: 'Supabase not initialized' };
        try {
            const { error } = await supabase
                .from('clinic_expenses')
                .delete()
                .eq('id', expenseId);

            if (error) throw error;
            return { success: true };
        } catch (error: any) {
            console.error("Delete Clinic Expense Error:", error);
            return { success: false, message: error.message };
        }
    }
};
