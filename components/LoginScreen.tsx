import React, { useState } from 'react';
import { User } from '../types';
import { authService } from '../services/api';
import { Settings, Stethoscope, UserCog } from 'lucide-react';
import { SettingsModal } from './SettingsModal';

interface LoginScreenProps {
  onLoginSuccess: (user: User) => void;
}

export const LoginScreen: React.FC<LoginScreenProps> = ({ onLoginSuccess }) => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [role, setRole] = useState<'doctor' | 'receptionist'>('doctor'); // Default to doctor
  const [authError, setAuthError] = useState<string | null>(null);
  const [showSettings, setShowSettings] = useState(false);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setAuthError(null);
    try {
      // Authenticate with Supabase
      const { user: loggedInUser, error } = await authService.signIn(email, password);
      
      if (error) {
        setAuthError(error);
      } else if (loggedInUser) {
        // Inject the selected role into the user object (Context-based role)
        const userWithRole = { ...loggedInUser, role };
        onLoginSuccess(userWithRole);
      }
    } catch (err) {
      setAuthError("An unexpected error occurred");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-50 px-4">
      {showSettings && <SettingsModal onClose={() => setShowSettings(false)} />}
      
      <div className="max-w-md w-full bg-white rounded-xl shadow-lg p-8 border border-slate-200 relative">
        
        <button 
          onClick={() => setShowSettings(true)}
          className="absolute top-4 right-4 p-2 text-slate-400 hover:text-slate-600 hover:bg-slate-50 rounded-full transition-colors"
          title="Open Settings"
        >
          <Settings size={20} />
        </button>

        <div className="flex flex-col items-center mb-6">
           <div className={`w-16 h-16 rounded-full flex items-center justify-center mb-4 transition-colors ${role === 'doctor' ? 'bg-medical-100 text-medical-600' : 'bg-purple-100 text-purple-600'}`}>
              {role === 'doctor' ? <Stethoscope size={32} /> : <UserCog size={32} />}
           </div>
           <h1 className="text-2xl font-bold text-slate-800">MediScribe AI</h1>
           <p className="text-slate-500">{role === 'doctor' ? 'Doctor Portal' : 'Receptionist Portal'}</p>
        </div>
        
        {/* Role Selector */}
        <div className="bg-slate-100 p-1 rounded-lg flex mb-6">
            <button 
                type="button"
                onClick={() => setRole('doctor')}
                className={`flex-1 py-2 text-sm font-semibold rounded-md flex items-center justify-center gap-2 transition-all ${role === 'doctor' ? 'bg-white text-medical-700 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}
            >
                <Stethoscope size={16} /> Doctor
            </button>
            <button 
                type="button"
                onClick={() => setRole('receptionist')}
                className={`flex-1 py-2 text-sm font-semibold rounded-md flex items-center justify-center gap-2 transition-all ${role === 'receptionist' ? 'bg-white text-purple-700 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}
            >
                <UserCog size={16} /> Receptionist
            </button>
        </div>
        
        <form onSubmit={handleLogin} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Email Address</label>
            <input 
              type="email" 
              required 
              className={`w-full px-4 py-2 border rounded-lg focus:ring-2 outline-none transition ${role === 'doctor' ? 'border-slate-300 focus:ring-medical-500' : 'border-slate-300 focus:ring-purple-500'}`}
              placeholder="user@hospital.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Password</label>
            <input 
              type="password" 
              required 
              className={`w-full px-4 py-2 border rounded-lg focus:ring-2 outline-none transition ${role === 'doctor' ? 'border-slate-300 focus:ring-medical-500' : 'border-slate-300 focus:ring-purple-500'}`}
              placeholder="••••••••"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>
          
          {authError && (
            <div className="p-3 bg-red-50 text-red-600 text-sm rounded-lg flex flex-col gap-1">
              <span>{authError}</span>
              {authError.includes('Supabase not configured') && (
                  <button type="button" onClick={() => setShowSettings(true)} className="text-xs underline font-bold text-left hover:text-red-800">
                      Open Settings to Configure
                  </button>
              )}
            </div>
          )}

          <button 
            type="submit" 
            disabled={loading}
            className={`w-full font-semibold py-3 rounded-lg transition-colors flex items-center justify-center gap-2 text-white ${role === 'doctor' ? 'bg-medical-600 hover:bg-medical-700' : 'bg-purple-600 hover:bg-purple-700'}`}
          >
            {loading ? 'Signing in...' : `Sign In as ${role === 'doctor' ? 'Doctor' : 'Receptionist'}`}
          </button>
        </form>
        
        <div className="mt-6 pt-6 border-t border-slate-100">
           <p className="text-xs text-center text-slate-400">
             Ensure you have configured Supabase via the Settings menu.
           </p>
        </div>
      </div>
    </div>
  );
};
