import React from 'react';
import { Building2, Plus, Loader2, MapPin, CalendarDays, Check, UserPlus, User as UserIcon, Trash2 } from 'lucide-react';

// You will need to import WEEKDAYS and Clinic types internally or pass them as props
const WEEKDAYS = ['Saturday', 'Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'];

interface ClinicManagementPanelProps {
    clinics: any[];
    showCreateClinic: boolean;
    setShowCreateClinic: React.Dispatch<React.SetStateAction<boolean>>;
    newClinicName: string;
    setNewClinicName: (v: string) => void;
    newClinicAddress: string;
    setNewClinicAddress: (v: string) => void;
    newClinicPhone: string;
    setNewClinicPhone: (v: string) => void;
    newClinicLocation: string;
    setNewClinicLocation: (v: string) => void;
    newClinicType: string;
    setNewClinicType: (v: string) => void;
    newClinicDays: string[];
    setNewClinicDays: React.Dispatch<React.SetStateAction<string[]>>;
    toggleDay: (day: string) => void;
    creatingClinic: boolean;
    handleCreateClinic: () => void;
    loadingClinics: boolean;
    clinicStaff: Record<string, any[]>;
    loadingStaff: Record<string, boolean>;
    clinicHeads: Record<string, any[]>;
    loadingHeads: Record<string, boolean>;
    removingStaff: string | null;
    handleRemoveStaff: (clinicId: string, userId: string, email: string) => void;
    removingHead: string | null;
    handleRemoveHead: (clinicId: string, userId: string, email: string) => void;
    assignClinicId: string;
    setAssignClinicId: (v: string) => void;
    receptionistEmail: string;
    setReceptionistEmail: (v: string) => void;
    assigningReceptionist: boolean;
    handleAssignReceptionist: () => void;
    headEmail: string;
    setHeadEmail: (v: string) => void;
    assigningHead: boolean;
    handleAssignHead: () => void;
}

export const ClinicManagementPanel: React.FC<ClinicManagementPanelProps> = ({
    clinics, showCreateClinic, setShowCreateClinic,
    newClinicName, setNewClinicName,
    newClinicAddress, setNewClinicAddress,
    newClinicPhone, setNewClinicPhone,
    newClinicLocation, setNewClinicLocation,
    newClinicType, setNewClinicType,
    newClinicDays, setNewClinicDays, toggleDay,
    creatingClinic, handleCreateClinic,
    loadingClinics, clinicStaff, loadingStaff, clinicHeads, loadingHeads,
    removingStaff, handleRemoveStaff, removingHead, handleRemoveHead,
    assignClinicId, setAssignClinicId,
    receptionistEmail, setReceptionistEmail, assigningReceptionist, handleAssignReceptionist,
    headEmail, setHeadEmail, assigningHead, handleAssignHead
}) => {
    return (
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
    );
};
