import React, { useState } from 'react';
import { User, Clinic } from '../types';
import { Stethoscope, Calendar, Settings, LogOut, TrendingUp, Building2, ChevronDown, RefreshCw, CloudDownload, Check } from 'lucide-react';

interface HeaderProps {
  user: User;
  doctorName?: string;
  currentDate?: Date;
  onLogout: () => void;
  onOpenSettings: () => void;
  onOpenStats?: () => void;
  clinics?: Clinic[];
  activeClinicId?: string;
  onClinicChange?: (clinicId: string | undefined) => void;
  // Offline Props
  isOnline?: boolean;
  offlinePendingCount?: number;
  onManualSync?: () => void;
  onDownloadOffline?: () => Promise<void>;
}

export const Header: React.FC<HeaderProps> = ({
  user, doctorName, currentDate, onLogout, onOpenSettings, onOpenStats,
  clinics, activeClinicId, onClinicChange,
  isOnline = true, offlinePendingCount = 0, onManualSync, onDownloadOffline
}) => {
  const [downloadingOffline, setDownloadingOffline] = useState(false);
  const [downloadDone, setDownloadDone] = useState(false);
  const activeClinic = clinics?.find(c => c.id === activeClinicId);
  const isDoctor = user.role === 'doctor';

  const handleDownloadOffline = async () => {
    if (!onDownloadOffline || downloadingOffline) return;
    setDownloadingOffline(true);
    setDownloadDone(false);
    try {
      await onDownloadOffline();
      setDownloadDone(true);
      setTimeout(() => setDownloadDone(false), 3000);
    } catch (e) {
      console.error('Offline download failed:', e);
    } finally {
      setDownloadingOffline(false);
    }
  };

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
        <span>{currentDate?.toLocaleDateString('en-GB', { timeZone: 'Africa/Cairo' })}</span>
      </div>
    </div>
  );

  return (
    <header className="bg-white shadow-sm border-b border-slate-200 sticky top-0 z-30">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3 flex items-center justify-between">

        {/* Left Side: Logo & Clinic Selector */}
        <div className="flex items-center gap-6">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-medical-50 text-medical-600 flex items-center justify-center">
              <Stethoscope size={20} />
            </div>
            <h1 className="text-xl font-bold text-slate-800 tracking-tight">MediScribe<span className="text-medical-600">AI</span></h1>
          </div>

          <div className="h-6 w-px bg-slate-200 hidden md:block"></div>

          {/* Clinic Selector */}
          <div className="hidden md:block">
            {clinicSelector}
          </div>
        </div>

        {/* Center: Offline Indicator */}
        <div className="hidden md:flex flex-1 justify-center">
          {!isOnline && (
            <div className="px-3 py-1 bg-red-100 text-red-700 rounded-full text-xs font-semibold flex items-center gap-2 animate-pulse">
              <div className="w-2 h-2 rounded-full bg-red-600"></div>
              You are offline
            </div>
          )}
          {isOnline && offlinePendingCount > 0 && (
            <button
              onClick={onManualSync}
              className="px-3 py-1 bg-amber-100 text-amber-800 rounded-full text-xs font-semibold flex items-center gap-2 hover:bg-amber-200 transition-colors"
            >
              <RefreshCw size={12} />
              Sync {offlinePendingCount} pending items
            </button>
          )}
        </div>

        {/* Right Side: Actions & Profile */}
        <div className="flex items-center gap-4">
          {/* ... existing right side code ... */}
          {onDownloadOffline && isOnline && (
            <button
              onClick={handleDownloadOffline}
              disabled={downloadingOffline}
              className={`p-2 rounded-lg transition-colors ${downloadDone
                  ? 'text-green-600 bg-green-50'
                  : downloadingOffline
                    ? 'text-slate-400 cursor-wait'
                    : 'text-slate-500 hover:text-medical-600 hover:bg-medical-50'
                }`}
              title={downloadDone ? 'Downloaded!' : downloadingOffline ? 'Downloading...' : 'Download patient data for offline use'}
            >
              {downloadDone ? <Check size={20} /> : downloadingOffline ? <RefreshCw size={20} className="animate-spin" /> : <CloudDownload size={20} />}
            </button>
          )}

          {onOpenStats && (
            <button onClick={onOpenStats} className="p-2 text-slate-500 hover:text-medical-600 hover:bg-medical-50 rounded-lg transition-colors" title="Stats">
              <TrendingUp size={20} />
            </button>
          )}

          <div className="flex items-center gap-3">
            <div className="text-right hidden sm:block">
              <div className="text-sm font-semibold text-slate-800">{doctorName || user.name}</div>
              <div className="text-xs text-slate-500 capitalize">{user.role}</div>
            </div>

            <button onClick={onOpenSettings} className="p-2 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-lg transition-colors">
              <Settings size={20} />
            </button>
            <button onClick={onLogout} className="p-2 text-red-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors" title="Log Out">
              <LogOut size={20} />
            </button>
          </div>
        </div>
      </div>
    </header>
  );
};
