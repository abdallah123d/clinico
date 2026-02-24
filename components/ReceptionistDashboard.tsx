
import React, { useState } from 'react';
import { User, Appointment, PrescriptionInvoice } from '../types';
import { dbService } from '../services/api';
import { getSupabaseClient } from '../services/supabaseAuth';
import { getSupabaseConfig } from '../services/api';
import { Calendar, User as UserIcon, Phone, Edit2, RefreshCw, Save, X, Plus, Clock, Banknote, MessageCircle, FileText, Loader2, ChevronDown, ChevronUp } from 'lucide-react';
import { PatientSearch } from './PatientSearch';
import { PatientProfilePanel } from './PatientProfilePanel';
import { PrescriptionPreview } from './PrescriptionPreview';
import { generateTempId, formatPhoneForWA } from '../utils/helpers';
import { generateWhatsAppMessage, DEFAULT_WHATSAPP_TEMPLATE } from '../utils/whatsapp';
import toast from 'react-hot-toast';

interface ReceptionistDashboardProps {
  user: User;
  appointments: Appointment[];
  isLoading: boolean;
  onRefreshAppointments: () => void;
  clinicId?: string;
  selectedDate: Date;
  onDateChange: (date: Date) => void;
}

export const ReceptionistDashboard: React.FC<ReceptionistDashboardProps> = ({
  user,
  appointments,
  isLoading,
  onRefreshAppointments,
  clinicId,
  selectedDate,
  onDateChange
}) => {
  const [editingApt, setEditingApt] = useState<Appointment | null>(null);
  const [processingAction, setProcessingAction] = useState(false);
  const [selectedPatientId, setSelectedPatientId] = useState<string | null>(null);
  const [selectedPatientName, setSelectedPatientName] = useState<string>('');

  // Add Modal State
  const [showAddModal, setShowAddModal] = useState(false);
  const [newApt, setNewApt] = useState({
    name: '',
    phone: '',
    date: '',
    patientId: generateTempId(),
    moneyPaid: ''
  });
  const [phoneLookupMatch, setPhoneLookupMatch] = useState<string | null>(null); // shows "Returning patient" hint

  // Auto-lookup patient by phone when typing in Add modal
  React.useEffect(() => {
    const phone = newApt.phone.trim();
    if (phone.length < 8 || !showAddModal) {
      setPhoneLookupMatch(null);
      return;
    }
    const timeout = setTimeout(async () => {
      try {
        const supabase = getSupabaseClient();
        if (!supabase) return;
        const doctorId = user.clinics?.find(c => c.id === clinicId)?.doctorId;
        if (!doctorId) return;
        const { data } = await supabase
          .from('appointments')
          .select('patient_id, pateint_name')
          .eq('phone_number', phone)
          .eq('doctor_id', doctorId)
          .limit(1)
          .single();
        if (data) {
          setNewApt(prev => ({ ...prev, patientId: String(data.patient_id), name: prev.name || data.pateint_name || '' }));
          setPhoneLookupMatch(`Returning patient (ID: ${data.patient_id})`);
        } else {
          setPhoneLookupMatch(null);
        }
      } catch {
        setPhoneLookupMatch(null);
      }
    }, 400);
    return () => clearTimeout(timeout);
  }, [newApt.phone, showAddModal, clinicId]);

  // Edit Form State
  const [editForm, setEditForm] = useState({
    name: '',
    time: '',
    phoneNumber: '',
    status: 'pending',
    moneyPaid: ''
  });

  // Prescription Invoice State
  const [activeInvoice, setActiveInvoice] = useState<PrescriptionInvoice | null>(null);
  const [generatingInvoice, setGeneratingInvoice] = useState<number | null>(null);

  // WhatsApp Template State
  const [showTemplateEditor, setShowTemplateEditor] = useState(false);
  const currentClinic = user.clinics?.find(c => c.id === clinicId);
  const [templateText, setTemplateText] = useState(currentClinic?.whatsapp_template || DEFAULT_WHATSAPP_TEMPLATE);
  const [savingTemplate, setSavingTemplate] = useState(false);

  // Update local template state when clinic changes
  React.useEffect(() => {
    setTemplateText(currentClinic?.whatsapp_template || DEFAULT_WHATSAPP_TEMPLATE);
  }, [clinicId, currentClinic?.whatsapp_template]);

  const handleSaveTemplate = async () => {
    if (!clinicId) return;
    setSavingTemplate(true);
    try {
      console.log('Calling updateWhatsAppTemplate for clinic:', clinicId);
      if (typeof dbService.updateWhatsAppTemplate !== 'function') {
        throw new Error('updateWhatsAppTemplate function is not available on dbService');
      }
      const result = await dbService.updateWhatsAppTemplate(clinicId, templateText);
      console.log('Update result:', result);

      if (result && result.success === false) {
        throw new Error(result.message || 'Unknown error from Supabase');
      }

      toast.success('WhatsApp template updated successfully! Note: You may need to refresh to see it applied everywhere.');
    } catch (e: any) {
      console.error('Save template error:', e);
      toast.error(`Failed to update template: ${e.message}`);
    } finally {
      setSavingTemplate(false);
    }
  };

  const handleEditClick = (apt: Appointment) => {
    setEditingApt(apt);
    setEditForm({
      name: apt.name,
      // Prioritize fullDateTime if available to allow full date editing
      time: apt.fullDateTime || apt.time,
      phoneNumber: apt.phoneNumber,
      status: apt.status,
      moneyPaid: apt.moneyPaid || ''
    });
  };

  const handleCancelEdit = () => {
    setEditingApt(null);
  };

  const handleSaveEdit = async () => {
    if (!editingApt) return;
    setProcessingAction(true);
    try {
      // Find the doctor ID from the active clinic (or fall back to current doctorId if we can't find it easily)
      // Note: SQL update doesn't change doctor_id, but good to be accurate
      const currentClinic = user.clinics?.find(c => c.id === clinicId);
      const targetDoctorId = currentClinic?.doctorId || user.id;

      let safeTime = editForm.time;
      // Convert DD/MM/YYYY to YYYY-MM-DD so PostgreSQL accepts it regardless of DateStyle setting
      const match = safeTime.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})(.*)/);
      if (match) {
        safeTime = `${match[3]}-${match[2].padStart(2, '0')}-${match[1].padStart(2, '0')}${match[4]}`;
      }

      await dbService.sendReceptionistAction({
        action: 'edit',
        appointmentId: editingApt.id,
        patientId: editingApt.patientId.toString(),
        patientName: editForm.name,
        doctorId: targetDoctorId,
        clinicId: clinicId,
        changes: {
          name: editForm.name,
          time: safeTime,
          phoneNumber: editForm.phoneNumber,
          status: editForm.status,
          moneyPaid: editForm.moneyPaid
        }
      });
      toast.success("Appointment updated successfully!");
      setEditingApt(null);
      onRefreshAppointments();
    } catch (e) {
      toast.error("Failed to update appointment.");
    } finally {
      setProcessingAction(false);
    }
  };

  const handleAddSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newApt.name || !newApt.date || !newApt.phone) {
      toast.error("Please fill in all required fields.");
      return;
    }

    setProcessingAction(true);
    try {
      // Find the doctor ID from the active clinic
      const currentClinic = user.clinics?.find(c => c.id === clinicId);
      const targetDoctorId = currentClinic?.doctorId;

      if (!targetDoctorId) {
        toast.error("Error: Could not identify the doctor for this clinic.");
        setProcessingAction(false);
        return;
      }

      // Format the datetime-local string (YYYY-MM-DDTHH:mm) to something friendlier
      const formattedTime = newApt.date.replace('T', ' ');

      await dbService.sendReceptionistAction({
        action: 'add',
        patientId: newApt.patientId,
        patientName: newApt.name,
        doctorId: targetDoctorId,
        clinicId: clinicId,
        changes: {
          name: newApt.name,
          phoneNumber: newApt.phone,
          time: formattedTime,
          status: 'pending',
          moneyPaid: newApt.moneyPaid || '0'
        }
      });

      toast.success("Appointment added successfully!");
      setShowAddModal(false);
      // Reset form
      setNewApt({
        name: '',
        phone: '',
        date: '',
        patientId: generateTempId(),
        moneyPaid: ''
      });
      onRefreshAppointments();
    } catch (error) {
      console.error(error);
      toast.error("Failed to add appointment.");
    } finally {
      setProcessingAction(false);
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'completed': return 'bg-green-100 text-green-700';
      case 'cancelled': return 'bg-red-100 text-red-700';
      default: return 'bg-amber-100 text-amber-700';
    }
  };

  const handleGeneratePrescription = async (apt: Appointment) => {
    setGeneratingInvoice(apt.id);
    try {
      const supabase = getSupabaseClient();
      if (!supabase) return;

      const currentClinic = user.clinics?.find(c => c.id === clinicId);
      const doctorId = currentClinic?.doctorId || user.id;

      const { data, error } = await supabase.rpc('create_prescription_invoice', {
        p_doctor_id: doctorId,
        p_clinic_id: clinicId || null,
        p_patient_id: typeof apt.patientId === 'string' ? parseInt(apt.patientId) : apt.patientId
      });

      if (error) {
        toast.error(`Failed to create invoice: ${error.message}`);
        return;
      }

      let result;
      if (typeof data === 'string') {
        try {
          // If it's a UUID, JSON.parse will fail. Just use it directly.
          if (data.includes('-') && data.length === 36) {
            result = { success: true, invoice_id: data };
          } else {
            result = JSON.parse(data);
          }
        } catch (parseError) {
          // If parsing fails but we have a string, assume it's the ID.
          result = { success: true, invoice_id: data };
        }
      } else {
        result = data;
      }

      if (result) {
        // Map RPC response fields to PrescriptionInvoice interface
        const invoiceData = {
          id: result.invoice_id || result.id,
          patient_id: typeof apt.patientId === 'string' ? parseInt(apt.patientId) : apt.patientId,
          doctor_id: doctorId,
          clinic_id: clinicId,
          patient_name: result.patient_name || apt.name || '',
          patient_phone: result.patient_phone || apt.phoneNumber || '',
          doctor_name: result.doctor_name || '',
          clinic_name: result.clinic_name || '',
          medications: result.medications || '',
          instructions: result.instructions || '',
          diagnosis: result.diagnosis || '',
          status: 'preview',
          invoice_date: new Date().toISOString(),
          ...result
        };
        invoiceData.id = result.invoice_id || result.id; // ensure id is set
        setActiveInvoice(invoiceData as unknown as PrescriptionInvoice);
      }
    } catch (e: any) {
      toast.error(`Error: ${e.message}`);
    } finally {
      setGeneratingInvoice(null);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 grid grid-cols-1 lg:grid-cols-3 gap-8">

      {/* Left Column: Schedule Management */}
      <div className="lg:col-span-2 space-y-6">
        <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
          <div className="p-4 sm:p-6 border-b border-slate-100 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-slate-50">
            <h2 className="text-lg font-bold text-slate-800 flex items-center gap-2">
              <Calendar className="text-purple-600" />
              Manage Daily Schedule
            </h2>
            <div className="flex flex-wrap gap-2 items-center w-full sm:w-auto">
              <input
                type="date"
                value={selectedDate.toLocaleDateString('en-CA', { timeZone: 'Africa/Cairo' })}
                onChange={(e) => onDateChange(new Date(e.target.value))}
                className="w-full sm:w-auto px-3 py-1.5 border border-slate-200 rounded-lg text-sm text-slate-600 focus:ring-2 focus:ring-purple-500 outline-none"
              />
              <button
                onClick={() => setShowAddModal(true)}
                className="flex-1 sm:flex-none px-3 py-1.5 bg-purple-600 text-white text-sm rounded-lg hover:bg-purple-700 flex items-center justify-center gap-1 shadow-sm transition-colors"
              >
                <Plus size={16} />
                Add
              </button>
              <button
                onClick={onRefreshAppointments}
                disabled={isLoading}
                className="flex-1 sm:flex-none px-3 py-1.5 text-sm flex items-center justify-center gap-1 text-slate-500 hover:text-purple-600 border border-slate-200 rounded-lg hover:bg-white transition-colors"
              >
                <RefreshCw size={14} className={isLoading ? 'animate-spin' : ''} />
                Refresh
              </button>
            </div>
          </div>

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
                                  const cleanPhone = formatPhoneForWA(apt.phoneNumber);

                                  const currentDoctorId = currentClinic?.doctorId || user.id;
                                  let finalMsg = '';

                                  try {
                                    const supabase = getSupabaseClient();
                                    if (supabase) {
                                      const { data, error } = await supabase.rpc('create_prescription_invoice', {
                                        p_patient_id: typeof apt.patientId === 'string' ? parseInt(apt.patientId) : apt.patientId,
                                        p_doctor_id: currentDoctorId,
                                        p_clinic_id: currentClinic?.id || null
                                      });

                                      if (error) throw error;

                                      if (data) {
                                        const invoiceData = typeof data === 'string' && data.startsWith('{') ? JSON.parse(data) : data;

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
                                    }
                                  } catch (e) {
                                    console.warn("Could not generate WhatsApp data via RPC", e);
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
        </div>
      </div>

      {/* Right Column: Patient Lookup (ReadOnly) & Settings */}
      <div className="space-y-6">
        <div className="bg-purple-50 p-4 rounded-xl border border-purple-100">
          <h3 className="font-bold text-purple-800 mb-2">Receptionist Actions</h3>
          <p className="text-sm text-purple-600 mb-2">
            Use the table on the left to manage today's schedule and track payments.
          </p>
        </div>

        {/* WhatsApp Template Customization */}
        {clinicId && (
          <div className="bg-white border border-slate-200 p-4 rounded-xl shadow-sm">
            <button
              onClick={() => setShowTemplateEditor(!showTemplateEditor)}
              className="flex items-center justify-between w-full font-bold text-slate-800 hover:text-purple-600 transition-colors"
            >
              <div className="flex items-center gap-2">
                <MessageCircle size={18} className="text-green-500" />
                WhatsApp Message Template
              </div>
              {showTemplateEditor ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
            </button>

            {showTemplateEditor && (
              <div className="mt-4 space-y-3 animate-in fade-in slide-in-from-top-2 duration-200">
                <p className="text-xs text-slate-500">
                  Customize the message sent to patients. You can use these exact variables (they are case sensitive):
                  <br />
                  <span className="font-mono bg-slate-100 px-1 py-0.5 rounded mr-1">&#123;DoctorName&#125;</span>
                  <span className="font-mono bg-slate-100 px-1 py-0.5 rounded mr-1">&#123;ClinicName&#125;</span>
                  <span className="font-mono bg-slate-100 px-1 py-0.5 rounded mr-1">&#123;Date&#125;</span>
                  <span className="font-mono bg-slate-100 px-1 py-0.5 rounded mr-1">&#123;PatientName&#125;</span>
                  <span className="font-mono bg-slate-100 px-1 py-0.5 rounded mr-1">&#123;Medications&#125;</span>
                  <span className="font-mono bg-slate-100 px-1 py-0.5 rounded mr-1">&#123;Instructions&#125;</span>
                  <span className="font-mono bg-slate-100 px-1 py-0.5 rounded mr-1">&#123;Diagnosis&#125;</span>
                  <span className="font-mono bg-slate-100 px-1 py-0.5 rounded mr-1">&#123;ClinicPhone&#125;</span>
                  <span className="font-mono bg-slate-100 px-1 py-0.5 rounded mr-1">&#123;ClinicAddress&#125;</span>
                  <span className="font-mono bg-slate-100 px-1 py-0.5 rounded mr-1">&#123;NextVisit&#125;</span>
                </p>
                <textarea
                  value={templateText}
                  onChange={(e) => setTemplateText(e.target.value)}
                  className="w-full p-3 border border-slate-300 rounded-lg text-sm text-slate-700 font-mono h-48 focus:ring-2 focus:ring-purple-500 outline-none"
                  placeholder="Type your custom template here..."
                />
                <button
                  onClick={handleSaveTemplate}
                  disabled={savingTemplate}
                  className="w-full flex items-center justify-center gap-2 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 text-sm font-medium transition-colors disabled:opacity-50"
                >
                  {savingTemplate ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />}
                  Save Template
                </button>
              </div>
            )}
          </div>
        )}

        {/* Reusing Patient Search but disabling selection logic since receptionist doesn't fill forms */}
        <PatientSearch
          user={user}
          onSelectRecord={(record) => {
            setSelectedPatientId(record.patientId.toString());
            setSelectedPatientName(record.patientName || '');
          }}
        />
        <div className="text-xs text-slate-400 italic text-center">
          * Click a record to view/edit patient profile
        </div>

        {/* Patient Profile Panel (Edit mode for receptionist) */}
        {selectedPatientId && (
          <PatientProfilePanel
            patientId={selectedPatientId}
            patientName={selectedPatientName}
            clinicId={clinicId}
            mode="edit"
            doctorId={user.clinics?.find(c => c.id === clinicId)?.doctorId}
          />
        )}
      </div>

      {/* Add Appointment Modal */}
      {showAddModal && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-2xl w-full max-w-md overflow-hidden animate-in fade-in zoom-in duration-200">
            <div className="p-4 border-b border-slate-100 bg-slate-50 flex justify-between items-center">
              <h3 className="font-bold text-slate-800 flex items-center gap-2">
                <Plus className="text-purple-600" size={20} />
                Add New Appointment
              </h3>
              <button onClick={() => setShowAddModal(false)} className="text-slate-400 hover:text-slate-600">
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleAddSubmit} className="p-6 space-y-4">
              <div>
                <label className="block text-sm font-semibold text-slate-700 mb-1">Patient Name <span className="text-red-500">*</span></label>
                <input
                  type="text"
                  required
                  className="w-full p-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-purple-500 outline-none"
                  placeholder="Full Name"
                  value={newApt.name}
                  onChange={e => setNewApt({ ...newApt, name: e.target.value })}
                />
              </div>

              <div>
                <label className="block text-sm font-semibold text-slate-700 mb-1">Phone Number <span className="text-red-500">*</span></label>
                <input
                  type="tel"
                  required
                  className={`w-full p-2 border rounded-lg focus:ring-2 focus:ring-purple-500 outline-none font-mono ${phoneLookupMatch ? 'border-green-400 bg-green-50' : 'border-slate-300'}`}
                  placeholder="01xxxxxxxxx"
                  value={newApt.phone}
                  onChange={e => setNewApt({ ...newApt, phone: e.target.value })}
                />
                {phoneLookupMatch && (
                  <p className="text-xs text-green-600 mt-1 font-medium">✓ {phoneLookupMatch}</p>
                )}
              </div>

              <div>
                <label className="block text-sm font-semibold text-slate-700 mb-1">Date & Time <span className="text-red-500">*</span></label>
                <input
                  type="datetime-local"
                  required
                  className="w-full p-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-purple-500 outline-none text-slate-600"
                  value={newApt.date}
                  onChange={e => setNewApt({ ...newApt, date: e.target.value })}
                />
              </div>

              <div>
                <label className="block text-sm font-semibold text-slate-700 mb-1">Amount Paid</label>
                <div className="relative">
                  <Banknote size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    className="w-full p-2 pl-9 border border-slate-300 rounded-lg focus:ring-2 focus:ring-purple-500 outline-none"
                    placeholder="e.g. 200"
                    value={newApt.moneyPaid}
                    onChange={e => setNewApt({ ...newApt, moneyPaid: e.target.value })}
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-semibold text-slate-700 mb-1">Patient ID (Auto-Generated)</label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    readOnly
                    className="w-full p-2 border border-slate-200 bg-slate-50 rounded-lg text-slate-500 font-mono"
                    value={newApt.patientId}
                  />
                  <button
                    type="button"
                    onClick={() => setNewApt({ ...newApt, patientId: generateTempId() })}
                    className="p-2 text-slate-400 hover:text-purple-600 bg-slate-50 border border-slate-200 rounded-lg"
                    title="Generate New ID"
                  >
                    <RefreshCw size={16} />
                  </button>
                </div>
              </div>

              <div className="pt-4 flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="px-4 py-2 text-slate-600 hover:bg-slate-100 rounded-lg transition-colors font-medium text-sm"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={processingAction}
                  className="px-6 py-2 bg-purple-600 text-white rounded-lg hover:bg-purple-700 transition-colors font-medium text-sm flex items-center gap-2"
                >
                  {processingAction ? <RefreshCw size={16} className="animate-spin" /> : <Plus size={16} />}
                  Create Appointment
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Prescription Preview Modal */}
      {activeInvoice && (
        <PrescriptionPreview
          invoice={activeInvoice}
          onConfirm={(inv) => setActiveInvoice(inv)}
          onClose={() => setActiveInvoice(null)}
          webhookUrl={getSupabaseConfig().receptionUrl || undefined}
          whatsappTemplate={user.clinics?.find(c => c.id === clinicId)?.whatsapp_template}
        />
      )}
    </div>
  );
};
