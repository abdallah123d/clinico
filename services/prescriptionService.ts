import { getSupabaseClient } from './supabaseAuth';

export const prescriptionService = {
    createPrescriptionInvoice: async (doctorId: string, patientId: number | string, clinicId?: string) => {
        const supabase = getSupabaseClient();
        if (!supabase) return { success: false, message: 'Supabase client not initialized' };

        try {
            const { data, error } = await supabase.rpc('create_prescription_invoice', {
                p_doctor_id: doctorId,
                p_clinic_id: clinicId || null,
                p_patient_id: typeof patientId === 'string' ? parseInt(patientId) : patientId
            });

            if (error) throw error;

            let invoiceId = null;
            let fullInvoiceData = null;
            if (typeof data === 'string') {
                try {
                    if (data.includes('-') && data.length === 36) {
                        invoiceId = data;
                    } else {
                        const parsed = JSON.parse(data);
                        invoiceId = parsed.invoice_id || parsed.id || parsed;
                        fullInvoiceData = parsed;
                    }
                } catch (e) {
                    invoiceId = data;
                }
            } else if (data && typeof data === 'object') {
                invoiceId = (data as any).invoice_id || (data as any).id || data;
                fullInvoiceData = data;
            }

            return { success: true, invoice_id: invoiceId, data: fullInvoiceData };
        } catch (e: any) {
            console.error("RPC Create Invoice Error:", e);
            return { success: false, message: e.message };
        }
    },

    confirmPrescriptionInvoice: async (invoiceId: string) => {
        const supabase = getSupabaseClient();
        if (!supabase) return { success: false, message: 'Supabase client not initialized' };

        try {
            const { error } = await supabase.rpc('confirm_prescription_invoice', { p_invoice_id: invoiceId });
            if (error) throw error;
            return { success: true };
        } catch (e: any) {
            console.error("RPC Confirm Invoice Error:", e);
            return { success: false, message: e.message };
        }
    },

    updateInvoiceSentStatus: async (invoiceId: string, currentSentVia: string[], newMethod: string) => {
        const supabase = getSupabaseClient();
        if (!supabase) return { success: false, message: 'Supabase client not initialized' };

        try {
            const { error } = await supabase
                .from('prescription_invoices')
                .update({
                    sent_via: [...currentSentVia, newMethod],
                    status: 'sent',
                })
                .eq('id', invoiceId);

            if (error) throw error;
            return { success: true };
        } catch (e: any) {
            console.error("Update Invoice Sent Status Error:", e);
            return { success: false, message: e.message };
        }
    }
};
