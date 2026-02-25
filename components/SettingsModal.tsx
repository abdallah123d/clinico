
import React, { useState, useEffect } from 'react';
import { Settings, X, Shield, Loader2, User as UserIcon, Building2, Plus, UserPlus, MapPin, CalendarDays, Check, Trash2, Zap, Crown, ToggleLeft, ToggleRight } from 'lucide-react';
import {
  getSupabaseConfig, updateSupabaseConfig,
  dbService
} from '../services/api';
import { Clinic } from '../types';
import { TierData, tierService } from '../services/tierService';
import toast from 'react-hot-toast';
import { DoctorProfileForm } from './shared/DoctorProfileForm';
import { TierFeaturesPanel } from './shared/TierFeaturesPanel';
import { ClinicManagementPanel } from './shared/ClinicManagementPanel';

const WEEKDAYS = ['Saturday', 'Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'];

interface SettingsModalProps {
  onClose: () => void;
  tierData?: TierData | null;
  onTierRefresh?: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({ onClose, tierData, onTierRefresh }) => {
  // Doctor Profile State
  const [doctorName, setDoctorName] = useState('');
  const [doctorQualification, setDoctorQualification] = useState('');
  const [loadingName, setLoadingName] = useState(false);

  // Clinic Management State
  const [clinics, setClinics] = useState<Clinic[]>([]);
  const [loadingClinics, setLoadingClinics] = useState(false);
  const [showCreateClinic, setShowCreateClinic] = useState(false);
  const [newClinicName, setNewClinicName] = useState('');
  const [newClinicAddress, setNewClinicAddress] = useState('');
  const [newClinicPhone, setNewClinicPhone] = useState('');
  const [newClinicLocation, setNewClinicLocation] = useState('');
  const [newClinicDays, setNewClinicDays] = useState<string[]>([]);
  const [newClinicType, setNewClinicType] = useState('');
  const [creatingClinic, setCreatingClinic] = useState(false);

  // Assign Receptionist State
  const [assignClinicId, setAssignClinicId] = useState('');
  const [receptionistEmail, setReceptionistEmail] = useState('');
  const [assigningReceptionist, setAssigningReceptionist] = useState(false);

  // Clinic Staff State
  const [clinicStaff, setClinicStaff] = useState<Record<string, any[]>>({});
  const [loadingStaff, setLoadingStaff] = useState<Record<string, boolean>>({});
  const [removingStaff, setRemovingStaff] = useState<string | null>(null);

  // Assign Head State
  const [headEmail, setHeadEmail] = useState('');
  const [assigningHead, setAssigningHead] = useState(false);
  const [clinicHeads, setClinicHeads] = useState<Record<string, any[]>>({});
  const [loadingHeads, setLoadingHeads] = useState<Record<string, boolean>>({});
  const [removingHead, setRemovingHead] = useState<string | null>(null);

  // Initialize settings on mount
  useEffect(() => {
    // Fetch Doctor Profile
    const fetchDocProfile = async () => {
      setLoadingName(true);
      const result = await dbService.getDoctorDisplayName();
      if (result.found) {
        if (result.name) setDoctorName(result.name);
        if (result.qualification) setDoctorQualification(result.qualification);
      }
      setLoadingName(false);
    };
    fetchDocProfile();

    // Fetch Clinics (then staff)
    fetchClinics();
  }, []);

  const fetchClinics = async () => {
    setLoadingClinics(true);
    try {
      const data = await dbService.getClinics();
      setClinics(data as Clinic[]);
      // Auto-fetch staff for each clinic
      for (const clinic of (data as Clinic[])) {
        fetchStaffForClinic(clinic.id);
        fetchHeadsForClinic(clinic.id);
      }
    } catch (e) {
      console.error("Failed to fetch clinics", e);
    } finally {
      setLoadingClinics(false);
    }
  };

  const fetchStaffForClinic = async (clinicId: string) => {
    setLoadingStaff(prev => ({ ...prev, [clinicId]: true }));
    try {
      const staff = await dbService.getClinicStaff(clinicId);
      setClinicStaff(prev => ({ ...prev, [clinicId]: staff }));
    } catch (e) {
      console.error("Failed to fetch staff for clinic", clinicId, e);
    } finally {
      setLoadingStaff(prev => ({ ...prev, [clinicId]: false }));
    }
  };

  const handleRemoveStaff = async (clinicId: string, userId: string, email: string) => {
    if (!confirm(`Remove ${email} from this clinic?`)) return;
    setRemovingStaff(userId);
    try {
      const result = await dbService.removeClinicRole(clinicId, userId, 'receptionist');
      if (result.success) {
        // Refresh staff list for this clinic
        fetchStaffForClinic(clinicId);
      } else {
        toast.error(`Failed: ${result.message}`);
      }
    } catch (e: any) {
      toast.error(`Error: ${e.message}`);
    } finally {
      setRemovingStaff(null);
    }
  };

  const handleSetDoctorProfile = async () => {
    if (!doctorName.trim()) return;
    setLoadingName(true);
    const result = await dbService.setDoctorDisplayName(doctorName.trim(), doctorQualification.trim());
    if (result.success) {
      toast.success("Doctor Profile Updated Successfully!");
    } else {
      toast.error(`Failed to update profile: ${result.message}`);
    }
    setLoadingName(false);
  };

  const handleCreateClinic = async () => {
    if (!newClinicName.trim()) return;
    setCreatingClinic(true);
    try {
      const result = await dbService.createClinic(newClinicName.trim(), newClinicAddress.trim() || undefined, newClinicPhone.trim() || undefined, newClinicLocation.trim() || undefined, newClinicDays.length > 0 ? newClinicDays : undefined, newClinicType.trim() || undefined);
      if (result.success) {
        toast.success(`Clinic "${newClinicName}" created successfully!`);
        setNewClinicName('');
        setNewClinicAddress('');
        setNewClinicPhone('');
        setNewClinicLocation('');
        setNewClinicDays([]);
        setNewClinicType('');
        setShowCreateClinic(false);
        fetchClinics();
      } else {
        toast.error(`Failed: ${result.message}`);
      }
    } catch (e: any) {
      toast.error(`Error: ${e.message}`);
    } finally {
      setCreatingClinic(false);
    }
  };

  const handleAssignReceptionist = async () => {
    if (!assignClinicId || !receptionistEmail.trim()) return;
    setAssigningReceptionist(true);
    try {
      const result = await dbService.assignClinicRole(assignClinicId, receptionistEmail.trim(), 'receptionist');
      if (result.success) {
        toast.success(`Receptionist assigned successfully!`);
        setReceptionistEmail('');
        // Refresh staff list for the assigned clinic
        fetchStaffForClinic(assignClinicId);
      } else {
        toast.error(`Failed: ${result.message}`);
      }
    } catch (e: any) {
      toast.error(`Error: ${e.message}`);
    } finally {
      setAssigningReceptionist(false);
    }
  };

  const handleAssignHead = async () => {
    if (!assignClinicId || !headEmail.trim()) return;
    setAssigningHead(true);
    try {
      const result = await dbService.assignClinicRole(assignClinicId, headEmail.trim(), 'head');
      if (result.success) {
        toast.success(`Head assigned successfully!`);
        setHeadEmail('');
        fetchHeadsForClinic(assignClinicId);
      } else {
        toast.error(`Failed: ${result.message}`);
      }
    } catch (e: any) {
      toast.error(`Error: ${e.message}`);
    } finally {
      setAssigningHead(false);
    }
  };

  const handleRemoveHead = async (clinicId: string, userId: string, email: string) => {
    if (!confirm(`Remove head ${email} from this clinic?`)) return;
    setRemovingHead(userId);
    try {
      const result = await dbService.removeClinicRole(clinicId, userId, 'head');
      if (result.success) {
        fetchHeadsForClinic(clinicId);
      } else {
        toast.error(`Failed: ${result.message}`);
      }
    } catch (e: any) {
      toast.error(`Error: ${e.message}`);
    } finally {
      setRemovingHead(null);
    }
  };

  const fetchHeadsForClinic = async (clinicId: string) => {
    setLoadingHeads(prev => ({ ...prev, [clinicId]: true }));
    try {
      const heads = await dbService.getClinicHeads(clinicId);
      setClinicHeads(prev => ({ ...prev, [clinicId]: heads }));
    } catch (e) {
      console.error('Error fetching heads:', e);
    } finally {
      setLoadingHeads(prev => ({ ...prev, [clinicId]: false }));
    }
  };

  const toggleDay = (day: string) => {
    setNewClinicDays(prev =>
      prev.includes(day) ? prev.filter(d => d !== day) : [...prev, day]
    );
  };

  // Configuration removed - Settings auto-save inline now.

  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 p-4 animate-in fade-in duration-200">
      <div className="bg-white rounded-xl shadow-2xl w-full max-w-2xl overflow-hidden flex flex-col max-h-[95vh]">
        <div className="p-6 border-b border-slate-100 flex justify-between items-center bg-slate-50">
          <h3 className="text-lg font-bold text-slate-800 flex items-center gap-2">
            <Settings className="text-slate-500" />
            System Configuration
          </h3>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600 transition-colors">
            <X size={24} />
          </button>
        </div>

        <div className="p-6 space-y-6 overflow-y-auto">

          {/* Doctor Profile */}
          <DoctorProfileForm
            doctorName={doctorName}
            setDoctorName={setDoctorName}
            doctorQualification={doctorQualification}
            setDoctorQualification={setDoctorQualification}
            loadingName={loadingName}
            handleSetDoctorProfile={handleSetDoctorProfile}
          />

          {/* ===== SUBSCRIPTION & FEATURES ===== */}
          <TierFeaturesPanel tierData={tierData} />

          {/* ===== MANAGE CLINICS ===== */}
          <ClinicManagementPanel
            clinics={clinics}
            showCreateClinic={showCreateClinic}
            setShowCreateClinic={setShowCreateClinic}
            newClinicName={newClinicName}
            setNewClinicName={setNewClinicName}
            newClinicAddress={newClinicAddress}
            setNewClinicAddress={setNewClinicAddress}
            newClinicPhone={newClinicPhone}
            setNewClinicPhone={setNewClinicPhone}
            newClinicLocation={newClinicLocation}
            setNewClinicLocation={setNewClinicLocation}
            newClinicType={newClinicType}
            setNewClinicType={setNewClinicType}
            newClinicDays={newClinicDays}
            setNewClinicDays={setNewClinicDays}
            toggleDay={toggleDay}
            creatingClinic={creatingClinic}
            handleCreateClinic={handleCreateClinic}
            loadingClinics={loadingClinics}
            clinicStaff={clinicStaff}
            loadingStaff={loadingStaff}
            clinicHeads={clinicHeads}
            loadingHeads={loadingHeads}
            removingStaff={removingStaff}
            handleRemoveStaff={handleRemoveStaff}
            removingHead={removingHead}
            handleRemoveHead={handleRemoveHead}
            assignClinicId={assignClinicId}
            setAssignClinicId={setAssignClinicId}
            receptionistEmail={receptionistEmail}
            setReceptionistEmail={setReceptionistEmail}
            assigningReceptionist={assigningReceptionist}
            handleAssignReceptionist={handleAssignReceptionist}
            headEmail={headEmail}
            setHeadEmail={setHeadEmail}
            assigningHead={assigningHead}
            handleAssignHead={handleAssignHead}
          />

          <div className="p-6 border-t border-slate-100 bg-slate-50 flex justify-end items-center gap-3">
            <button
              onClick={onClose}
              className="px-6 py-2 bg-slate-900 text-white rounded-lg hover:bg-slate-800 transition-colors font-medium text-sm"
            >
              Close
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
