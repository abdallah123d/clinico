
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
import { AppointmentModal } from './shared/AppointmentModal';
import { AppointmentTable } from './shared/AppointmentTable';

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
  const [phoneLookupLoading, setPhoneLookupLoading] = useState(false);

  // Manual phone lookup — triggered by button click, not on every keystroke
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
      const doctorId = user.clinics?.find(c => c.id === clinicId)?.doctorId;
      if (!doctorId) return;
      const { data } = await supabase
        .from('appointments')
        .select('patient_id, patient_name')
        .eq('phone_number', phone)
        .eq('doctor_id', doctorId)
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
      const currentClinic = user.clinics?.find(c => c.id === clinicId);
      const doctorId = currentClinic?.doctorId || user.id;

      let result = await dbService.createPrescriptionInvoice(doctorId, apt.patientId, clinicId);

      if (!result.success) {
        toast.error(`Failed to create invoice: ${result.message}`);
        return;
      }

      if (result && result.success) {
        const payload = result.data || {};
        // Map RPC response fields to PrescriptionInvoice interface
        const invoiceData = {
          id: result.invoice_id || payload.id,
          patient_id: typeof apt.patientId === 'string' ? parseInt(apt.patientId) : apt.patientId,
          doctor_id: doctorId,
          clinic_id: clinicId,
          patient_name: payload.patient_name || apt.name || '',
          patient_phone: payload.patient_phone || apt.phoneNumber || '',
          doctor_name: payload.doctor_name || '',
          clinic_name: payload.clinic_name || '',
          medications: payload.medications || '',
          instructions: payload.instructions || '',
          diagnosis: payload.diagnosis || '',
          status: 'preview',
          invoice_date: new Date().toISOString(),
          ...payload
        };
        invoiceData.id = result.invoice_id || payload.id; // ensure id is set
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

          {/* Extracted Data Table */}
          <AppointmentTable
            appointments={appointments}
            editingApt={editingApt}
            editForm={editForm}
            setEditForm={setEditForm}
            handleSaveEdit={handleSaveEdit}
            handleCancelEdit={handleCancelEdit}
            handleGeneratePrescription={handleGeneratePrescription}
            generatingInvoice={generatingInvoice}
            setSelectedPatientId={setSelectedPatientId}
            setSelectedPatientName={setSelectedPatientName}
            handleEditClick={handleEditClick}
            processingAction={processingAction}
            getStatusColor={getStatusColor}
            currentClinic={currentClinic}
            user={user}
          />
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
