import React, { useState } from 'react';
import { FileText, Check, Send, Printer, X, Loader2, Phone, MessageCircle, ExternalLink } from 'lucide-react';
import { PrescriptionInvoice } from '../types';
import { getSupabaseClient } from '../services/supabaseAuth';
import { generateWhatsAppMessage, DEFAULT_WHATSAPP_TEMPLATE } from '../utils/whatsapp';
import { formatPhoneForWA } from '../utils/helpers';

interface PrescriptionPreviewProps {
    invoice: PrescriptionInvoice;
    onConfirm?: (invoice: PrescriptionInvoice) => void;
    onClose: () => void;
    webhookUrl?: string;
    whatsappTemplate?: string;
}

export const PrescriptionPreview: React.FC<PrescriptionPreviewProps> = ({ invoice, onConfirm, onClose, webhookUrl, whatsappTemplate }) => {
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

        const cleanPhone = formatPhoneForWA(invoice.patient_phone);
        const template = whatsappTemplate || DEFAULT_WHATSAPP_TEMPLATE;

        const message = generateWhatsAppMessage(template, {
            doctorName: invoice.doctor_name,
            clinicName: invoice.clinic_name,
            date: new Date(invoice.invoice_date).toLocaleDateString('en-GB', { timeZone: 'Africa/Cairo' }),
            patientName: invoice.patient_name,
            medications: invoice.medications,
            instructions: invoice.instructions,
            diagnosis: invoice.diagnosis
            // We don't have direct access to clinic phone/address from Invoice right now easily, 
            // but the variables are safe if missing.
        });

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
            {/* Global Print Styles for Rx Template */}
            <style>
                {`
                    @media print {
                        @page { size: A4; margin: 0; }
                        body * { visibility: hidden; }
                        #prescription-print-area, #prescription-print-area * {
                            visibility: visible;
                        }
                        #prescription-print-area {
                            position: absolute;
                            left: 0;
                            top: 0;
                            width: 100%;
                            height: 100vh;
                            padding: 0;
                            background: white;
                            color: black;
                            display: flex !important;
                            flex-direction: column !important;
                            box-sizing: border-box;
                        }
                        
                        /* Hide the on-screen modal scrollbars/padding */
                        .print\\:hidden { display: none !important; }
                        
                        /* Rx Header */
                        .rx-header {
                            background: linear-gradient(135deg, #2dd4bf 0%, #0d9488 100%) !important;
                            -webkit-print-color-adjust: exact;
                            print-color-adjust: exact;
                            color: white !important;
                            padding: 40px !important;
                            display: flex !important;
                            justify-content: space-between !important;
                            align-items: center !important;
                        }
                        
                        .rx-header h1 {
                            font-size: 28pt !important;
                            font-weight: bold !important;
                            margin: 0 !important;
                            color: white !important;
                        }
                        
                        .rx-header p {
                            font-size: 14pt !important;
                            margin-top: 5px !important;
                            opacity: 0.9 !important;
                            color: white !important;
                        }
                        
                        .rx-logo-circle {
                            width: 80px !important;
                            height: 80px !important;
                            background-color: #99f6e4 !important;
                            border-radius: 50% !important;
                            display: flex !important;
                            align-items: center !important;
                            justify-content: center !important;
                        }
                        
                        /* Patient Info Bar */
                        .rx-patient-info {
                            padding: 30px 40px !important;
                            border-bottom: 2px solid #f1f5f9 !important;
                            display: grid !important;
                            grid-template-columns: 1fr 1fr !important;
                            gap: 20px !important;
                        }
                        
                        .rx-patient-info div {
                            display: flex !important;
                            align-items: center !important;
                            font-size: 12pt !important;
                        }
                        
                        .rx-patient-label {
                            color: #64748b !important;
                            width: 100px !important;
                        }
                        
                        .rx-patient-val {
                            border-bottom: 1px solid #cbd5e1 !important;
                            flex: 1 !important;
                            padding-bottom: 2px !important;
                            font-weight: 600 !important;
                        }
                        
                        /* Body Area */
                        .rx-body {
                            padding: 40px !important;
                            flex-grow: 1 !important;
                            position: relative !important;
                        }
                        
                        .rx-watermark {
                            position: absolute !important;
                            top: 40px !important;
                            left: 40px !important;
                            font-family: serif !important;
                            font-size: 80pt !important;
                            font-weight: bold !important;
                            color: #0f172a !important;
                            opacity: 1.0 !important;
                            margin: 0 !important;
                            line-height: 1 !important;
                        }
                        
                        .rx-medications {
                            margin-top: 100px !important;
                            font-size: 14pt !important;
                            line-height: 2 !important;
                        }
                        
                        .rx-med-item {
                            margin-bottom: 15px !important;
                        }
                        
                        /* Footer Area */
                        .rx-signature-area {
                            margin-top: 80px !important;
                            display: flex !important;
                            justify-content: flex-end !important;
                            padding: 0 40px !important;
                        }
                        
                        .rx-signature-line {
                            width: 250px !important;
                            border-top: 2px solid #334155 !important;
                            text-align: center !important;
                            padding-top: 10px !important;
                            font-size: 12pt !important;
                            font-weight: bold !important;
                            color: #334155 !important;
                        }
                        
                        .rx-footer {
                            margin-top: auto !important;
                            background: #f8fafc !important;
                            -webkit-print-color-adjust: exact;
                            print-color-adjust: exact;
                            padding: 20px 40px !important;
                            display: flex !important;
                            justify-content: space-between !important;
                            align-items: center !important;
                            border-top: 1px solid #e2e8f0 !important;
                            font-size: 11pt !important;
                            color: #475569 !important;
                        }
                        
                        /* Hide on-screen UI components */
                        .screen-only {
                            display: none !important;
                        }
                    }
                    
                    @media screen {
                        .print-only {
                            display: none !important;
                        }
                    }
                `}
            </style>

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

                {/* Invoice Body (On-screen + Print container) */}
                <div className="p-5 overflow-y-auto w-full relative h-full bg-white" id="prescription-print-area">

                    {/* --- PRINT ONLY LAYOUT --- */}
                    <div className="print-only" style={{ height: '100%', display: 'flex', flexDirection: 'column' }}>

                        {/* Print Header */}
                        <div className="rx-header">
                            <div>
                                <h1>Dr. {invoice.doctor_name || 'Doctor Name'}</h1>
                                <p>MEDICAL QUALIFICATION</p>
                            </div>
                            <div className="rx-logo-circle">
                                {/* Decorative circle matching the template */}
                                <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="#0f766e" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                    <path d="M22 12h-4l-3 9L9 3l-3 9H2"></path>
                                </svg>
                            </div>
                        </div>

                        {/* Print Patient Info */}
                        <div className="rx-patient-info">
                            <div>
                                <span className="rx-patient-label">Patient Name:</span>
                                <span className="rx-patient-val">{invoice.patient_name || 'N/A'}</span>
                            </div>
                            <div>
                                <span className="rx-patient-label">Date:</span>
                                <span className="rx-patient-val">{new Date(invoice.invoice_date).toLocaleDateString('en-GB', { timeZone: 'Africa/Cairo' })}</span>
                            </div>
                            <div>
                                <span className="rx-patient-label">Age:</span>
                                <span className="rx-patient-val"></span>
                            </div>
                            <div>
                                <span className="rx-patient-label">Gender:</span>
                                <span className="rx-patient-val"></span>
                            </div>
                            <div style={{ gridColumn: '1 / span 2' }}>
                                <span className="rx-patient-label">Diagnosis:</span>
                                <span className="rx-patient-val">{invoice.diagnosis || ''}</span>
                            </div>
                        </div>

                        {/* Print Body */}
                        <div className="rx-body">
                            <div className="rx-watermark">Rx</div>
                            <div className="rx-medications">
                                {medicationLines.length > 0 ? medicationLines.map((med, i) => (
                                    <div key={i} className="rx-med-item">{i + 1}. {med}</div>
                                )) : (
                                    <div className="rx-med-item">No medications listed</div>
                                )}

                                {invoice.instructions && (
                                    <div style={{ marginTop: '30px', fontSize: '12pt' }}>
                                        <strong>Instructions:</strong><br />
                                        <span style={{ whiteSpace: 'pre-wrap' }}>{invoice.instructions}</span>
                                    </div>
                                )}
                            </div>
                        </div>

                        {/* Print Signature & Footer */}
                        <div style={{ marginTop: 'auto' }}>
                            <div className="rx-signature-area">
                                <div className="rx-signature-line">Signature</div>
                            </div>

                            <div className="rx-footer">
                                <div style={{ fontWeight: 'bold', fontSize: '14pt', letterSpacing: '2px', textTransform: 'uppercase' }}>{invoice.clinic_name || 'CLINIC NAME'}</div>
                                <div style={{ display: 'flex', gap: '20px' }}>
                                    <span style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
                                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"></path><circle cx="12" cy="10" r="3"></circle></svg>
                                        Clinic Address Pending
                                    </span>
                                    <span style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
                                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"></path></svg>
                                        {invoice.patient_phone || 'Clinic Phone'}
                                    </span>
                                </div>
                            </div>
                        </div>
                    </div>
                    {/* --- END PRINT ONLY --- */}


                    {/* --- SCREEN ONLY VIEW --- */}
                    <div className="screen-only space-y-4">
                        {/* Doctor & Clinic Info */}
                        <div className="text-center border-b border-slate-200 pb-3">
                            <h4 className="text-base font-bold text-slate-800">{invoice.doctor_name || 'Doctor'}</h4>
                            <p className="text-xs text-slate-500">{invoice.clinic_name || 'Clinic'}</p>
                            <p className="text-[10px] text-slate-400 mt-1">{new Date(invoice.invoice_date).toLocaleDateString('en-US', { timeZone: 'Africa/Cairo', weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}</p>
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
