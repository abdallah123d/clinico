import React, { useState, useEffect } from 'react';
import { User, Clinic } from '../types';
import { dbService } from '../services/api';
import {
    Building2, DollarSign, Users, Search, Calendar, Loader2,
    TrendingUp, Phone, Hash, ChevronDown
} from 'lucide-react';
import { PatientProfilePanel } from './PatientProfilePanel';

interface HeadDashboardProps {
    user: User;
    clinics?: Clinic[];
    activeClinicId?: string;
}

export const HeadDashboard: React.FC<HeadDashboardProps> = ({ user, clinics, activeClinicId }) => {
    const [selectedClinicId, setSelectedClinicId] = useState<string>(activeClinicId || clinics?.[0]?.id || '');

    // Stats
    const [earningsDay, setEarningsDay] = useState<number>(0);
    const [earningsMonth, setEarningsMonth] = useState<number>(0);
    const [earningsYear, setEarningsYear] = useState<number>(0);
    const [patientsDay, setPatientsDay] = useState<number>(0);
    const [patientsMonth, setPatientsMonth] = useState<number>(0);
    const [patientsYear, setPatientsYear] = useState<number>(0);
    const [loadingStats, setLoadingStats] = useState(false);

    // Search
    const [searchType, setSearchType] = useState<'patient_id' | 'phone' | 'date'>('patient_id');
    const [searchValue, setSearchValue] = useState('');
    const [searchResults, setSearchResults] = useState<any[]>([]);
    const [searching, setSearching] = useState(false);
    const [expandedRecord, setExpandedRecord] = useState<number | null>(null);
    const [selectedPatientId, setSelectedPatientId] = useState<string | null>(null);
    const [selectedPatientName, setSelectedPatientName] = useState<string>('');

    // Update selectedClinicId when activeClinicId from header changes
    useEffect(() => {
        if (activeClinicId) setSelectedClinicId(activeClinicId);
    }, [activeClinicId]);

    // Fetch stats when clinic changes
    useEffect(() => {
        if (selectedClinicId) fetchStats();
    }, [selectedClinicId]);

    const fetchStats = async () => {
        if (!selectedClinicId) return;
        setLoadingStats(true);
        try {
            const today = new Date().toISOString().split('T')[0];
            const [eDay, eMonth, eYear, pDay, pMonth, pYear] = await Promise.all([
                dbService.getDoctorEarnings('day', today, selectedClinicId),
                dbService.getDoctorEarnings('month', today, selectedClinicId),
                dbService.getDoctorEarnings('year', today, selectedClinicId),
                dbService.getClinicPatientCount(selectedClinicId, 'day', today),
                dbService.getClinicPatientCount(selectedClinicId, 'month', today),
                dbService.getClinicPatientCount(selectedClinicId, 'year', today),
            ]);
            setEarningsDay(eDay?.total || 0);
            setEarningsMonth(eMonth?.total || 0);
            setEarningsYear(eYear?.total || 0);
            setPatientsDay(pDay?.count || 0);
            setPatientsMonth(pMonth?.count || 0);
            setPatientsYear(pYear?.count || 0);
        } catch (e) {
            console.error("Failed to fetch stats", e);
        } finally {
            setLoadingStats(false);
        }
    };

    const handleSearch = async () => {
        if (!searchValue.trim() || !selectedClinicId) return;
        setSearching(true);
        setSearchResults([]);
        setExpandedRecord(null);
        try {
            const patientId = searchType === 'patient_id' ? searchValue.trim() : '';
            const date = searchType === 'date' ? searchValue : undefined;
            const phone = searchType === 'phone' ? searchValue.trim() : undefined;

            const results = await dbService.getRecordsByPatientId(
                patientId, null, date, phone, selectedClinicId
            );
            setSearchResults(results || []);
        } catch (e) {
            console.error("Search error:", e);
        } finally {
            setSearching(false);
        }
    };

    const selectedClinic = clinics?.find(c => c.id === selectedClinicId);

    return (
        <div className="flex-1 overflow-auto p-4 md:p-6 max-w-7xl mx-auto w-full text-slate-100">
            {/* Title */}
            <div className="mb-6">
                <h1 className="text-2xl font-bold text-white">Head Dashboard</h1>
                <p className="text-sm text-slate-400 mt-1">
                    Overseeing {clinics?.length || 0} clinic{(clinics?.length || 0) !== 1 ? 's' : ''}
                </p>
            </div>

            {/* Clinic Selector (if not using header switcher) */}
            {clinics && clinics.length > 1 && (
                <div className="mb-6 flex items-center gap-3">
                    <Building2 size={18} className="text-slate-400" />
                    <div className="relative">
                        <select
                            value={selectedClinicId}
                            onChange={(e) => setSelectedClinicId(e.target.value)}
                            className="appearance-none bg-slate-800 border border-slate-700 rounded-lg pl-3 pr-8 py-2 text-sm font-medium text-white cursor-pointer focus:ring-2 focus:ring-indigo-500 outline-none shadow-sm"
                        >
                            {clinics.map(c => (
                                <option key={c.id} value={c.id}>{c.name}</option>
                            ))}
                        </select>
                        <ChevronDown size={14} className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                    </div>
                    {selectedClinic && (
                        <span className="text-xs text-slate-400">{selectedClinic.address}</span>
                    )}
                </div>
            )}

            {/* No clinics assigned */}
            {(!clinics || clinics.length === 0) && (
                <div className="text-center py-20 text-slate-400">
                    <Building2 size={48} className="mx-auto mb-4 opacity-50" />
                    <p className="text-lg font-medium">No clinics assigned yet</p>
                    <p className="text-sm mt-1">Ask a doctor to assign you as Head of their clinic.</p>
                </div>
            )}

            {selectedClinicId && (
                <>
                    {/* Stats Cards */}
                    <div className="grid grid-cols-2 md:grid-cols-3 gap-4 mb-6">
                        {/* Earnings Cards */}
                        <StatCard
                            icon={<DollarSign size={20} />}
                            label="Today's Earnings"
                            value={earningsDay.toLocaleString()}
                            color="emerald"
                            loading={loadingStats}
                        />
                        <StatCard
                            icon={<TrendingUp size={20} />}
                            label="Monthly Earnings"
                            value={earningsMonth.toLocaleString()}
                            color="blue"
                            loading={loadingStats}
                        />
                        <StatCard
                            icon={<TrendingUp size={20} />}
                            label="Yearly Earnings"
                            value={earningsYear.toLocaleString()}
                            color="purple"
                            loading={loadingStats}
                        />
                        {/* Patient Count Cards */}
                        <StatCard
                            icon={<Users size={20} />}
                            label="Patients Today"
                            value={String(patientsDay)}
                            color="amber"
                            loading={loadingStats}
                        />
                        <StatCard
                            icon={<Users size={20} />}
                            label="Patients This Month"
                            value={String(patientsMonth)}
                            color="sky"
                            loading={loadingStats}
                        />
                        <StatCard
                            icon={<Users size={20} />}
                            label="Patients This Year"
                            value={String(patientsYear)}
                            color="rose"
                            loading={loadingStats}
                        />
                    </div>

                    {/* Search Section */}
                    <div className="bg-slate-800 rounded-xl shadow-sm border border-slate-700 p-4 md:p-6">
                        <h2 className="text-lg font-semibold text-white mb-4 flex items-center gap-2">
                            <Search size={20} className="text-indigo-400" />
                            Patient Search
                        </h2>

                        <div className="flex flex-col sm:flex-row gap-3 mb-4">
                            {/* Search Type Selector */}
                            <div className="flex rounded-lg border border-slate-700 overflow-hidden">
                                {[
                                    { key: 'patient_id', label: 'Patient ID', icon: <Hash size={14} /> },
                                    { key: 'phone', label: 'Phone', icon: <Phone size={14} /> },
                                    { key: 'date', label: 'Date', icon: <Calendar size={14} /> },
                                ].map(opt => (
                                    <button
                                        key={opt.key}
                                        onClick={() => { setSearchType(opt.key as any); setSearchValue(''); }}
                                        className={`flex items-center gap-1 px-3 py-2 text-xs font-medium transition-colors ${searchType === opt.key
                                            ? 'bg-indigo-600 text-white'
                                            : 'bg-slate-700 text-slate-300 hover:bg-slate-600'
                                            }`}
                                    >
                                        {opt.icon} {opt.label}
                                    </button>
                                ))}
                            </div>

                            {/* Search Input */}
                            <div className="flex-1 flex gap-2">
                                <input
                                    type={searchType === 'date' ? 'date' : searchType === 'patient_id' ? 'number' : 'text'}
                                    value={searchValue}
                                    onChange={(e) => setSearchValue(e.target.value)}
                                    onKeyDown={(e) => e.key === 'Enter' && handleSearch()}
                                    placeholder={
                                        searchType === 'patient_id' ? 'Enter patient ID...' :
                                            searchType === 'phone' ? 'Enter phone number...' :
                                                'Select date...'
                                    }
                                    className="flex-1 px-3 py-2 bg-slate-700 border border-slate-600 rounded-lg text-sm text-white focus:ring-2 focus:ring-indigo-500 outline-none placeholder-slate-400"
                                />
                                <button
                                    onClick={handleSearch}
                                    disabled={searching || !searchValue.trim()}
                                    className="px-4 py-2 bg-indigo-600 text-white rounded-lg text-sm font-medium hover:bg-indigo-500 disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-1"
                                >
                                    {searching ? <Loader2 size={14} className="animate-spin" /> : <Search size={14} />}
                                    Search
                                </button>
                            </div>
                        </div>

                        {/* Search Results */}
                        {searchResults.length > 0 ? (
                            <div className="space-y-2 mt-4">
                                <p className="text-xs text-slate-400 mb-2">{searchResults.length} result(s) found</p>
                                {searchResults.map((record: any, idx: number) => (
                                    <div key={record.id || idx} className="border border-slate-700 rounded-lg overflow-hidden">
                                        {/* Collapsed Row */}
                                        <button
                                            onClick={() => {
                                                setExpandedRecord(expandedRecord === idx ? null : idx);
                                                setSelectedPatientId(record.patientId?.toString() || null);
                                                setSelectedPatientName(record.patientName || '');
                                            }}
                                            className="w-full flex items-center justify-between p-3 hover:bg-slate-700/50 transition-colors text-left bg-slate-800"
                                        >
                                            <div className="flex items-center gap-3">
                                                <span className="text-xs font-mono bg-slate-700 text-slate-300 px-2 py-0.5 rounded">
                                                    #{record.patientId}
                                                </span>
                                                <span className="text-sm font-medium text-white">{record.patientName || 'Unknown'}</span>
                                                {record.phoneNumber && (
                                                    <span className="text-xs text-slate-500">
                                                        {record.phoneNumber.replace('@c.us', '')}
                                                    </span>
                                                )}
                                            </div>
                                            <div className="flex items-center gap-2">
                                                <span className="text-xs text-slate-400">{record.date}</span>
                                                <span className={`text-[10px] px-2 py-0.5 rounded-full font-medium ${record.status === 'confirmed' ? 'bg-green-900/30 text-green-400' :
                                                    record.status === 'pending' ? 'bg-yellow-900/30 text-yellow-400' :
                                                        'bg-slate-700 text-slate-400'
                                                    }`}>
                                                    {record.status || 'N/A'}
                                                </span>
                                            </div>
                                        </button>

                                        {/* Expanded Details */}
                                        {expandedRecord === idx && (
                                            <div className="border-t border-slate-700 p-4 bg-slate-700/30 space-y-3">
                                                {record.history && (
                                                    <div>
                                                        <p className="text-[10px] font-bold text-slate-500 uppercase mb-1">History</p>
                                                        <p className="text-sm text-slate-300 whitespace-pre-wrap">{record.history}</p>
                                                    </div>
                                                )}
                                                {record.medications && (
                                                    <div>
                                                        <p className="text-[10px] font-bold text-slate-500 uppercase mb-1">Medications</p>
                                                        <p className="text-sm text-slate-300 whitespace-pre-wrap">{record.medications}</p>
                                                    </div>
                                                )}
                                                {record.instructions && (
                                                    <div>
                                                        <p className="text-[10px] font-bold text-slate-500 uppercase mb-1">Instructions</p>
                                                        <p className="text-sm text-slate-300 whitespace-pre-wrap">{record.instructions}</p>
                                                    </div>
                                                )}
                                            </div>
                                        )}
                                    </div>
                                ))}
                            </div>
                        ) : searching ? (
                            <div className="text-center py-8 text-slate-500">
                                <Loader2 size={24} className="animate-spin mx-auto mb-2" />
                                <p className="text-sm">Searching...</p>
                            </div>
                        ) : null}

                        {/* Patient Profile Panel (Read-only for Head) */}
                        {selectedPatientId && (
                            <div className="mt-6">
                                <PatientProfilePanel
                                    patientId={selectedPatientId}
                                    patientName={selectedPatientName}
                                    clinicId={selectedClinicId}
                                    mode="readonly"
                                    doctorId={selectedClinic?.doctorId}
                                />
                            </div>
                        )}
                    </div>
                </>
            )}
        </div>
    );
};

// Reusable Stat Card
interface StatCardProps {
    icon: React.ReactNode;
    label: string;
    value: string;
    color: 'emerald' | 'blue' | 'purple' | 'amber' | 'sky' | 'rose';
    loading?: boolean;
}

const colorMap: Record<string, { bg: string; text: string; icon: string }> = {
    emerald: { bg: 'bg-emerald-900/30', text: 'text-emerald-400', icon: 'text-emerald-400' },
    blue: { bg: 'bg-blue-900/30', text: 'text-blue-400', icon: 'text-blue-400' },
    purple: { bg: 'bg-purple-900/30', text: 'text-purple-400', icon: 'text-purple-400' },
    amber: { bg: 'bg-amber-900/30', text: 'text-amber-400', icon: 'text-amber-400' },
    sky: { bg: 'bg-sky-900/30', text: 'text-sky-400', icon: 'text-sky-400' },
    rose: { bg: 'bg-rose-900/30', text: 'text-rose-400', icon: 'text-rose-400' },
};

const StatCard: React.FC<StatCardProps> = ({ icon, label, value, color, loading }) => {
    const c = colorMap[color];
    return (
        <div className={`${c.bg} rounded-xl p-4 border border-slate-700/50`}>
            <div className="flex items-center gap-2 mb-2">
                <span className={c.icon}>{icon}</span>
                <span className="text-xs font-medium text-slate-400">{label}</span>
            </div>
            {loading ? (
                <Loader2 size={20} className="animate-spin text-slate-500" />
            ) : (
                <p className={`text-2xl font-bold ${c.text}`}>{value}</p>
            )}
        </div>
    );
};
