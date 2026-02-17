import React from 'react';
import { User, Clinic } from '../types';
import { Stethoscope, Calendar, Settings, LogOut, TrendingUp, Building2, ChevronDown } from 'lucide-react';

interface HeaderProps {
  user: User;
  doctorName?: string;
  currentDate: Date;
  onLogout: () => void;
  onOpenSettings: () => void;
  onOpenStats?: () => void;
  clinics?: Clinic[];
  activeClinicId?: string;
  onClinicChange?: (clinicId: string | undefined) => void;
}

export const Header: React.FC<HeaderProps> = ({
  user, doctorName, currentDate, onLogout, onOpenSettings, onOpenStats,
  clinics, activeClinicId, onClinicChange
}) => {
  const activeClinic = clinics?.find(c => c.id === activeClinicId);
  const isDoctor = user.role === 'doctor';

  const clinicSelector = clinics && clinics.length > 0 ? (
    <div className="flex items-center gap-2">
      <Building2 size={16} className="text-slate-400" />
      {clinics.length > 1 ? (
        <div className="relative">
          <select
            value={activeClinicId || 'all'}
            onChange={(e) => onClinicChange?.(e.target.value === 'all' ? undefined : e.target.value)}
            className="appearance-none bg-slate-50 border border-slate-200 rounded-lg pl-3 pr-8 py-1.5 text-sm font-medium text-slate-700 cursor-pointer focus:ring-2 focus:ring-medical-500 outline-none w-full md:w-auto"
          >
            <option value="all">All Clinics</option>
            {clinics.map(c => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </select>
          <ChevronDown size={14} className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
        </div>
      ) : (
        <span className="text-sm font-medium text-slate-600">{activeClinic?.name || clinics[0]?.name}</span>
      )}
    </div>
  ) : null;

  const doctorInfo = (
    <div className="flex flex-col items-end">
      <span className="text-sm font-semibold text-slate-800">{doctorName || user.name}</span>
      <div className="flex items-center gap-1 text-xs text-slate-500">
        <Calendar size={12} />
        <span>{currentDate.toLocaleDateString()}</span>
      </div>
    </div>
  );

  return (
    <header className="bg-white border-b border-slate-200 sticky top-0 z-10 shadow-sm">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="h-16 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="bg-medical-600 p-2 rounded-lg text-white">
              <Stethoscope size={20} />
            </div>
            <span className="font-bold text-xl text-slate-800">MediScribe AI</span>
          </div>

          <div className="flex items-center gap-6">
            {/* Desktop Switcher & Info */}
            <div className="hidden md:flex items-center gap-6">
              {clinicSelector}
              {doctorInfo}
            </div>

            {/* Action Buttons (Always Visible) */}
            <div className="flex items-center gap-2 border-l border-slate-200 pl-4 ml-2">
              {onOpenStats && (
                <button
                  onClick={onOpenStats}
                  className="p-2 text-emerald-600 hover:bg-emerald-50 rounded-full transition-colors"
                  title="Financial Report"
                >
                  <TrendingUp size={20} />
                </button>
              )}
              {user.role === 'doctor' && (
                <button
                  onClick={onOpenSettings}
                  className="p-2 text-slate-500 hover:bg-slate-100 rounded-full transition-colors"
                  title="Settings"
                >
                  <Settings size={20} />
                </button>
              )}
              <button
                onClick={onLogout}
                className="p-2 text-slate-500 hover:text-red-600 hover:bg-red-50 rounded-full transition-colors"
                title="Logout"
              >
                <LogOut size={20} />
              </button>
            </div>
          </div>
        </div>

        {/* Mobile Switcher & Info (Bottom Row) */}
        <div className="md:hidden pb-3 flex items-center justify-between border-t border-slate-100 pt-3">
          {clinicSelector || <div />}
          {doctorInfo}
        </div>
      </div>
    </header>
  );
};
