import React, { useState } from 'react';
import { Search, Loader2, MessageCircle, ChevronDown, ChevronRight } from 'lucide-react';
import { dbService } from '../services/api';
import { PatientRecord, User } from '../types';
import { formatPhoneForDisplay, formatPhoneForWA, formatEgyptDate } from '../utils/helpers';
import toast from 'react-hot-toast';

interface PatientSearchProps {
  user: User;
  onSelectRecord: (record: PatientRecord) => void;
  clinicId?: string;
}

export const PatientSearch: React.FC<PatientSearchProps> = ({ user, onSelectRecord, clinicId }) => {
  const [isExpanded, setIsExpanded] = useState(false);
  const [searchId, setSearchId] = useState('');
  const [searchName, setSearchName] = useState('');
  const [searchDate, setSearchDate] = useState('');
  const [searchPhone, setSearchPhone] = useState('');
  const [searchResults, setSearchResults] = useState<PatientRecord[]>([]);
  const [searching, setSearching] = useState(false);

  const handlePatientSearch = async (e: React.FormEvent) => {
    e.preventDefault();

    const idTrimmed = searchId.trim();
    const nameTrimmed = searchName.trim();
    const dateTrimmed = searchDate.trim();
    const phoneTrimmed = searchPhone.trim();

    if (!idTrimmed && !nameTrimmed && !dateTrimmed && !phoneTrimmed) {
      toast.error("Please enter a Patient ID, Name, Date, or Phone Number.");
      return;
    }

    // Validate Integer if ID is provided
    if (idTrimmed) {
      const idInt = parseInt(idTrimmed, 10);
      if (isNaN(idInt) || !/^\d+$/.test(idTrimmed)) {
        toast.error("Patient ID must be a valid integer number.");
        return;
      }
    }

    setSearching(true);
    try {
      // Doctor: search by doctor_id. Receptionist: search by clinic_id only (doctorId = null).
      const targetDoctorId = user?.role === 'doctor' ? user.id : null;

      const records = await dbService.getRecordsByPatientId(idTrimmed, targetDoctorId, dateTrimmed, phoneTrimmed, clinicId, nameTrimmed);
      setSearchResults(records);

      // If searching by specific ID and found data, let the user know, but let them click to select.
      // Alternatively, you could auto-select the first one here if desired.
      if (idTrimmed && records.length > 0) {
        onSelectRecord(records[0]);
      } else if (idTrimmed && records.length === 0) {
        // Notify parent about a "new" patient scenario? 
        // For now we just show empty results, user can manually start new form
      }

    } catch (err) {
      console.error(err);
      toast.error("Failed to retrieve records. Check Webhook configuration.");
    } finally {
      setSearching(false);
    }
  };

  return (
    <section className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden transition-all duration-300">
      <button
        type="button"
        onClick={() => setIsExpanded(!isExpanded)}
        className="w-full flex items-center justify-between p-4 sm:p-5 bg-slate-50 hover:bg-slate-100 transition-colors"
      >
        <h2 className="text-lg font-semibold text-slate-800 flex items-center gap-2">
          <Search size={18} className="text-indigo-500" />
          Patient Search
        </h2>
        <div className="flex items-center gap-2">
          {searchResults.length > 0 && !isExpanded && (
            <span className="text-[10px] bg-indigo-100 text-indigo-700 px-2 py-0.5 rounded-full font-bold">
              {searchResults.length} results
            </span>
          )}
          {isExpanded ? <ChevronDown size={18} className="text-slate-400" /> : <ChevronRight size={18} className="text-slate-400" />}
        </div>
      </button>

      {isExpanded && (
        <div className="p-4 sm:p-5 border-t border-slate-100 animate-in fade-in slide-in-from-top-2 duration-200">
          <form onSubmit={handlePatientSearch} className="flex flex-col gap-2">
            <input
              type="number"
              placeholder="Patient ID (e.g. 1001)"
              className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-medical-500 outline-none text-sm appearance-none"
              value={searchId}
              onChange={(e) => setSearchId(e.target.value)}
            />
            <input
              type="text"
              placeholder="Patient Name"
              className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-medical-500 outline-none text-sm"
              value={searchName}
              onChange={(e) => setSearchName(e.target.value)}
            />
            <input
              type="text"
              placeholder="Phone Number"
              className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-medical-500 outline-none text-sm"
              value={searchPhone}
              onChange={(e) => setSearchPhone(e.target.value)}
            />
            <div className="flex gap-2">
              <input
                type="date"
                className="flex-1 px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-medical-500 outline-none text-sm text-slate-600"
                value={searchDate}
                onChange={(e) => setSearchDate(e.target.value)}
              />
              <button
                type="submit"
                disabled={searching}
                className="bg-slate-800 text-white px-4 py-2 rounded-lg hover:bg-slate-900 transition-colors flex items-center justify-center min-w-[80px]"
              >
                {searching ? <Loader2 size={16} className="animate-spin" /> : 'Find'}
              </button>
            </div>
          </form>

          <div className="mt-6 space-y-4 max-h-[400px] overflow-y-auto pr-1">
            {searchResults.length > 0 ? (
              searchResults.map(record => (
                <div
                  key={record.id || Math.random()}
                  onClick={() => onSelectRecord(record)}
                  className="p-4 bg-slate-50 rounded-lg border border-slate-200 text-sm hover:bg-medical-50 hover:border-medical-200 cursor-pointer transition-all group"
                >
                  <div className="flex justify-between items-start mb-2">
                    <div className="flex flex-col">
                      <span className="font-bold text-slate-800 text-base group-hover:text-medical-700">
                        {record.patientName || 'Unknown Name'}
                      </span>
                      <span className="text-sm font-medium text-slate-500">
                        {record.date ? formatEgyptDate(record.date) : 'No Date'}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      {record.phoneNumber && (
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            const cleanPhone = formatPhoneForWA(record.phoneNumber);
                            window.open(`https://wa.me/${cleanPhone}`, '_blank');
                          }}
                          className="p-1 text-green-600 hover:bg-green-50 rounded transition-colors"
                          title="Send WhatsApp Message"
                        >
                          <MessageCircle size={14} />
                        </button>
                      )}
                      {record.status && <span className="text-xs px-2 py-1 bg-green-100 text-green-700 rounded-full">{record.status}</span>}
                    </div>
                  </div>
                  <div className="text-xs text-slate-400 mb-2 font-mono">ID: {record.patientId}</div>

                  <div className="space-y-2">
                    {record.history && <p><strong className="text-slate-600">History:</strong> <span className="text-slate-500 line-clamp-2">{record.history}</span></p>}
                    {record.medications && <p><strong className="text-slate-600">Meds:</strong> <span className="text-slate-500 line-clamp-2">{record.medications}</span></p>}
                  </div>
                </div>
              ))
            ) : (
              <div className="text-center py-8 text-slate-400 text-sm">
                {searchId || searchName || searchPhone || searchDate ? (searching ? 'Searching...' : 'No records found.') : 'Enter search criteria to view records.'}
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
};
