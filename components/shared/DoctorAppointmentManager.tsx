import React, { useState, useEffect, useCallback } from 'react';
import { X, Plus, RefreshCw, Calendar, Clock, CheckCircle } from 'lucide-react';
import { Appointment, User } from '../../types';
import { dbService } from '../../services/api';
import { getSupabaseClient } from '../../services/supabaseAuth';
import { generateTempId } from '../../utils/helpers';
import { AppointmentModal } from './AppointmentModal';
import { AppointmentTable } from './AppointmentTable';
import toast from 'react-hot-toast';

interface DoctorAppointmentManagerProps {
    isOpen: boolean;
    onClose: () => void;
    user: User;
    clinicId?: string;
    onAppointmentsChanged: () => void; // refresh parent sidebar
}

export const DoctorAppointmentManager: React.FC<DoctorAppointmentManagerProps> = ({
    isOpen,
    onClose,
    user,
    clinicId,
    onAppointmentsChanged
}) => {
    // Local state — independent from main sidebar
    const [appointments, setAppointments] = useState<Appointment[]>([]);
    const [loading, setLoading] = useState(false);
    const [selectedDate, setSelectedDate] = useState(
        new Date().toLocaleDateString('en-CA', { timeZone: 'Africa/Cairo' })
    );

    // Add modal state
    const [showAddModal, setShowAddModal] = useState(false);
    const [newApt, setNewApt] = useState({
        name: '', phone: '', date: '', patientId: generateTempId(), moneyPaid: ''
    });
    const [phoneLookupMatch, setPhoneLookupMatch] = useState<string | null>(null);
    const [phoneLookupLoading, setPhoneLookupLoading] = useState(false);
    const [processingAction, setProcessingAction] = useState(false);

    // Edit state
    const [editingApt, setEditingApt] = useState<Appointment | null>(null);
    const [editForm, setEditForm] = useState({
        name: '', time: '', phoneNumber: '', status: 'pending', moneyPaid: ''
    });

    // Lazy fetch — only when panel is open
    const fetchAppointments = useCallback(async () => {
        if (!clinicId || !user) return;
        setLoading(true);
        try {
            const data = await dbService.getDailyAppointments(
                user.id, user.email, user.role, clinicId, selectedDate
            );
            setAppointments(data);
        } catch (err) {
            console.error('[DoctorManager] Fetch error:', err);
            toast.error('Failed to load appointments');
        } finally {
            setLoading(false);
        }
    }, [clinicId, user, selectedDate]);

    // Only fetch when panel is open
    useEffect(() => {
        if (isOpen) {
            fetchAppointments();
        }
    }, [isOpen, fetchAppointments]);

    // Manual phone lookup
    const handlePhoneLookup = async () => {
        const phone = newApt.phone.trim();
        if (phone.length < 8) {
            toast.error('Please enter at least 8 digits to look up.');
            return;
        }
        setPhoneLookupLoading(true);
        try {
            const supabase = getSupabaseClient();
            if (!supabase) return;
            const { data } = await supabase
                .from('appointments')
                .select('patient_id, patient_name')
                .eq('phone_number', phone)
                .eq('doctor_id', user.id)
                .limit(1)
                .single();
            if (data) {
                setNewApt(prev => ({ ...prev, patientId: String(data.patient_id), name: prev.name || data.patient_name || '' }));
                setPhoneLookupMatch(`Returning patient (ID: ${data.patient_id})`);
            } else {
                setPhoneLookupMatch(null);
                toast('New patient — no previous record found.', { icon: 'ℹ️' });
            }
        } catch {
            setPhoneLookupMatch(null);
        } finally {
            setPhoneLookupLoading(false);
        }
    };

    // Add appointment
    const handleAddSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!newApt.name || !newApt.date || !newApt.phone) {
            toast.error('Please fill in all required fields.');
            return;
        }
        setProcessingAction(true);
        try {
            const formattedTime = newApt.date.replace('T', ' ');
            await dbService.sendReceptionistAction({
                action: 'add',
                patientId: newApt.patientId,
                patientName: newApt.name,
                doctorId: user.id,
                clinicId: clinicId,
                changes: {
                    name: newApt.name,
                    phoneNumber: newApt.phone,
                    time: formattedTime,
                    status: 'pending',
                    moneyPaid: newApt.moneyPaid || '0'
                }
            });
            toast.success('Appointment added!');
            setShowAddModal(false);
            setNewApt({ name: '', phone: '', date: '', patientId: generateTempId(), moneyPaid: '' });
            setPhoneLookupMatch(null);
            fetchAppointments();
            onAppointmentsChanged(); // refresh parent sidebar
        } catch (err) {
            console.error(err);
            toast.error('Failed to add appointment.');
        } finally {
            setProcessingAction(false);
        }
    };

    // Edit appointment
    const handleEditClick = (apt: Appointment) => {
        setEditingApt(apt);
        setEditForm({
            name: apt.name,
            time: apt.fullDateTime || apt.time,
            phoneNumber: apt.phoneNumber,
            status: apt.status,
            moneyPaid: apt.moneyPaid || ''
        });
    };

    const handleSaveEdit = async () => {
        if (!editingApt) return;
        setProcessingAction(true);
        try {
            let safeTime = editForm.time;
            const match = safeTime.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})(.*)/);
            if (match) {
                safeTime = `${match[3]}-${match[2].padStart(2, '0')}-${match[1].padStart(2, '0')}${match[4]}`;
            }

            await dbService.sendReceptionistAction({
                action: 'edit',
                appointmentId: editingApt.id,
                patientId: editingApt.patientId.toString(),
                patientName: editForm.name,
                doctorId: user.id,
                clinicId: clinicId,
                changes: {
                    name: editForm.name,
                    time: safeTime,
                    phoneNumber: editForm.phoneNumber,
                    status: editForm.status,
                    moneyPaid: editForm.moneyPaid
                }
            });
            toast.success('Appointment updated!');
            setEditingApt(null);
            fetchAppointments();
            onAppointmentsChanged();
        } catch (err) {
            toast.error('Failed to update appointment.');
        } finally {
            setProcessingAction(false);
        }
    };

    const handleCancelEdit = () => setEditingApt(null);

    // Stats
    const pendingCount = appointments.filter(a => a.status === 'pending').length;
    const completedCount = appointments.filter(a => a.status === 'completed').length;

    const getStatusColor = (status: string) => {
        switch (status) {
            case 'completed': return 'bg-green-100 text-green-700';
            case 'cancelled': return 'bg-red-100 text-red-700';
            default: return 'bg-amber-100 text-amber-700';
        }
    };

    // Stub — doctor doesn't need this in micro panel
    const handleGeneratePrescription = () => { };

    if (!isOpen) return null;

    const currentClinic = user.clinics?.find(c => c.id === clinicId);

    return (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl shadow-2xl w-full max-w-5xl max-h-[90vh] overflow-hidden flex flex-col animate-in fade-in zoom-in duration-200">
                {/* Header */}
                <div className="p-5 border-b border-violet-100 bg-gradient-to-r from-violet-50 to-purple-50 flex justify-between items-center">
                    <div>
                        <h2 className="text-lg font-bold text-violet-900 flex items-center gap-2">
                            <Calendar size={20} className="text-violet-600" />
                            Appointment Manager
                        </h2>
                        <p className="text-xs text-violet-500 mt-0.5">
                            {currentClinic?.name || 'Selected Clinic'} — {selectedDate}
                        </p>
                    </div>
                    <button
                        onClick={onClose}
                        className="p-2 text-violet-400 hover:text-violet-700 hover:bg-violet-100 rounded-lg transition-colors"
                    >
                        <X size={20} />
                    </button>
                </div>

                {/* Toolbar */}
                <div className="px-5 py-3 border-b border-slate-100 flex flex-wrap items-center gap-3 bg-slate-50/50">
                    <input
                        type="date"
                        value={selectedDate}
                        onChange={e => setSelectedDate(e.target.value)}
                        className="px-3 py-1.5 border border-slate-200 rounded-lg text-sm text-slate-600 focus:ring-2 focus:ring-violet-500 outline-none"
                    />
                    <button
                        onClick={() => setShowAddModal(true)}
                        className="px-3 py-1.5 bg-violet-600 text-white text-sm rounded-lg hover:bg-violet-700 flex items-center gap-1 shadow-sm transition-colors font-medium"
                    >
                        <Plus size={16} />
                        Add Appointment
                    </button>
                    <button
                        onClick={fetchAppointments}
                        disabled={loading}
                        className="px-3 py-1.5 text-sm flex items-center gap-1 text-slate-500 hover:text-violet-600 border border-slate-200 rounded-lg hover:bg-white transition-colors"
                    >
                        <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
                        Refresh
                    </button>

                    {/* Counters */}
                    <div className="ml-auto flex gap-2 text-xs">
                        <span className="bg-amber-50 border border-amber-100 px-2.5 py-1 rounded-full text-amber-800 font-semibold flex items-center gap-1">
                            <Clock size={12} /> Pending: {pendingCount}
                        </span>
                        <span className="bg-green-50 border border-green-100 px-2.5 py-1 rounded-full text-green-800 font-semibold flex items-center gap-1">
                            <CheckCircle size={12} /> Done: {completedCount}
                        </span>
                        <span className="bg-slate-100 border border-slate-200 px-2.5 py-1 rounded-full text-slate-600 font-semibold">
                            Total: {appointments.length}
                        </span>
                    </div>
                </div>

                {/* Table */}
                <div className="flex-1 overflow-y-auto">
                    <AppointmentTable
                        appointments={appointments}
                        editingApt={editingApt}
                        editForm={editForm}
                        setEditForm={setEditForm}
                        handleSaveEdit={handleSaveEdit}
                        handleCancelEdit={handleCancelEdit}
                        handleGeneratePrescription={handleGeneratePrescription}
                        generatingInvoice={null}
                        setSelectedPatientId={() => { }}
                        setSelectedPatientName={() => { }}
                        handleEditClick={handleEditClick}
                        processingAction={processingAction}
                        getStatusColor={getStatusColor}
                        currentClinic={currentClinic}
                        user={user}
                    />
                </div>

                {/* Add Modal */}
                <AppointmentModal
                    isOpen={showAddModal}
                    onClose={() => setShowAddModal(false)}
                    onSubmit={handleAddSubmit}
                    newApt={newApt}
                    setNewApt={setNewApt}
                    processingAction={processingAction}
                    phoneLookupMatch={phoneLookupMatch}
                    phoneLookupLoading={phoneLookupLoading}
                    onPhoneLookup={handlePhoneLookup}
                    onGenerateId={() => setNewApt({ ...newApt, patientId: generateTempId() })}
                />
            </div>
        </div>
    );
};
