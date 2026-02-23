
import React, { useState, useEffect } from 'react';
import { Settings, X, Shield, Link as LinkIcon, Loader2, Cloud, AlertTriangle, User as UserIcon, Building2, Plus, UserPlus, MapPin, CalendarDays, Check, Trash2, Zap, Crown, ToggleLeft, ToggleRight } from 'lucide-react';
import {
  getSupabaseConfig, updateSupabaseConfig,
  transcriptionService, dbService
} from '../services/api';
import { Clinic } from '../types';
import { TierData, tierService } from '../services/tierService';

const WEEKDAYS = ['Saturday', 'Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'];

interface SettingsModalProps {
  onClose: () => void;
  tierData?: TierData | null;
  onTierRefresh?: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({ onClose, tierData, onTierRefresh }) => {
  const [testingConnection, setTestingConnection] = useState(false);
  const [supabaseUrl, setSupabaseUrl] = useState('');
  const [supabaseKey, setSupabaseKey] = useState('');
  const [appointmentsUrl, setAppointmentsUrl] = useState('');
  const [historyUrl, setHistoryUrl] = useState('');
  const [saveUrl, setSaveUrl] = useState('');
  const [receptionUrl, setReceptionUrl] = useState('');
  const [reservationUrl, setReservationUrl] = useState('');
  const [photosUrl, setPhotosUrl] = useState('');
  const [transcriptionUrl, setTranscriptionUrl] = useState('');
  const [testResult, setTestResult] = useState<{ success: boolean; message: string } | null>(null);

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
    const sbConfig = getSupabaseConfig();
    setSupabaseUrl(sbConfig.url);
    setSupabaseKey(sbConfig.key);
    setAppointmentsUrl(sbConfig.appointmentsUrl || '');
    setHistoryUrl(sbConfig.historyUrl || '');
    setSaveUrl(sbConfig.saveUrl || '');
    setReceptionUrl(sbConfig.receptionUrl || '');
    setReservationUrl(sbConfig.reservationUrl || '');
    setPhotosUrl(sbConfig.photosUrl || '');
    setTranscriptionUrl(sbConfig.transcriptionUrl || '');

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
      const result = await dbService.removeClinicStaff(clinicId, userId);
      if (result.success) {
        // Refresh staff list for this clinic
        fetchStaffForClinic(clinicId);
      } else {
        alert(`Failed: ${result.message}`);
      }
    } catch (e: any) {
      alert(`Error: ${e.message}`);
    } finally {
      setRemovingStaff(null);
    }
  };

  const handleSetDoctorProfile = async () => {
    if (!doctorName.trim()) return;
    setLoadingName(true);
    const result = await dbService.setDoctorDisplayName(doctorName.trim(), doctorQualification.trim());
    if (result.success) {
      alert("Doctor Profile Updated Successfully!");
    } else {
      alert(`Failed to update profile: ${result.message}`);
    }
    setLoadingName(false);
  };

  const handleCreateClinic = async () => {
    if (!newClinicName.trim()) return;
    setCreatingClinic(true);
    try {
      const result = await dbService.createClinic(newClinicName.trim(), newClinicAddress.trim() || undefined, newClinicPhone.trim() || undefined, newClinicLocation.trim() || undefined, newClinicDays.length > 0 ? newClinicDays : undefined, newClinicType.trim() || undefined);
      if (result.success) {
        alert(`Clinic "${newClinicName}" created successfully!`);
        setNewClinicName('');
        setNewClinicAddress('');
        setNewClinicPhone('');
        setNewClinicLocation('');
        setNewClinicDays([]);
        setNewClinicType('');
        setShowCreateClinic(false);
        fetchClinics();
      } else {
        alert(`Failed: ${result.message}`);
      }
    } catch (e: any) {
      alert(`Error: ${e.message}`);
    } finally {
      setCreatingClinic(false);
    }
  };

  const handleAssignReceptionist = async () => {
    if (!assignClinicId || !receptionistEmail.trim()) return;
    setAssigningReceptionist(true);
    try {
      const result = await dbService.assignReceptionist(assignClinicId, receptionistEmail.trim());
      if (result.success) {
        alert(`Receptionist assigned successfully!`);
        setReceptionistEmail('');
        // Refresh staff list for the assigned clinic
        fetchStaffForClinic(assignClinicId);
      } else {
        alert(`Failed: ${result.message}`);
      }
    } catch (e: any) {
      alert(`Error: ${e.message}`);
    } finally {
      setAssigningReceptionist(false);
    }
  };

  const handleAssignHead = async () => {
    if (!assignClinicId || !headEmail.trim()) return;
    setAssigningHead(true);
    try {
      const result = await dbService.assignHead(assignClinicId, headEmail.trim());
      if (result.success) {
        alert(`Head assigned successfully!`);
        setHeadEmail('');
        fetchHeadsForClinic(assignClinicId);
      } else {
        alert(`Failed: ${result.message}`);
      }
    } catch (e: any) {
      alert(`Error: ${e.message}`);
    } finally {
      setAssigningHead(false);
    }
  };

  const handleRemoveHead = async (clinicId: string, userId: string, email: string) => {
    if (!confirm(`Remove head ${email} from this clinic?`)) return;
    setRemovingHead(userId);
    try {
      const result = await dbService.removeClinicHead(clinicId, userId);
      if (result.success) {
        fetchHeadsForClinic(clinicId);
      } else {
        alert(`Failed: ${result.message}`);
      }
    } catch (e: any) {
      alert(`Error: ${e.message}`);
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

  const handleSaveSettings = () => {
    // Save Supabase Config
    updateSupabaseConfig(supabaseUrl, supabaseKey, {
      appointments: appointmentsUrl,
      history: historyUrl,
      save: saveUrl,
      reception: receptionUrl,
      reservation: reservationUrl,
      photos: photosUrl,
      transcription: transcriptionUrl
    });

    alert("Configuration updated successfully.");
    onClose();
  };

  const handleTestEdgeFunction = async () => {
    setTestingConnection(true);
    setTestResult(null);
    try {
      const result = await transcriptionService.testConnection();
      setTestResult(result);
    } catch (e) {
      setTestResult({ success: false, message: "Unexpected error during test" });
    } finally {
      setTestingConnection(false);
    }
  };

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
          <div className="bg-purple-50 p-4 rounded-lg border border-purple-100 mb-6">
            <h4 className="text-sm font-bold text-purple-800 mb-3 flex items-center gap-2">
              <UserIcon size={16} /> Doctor Profile
            </h4>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-purple-700 mb-1">
                  Display Name
                </label>
                <input
                  className="w-full p-2 border border-purple-200 rounded text-sm bg-white focus:ring-2 focus:ring-purple-500"
                  placeholder="Dr. John Doe"
                  value={doctorName}
                  onChange={(e) => setDoctorName(e.target.value)}
                  disabled={loadingName}
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-purple-700 mb-1">
                  Medical Qualifications
                </label>
                <input
                  className="w-full p-2 border border-purple-200 rounded text-sm bg-white focus:ring-2 focus:ring-purple-500"
                  placeholder="e.g. Consultant Cardiologist, MD"
                  value={doctorQualification}
                  onChange={(e) => setDoctorQualification(e.target.value)}
                  disabled={loadingName}
                />
              </div>

              <div className="flex justify-end pt-2">
                <button
                  onClick={handleSetDoctorProfile}
                  disabled={loadingName || !doctorName.trim()}
                  className="px-4 py-2 bg-purple-600 text-white rounded-lg hover:bg-purple-700 disabled:opacity-50 text-sm font-medium transition-colors flex items-center gap-2"
                >
                  {loadingName ? <Loader2 size={16} className="animate-spin" /> : <Shield size={16} />}
                  Save Profile
                </button>
              </div>
            </div>
            <p className="text-[10px] text-purple-600 mt-3 border-t border-purple-100 pt-2">
              This information will be boldly displayed on the top of printed prescriptions.
            </p>
          </div>

          {/* ===== SUBSCRIPTION & FEATURES ===== */}
          {tierData && (
            <div className="bg-amber-50 p-4 rounded-lg border border-amber-100 mb-6">
              <h4 className="text-sm font-bold text-amber-800 mb-3 flex items-center gap-2">
                <Crown size={16} /> Subscription & Features
              </h4>

              {/* Current Tier Badge */}
              <div className="flex items-center gap-3 mb-4">
                <span className={`px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wide ${tierData.tier_id === 'enterprise' ? 'bg-amber-200 text-amber-900' :
                  tierData.tier_id === 'professional' ? 'bg-blue-200 text-blue-900' :
                    tierData.tier_id === 'basic' ? 'bg-emerald-200 text-emerald-900' :
                      'bg-slate-200 text-slate-700'
                  }`}>
                  <Zap size={10} className="inline mr-1" />
                  {tierData.tier_name}
                </span>
                {tierData.is_trial && tierData.trial_ends_at && (
                  <span className="text-[10px] text-amber-700 bg-amber-100 px-2 py-0.5 rounded-full">
                    Trial ends {new Date(tierData.trial_ends_at).toLocaleDateString('en-GB', { timeZone: 'Africa/Cairo' })}
                  </span>
                )}
              </div>

              {/* Limits */}
              <div className="grid grid-cols-2 gap-2 mb-4">
                <div className="bg-white p-2 rounded border border-amber-100 text-center">
                  <p className="text-[10px] text-amber-600 uppercase">Clinics</p>
                  <p className="text-sm font-bold text-slate-800">{tierData.max_clinics === -1 ? '∞' : tierData.max_clinics}</p>
                </div>
                <div className="bg-white p-2 rounded border border-amber-100 text-center">
                  <p className="text-[10px] text-amber-600 uppercase">Staff / Clinic</p>
                  <p className="text-sm font-bold text-slate-800">{tierData.max_receptionists_per_clinic === -1 ? '∞' : tierData.max_receptionists_per_clinic}</p>
                </div>
                <div className="bg-white p-2 rounded border border-amber-100 text-center">
                  <p className="text-[10px] text-amber-600 uppercase">Transcriptions/Day</p>
                  <p className="text-sm font-bold text-slate-800">{tierData.max_transcriptions_per_day === -1 ? '∞' : tierData.max_transcriptions_per_day}</p>
                </div>
                <div className="bg-white p-2 rounded border border-amber-100 text-center">
                  <p className="text-[10px] text-amber-600 uppercase">Custom Items</p>
                  <p className="text-sm font-bold text-slate-800">{tierData.max_custom_items === -1 ? '∞' : tierData.max_custom_items}</p>
                </div>
              </div>

              {/* Feature Flags */}
              <div className="space-y-1">
                <p className="text-[10px] font-bold text-amber-700 uppercase tracking-wide mb-2">Features</p>
                {Object.entries(tierData.features).map(([key, enabled]) => (
                  <div key={key} className="flex items-center justify-between py-1.5 px-2 bg-white rounded border border-amber-50">
                    <span className="text-xs text-slate-700 capitalize">{key.replace(/_/g, ' ')}</span>
                    {enabled ? (
                      <ToggleRight size={20} className="text-emerald-500" />
                    ) : (
                      <ToggleLeft size={20} className="text-slate-300" />
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* ===== MANAGE CLINICS ===== */}
          <div className="bg-emerald-50 p-4 rounded-lg border border-emerald-100 mb-6">
            <div className="flex items-center justify-between mb-4">
              <h4 className="text-sm font-bold text-emerald-800 flex items-center gap-2">
                <Building2 size={16} /> Manage Clinics
              </h4>
              <button
                onClick={() => setShowCreateClinic(!showCreateClinic)}
                className="flex items-center gap-1 text-xs font-medium px-3 py-1.5 bg-emerald-600 text-white rounded-lg hover:bg-emerald-700 transition-colors"
              >
                <Plus size={14} /> New Clinic
              </button>
            </div>

            {/* Create Clinic Form */}
            {showCreateClinic && (
              <div className="bg-white p-4 rounded-lg border border-emerald-200 mb-4 space-y-3">
                <div>
                  <label className="block text-xs font-semibold text-emerald-700 mb-1">Clinic Name *</label>
                  <input
                    className="w-full p-2 border border-emerald-200 rounded text-sm bg-white focus:ring-2 focus:ring-emerald-500 outline-none"
                    placeholder="e.g. Downtown Medical Center"
                    value={newClinicName}
                    onChange={(e) => setNewClinicName(e.target.value)}
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-emerald-700 mb-1">Address</label>
                    <input
                      className="w-full p-2 border border-emerald-200 rounded text-sm bg-white focus:ring-2 focus:ring-emerald-500 outline-none"
                      placeholder="123 Main St"
                      value={newClinicAddress}
                      onChange={(e) => setNewClinicAddress(e.target.value)}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-emerald-700 mb-1">Phone</label>
                    <input
                      className="w-full p-2 border border-emerald-200 rounded text-sm bg-white focus:ring-2 focus:ring-emerald-500 outline-none"
                      placeholder="01xxxxxxxxx"
                      value={newClinicPhone}
                      onChange={(e) => setNewClinicPhone(e.target.value)}
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-emerald-700 mb-1 flex items-center gap-1">
                    <MapPin size={12} /> Location / Area
                  </label>
                  <input
                    className="w-full p-2 border border-emerald-200 rounded text-sm bg-white focus:ring-2 focus:ring-emerald-500 outline-none"
                    placeholder="e.g. Cairo, Nasr City"
                    value={newClinicLocation}
                    onChange={(e) => setNewClinicLocation(e.target.value)}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-emerald-700 mb-1">Clinic Type / Specialty *</label>
                  <input
                    className="w-full p-2 border border-emerald-200 rounded text-sm bg-white focus:ring-2 focus:ring-emerald-500 outline-none"
                    placeholder="e.g. Dermatology, Cardiology, General"
                    value={newClinicType}
                    onChange={(e) => setNewClinicType(e.target.value)}
                  />
                  <p className="text-[10px] text-emerald-600 mt-1">Used for patient reservation matching</p>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-emerald-700 mb-2 flex items-center gap-1">
                    <CalendarDays size={12} /> Active Days
                  </label>
                  <div className="flex flex-wrap gap-2">
                    {WEEKDAYS.map(day => (
                      <button
                        key={day}
                        type="button"
                        onClick={() => toggleDay(day)}
                        className={`px-3 py-1.5 rounded-full text-xs font-medium border transition-all ${newClinicDays.includes(day)
                          ? 'bg-emerald-600 text-white border-emerald-600 shadow-sm'
                          : 'bg-white text-slate-600 border-slate-300 hover:border-emerald-400 hover:text-emerald-700'
                          }`}
                      >
                        {newClinicDays.includes(day) && <Check size={10} className="inline mr-1" />}
                        {day.slice(0, 3)}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="flex justify-end gap-2 pt-2">
                  <button
                    onClick={() => setShowCreateClinic(false)}
                    className="px-3 py-1.5 text-xs text-slate-600 hover:bg-slate-100 rounded-lg transition-colors"
                  >Cancel</button>
                  <button
                    onClick={handleCreateClinic}
                    disabled={creatingClinic || !newClinicName.trim() || !newClinicType.trim()}
                    className="px-4 py-1.5 bg-emerald-600 text-white rounded-lg hover:bg-emerald-700 disabled:opacity-50 text-xs font-medium transition-colors flex items-center gap-1"
                  >
                    {creatingClinic ? <Loader2 size={14} className="animate-spin" /> : <Plus size={14} />}
                    Create Clinic
                  </button>
                </div>
              </div>
            )}

            {/* Existing Clinics List */}
            {loadingClinics ? (
              <div className="flex items-center justify-center py-4">
                <Loader2 size={20} className="animate-spin text-emerald-500" />
              </div>
            ) : clinics.length > 0 ? (
              <div className="space-y-2">
                {clinics.map(clinic => (
                  <div key={clinic.id} className="bg-white p-3 rounded-lg border border-emerald-100">
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="text-sm font-semibold text-slate-800">{clinic.name}
                          {(clinic as any).clinic_type && (
                            <span className="ml-2 text-[10px] px-2 py-0.5 bg-indigo-100 text-indigo-700 rounded-full font-medium">{(clinic as any).clinic_type}</span>
                          )}
                        </p>
                        <div className="flex items-center gap-3 mt-0.5">
                          {clinic.address && (
                            <span className="text-xs text-slate-500">{clinic.address}</span>
                          )}
                          {(clinic as any).location && (
                            <span className="text-xs text-emerald-600 flex items-center gap-0.5">
                              <MapPin size={10} /> {(clinic as any).location}
                            </span>
                          )}
                        </div>
                        {(clinic as any).active_days && (clinic as any).active_days.length > 0 && (
                          <div className="flex gap-1 mt-1.5">
                            {(clinic as any).active_days.map((d: string) => (
                              <span key={d} className="text-[10px] px-1.5 py-0.5 bg-emerald-100 text-emerald-700 rounded-full font-medium">
                                {d.slice(0, 3)}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                      <div className="flex items-center gap-2">
                        {clinicStaff[clinic.id]?.length > 0 && (
                          <span className="text-[10px] px-2 py-0.5 bg-blue-100 text-blue-700 rounded-full font-medium">
                            {clinicStaff[clinic.id].length} staff
                          </span>
                        )}
                        {clinicHeads[clinic.id]?.length > 0 && (
                          <span className="text-[10px] px-2 py-0.5 bg-purple-100 text-purple-700 rounded-full font-medium">
                            {clinicHeads[clinic.id].length} head{clinicHeads[clinic.id].length > 1 ? 's' : ''}
                          </span>
                        )}
                        <span className="text-[10px] text-slate-400 font-mono">{clinic.id.slice(0, 8)}</span>
                      </div>
                    </div>

                    {/* Staff List */}
                    {loadingStaff[clinic.id] ? (
                      <div className="mt-2 pt-2 border-t border-emerald-50 flex items-center gap-1 text-xs text-slate-400">
                        <Loader2 size={12} className="animate-spin" /> Loading staff...
                      </div>
                    ) : clinicStaff[clinic.id]?.length > 0 ? (
                      <div className="mt-2 pt-2 border-t border-emerald-50 space-y-1">
                        <p className="text-[10px] font-bold text-slate-500 uppercase tracking-wide">Assigned Staff</p>
                        {clinicStaff[clinic.id].map((staff: any) => (
                          <div key={staff.user_id} className="flex items-center justify-between py-1 px-2 bg-slate-50 rounded text-xs">
                            <div className="flex items-center gap-2">
                              <UserIcon size={12} className="text-blue-500" />
                              <span className="text-slate-700">{staff.email}</span>
                              <span className="text-[10px] text-slate-400">({staff.role})</span>
                            </div>
                            <button
                              onClick={() => handleRemoveStaff(clinic.id, staff.user_id, staff.email)}
                              disabled={removingStaff === staff.user_id}
                              className="p-1 text-red-400 hover:text-red-600 hover:bg-red-50 rounded transition-colors disabled:opacity-50"
                              title="Remove from clinic"
                            >
                              {removingStaff === staff.user_id ? <Loader2 size={12} className="animate-spin" /> : <Trash2 size={12} />}
                            </button>
                          </div>
                        ))}
                      </div>
                    ) : null}

                    {/* Heads List */}
                    {loadingHeads[clinic.id] ? (
                      <div className="mt-2 pt-2 border-t border-purple-50 flex items-center gap-1 text-xs text-slate-400">
                        <Loader2 size={12} className="animate-spin" /> Loading heads...
                      </div>
                    ) : clinicHeads[clinic.id]?.length > 0 ? (
                      <div className="mt-2 pt-2 border-t border-purple-50 space-y-1">
                        <p className="text-[10px] font-bold text-slate-500 uppercase tracking-wide">Assigned Heads</p>
                        {clinicHeads[clinic.id].map((head: any) => (
                          <div key={head.user_id} className="flex items-center justify-between py-1 px-2 bg-purple-50 rounded text-xs">
                            <div className="flex items-center gap-2">
                              <UserIcon size={12} className="text-purple-500" />
                              <span className="text-slate-700">{head.email}</span>
                              <span className="text-[10px] text-purple-400">(head)</span>
                            </div>
                            <button
                              onClick={() => handleRemoveHead(clinic.id, head.user_id, head.email)}
                              disabled={removingHead === head.user_id}
                              className="p-1 text-red-400 hover:text-red-600 hover:bg-red-50 rounded transition-colors disabled:opacity-50"
                              title="Remove head from clinic"
                            >
                              {removingHead === head.user_id ? <Loader2 size={12} className="animate-spin" /> : <Trash2 size={12} />}
                            </button>
                          </div>
                        ))}
                      </div>
                    ) : null}
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-emerald-600 text-center py-3">No clinics created yet. Click "New Clinic" above.</p>
            )}

            {/* Assign Receptionist */}
            {clinics.length > 0 && (
              <div className="mt-4 pt-4 border-t border-emerald-200">
                <h5 className="text-xs font-bold text-emerald-800 mb-2 flex items-center gap-1">
                  <UserPlus size={12} /> Assign Receptionist
                </h5>
                <div className="flex items-end gap-2">
                  <div className="flex-1">
                    <label className="block text-[10px] text-emerald-700 mb-0.5">Clinic</label>
                    <select
                      className="w-full p-2 border border-emerald-200 rounded text-sm bg-white focus:ring-2 focus:ring-emerald-500 outline-none"
                      value={assignClinicId}
                      onChange={(e) => setAssignClinicId(e.target.value)}
                    >
                      <option value="">Select clinic...</option>
                      {clinics.map(c => (
                        <option key={c.id} value={c.id}>{c.name}</option>
                      ))}
                    </select>
                  </div>
                  <div className="flex-1">
                    <label className="block text-[10px] text-emerald-700 mb-0.5">Receptionist Email</label>
                    <input
                      className="w-full p-2 border border-emerald-200 rounded text-sm bg-white focus:ring-2 focus:ring-emerald-500 outline-none"
                      placeholder="receptionist@email.com"
                      value={receptionistEmail}
                      onChange={(e) => setReceptionistEmail(e.target.value)}
                    />
                  </div>
                  <button
                    onClick={handleAssignReceptionist}
                    disabled={assigningReceptionist || !assignClinicId || !receptionistEmail.trim()}
                    className="px-3 py-2 bg-emerald-600 text-white rounded-lg hover:bg-emerald-700 disabled:opacity-50 text-xs font-medium transition-colors whitespace-nowrap"
                  >
                    {assigningReceptionist ? <Loader2 size={14} className="animate-spin" /> : 'Assign'}
                  </button>
                </div>
              </div>
            )}

            {/* Assign Head */}
            {clinics.length > 0 && (
              <div className="mt-4 pt-4 border-t border-emerald-200">
                <h5 className="text-xs font-bold text-emerald-800 mb-2 flex items-center gap-1">
                  <UserPlus size={12} /> Assign Head (Supervisor)
                </h5>
                <div className="flex items-end gap-2">
                  <div className="flex-1">
                    <label className="block text-[10px] text-emerald-700 mb-0.5">Clinic</label>
                    <select
                      className="w-full p-2 border border-emerald-200 rounded text-sm bg-white focus:ring-2 focus:ring-emerald-500 outline-none"
                      value={assignClinicId}
                      onChange={(e) => setAssignClinicId(e.target.value)}
                    >
                      <option value="">Select clinic...</option>
                      {clinics.map(c => (
                        <option key={c.id} value={c.id}>{c.name}</option>
                      ))}
                    </select>
                  </div>
                  <div className="flex-1">
                    <label className="block text-[10px] text-emerald-700 mb-0.5">Head Email</label>
                    <input
                      className="w-full p-2 border border-emerald-200 rounded text-sm bg-white focus:ring-2 focus:ring-emerald-500 outline-none"
                      placeholder="head@email.com"
                      value={headEmail}
                      onChange={(e) => setHeadEmail(e.target.value)}
                    />
                  </div>
                  <button
                    onClick={handleAssignHead}
                    disabled={assigningHead || !assignClinicId || !headEmail.trim()}
                    className="px-3 py-2 bg-emerald-600 text-white rounded-lg hover:bg-emerald-700 disabled:opacity-50 text-xs font-medium transition-colors whitespace-nowrap"
                  >
                    {assigningHead ? <Loader2 size={14} className="animate-spin" /> : 'Assign'}
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Supabase Authentication Config */}
          <div className="bg-blue-50 p-4 rounded-lg border border-blue-100 mb-6">
            <h4 className="text-sm font-bold text-blue-800 mb-3 flex items-center gap-2">
              <Shield size={16} /> Authentication & Gateway (Supabase)
            </h4>
            <div className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-blue-700 mb-1">Project URL</label>
                <input
                  className="w-full p-2 border border-blue-200 rounded text-sm bg-white"
                  placeholder="https://your-project.supabase.co"
                  value={supabaseUrl}
                  onChange={(e) => setSupabaseUrl(e.target.value)}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-blue-700 mb-1">Anon Key</label>
                <input
                  type="password"
                  className="w-full p-2 border border-blue-200 rounded text-sm bg-white"
                  placeholder="eyJh..."
                  value={supabaseKey}
                  onChange={(e) => setSupabaseKey(e.target.value)}
                />
              </div>

              <div className="bg-blue-100/50 p-3 rounded border border-blue-100 text-xs text-blue-800 leading-relaxed">
                <strong>Authentication Note:</strong> When using the Proxy (Supabase Edge Function), these credentials are used to secure the connection. Direct Webhook URLs (configured below) bypass the proxy and do not use these credentials.
              </div>
            </div>
          </div>

          {/* Webhook Configuration */}
          <div className="bg-slate-50 p-4 rounded-lg border border-slate-200 mb-6">
            <h4 className="text-sm font-bold text-slate-800 mb-3 flex items-center gap-2">
              <LinkIcon size={16} /> Direct Webhook Configuration
            </h4>
            <p className="text-xs text-slate-500 mb-4">
              Enter the full URL for each n8n/Make webhook. If left empty, the application will attempt to use the Supabase Proxy.
            </p>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Transcription Webhook URL (Mini Recorders)</label>
                <input
                  type="text"
                  placeholder="https://your-n8n.com/webhook/..."
                  value={transcriptionUrl}
                  onChange={(e) => setTranscriptionUrl(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none transition-shadow"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Appointments URL (GET/POST)</label>
                <input
                  className="w-full p-2 border border-slate-200 rounded text-sm bg-white"
                  placeholder="https://primary.n8n.com/webhook/..."
                  value={appointmentsUrl}
                  onChange={(e) => setAppointmentsUrl(e.target.value)}
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Patient History URL</label>
                <input
                  className="w-full p-2 border border-slate-200 rounded text-sm bg-white"
                  placeholder="https://..."
                  value={historyUrl}
                  onChange={(e) => setHistoryUrl(e.target.value)}
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Save Consultation URL</label>
                <input
                  className="w-full p-2 border border-slate-200 rounded text-sm bg-white"
                  placeholder="https://..."
                  value={saveUrl}
                  onChange={(e) => setSaveUrl(e.target.value)}
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Receptionist Action URL</label>
                <input
                  className="w-full p-2 border border-slate-200 rounded text-sm bg-white"
                  placeholder="https://..."
                  value={receptionUrl}
                  onChange={(e) => setReceptionUrl(e.target.value)}
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Patient Reservation Webhook URL</label>
                <input
                  className="w-full p-2 border border-slate-200 rounded text-sm bg-white"
                  placeholder="https://... (receives patient form data)"
                  value={reservationUrl}
                  onChange={(e) => setReservationUrl(e.target.value)}
                />
                <p className="text-[10px] text-slate-500 mt-1">Endpoint that receives patient reservation form submissions (name, phone, doctor, clinic type)</p>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Photo Service URL</label>
                <input
                  className="w-full p-2 border border-slate-200 rounded text-sm bg-white"
                  placeholder="https://..."
                  value={photosUrl}
                  onChange={(e) => setPhotosUrl(e.target.value)}
                />
              </div>
            </div>
          </div>

          <div className="border-t border-slate-100 pt-6">
            <h4 className="text-sm font-bold text-slate-800 mb-3 flex items-center gap-2">
              <Cloud size={16} /> Connection Status
            </h4>
            <div className="bg-slate-50 p-4 rounded-lg border border-slate-200">
              <div className="flex items-center justify-between mb-2">
                <div>
                  <p className="text-sm font-medium text-slate-700">Test Edge Function Proxy</p>
                  <p className="text-xs text-slate-500">Verifies your app can reach the secure proxy.</p>
                </div>
                <button
                  onClick={handleTestEdgeFunction}
                  disabled={testingConnection}
                  className="px-4 py-2 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 text-slate-700 shadow-sm flex items-center gap-2 text-sm font-medium"
                >
                  {testingConnection ? <Loader2 size={16} className="animate-spin" /> : <LinkIcon size={16} />}
                  Test Connection
                </button>
              </div>

              {testResult && (
                <div className={`mt-3 p-3 rounded text-sm flex items-start gap-2 ${testResult.success ? 'bg-green-50 text-green-700 border border-green-100' : 'bg-red-50 text-red-700 border border-red-100'}`}>
                  {testResult.success ? (
                    <span>{testResult.message}</span>
                  ) : (
                    <div>
                      <div className="font-bold flex items-center gap-1"><AlertTriangle size={14} /> Connection Failed</div>
                      <p>{testResult.message}</p>
                      {testResult.message.includes("401") && (
                        <div className="mt-2 text-xs bg-white p-2 rounded border border-red-200">
                          <strong>Fix:</strong> Go to Supabase Dashboard &rarr; Edge Functions &rarr; smart-api &rarr; Settings &rarr; <strong>Disable "Enforce JWT Verification"</strong>.
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>

        </div>

        <div className="p-6 border-t border-slate-100 bg-slate-50 flex justify-end items-center gap-3">
          <button
            onClick={onClose}
            className="px-4 py-2 text-slate-600 hover:bg-slate-200 rounded-lg transition-colors font-medium text-sm"
          >
            Cancel
          </button>
          <button
            onClick={handleSaveSettings}
            className="px-6 py-2 bg-slate-900 text-white rounded-lg hover:bg-slate-800 transition-colors font-medium text-sm"
          >
            Save Configuration
          </button>
        </div>
      </div>
    </div>
  );
};
