import { getSupabaseClient } from './supabaseAuth';

export const doctorService = {
    /**
     * Sets the doctor's display name and optional qualification.
     */
    setDoctorDisplayName: async (name: string, qualification?: string): Promise<{ success: boolean; message: string }> => {
        const supabase = getSupabaseClient();
        if (!supabase) return { success: false, message: "Supabase client not initialized" };

        try {
            const { data, error } = await supabase.rpc('set_doctor_display_name', {
                p_name: name,
                p_qualification: qualification || null
            });
            if (error) throw error;
            return data;
        } catch (error: any) {
            console.error("RPC Set Name Error:", error);
            return { success: false, message: error.message };
        }
    },

    /**
     * Gets the doctor's display name and qualification.
     */
    getDoctorDisplayName: async (): Promise<{ found: boolean; name?: string; qualification?: string }> => {
        const supabase = getSupabaseClient();
        if (!supabase) return { found: false };

        try {
            const { data, error } = await supabase.rpc('get_doctor_display_name');
            if (error) throw error;
            return data;
        } catch (error) {
            return { found: false };
        }
    },

    /**
     * Gets a specific doctor's display name and qualification by their ID.
     */
    getDoctorProfileInfo: async (doctorId: string): Promise<{ found: boolean; name?: string; qualification?: string }> => {
        const supabase = getSupabaseClient();
        if (!supabase) return { found: false };

        try {
            const { data, error } = await supabase.rpc('get_doctor_profile_info', { p_doctor_id: doctorId });
            if (error) throw error;
            return data;
        } catch (error) {
            console.warn("RPC Get Doctor Profile Info Error:", error);
            return { found: false };
        }
    },

    /**
     * Fetches top 10 common items for a category.
     */
    getDoctorTopItems: async (category: 'medication' | 'history' | 'instruction'): Promise<{ content: string; usage_count: number }[]> => {
        const supabase = getSupabaseClient();
        if (!supabase) return [];

        try {
            const { data, error } = await supabase.rpc('get_doctor_top_items', { p_category: category });
            if (error) throw error;
            return data || [];
        } catch (error) {
            console.error(`RPC Top Items Error (${category}):`, error);
            return [];
        }
    },

    /**
     * Fetches doctor earnings for a period (clinic-scoped).
     */
    getDoctorEarnings: async (period: 'day' | 'month' | 'year' | 'all', date?: string, clinicId?: string): Promise<{ period: string; total: number; start_date: string }> => {
        const supabase = getSupabaseClient();
        if (!supabase) return { period, total: 0, start_date: '' };

        try {
            const { data, error } = await supabase.rpc('get_doctor_earnings', {
                p_period: period,
                p_date: date || new Date().toLocaleDateString('en-CA', { timeZone: 'Africa/Cairo' }),
                p_clinic_id: clinicId || null
            });

            if (error) throw error;
            return data;
        } catch (error) {
            console.error("RPC Earnings Error:", error);
            return { period, total: 0, start_date: '' };
        }
    },

    // ── Custom Items (per Doctor) ─────────────────────────────────────────

    /**
     * Get all custom items for the current doctor by category.
     */
    getCustomItems: async (category?: 'drug' | 'instruction' | 'history'): Promise<{ id: string; content: string; category: string; subcategory?: string }[]> => {
        const supabase = getSupabaseClient();
        if (!supabase) return [];
        try {
            const { data, error } = await supabase.rpc('get_doctor_custom_items', { p_category: category || null });
            if (error) throw error;
            return data || [];
        } catch (error) {
            console.error("RPC Get Custom Items Error:", error);
            return [];
        }
    },

    /**
     * Add a custom item for the current doctor.
     */
    addCustomItem: async (category: 'drug' | 'instruction' | 'history', content: string, subcategory?: string): Promise<{ success: boolean; id?: string; message: string }> => {
        const supabase = getSupabaseClient();
        if (!supabase) return { success: false, message: 'Supabase not initialized' };
        try {
            const { data, error } = await supabase.rpc('add_doctor_custom_item', {
                p_category: category,
                p_content: content,
                p_subcategory: subcategory || null
            });
            if (error) throw error;
            return data;
        } catch (error: any) {
            console.error("RPC Add Custom Item Error:", error);
            return { success: false, message: error.message };
        }
    },

    /**
     * Delete a custom item by ID.
     */
    deleteCustomItem: async (id: string): Promise<{ success: boolean; message: string }> => {
        const supabase = getSupabaseClient();
        if (!supabase) return { success: false, message: 'Supabase not initialized' };
        try {
            const { data, error } = await supabase.rpc('delete_doctor_custom_item', { p_id: id });
            if (error) throw error;
            return data;
        } catch (error: any) {
            console.error("RPC Delete Custom Item Error:", error);
            return { success: false, message: error.message };
        }
    }
};
