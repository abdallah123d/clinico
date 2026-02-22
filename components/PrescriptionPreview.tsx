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

    // Helper to strip @c.us from phone numbers
    const cleanPhone = (phone: string) => phone ? phone.replace('@c.us', '') : '';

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
                            padding: 10px 40px !important;
                            border-bottom: 2px solid #f1f5f9 !important;
                            display: grid !important;
                            grid-template-columns: 1fr 1fr !important;
                            gap: 20px !important;
                        }
                        
                        .rx-patient-info div {
                            display: flex !important;
                            align-items: center !important;
                            font-size: 14pt !important;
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
                            padding: 10px 40px 40px 40px !important; /* Top Right Bottom Left */
                            flex-grow: 1 !important;
                            position: relative !important;
                        }
                        
                        .rx-watermark {
                            font-family: serif !important;
                            font-size: 80pt !important;
                            font-weight: bold !important;
                            color: #0f172a !important;
                            opacity: 1.0 !important;
                            margin: 0 0 5px 0 !important;
                            line-height: 0.8 !important;
                        }
                        
                        .rx-medications {
                            font-size: 16pt !important;
                            line-height: 1.8 !important;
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
                                <span className="rx-patient-val">{invoice.patient_age ? `${invoice.patient_age} yrs` : ''}</span>
                            </div>
                            <div>
                                <span className="rx-patient-label">Gender:</span>
                                <span className="rx-patient-val">{invoice.patient_gender || ''}</span>
                            </div>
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
                                <div style={{ marginTop: '15px', fontSize: '14pt', lineHeight: '1.8' }}>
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
                                    {cleanPhone(invoice.patient_phone) || 'Clinic Phone'}
                                </span>
                            </div>
                        </div>
                    </div>
                </div>
                {/* --- END PRINT ONLY --- */}


                {/* --- SCREEN ONLY VIEW --- */}
                <div className="screen-only flex flex-col h-full bg-slate-50/50">
                    {/* Header: Doctor & Clinic Info */}
                    <div className="bg-white border-b border-slate-200 p-5 text-center flex-shrink-0 relative overflow-hidden">
                        <div className="absolute top-0 inset-x-0 h-1 bg-gradient-to-r from-emerald-400 via-teal-500 to-cyan-500"></div>
                        <h4 className="text-xl font-black text-slate-800 tracking-tight">{invoice.doctor_name || 'Doctor'}</h4>
                        <p className="text-sm font-medium text-slate-500 mt-0.5 flex items-center justify-center gap-1.5">
                            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"></path><polyline points="9 22 9 12 15 12 15 22"></polyline></svg>
                            {invoice.clinic_name || 'Clinic'}
                        </p>
                        <div className="inline-flex mt-3 bg-slate-100 rounded-full px-3 py-1 items-center gap-1.5 border border-slate-200/60">
                            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="text-slate-500"><rect x="3" y="4" width="18" height="18" rx="2" ry="2"></rect><line x1="16" y1="2" x2="16" y2="6"></line><line x1="8" y1="2" x2="8" y2="6"></line><line x1="3" y1="10" x2="21" y2="10"></line></svg>
                            <span className="text-[11px] font-semibold text-slate-600 uppercase tracking-wider">
                                {new Date(invoice.invoice_date).toLocaleDateString('en-US', { timeZone: 'Africa/Cairo', year: 'numeric', month: 'short', day: 'numeric' })}
                            </span>
                        </div>
                    </div>

                    {/* Scrollable Content */}
                    <div className="flex-1 overflow-y-auto p-5 scrollbar-thin scrollbar-thumb-slate-300">
                        <div className="space-y-5 max-w-2xl mx-auto">

                            {/* Patient Info Card */}
                            <div className="bg-white rounded-xl shadow-sm border border-slate-200/60 p-4 relative overflow-hidden group hover:border-slate-300 transition-colors">
                                <div className="absolute top-0 right-0 p-3 opacity-10 transform translate-x-1/4 -translate-y-1/4 group-hover:scale-110 transition-transform duration-500">
                                    <svg width="80" height="80" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1" strokeLinecap="round" strokeLinejoin="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"></path><circle cx="12" cy="7" r="4"></circle></svg>
                                </div>

                                <h5 className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-3 flex items-center gap-1.5">
                                    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"></path><circle cx="12" cy="7" r="4"></circle></svg>
                                    Patient Information
                                </h5>

                                <div className="flex flex-col gap-1 mb-4">
                                    <h3 className="text-lg font-bold text-slate-800">{invoice.patient_name || 'Unknown Patient'}</h3>
                                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 mt-0.5 text-sm">
                                        <span className="text-slate-500 font-mono text-xs bg-slate-100 px-2 py-0.5 rounded border border-slate-200">ID: {invoice.patient_id}</span>
                                        {invoice.patient_age && <span className="text-slate-600 font-medium">{invoice.patient_age} yrs</span>}
                                        {invoice.patient_gender && <span className="text-slate-600 font-medium capitalize">{invoice.patient_gender}</span>}
                                        {invoice.patient_phone && (
                                            <span className="flex items-center gap-1.5 text-emerald-600 font-medium">
                                                <Phone size={12} fill="currentColor" className="text-emerald-500/80" />
                                                {cleanPhone(invoice.patient_phone)}
                                            </span>
                                        )}
                                    </div>
                                </div>

                                {invoice.diagnosis && (
                                    <div className="bg-slate-50 rounded-lg p-3 border border-slate-100 mt-2">
                                        <div className="flex items-start gap-2">
                                            <div className="bg-indigo-100 text-indigo-700 font-bold text-[10px] px-2 py-0.5 rounded uppercase tracking-wider mt-0.5">DX</div>
                                            <p className="text-sm text-slate-700 font-medium flex-1">{invoice.diagnosis}</p>
                                        </div>
                                    </div>
                                )}
                            </div>

                            {/* Medications */}
                            <div className="bg-white rounded-xl shadow-sm border border-slate-200/60 p-4">
                                <h5 className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-3 flex items-center gap-1.5">
                                    <FileText size={12} />
                                    Prescription
                                </h5>
                                <div className="space-y-2.5">
                                    {medicationLines.length > 0 ? medicationLines.map((med, i) => (
                                        <div key={i} className="flex items-start gap-3 p-2 rounded-lg hover:bg-slate-50 transition-colors">
                                            <div className="flex-shrink-0 w-6 h-6 rounded-full bg-blue-50 border border-blue-100 flex items-center justify-center text-blue-600 font-bold text-xs">
                                                {i + 1}
                                            </div>
                                            <span className="text-slate-700 font-medium text-sm pt-0.5 flex-1">{med}</span>
                                        </div>
                                    )) : (
                                        <div className="text-center py-6 bg-slate-50 rounded-lg border border-slate-100 border-dashed">
                                            <p className="text-sm text-slate-400 font-medium">No medications listed</p>
                                        </div>
                                    )}
                                </div>
                            </div>

                            {/* Instructions */}
                            {invoice.instructions && (
                                <div className="bg-amber-50/50 rounded-xl shadow-sm border border-amber-100/50 p-4 relative overflow-hidden">
                                    <div className="absolute top-0 right-0 w-2 h-full bg-amber-400/80"></div>
                                    <h5 className="text-[10px] font-bold text-amber-700/70 uppercase tracking-widest mb-2 flex items-center gap-1.5">
                                        <MessageCircle size={12} />
                                        Doctor's Instructions
                                    </h5>
                                    <p className="text-sm text-amber-900/90 whitespace-pre-wrap font-medium leading-relaxed pl-1">{invoice.instructions}</p>
                                </div>
                            )}

                        </div>
                    </div>
                </div>
            </div>

            {/* Action Buttons */}
            <div className="p-4 border-t border-slate-200 bg-white flex flex-col sm:flex-row gap-3 print:hidden z-10 shadow-[0_-4px_6px_-1px_rgba(0,0,0,0.05)]">
                {!confirmed ? (
                    <button
                        onClick={handleConfirm}
                        disabled={confirming}
                        className="w-full flex items-center justify-center gap-2 px-6 py-3.5 bg-gradient-to-r from-emerald-500 to-teal-500 text-white rounded-xl hover:from-emerald-600 hover:to-teal-600 disabled:opacity-50 text-base font-bold shadow-lg shadow-emerald-500/20 transform transition-all hover:-translate-y-0.5"
                    >
                        {confirming ? <Loader2 size={20} className="animate-spin" /> : <Check size={20} />}
                        Confirm Prescription
                    </button>
                ) : (
                    <div className="flex flex-col sm:flex-row gap-3 w-full">
                        <button
                            onClick={handleWhatsApp}
                            className="flex-1 flex items-center justify-center gap-2 px-4 py-3 bg-[#25D366] text-white rounded-xl hover:bg-[#128C7E] text-sm font-bold shadow-md shadow-[#25D366]/20 transition-all hover:-translate-y-0.5"
                        >
                            <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" stroke="none"><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51a12.8 12.8 0 0 0-.57-.01c-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 0 1-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 0 1-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 0 1 2.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0 0 12.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 0 0 5.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 0 0-3.48-8.413Z" /></svg>
                            WhatsApp
                        </button>

                        {webhookUrl && (
                            <button
                                onClick={handleWebhook}
                                disabled={sending}
                                className="flex-1 flex items-center justify-center gap-2 px-4 py-3 bg-indigo-600 text-white rounded-xl hover:bg-indigo-700 disabled:opacity-50 text-sm font-bold shadow-md shadow-indigo-600/20 transition-all hover:-translate-y-0.5"
                            >
                                {sending ? <Loader2 size={18} className="animate-spin" /> : <Send size={18} />}
                                Webhook
                            </button>
                        )}

                        <button
                            onClick={handlePrint}
                            className="flex-1 flex items-center justify-center gap-2 px-4 py-3 bg-slate-800 text-white rounded-xl hover:bg-slate-900 text-sm font-bold shadow-md shadow-slate-800/20 transition-all hover:-translate-y-0.5"
                        >
                            <Printer size={18} />
                            Print Rx
                        </button>
                    </div>
                )}
            </div>
        </div>
    );
};
