import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { FileText, Check, Send, Printer, X, Loader2, Phone, MessageCircle } from 'lucide-react';
import { PrescriptionInvoice } from '../types';
import { getSupabaseClient } from '../services/supabaseAuth';
import { dbService } from '../services/api';
import { generateWhatsAppMessage, DEFAULT_WHATSAPP_TEMPLATE } from '../utils/whatsapp';
import { formatPhoneForWA } from '../utils/helpers';
import toast from 'react-hot-toast';

interface PrescriptionPreviewProps {
    invoice: PrescriptionInvoice;
    onConfirm?: (invoice: PrescriptionInvoice) => void;
    onClose: () => void;
    webhookUrl?: string;
    whatsappTemplate?: string;
}

export const PrescriptionPreview: React.FC<PrescriptionPreviewProps> = ({
    invoice, onConfirm, onClose, webhookUrl, whatsappTemplate
}) => {
    const [confirming, setConfirming] = useState(false);
    const [sending, setSending] = useState(false);
    const [confirmed, setConfirmed] = useState(invoice.status === 'confirmed' || invoice.status === 'sent');

    const [doctorQualification, setDoctorQualification] = useState('');
    const [clinicDetails, setClinicDetails] = useState<{
        address?: string; phone?: string; active_days?: string[];
    }>({});

    // Fetch dynamic data: Doctor Qualification and Clinic Details
    useEffect(() => {
        const fetchPrintData = async () => {
            // Fetch Doctor Qualification
            if (invoice.doctor_id) {
                const docData = await dbService.getDoctorProfileInfo(invoice.doctor_id);
                if (docData.found && docData.qualification) {
                    setDoctorQualification(docData.qualification);
                }
            } else {
                const docData = await dbService.getDoctorDisplayName();
                if (docData.found && docData.qualification) {
                    setDoctorQualification(docData.qualification);
                }
            }

            // Fetch Clinic details if we have a clinic_id
            if (invoice.clinic_id) {
                const cDetails = await dbService.getClinicDetailsForInvoice(invoice.clinic_id);
                if (cDetails.success) {
                    setClinicDetails(cDetails);
                }
            }
        };
        fetchPrintData();
    }, [invoice.clinic_id, invoice.doctor_id]);

    const cleanPhone = (phone: string) => phone ? phone.replace('@c.us', '') : '';

    const handleConfirm = async () => {
        if (confirmed) return;
        setConfirming(true);
        try {
            const supabase = getSupabaseClient();
            if (!supabase || !invoice.id) return;

            const { error } = await supabase.rpc('confirm_prescription_invoice', { p_invoice_id: invoice.id });
            if (error) {
                toast.error(`Failed to confirm: ${error.message}`);
                return;
            }

            setConfirmed(true);
            if (onConfirm) onConfirm({ ...invoice, status: 'confirmed' });
        } catch (e: any) {
            toast.error(`Error: ${e.message}`);
        } finally {
            setConfirming(false);
        }
    };

    const handleWhatsApp = () => {
        if (!invoice.patient_phone) {
            toast.error('No patient phone number available');
            return;
        }

        const cleanedPhone = formatPhoneForWA(invoice.patient_phone);
        const template = whatsappTemplate || DEFAULT_WHATSAPP_TEMPLATE;

        const message = generateWhatsAppMessage(template, {
            doctorName: invoice.doctor_name,
            clinicName: invoice.clinic_name,
            date: new Date(invoice.invoice_date).toLocaleDateString('en-GB', { timeZone: 'Africa/Cairo' }),
            patientName: invoice.patient_name,
            medications: invoice.medications,
            instructions: invoice.instructions,
            diagnosis: invoice.diagnosis
        });

        const waUrl = `https://wa.me/${cleanedPhone}?text=${encodeURIComponent(message)}`;
        window.open(waUrl, '_blank');
    };

    const handleWebhook = async () => {
        if (!webhookUrl) {
            toast.error('No webhook URL configured');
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

            toast.success('Invoice forwarded to webhook successfully!');
        } catch (e: any) {
            toast.error(`Webhook error: ${e.message}`);
        } finally {
            setSending(false);
        }
    };

    const handlePrint = () => {
        window.print();
    };

    const medicationLines = invoice.medications
        ? invoice.medications.split('\n').filter(Boolean)
        : [];

    return (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 p-4 animate-in fade-in duration-200 overflow-y-auto print:hidden">
            <style>
                {`
                    @media print {
                        @page { 
                            size: A4; 
                            margin: 3mm; 
                        }
                        body, html {
                            background: white !important;
                            margin: 0 !important;
                            padding: 0 !important;
                            width: 100% !important;
                            height: 100% !important;
                            -webkit-print-color-adjust: exact;
                        }
                        #root {
                            display: none !important;
                        }
                        .print-only {
                            display: flex !important;
                            width: 100vw !important;
                            background: white !important;
                            color: black !important;
                        }
                        .rx-header {
                            display: flex !important;
                            justify-content: space-between !important;
                            align-items: center !important;
                            padding: 30px 40px !important;
                            border-bottom: 2px solid #0f766e !important;
                            width: 100% !important;
                            box-sizing: border-box !important;
                        }
                        .rx-header h1 {
                            font-size: 24pt !important;
                            font-weight: 800 !important;
                            color: #1e293b !important;
                            margin: 0 !important;
                            letter-spacing: -0.5px !important;
                        }
                        .rx-header p {
                            color: #64748b !important;
                            font-size: 11pt !important;
                            margin-top: 5px !important;
                            font-weight: 500 !important;
                        }
                        .rx-patient-info {
                            display: flex !important;
                            flex-wrap: wrap !important;
                            gap: 20px !important;
                            padding: 15px 40px !important;
                            background: #f8fafc !important;
                            -webkit-print-color-adjust: exact;
                            print-color-adjust: exact;
                            width: 100% !important;
                            box-sizing: border-box !important;
                        }
                        .rx-patient-label {
                            font-weight: bold !important;
                            color: #64748b !important;
                            font-size: 10pt !important;
                            margin-right: 5px !important;
                            text-transform: uppercase !important;
                            letter-spacing: 0.5px !important;
                        }
                        .rx-patient-val {
                            color: #0f172a !important;
                            font-size: 11pt !important;
                            font-weight: 600 !important;
                        }
                        .rx-separator {
                            height: 4px !important;
                            background-color: #0f766e !important;
                            width: 100% !important;
                            -webkit-print-color-adjust: exact;
                            print-color-adjust: exact;
                        }
                        .rx-body {
                            padding: 20px 40px !important;
                            position: relative !important;
                            flex-grow: 1 !important;
                            width: 100% !important;
                            box-sizing: border-box !important;
                        }
                        .rx-watermark {
                            position: absolute !important;
                            font-family: serif !important;
                            font-size: 80pt !important;
                            color: #f1f5f9 !important;
                            z-index: -1 !important;
                            top: 10px !important;
                            left: 30px !important;
                            line-height: 1 !important;
                            -webkit-print-color-adjust: exact;
                            print-color-adjust: exact;
                        }
                        .rx-medications {
                            margin-top: 30px !important;
                            display: flex !important;
                            flex-direction: column !important;
                            gap: 10px !important;
                            width: 100% !important;
                        }
                        .rx-symbol-heading {
                            font-family: serif !important;
                            font-size: 36pt !important;
                            font-weight: bold !important;
                            font-style: italic !important;
                            color: #0f766e !important;
                            margin-bottom: 15px !important;
                            line-height: 1 !important;
                        }
                        .rx-med-item {
                            font-size: 15pt !important;
                            color: #0f172a !important;
                            line-height: 1.6 !important;
                            font-weight: 700 !important;
                            padding-left: 20px !important;
                            margin-bottom: 5px !important;
                        }
                        .rx-instruction-heading {
                            font-size: 16pt !important;
                            font-weight: 700 !important;
                            color: #0f766e !important;
                            margin-top: 40px !important;
                            margin-bottom: 15px !important;
                            border-bottom: 1px solid #e2e8f0 !important;
                            padding-bottom: 8px !important;
                        }
                        .rx-instruction-content {
                            font-size: 14pt !important;
                            line-height: 1.8 !important;
                            font-weight: 600 !important;
                            color: #1e293b !important;
                            padding-left: 20px !important;
                            white-space: pre-wrap !important;
                        }
                        .rx-signature-area {
                            margin-top: 60px !important;
                            padding-right: 40px !important;
                            display: flex !important;
                            justify-content: flex-end !important;
                            width: 100% !important;
                            box-sizing: border-box !important;
                        }
                        .rx-signature-line {
                            width: 250px !important;
                            border-top: 1px dashed #cbd5e1 !important;
                            text-align: center !important;
                            padding-top: 10px !important;
                            font-size: 11pt !important;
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
                            font-size: 10pt !important;
                            color: #475569 !important;
                            width: 100% !important;
                            box-sizing: border-box !important;
                            page-break-inside: avoid !important;
                            page-break-after: avoid !important;
                        }
                    }
                    @media screen {
                        .print-only {
                            display: none !important;
                        }
                    }
                `}
            </style>

            {/* Main Modal Container */}
            <div className="bg-white rounded-xl shadow-2xl w-full max-w-lg m-auto overflow-hidden flex flex-col relative my-auto">
                {/* --- SCREEN ONLY VIEW --- */}
                <div className="flex flex-col max-h-[85vh]">

                    {/* Header: Overview */}
                    <div className="bg-white border-b border-slate-200 p-4 shrink-0 flex items-center justify-between">
                        <div className="flex items-center gap-2">
                            <FileText className="text-teal-600" size={20} />
                            <h3 className="font-bold text-slate-800">Prescription Preview</h3>
                        </div>
                        <button onClick={onClose} className="p-1.5 text-slate-400 hover:bg-slate-100 rounded-lg transition-colors">
                            <X size={20} />
                        </button>
                    </div>

                    {/* Scrollable Content */}
                    <div className="flex-1 overflow-y-auto p-4 space-y-4 bg-slate-50">
                        {/* Status Alert */}
                        <div className={`p-3 rounded-lg border flex flex-col sm:flex-row items-center justify-between gap-3 ${confirmed ? 'bg-green-50 border-green-200 text-green-800' : 'bg-amber-50 border-amber-200 text-amber-800'}`}>
                            <div className="flex items-center gap-2">
                                {confirmed ? <Check size={18} className="text-green-600" /> : <Loader2 size={18} className="animate-spin text-amber-600" />}
                                <span className="font-medium text-sm">
                                    {confirmed ? 'Prescription Confirmed' : 'Please review and confirm'}
                                </span>
                            </div>
                            {!confirmed && (
                                <button
                                    onClick={handleConfirm}
                                    disabled={confirming}
                                    className="px-4 py-2 bg-amber-500 hover:bg-amber-600 text-white rounded-lg text-sm font-semibold whitespace-nowrap transition-colors"
                                >
                                    Confirm Now
                                </button>
                            )}
                        </div>

                        {/* Patient Summary Card */}
                        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
                            <h4 className="text-sm font-bold text-slate-400 uppercase tracking-wider mb-2">Patient Details</h4>
                            <p className="font-bold text-lg text-slate-800">{invoice.patient_name || 'Unknown Patient'}</p>
                            <div className="flex flex-wrap gap-x-4 gap-y-1 mt-1 text-sm text-slate-600">
                                {invoice.patient_age && <span>{invoice.patient_age} yrs</span>}
                                {invoice.patient_gender && <span className="capitalize">{invoice.patient_gender}</span>}
                                {invoice.patient_phone && (
                                    <span className="flex items-center gap-1 font-mono text-teal-600">
                                        <Phone size={12} /> {cleanPhone(invoice.patient_phone)}
                                    </span>
                                )}
                            </div>
                        </div>

                        {/* Prescription Outline Card */}
                        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
                            <h4 className="text-2xl font-serif italic font-bold text-teal-700 mb-4 border-b pb-2">℞ Medications</h4>
                            <div className="space-y-3">
                                {medicationLines.length > 0 ? medicationLines.map((med, i) => (
                                    <div key={i} className="flex gap-3 text-base font-semibold text-slate-800 items-start">
                                        <span className="font-bold text-teal-600">{i + 1}.</span> {med}
                                    </div>
                                )) : (
                                    <p className="text-sm text-slate-500 italic">No medications</p>
                                )}
                            </div>

                            {invoice.instructions && (
                                <div className="mt-6 pt-4 border-t border-slate-100">
                                    <h4 className="text-sm font-bold text-teal-600 uppercase tracking-wider mb-3 flex items-center gap-1"><MessageCircle size={16} /> Instructions</h4>
                                    <p className="text-base text-slate-700 font-medium whitespace-pre-wrap leading-relaxed">{invoice.instructions}</p>
                                </div>
                            )}
                        </div>
                    </div>

                    {/* Action Buttons Container (INSIDE the modal!) */}
                    {confirmed && (
                        <div className="p-4 bg-white border-t border-slate-200 grid grid-cols-2 gap-3 flex-shrink-0">
                            <button
                                onClick={handleWhatsApp}
                                className="flex items-center justify-center gap-2 py-3 bg-[#25D366] text-white rounded-xl hover:bg-[#128C7E] text-sm font-bold shadow-sm transition-colors"
                            >
                                <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" stroke="none"><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51a12.8 12.8 0 0 0-.57-.01c-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 0 1-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 0 1-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 0 1 2.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0 0 12.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 0 0 5.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 0 0-3.48-8.413Z" /></svg>
                                WhatsApp
                            </button>
                            <button
                                onClick={handlePrint}
                                className="flex items-center justify-center gap-2 py-3 bg-slate-800 text-white rounded-xl hover:bg-slate-900 text-sm font-bold shadow-sm transition-colors"
                            >
                                <Printer size={18} />
                                Print Rx
                            </button>
                        </div>
                    )}
                </div>
            </div>

            {/* --- PORTALED PRINT ONLY LAYOUT --- */}
            {createPortal(
                <div className="print-only" style={{ flexDirection: 'column', backgroundColor: 'white', display: 'flex', minHeight: '100vh', height: '100%', width: '100%', boxSizing: 'border-box' }}>
                    {/* Print Header */}
                    <div className="rx-header">
                        <div>
                            <h1>Dr. {invoice.doctor_name || 'Doctor Name'}</h1>
                            <p>{doctorQualification}</p>
                        </div>
                        <div className="rx-logo-circle">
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
                            <span className="rx-patient-val">{new Date(invoice.invoice_date).toLocaleDateString('en-GB')}</span>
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

                    {/* Separator Line */}
                    <div className="rx-separator"></div>

                    {/* Print Body */}
                    <div className="rx-body">
                        <div className="rx-watermark">Rx</div>
                        <div className="rx-medications">
                            {/* Prominent Rx Symbol Heading */}
                            <div className="rx-symbol-heading">℞</div>

                            {medicationLines.length > 0 ? medicationLines.map((med, i) => (
                                <div key={i} className="rx-med-item">{i + 1}. {med}</div>
                            )) : (
                                <div className="rx-med-item">No medications listed</div>
                            )}

                            {invoice.instructions && (
                                <div style={{ marginTop: '20px' }}>
                                    <div className="rx-instruction-heading">Instructions</div>
                                    <div className="rx-instruction-content">{invoice.instructions}</div>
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
                            <div style={{ fontWeight: 'bold', textTransform: 'uppercase' }}>{invoice.clinic_name || 'CLINIC NAME'}</div>
                            <div style={{ display: 'flex', gap: '15px' }}>
                                {clinicDetails.phone && <span>📞 {clinicDetails.phone}</span>}
                                {clinicDetails.active_days && clinicDetails.active_days.length > 0 && (
                                    <span>📅 {clinicDetails.active_days.map(d => d.slice(0, 3)).join(', ')}</span>
                                )}
                            </div>
                        </div>
                    </div>
                </div>,
                document.body
            )}
        </div>
    );
};
