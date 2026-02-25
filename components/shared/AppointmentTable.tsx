import React from 'react';
import { Edit2, FileText, Loader2, MessageCircle, Save, X, User as UserIcon } from 'lucide-react';
import { Appointment, User } from '../../types';
import { formatPhoneForWA } from '../../utils/helpers';
import { generateWhatsAppMessage, DEFAULT_WHATSAPP_TEMPLATE } from '../../utils/whatsapp';
import { getSupabaseClient } from '../../services/supabaseAuth';
import { dbService } from '../../services/api';

interface AppointmentTableProps {
    appointments: Appointment[];
    editingApt: Appointment | null;
    editForm: { time: string; name: string; phoneNumber: string; moneyPaid: string; status: string };
    setEditForm: React.Dispatch<React.SetStateAction<any>>;
    handleSaveEdit: () => void;
    handleCancelEdit: () => void;
    handleGeneratePrescription: (apt: Appointment) => void;
    generatingInvoice: string | null;
    setSelectedPatientId: (id: string) => void;
    setSelectedPatientName: (name: string) => void;
    handleEditClick: (apt: Appointment) => void;
    processingAction: boolean;
    getStatusColor: (status: string) => string;
    currentClinic: any;
    user: User;
}

export const AppointmentTable: React.FC<AppointmentTableProps> = ({
    appointments,
    editingApt,
    editForm,
    setEditForm,
    handleSaveEdit,
    handleCancelEdit,
    handleGeneratePrescription,
    generatingInvoice,
    setSelectedPatientId,
    setSelectedPatientName,
    handleEditClick,
    processingAction,
    getStatusColor,
    currentClinic,
    user
}) => {
    return (
        <div className="p-4 overflow-x-auto">
            <table className="w-full text-left border-collapse">
                <thead>
                    <tr className="text-xs font-bold text-slate-500 uppercase tracking-wider border-b border-slate-200">
                        <th className="p-3">Time</th>
                        <th className="p-3">Patient</th>
                        <th className="p-3">Contact</th>
                        <th className="p-3">Fees / Paid</th>
                        <th className="p-3">Status</th>
                        <th className="p-3 text-right">Actions</th>
                    </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                    {appointments.length === 0 ? (
                        <tr>
                            <td colSpan={6} className="p-8 text-center text-slate-400">No appointments found for today.</td>
                        </tr>
                    ) : (
                        appointments.map((apt) => (
                            <tr key={apt.id} className="hover:bg-slate-50 transition-colors">
                                <td className="p-3 font-mono text-sm text-slate-600 font-medium">
                                    {editingApt?.id === apt.id ? (
                                        <input
                                            value={editForm.time}
                                            onChange={e => setEditForm({ ...editForm, time: e.target.value })}
                                            className="w-32 p-1 border rounded"
                                            placeholder="YYYY-MM-DD h:mm a"
                                        />
                                    ) : apt.time}
                                </td>
                                <td className="p-3">
                                    {editingApt?.id === apt.id ? (
                                        <input
                                            value={editForm.name}
                                            onChange={e => setEditForm({ ...editForm, name: e.target.value })}
                                            className="w-full p-1 border rounded"
                                        />
                                    ) : (
                                        <div className="font-medium text-slate-800">{apt.name}</div>
                                    )}
                                    <div className="text-xs text-slate-400">ID: {apt.patientId}</div>
                                </td>
                                <td className="p-3 text-sm text-slate-600">
                                    {editingApt?.id === apt.id ? (
                                        <input
                                            value={editForm.phoneNumber}
                                            onChange={e => setEditForm({ ...editForm, phoneNumber: e.target.value })}
                                            className="w-full p-1 border rounded"
                                        />
                                    ) : (
                                        <div className="flex items-center justify-between group/contact">
                                            <span>{apt.phoneNumber}</span>
                                            {apt.phoneNumber && (
                                                <button
                                                    onClick={async (e) => {
                                                        e.stopPropagation();
                                                        const cleanPhone = formatPhoneForWA(apt.phoneNumber || '');
                                                        const currentDoctorId = currentClinic?.doctorId || user.id;
                                                        let finalMsg = '';

                                                        try {
                                                            const result = await dbService.createPrescriptionInvoice(
                                                                currentDoctorId,
                                                                apt.patientId,
                                                                currentClinic?.id || null
                                                            );

                                                            if (result.success && result.data) {
                                                                const invoiceData = result.data;
                                                                finalMsg = generateWhatsAppMessage(currentClinic?.whatsapp_template || DEFAULT_WHATSAPP_TEMPLATE, {
                                                                    doctorName: invoiceData.doctor_name,
                                                                    clinicName: invoiceData.clinic_name || currentClinic?.name,
                                                                    date: new Date().toLocaleDateString('en-GB', { timeZone: 'Africa/Cairo' }),
                                                                    patientName: invoiceData.patient_name || apt.name,
                                                                    clinicPhone: currentClinic?.phone,
                                                                    clinicAddress: currentClinic?.address,
                                                                    medications: invoiceData.medications,
                                                                    instructions: invoiceData.instructions,
                                                                    diagnosis: invoiceData.diagnosis
                                                                });
                                                            }
                                                        } catch (e) {
                                                            console.warn("Could not generate WhatsApp data via Service", e);
                                                        }

                                                        if (!finalMsg) {
                                                            finalMsg = generateWhatsAppMessage(currentClinic?.whatsapp_template || DEFAULT_WHATSAPP_TEMPLATE, {
                                                                doctorName: 'Doctor',
                                                                clinicName: currentClinic?.name,
                                                                date: new Date().toLocaleDateString('en-GB', { timeZone: 'Africa/Cairo' }),
                                                                patientName: apt.name,
                                                                clinicPhone: currentClinic?.phone,
                                                                clinicAddress: currentClinic?.address
                                                            });
                                                        }
                                                        window.open(`https://wa.me/${cleanPhone}?text=${encodeURIComponent(finalMsg)}`, '_blank');
                                                    }}
                                                    className="p-1 text-green-600 hover:bg-green-50 rounded transition-colors"
                                                    title="Send WhatsApp Message"
                                                >
                                                    <MessageCircle size={14} />
                                                </button>
                                            )}
                                        </div>
                                    )}
                                </td>
                                <td className="p-3">
                                    {editingApt?.id === apt.id ? (
                                        <div className="flex items-center gap-1">
                                            <input
                                                type="text"
                                                value={editForm.moneyPaid}
                                                onChange={e => setEditForm({ ...editForm, moneyPaid: e.target.value })}
                                                className="w-20 p-1 border rounded text-right font-mono"
                                                placeholder="0"
                                            />
                                        </div>
                                    ) : (
                                        <span className="font-mono text-slate-700 bg-slate-100 px-2 py-0.5 rounded text-xs">
                                            {apt.moneyPaid || '-'}
                                        </span>
                                    )}
                                </td>
                                <td className="p-3">
                                    {editingApt?.id === apt.id ? (
                                        <select
                                            value={editForm.status}
                                            onChange={e => setEditForm({ ...editForm, status: e.target.value })}
                                            className="w-full p-1 border rounded text-sm bg-white outline-none focus:ring-1 focus:ring-purple-500"
                                        >
                                            <option value="pending">Pending</option>
                                            <option value="completed">Completed</option>
                                            <option value="cancelled">Cancelled</option>
                                        </select>
                                    ) : (
                                        <span className={`px-2 py-1 rounded-full text-xs font-semibold capitalize ${getStatusColor(apt.status)}`}>
                                            {apt.status}
                                        </span>
                                    )}
                                </td>
                                <td className="p-3 text-right">
                                    {editingApt?.id === apt.id ? (
                                        <div className="flex justify-end gap-2">
                                            <button type="button" onClick={handleSaveEdit} disabled={processingAction} className="p-1 text-green-600 hover:bg-green-50 rounded">
                                                <Save size={16} />
                                            </button>
                                            <button type="button" onClick={handleCancelEdit} disabled={processingAction} className="p-1 text-red-500 hover:bg-red-50 rounded">
                                                <X size={16} />
                                            </button>
                                        </div>
                                    ) : (
                                        <div className="flex justify-end gap-1">
                                            {apt.status === 'completed' && (
                                                <button
                                                    type="button"
                                                    onClick={() => handleGeneratePrescription(apt)}
                                                    disabled={generatingInvoice === apt.id}
                                                    className="p-2 text-slate-400 hover:text-blue-600 hover:bg-blue-50 rounded-lg"
                                                    title="Generate Prescription"
                                                >
                                                    {generatingInvoice === apt.id ? <Loader2 size={16} className="animate-spin" /> : <FileText size={16} />}
                                                </button>
                                            )}
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    setSelectedPatientId(apt.patientId.toString());
                                                    setSelectedPatientName(apt.name);
                                                }}
                                                className="p-2 text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg"
                                                title="View Profile"
                                            >
                                                <UserIcon size={16} />
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => handleEditClick(apt)}
                                                className="p-2 text-slate-400 hover:text-purple-600 hover:bg-purple-50 rounded-lg"
                                                title="Edit Details"
                                            >
                                                <Edit2 size={16} />
                                            </button>
                                        </div>
                                    )}
                                </td>
                            </tr>
                        ))
                    )}
                </tbody>
            </table>
        </div>
    );
};
