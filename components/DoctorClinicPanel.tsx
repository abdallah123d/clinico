import React from 'react';
import { User } from '../types';
import { MapPin, Calendar, Building, ChevronDown } from 'lucide-react';

interface DoctorClinicPanelProps {
    user: User;
    activeClinicId?: string;
    onClinicChange: (clinicId: string) => void;
}

export const DoctorClinicPanel: React.FC<DoctorClinicPanelProps> = ({ user, activeClinicId, onClinicChange }) => {
    // Also allow receptionist
    if (!user || (user.role !== 'doctor' && user.role !== 'receptionist') || !user.clinics || user.clinics.length === 0) {
        return null;
    }

    // Use the passed activeClinicId, or fall back to user's default, or first clinic
    const effectiveClinicId = activeClinicId || user.activeClinicId || user.clinics[0].id;
    const activeClinic = user.clinics.find(c => c.id === effectiveClinicId) || user.clinics[0];

    const handleClinicSwitch = (e: React.ChangeEvent<HTMLSelectElement>) => {
        onClinicChange(e.target.value);
    };

    // Helper to get active days safely
    const getActiveDays = () => {
        const days = activeClinic.activeDays || (activeClinic as any).active_days;
        return days || [];
    };

    const activeDays = getActiveDays();

    return (
        <div className="bg-white border-b border-slate-200 shadow-sm relative z-10 -mt-px px-4 py-3 md:px-6">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 md:gap-6">

                {/* Clinic Selector */}
                <div className="flex items-center gap-2 text-slate-600 min-w-0">
                    <Building size={18} className="text-slate-400 shrink-0" />
                    {user.clinics.length > 1 ? (
                        <div className="relative flex-1 md:flex-none">
                            <select
                                value={activeClinic.id}
                                onChange={handleClinicSwitch}
                                className="w-full md:w-auto appearance-none bg-white border border-slate-300 text-slate-700 text-sm rounded-md py-1.5 pl-3 pr-8 focus:outline-none focus:ring-2 focus:ring-medical-500 focus:border-medical-500 transition-shadow cursor-pointer"
                            >
                                {user.clinics.map(clinic => (
                                    <option key={clinic.id} value={clinic.id}>
                                        {clinic.name}
                                    </option>
                                ))}
                            </select>
                            <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center px-2 text-slate-500">
                                <ChevronDown size={14} />
                            </div>
                        </div>
                    ) : (
                        <span className="font-semibold text-slate-800 truncate">{activeClinic.name}</span>
                    )}
                </div>

                {/* Info Group (Location + Date) */}
                <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-slate-600">

                    {/* Location */}
                    <div className="flex items-center gap-1.5 shrink-0">
                        <MapPin size={16} className="text-slate-400" />
                        <span className="truncate max-w-[200px]">{activeClinic.location || activeClinic.address || 'No location'}</span>
                    </div>

                    {/* Divider for desktop */}
                    <div className="hidden md:block w-px h-4 bg-slate-300"></div>

                    {/* Active Days */}
                    <div className="flex items-center gap-1.5 shrink-0">
                        <Calendar size={16} className="text-slate-400" />
                        <span className="mr-1">Active Days:</span>
                        <div className="flex flex-wrap gap-1">
                            {activeDays.length > 0 ? (
                                activeDays.map((day: string) => (
                                    <span key={day} className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-slate-100 text-slate-600">
                                        {day.slice(0, 3)}
                                    </span>
                                ))
                            ) : (
                                <span className="italic text-slate-400">None set</span>
                            )}
                        </div>
                    </div>
                </div>

            </div>
        </div>
    );
};
