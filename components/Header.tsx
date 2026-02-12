import React from 'react';
import { User } from '../types';
import { Stethoscope, Calendar, Settings, LogOut } from 'lucide-react';

interface HeaderProps {
  user: User;
  currentDate: Date;
  onLogout: () => void;
  onOpenSettings: () => void;
}

export const Header: React.FC<HeaderProps> = ({ user, currentDate, onLogout, onOpenSettings }) => {
  return (
    <header className="bg-white border-b border-slate-200 sticky top-0 z-10 shadow-sm">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div className="bg-medical-600 p-2 rounded-lg text-white">
             <Stethoscope size={20} />
          </div>
          <span className="font-bold text-xl text-slate-800">MediScribe AI</span>
        </div>
        
        <div className="flex items-center gap-6">
          <div className="hidden md:flex flex-col items-end">
            <span className="text-sm font-semibold text-slate-800">{user.name}</span>
            <div className="flex items-center gap-1 text-xs text-slate-500">
              <Calendar size={12} />
              <span>{currentDate.toLocaleDateString()}</span>
            </div>
          </div>
          <div className="flex items-center gap-2 border-l border-slate-200 pl-4 ml-2">
            <button 
              onClick={onOpenSettings}
              className="p-2 text-slate-500 hover:bg-slate-100 rounded-full transition-colors"
              title="Settings"
            >
              <Settings size={20} />
            </button>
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
    </header>
  );
};
