import React, { useState } from 'react';
import { FileText, Check, Send, Printer, X, Loader2, Phone, MessageCircle, ExternalLink } from 'lucide-react';
import { PrescriptionInvoice } from '../types';
import { getSupabaseClient } from '../services/supabaseAuth';

interface PrescriptionPreviewProps {
    invoice: PrescriptionInvoice;
    onConfirm?: (invoice: PrescriptionInvoice) => void;
    onClose: () => void;
    webhookUrl?: string;
}

export const PrescriptionPreview: React.FC<PrescriptionPreviewProps> = ({ invoice, onConfirm, onClose, webhookUrl }) => {
    const [confirming, setConfirming] = useState(false);
    const [sending, setSending] = useState(false);
    const [confirmed, setConfirmed] = useState(invoice.status === 'confirmed' || invoice.status === 'sent');

    const handleConfirm = async () => {
        if (confirmed) return;
        setConfirming(true);
        try {
            const supabase = getSupabaseClient();
            if (!supabase || !invoice.id) return;

            const { data, error } = await supabase.rpc('confirm_prescription_invoice', { p_invoice_id: invoice.id });
            if (error) {
                alert(`Failed to confirm: ${error.message}`);
                return;
            }

            setConfirmed(true);
            if (onConfirm) onConfirm({ ...invoice, status: 'confirmed' });
        } catch (e: any) {
            alert(`Error: ${e.message}`);
        } finally {
            setConfirming(false);
        }
    };

    const handleWhatsApp = () => {
        if (!invoice.patient_phone) {
            alert('No patient phone number available');
            return;
        }

        // Clean phone number (remove spaces, dashes, etc.)
        const cleanPhone = invoice.patient_phone.replace(/[\s\-\(\)]/g, '');

        // Build prescription message
        const message = [
            `🏥 *Prescription from ${invoice.doctor_name || 'Doctor'}*`,
            `📍 ${invoice.clinic_name || ''}`,
            `📅 ${new Date(invoice.invoice_date).toLocaleDateString()}`,
            '',
            `👤 Patient: *${invoice.patient_name || 'N/A'}*`,
            '',
            `💊 *Medications:*`,
            invoice.medications,
            '',
            invoice.instructions ? `📋 *Instructions:*\n${invoice.instructions}` : '',
            invoice.diagnosis ? `🔍 *Diagnosis:* ${invoice.diagnosis}` : '',
        ].filter(Boolean).join('\n');

        const waUrl = `https://wa.me/${cleanPhone}?text=${encodeURIComponent(message)}`;
        window.open(waUrl, '_blank');
    };

    const handleWebhook = async () => {
        if (!webhookUrl) {
            alert('No webhook URL configured');
            return;
        }

        setSending(true);
        try {
            const payload = {
                type: 'prescription_invoice',
                invoice_id: invoice.id,
                patient_id: invoice.patient_id,
                patient_name: invoice.patient_name,
                patient_phone: invoice.patient_phone,
                doctor_name: invoice.doctor_name,
                clinic_name: invoice.clinic_name,
                medications: invoice.medications,
                instructions: invoice.instructions,
                diagnosis: invoice.diagnosis,
                invoice_date: invoice.invoice_date,
                status: confirmed ? 'confirmed' : invoice.status,
                confirmed_at: new Date().toISOString(),
            };

            const response = await fetch(webhookUrl, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload),
            });

            if (!response.ok) {
                throw new Error(`Webhook returned ${response.status}`);
            }

            // Update sent_via in DB
            const supabase = getSupabaseClient();
            if (supabase && invoice.id) {
                await supabase
                    .from('prescription_invoices')
                    .update({
                        sent_via: [...(invoice.sent_via || []), 'webhook'],
                        status: 'sent',
                    })
                    .eq('id', invoice.id);
            }

            alert('Invoice forwarded to webhook successfully!');
        } catch (e: any) {
            alert(`Webhook error: ${e.message}`);
        } finally {
            setSending(false);
        }
    };

    const handlePrint = () => {
        window.print();
    };

    // Parse medications for table display
    const medicationLines = invoice.medications
        ? invoice.medications.split('\n').filter(Boolean)
        : [];

    return (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 p-4 animate-in fade-in duration-200">
            <div className="bg-white rounded-xl shadow-2xl w-full max-w-lg overflow-hidden flex flex-col max-h-[90vh]">
                {/* Header */}
                <div className="p-4 border-b border-slate-100 flex justify-between items-center bg-gradient-to-r from-blue-50 to-indigo-50">
                    <h3 className="text-lg font-bold text-slate-800 flex items-center gap-2">
                        <FileText className="text-blue-600" size={20} />
                        Prescription Invoice
                    </h3>
                    <div className="flex items-center gap-2">
                        <span className={`text-[10px] px-2 py-0.5 rounded-full font-bold uppercase ${confirmed ? 'bg-green-100 text-green-700' :
                                invoice.status === 'sent' ? 'bg-blue-100 text-blue-700' :
                                    'bg-amber-100 text-amber-700'
                            }`}>
                            {confirmed ? 'Confirmed' : invoice.status}
                        </span>
                        <button onClick={onClose} className="text-slate-400 hover:text-slate-600 transition-colors">
                            <X size={20} />
                        </button>
                    </div>
                </div>

                {/* Invoice Body */}
                <div className="p-5 space-y-4 overflow-y-auto print:p-8" id="prescription-print-area">
                    {/* Doctor & Clinic Info */}
                    <div className="text-center border-b border-slate-200 pb-3">
                        <h4 className="text-base font-bold text-slate-800">{invoice.doctor_name || 'Doctor'}</h4>
                        <p className="text-xs text-slate-500">{invoice.clinic_name || 'Clinic'}</p>
                        <p className="text-[10px] text-slate-400 mt-1">{new Date(invoice.invoice_date).toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}</p>
                    </div>

                    {/* Patient Info */}
                    <div className="bg-slate-50 p-3 rounded-lg">
                        <div className="grid grid-cols-2 gap-2 text-xs">
                            <div>
                                <span className="text-slate-400">Patient:</span>
                                <span className="ml-1 font-semibold text-slate-700">{invoice.patient_name || 'N/A'}</span>
                            </div>
                            <div>
                                <span className="text-slate-400">ID:</span>
                                <span className="ml-1 font-mono text-slate-600">{invoice.patient_id}</span>
                            </div>
                            {invoice.patient_phone && (
                                <div className="flex items-center gap-1">
                                    <Phone size={10} className="text-slate-400" />
                                    <span className="text-slate-600">{invoice.patient_phone}</span>
                                </div>
                            )}
                            {invoice.diagnosis && (
                                <div>
                                    <span className="text-slate-400">Dx:</span>
                                    <span className="ml-1 text-slate-700">{invoice.diagnosis}</span>
                                </div>
                            )}
                        </div>
                    </div>

                    {/* Medications */}
                    <div>
                        <h5 className="text-xs font-bold text-slate-600 uppercase tracking-wide mb-2">Medications</h5>
                        <div className="bg-blue-50 border border-blue-100 rounded-lg p-3 space-y-1">
                            {medicationLines.length > 0 ? medicationLines.map((med, i) => (
                                <div key={i} className="flex items-start gap-2 text-xs">
                                    <span className="text-blue-500 font-bold min-w-[16px]">{i + 1}.</span>
                                    <span className="text-slate-700">{med}</span>
                                </div>
                            )) : (
                                <p className="text-xs text-slate-400 italic">No medications listed</p>
                            )}
                        </div>
                    </div>

                    {/* Instructions */}
                    {invoice.instructions && (
                        <div>
                            <h5 className="text-xs font-bold text-slate-600 uppercase tracking-wide mb-2">Instructions</h5>
                            <div className="bg-amber-50 border border-amber-100 rounded-lg p-3">
                                <p className="text-xs text-slate-700 whitespace-pre-wrap">{invoice.instructions}</p>
                            </div>
                        </div>
                    )}
                </div>

                {/* Action Buttons */}
                <div className="p-4 border-t border-slate-100 bg-slate-50 flex flex-wrap gap-2 print:hidden">
                    {!confirmed && (
                        <button
                            onClick={handleConfirm}
                            disabled={confirming}
                            className="flex-1 flex items-center justify-center gap-2 px-4 py-2.5 bg-emerald-600 text-white rounded-lg hover:bg-emerald-700 disabled:opacity-50 text-sm font-medium transition-colors"
                        >
                            {confirming ? <Loader2 size={16} className="animate-spin" /> : <Check size={16} />}
                            Confirm Invoice
                        </button>
                    )}

                    {confirmed && (
                        <>
                            <button
                                onClick={handleWhatsApp}
                                className="flex-1 flex items-center justify-center gap-2 px-4 py-2.5 bg-green-600 text-white rounded-lg hover:bg-green-700 text-sm font-medium transition-colors"
                            >
                                <MessageCircle size={16} />
                                Send via WhatsApp
                            </button>

                            {webhookUrl && (
                                <button
                                    onClick={handleWebhook}
                                    disabled={sending}
                                    className="flex-1 flex items-center justify-center gap-2 px-4 py-2.5 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 disabled:opacity-50 text-sm font-medium transition-colors"
                                >
                                    {sending ? <Loader2 size={16} className="animate-spin" /> : <ExternalLink size={16} />}
                                    Forward to Webhook
                                </button>
                            )}

                            <button
                                onClick={handlePrint}
                                className="flex items-center justify-center gap-2 px-4 py-2.5 bg-slate-200 text-slate-700 rounded-lg hover:bg-slate-300 text-sm font-medium transition-colors"
                            >
                                <Printer size={16} />
                                Print
                            </button>
                        </>
                    )}
                </div>
            </div>
        </div>
    );
};
