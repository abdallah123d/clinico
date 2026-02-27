import React, { useState } from 'react';
import { Appointment, User as AppUser } from '../types';
import { Calendar, CheckCircle, Clock, XCircle, User, Phone, ChevronRight, Loader2, Search, X, RefreshCw, MessageCircle, ClipboardList } from 'lucide-react';
import { generateWhatsAppMessage, DEFAULT_WHATSAPP_TEMPLATE } from '../utils/whatsapp';
import { dbService } from '../services/api';
import { getSupabaseClient } from '../services/supabaseAuth';
import { formatPhoneForWA } from '../utils/helpers';

interface AppointmentSidebarProps {
  appointments: Appointment[];
  isLoading: boolean;
  onSelectAppointment: (appointment: Appointment) => void;
  selectedAppointmentId?: string;
  onRefresh: () => void;
  user?: AppUser;
  clinicId?: string;
  selectedDate?: Date;
  onOpenManager?: () => void;
}

export const AppointmentSidebar: React.FC<AppointmentSidebarProps> = React.memo(({
  appointments,
  isLoading,
  onSelectAppointment,
  selectedAppointmentId,
  onRefresh,
  user,
  clinicId,
  selectedDate,
  onOpenManager
}) => {
  const [searchTerm, setSearchTerm] = useState('');

  // Calculate Counts
  const pendingCount = React.useMemo(() => appointments.filter(a => a.status === 'pending').length, [appointments]);
  const completedCount = React.useMemo(() => appointments.filter(a => a.status === 'completed').length, [appointments]);

  const getStatusStyle = (status: string) => {
    switch (status) {
      case 'completed':
        return 'border-l-4 border-green-500 bg-green-50/50';
      case 'cancelled':
        return 'border-l-4 border-red-500 bg-red-50/50 opacity-70';
      case 'pending':
      default:
        return 'border-l-4 border-amber-400 bg-white';
    }
  };

  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'completed':
        return <CheckCircle size={14} className="text-green-600" />;
      case 'cancelled':
        return <XCircle size={14} className="text-red-600" />;
      default:
        return <Clock size={14} className="text-amber-500" />;
    }
  };

  // Filter appointments based on search term
  const filteredAppointments = React.useMemo(() => appointments.filter(apt => {
    const term = searchTerm.toLowerCase().trim();
    if (!term) return true;
    return (
      apt.name.toLowerCase().includes(term) ||
      apt.phoneNumber.includes(term) ||
      apt.patientId.toString().includes(term)
    );
  }), [appointments, searchTerm]);

  return (
    <section className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden flex flex-col h-[550px]">

      {/* Header with Stats */}
      <div className="p-4 border-b border-slate-100 bg-slate-50 space-y-3">
        <div className="flex justify-between items-center mb-1">
          <h2 className="font-semibold text-slate-800 flex items-center gap-2">
            <Calendar size={18} className="text-medical-600" />
            Schedule
          </h2>
          <div className="flex items-center gap-2">
            {onOpenManager && (
              <button
                onClick={onOpenManager}
                className="px-2 py-1 text-xs font-semibold bg-violet-100 text-violet-700 hover:bg-violet-200 border border-violet-200 rounded-full transition-colors flex items-center gap-1"
                title="Manage Appointments"
              >
                <ClipboardList size={12} />
                Manage
              </button>
            )}
            <span className="text-xs bg-slate-200 px-2 py-1 rounded-full text-slate-600 font-medium">
              Total: {appointments.length}
            </span>
            <button
              onClick={onRefresh}
              disabled={isLoading}
              className="p-1 text-slate-500 hover:text-medical-600 hover:bg-white rounded-full transition-all"
              title="Refresh Schedule"
            >
              <RefreshCw size={14} className={isLoading ? "animate-spin" : ""} />
            </button>
          </div>
        </div>

        {/* Counters */}
        <div className="flex gap-2 text-xs">
          <div className="flex-1 bg-amber-50 border border-amber-100 p-2 rounded text-center flex items-center justify-center gap-1 text-amber-800 font-semibold">
            <Clock size={12} /> Pending: {pendingCount}
          </div>
          <div className="flex-1 bg-green-50 border border-green-100 p-2 rounded text-center flex items-center justify-center gap-1 text-green-800 font-semibold">
            <CheckCircle size={12} /> Done: {completedCount}
          </div>
        </div>

        {/* Search Input */}
        <div className="relative">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            placeholder="Search name, phone..."
            className="w-full pl-9 pr-8 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-medical-500 bg-white placeholder:text-slate-400"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
          {searchTerm && (
            <button
              onClick={() => setSearchTerm('')}
              className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-1"
            >
              <X size={14} />
            </button>
          )}
        </div>
      </div>

      {/* Appointment List */}
      <div className="flex-1 overflow-y-auto p-3 space-y-3">
        {isLoading ? (
          <div className="flex flex-col items-center justify-center h-40 text-slate-400 gap-2">
            <Loader2 size={24} className="animate-spin text-medical-500" />
            <span className="text-xs">Loading schedule...</span>
          </div>
        ) : filteredAppointments.length === 0 ? (
          <div className="text-center py-8 text-slate-400 text-sm">
            {appointments.length === 0 ? "No appointments found." : "No matching appointments."}
          </div>
        ) : (
          filteredAppointments.map((apt) => (
            <div
              key={apt.id}
              onClick={() => onSelectAppointment(apt)}
              className={`relative p-3 rounded-lg shadow-sm border border-slate-200 cursor-pointer transition-all hover:shadow-md ${getStatusStyle(apt.status)} ${selectedAppointmentId === apt.id ? 'ring-2 ring-medical-400' : ''}`}
            >
              <div className="flex justify-between items-start mb-1">
                <span className="text-xs font-bold font-mono text-slate-500">{apt.time}</span>
                <div className="flex items-center gap-1 text-xs capitalize font-medium">
                  {getStatusIcon(apt.status)}
                  <span className={`${apt.status === 'completed' ? 'text-green-700' : apt.status === 'cancelled' ? 'text-red-700' : 'text-amber-700'}`}>
                    {apt.status}
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-2 mb-1">
                <User size={14} className="text-slate-400" />
                <h3 className="font-semibold text-slate-800 text-sm truncate">{apt.name}</h3>
              </div>

              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Phone size={14} className="text-slate-400" />
                  <p className="text-xs text-slate-600 font-mono">{apt.phoneNumber}</p>
                </div>

                {apt.phoneNumber && (
                  <button
                    onClick={async (e) => {
                      e.stopPropagation();
                      const cleanPhone = formatPhoneForWA(apt.phoneNumber);
                      let doctorName = user?.name || 'Doctor';
                      try {
                        if (user?.id) {
                          const profile = await dbService.getDoctorProfileInfo(user.id);
                          if (profile && profile.found && profile.name) {
                            doctorName = profile.name;
                          }
                        }
                      } catch (e) {
                        console.warn('Could not fetch doctor display name', e);
                      }

                      let currentClinic;
                      if (user && user.clinics && clinicId) {
                        currentClinic = user.clinics.find(c => c.id === clinicId);
                      }

                      // Fetch medications/instructions to pre-fill the WhatsApp template
                      let fetchedMedications = '';
                      let fetchedInstructions = '';
                      try {
                        const records = await dbService.getRecordsByPatientId(apt.patientId, user.id);
                        if (records && records.length > 0) {
                          const latestRecord = records.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())[0];
                          fetchedMedications = latestRecord.medications || '';
                          fetchedInstructions = latestRecord.instructions || '';
                        }
                      } catch (err) {
                        console.warn("Could not fetch records for WhatsApp", err);
                      }

                      const safeDate = selectedDate ? new Date(selectedDate).toLocaleDateString('en-GB', { timeZone: 'Africa/Cairo' }) : new Date().toLocaleDateString('en-GB', { timeZone: 'Africa/Cairo' });

                      const template = currentClinic?.whatsapp_template || DEFAULT_WHATSAPP_TEMPLATE;
                      const msg = generateWhatsAppMessage(template, {
                        doctorName: doctorName,
                        clinicName: currentClinic?.name,
                        date: safeDate,
                        patientName: apt.name,
                        clinicPhone: currentClinic?.phone,
                        clinicAddress: currentClinic?.address,
                        medications: fetchedMedications,
                        instructions: fetchedInstructions
                      });

                      window.open(`https://wa.me/${cleanPhone}?text=${encodeURIComponent(msg)}`, '_blank');
                    }}
                    className="p-1.5 text-green-600 hover:bg-green-50 rounded-full transition-colors flex items-center justify-center border border-green-100/50 bg-green-50/30"
                    title="Send WhatsApp Message"
                  >
                    <MessageCircle size={14} />
                  </button>
                )}
              </div>

              {selectedAppointmentId === apt.id && (
                <div className="absolute right-2 bottom-2 text-medical-600 opacity-20">
                  <ChevronRight size={32} />
                </div>
              )}
            </div>
          ))
        )}
      </div>
    </section>
  );
});