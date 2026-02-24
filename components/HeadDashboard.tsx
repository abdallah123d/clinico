import React, { useState, useEffect } from 'react';
import { User, Clinic } from '../types';
import { dbService } from '../services/api';
import {
    Building2, DollarSign, Users, Search, Calendar, Loader2,
    TrendingUp, Phone, Hash, ChevronDown, Activity, AlertCircle, Clock,
    CreditCard, Receipt, Plus, Trash2
} from 'lucide-react';
import { PatientProfilePanel } from './PatientProfilePanel';
import {
    LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
    PieChart, Pie, Cell, BarChart, Bar, Legend
} from 'recharts';

interface HeadDashboardProps {
    user: User;
    clinics?: Clinic[];
    activeClinicId?: string;
}

export const HeadDashboard: React.FC<HeadDashboardProps> = ({ user, clinics, activeClinicId }) => {
    const [selectedClinicId, setSelectedClinicId] = useState<string>(activeClinicId || clinics?.[0]?.id || '');

    // Advanced Analytics State
    const [analyticsData, setAnalyticsData] = useState<any>(null);
    const [loadingStats, setLoadingStats] = useState(false);

    // Accounting Ledger States
    const [debtors, setDebtors] = useState<any[]>([]);
    const [expenses, setExpenses] = useState<any[]>([]);
    const [loadingLedgers, setLoadingLedgers] = useState(false);

    // Modals
    const [showExpensesModal, setShowExpensesModal] = useState(false);
    const [showDebtorsModal, setShowDebtorsModal] = useState(false);

    // Custom Date Range
    const [startDate, setStartDate] = useState<string>(() => {
        const d = new Date();
        d.setDate(1); // First of the current month
        return d.toISOString().split('T')[0];
    });
    const [endDate, setEndDate] = useState<string>(() => new Date().toISOString().split('T')[0]);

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

    // Fetch stats when clinic or dates change
    useEffect(() => {
        if (selectedClinicId && startDate && endDate) fetchStats();
    }, [selectedClinicId, startDate, endDate]);

    const fetchStats = async () => {
        if (!selectedClinicId || !startDate || !endDate) return;
        setLoadingStats(true);
        setLoadingLedgers(true);
        try {
            const data = await dbService.getClinicAnalytics(selectedClinicId, startDate, endDate);
            if (data && data.success) {
                setAnalyticsData(data);
            }

            // Also fetch debtors for the panel
            const debtorsData = await dbService.getClinicDebtors(selectedClinicId);
            setDebtors(debtorsData || []);

            // Fetch expenses
            const expensesData = await dbService.getClinicExpenses(selectedClinicId);
            setExpenses(expensesData || []);

        } catch (e) {
            console.error("Failed to fetch stats/ledgers", e);
        } finally {
            setLoadingStats(false);
            setLoadingLedgers(false);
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

    // Chart Colors
    const COLORS = ['#0088FE', '#00C49F', '#FFBB28', '#FF8042', '#8884d8'];

    return (
        <div className="flex-1 overflow-auto p-4 md:p-6 max-w-7xl mx-auto w-full text-slate-100">
            {/* Title & Controls */}
            <div className="mb-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div>
                    <h1 className="text-2xl font-bold text-white">Head Dashboard</h1>
                    <p className="text-sm text-slate-400 mt-1">
                        Overseeing {clinics?.length || 0} clinic{(clinics?.length || 0) !== 1 ? 's' : ''}
                    </p>
                </div>

                <div className="flex flex-wrap gap-3">
                    {/* Custom Date Range Picker */}
                    <div className="flex items-center gap-2 bg-slate-800 border border-slate-700 rounded-lg p-1">
                        <input
                            type="date"
                            value={startDate}
                            onChange={(e) => setStartDate(e.target.value)}
                            className="bg-transparent text-sm text-white px-2 py-1 outline-none cursor-pointer"
                        />
                        <span className="text-slate-500 text-sm">to</span>
                        <input
                            type="date"
                            value={endDate}
                            onChange={(e) => setEndDate(e.target.value)}
                            max={new Date().toISOString().split('T')[0]}
                            className="bg-transparent text-sm text-white px-2 py-1 outline-none cursor-pointer"
                        />
                    </div>

                    {/* Clinic Selector */}
                    {clinics && clinics.length > 1 && (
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
                    )}
                </div>
            </div>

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
                    {/* 1. Metric Cards Row */}
                    <div className="grid grid-cols-2 lg:grid-cols-6 gap-4 mb-6">
                        <StatCard
                            icon={<DollarSign size={20} />}
                            label="Total Revenue"
                            value={analyticsData?.metrics?.total_revenue?.toLocaleString() || '0'}
                            color="blue"
                            loading={loadingStats}
                        />
                        <StatCard
                            icon={<DollarSign size={20} />}
                            label="Total Expenses"
                            value={analyticsData?.metrics?.total_expenses?.toLocaleString() || '0'}
                            color="rose"
                            loading={loadingStats}
                        />
                        <StatCard
                            icon={<DollarSign size={20} />}
                            label="Net Profit"
                            value={analyticsData?.metrics?.net_profit?.toLocaleString() || '0'}
                            color="emerald"
                            loading={loadingStats}
                        />
                        <StatCard
                            icon={<TrendingUp size={20} />}
                            label="Avg. Daily Rev"
                            value={analyticsData?.metrics?.avg_daily_revenue?.toLocaleString() || '0'}
                            color="blue"
                            loading={loadingStats}
                        />
                        <StatCard
                            icon={<AlertCircle size={20} />}
                            label="Cancellation %"
                            value={`${analyticsData?.metrics?.cancellation_rate || 0}%`}
                            color="amber"
                            loading={loadingStats}
                        />
                        <StatCard
                            icon={<Users size={20} />}
                            label="Appointments"
                            value={analyticsData?.metrics?.total_appointments?.toLocaleString() || '0'}
                            color="purple"
                            loading={loadingStats}
                        />
                    </div>

                    {/* 2. Charts Row */}
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-6">
                        {/* Revenue Trend */}
                        <div className="bg-slate-800 rounded-xl p-4 border border-slate-700 shadow-sm min-h-[300px]">
                            <h3 className="text-sm font-semibold text-slate-300 mb-4 flex items-center gap-2">
                                <Activity size={16} className="text-indigo-400" />
                                Revenue Trend
                            </h3>
                            {loadingStats ? (
                                <div className="h-64 flex items-center justify-center"><Loader2 className="animate-spin text-slate-500" /></div>
                            ) : (
                                <div className="h-64 w-full">
                                    <ResponsiveContainer width="100%" height="100%">
                                        <LineChart data={analyticsData?.revenue_trend || []}>
                                            <CartesianGrid strokeDasharray="3 3" stroke="#374151" />
                                            <XAxis dataKey="date" stroke="#94a3b8" tick={{ fontSize: 12 }} tickFormatter={(val) => val.slice(5)} />
                                            <YAxis stroke="#94a3b8" tick={{ fontSize: 12 }} />
                                            <Tooltip
                                                contentStyle={{ backgroundColor: '#1e293b', border: 'none', borderRadius: '8px' }}
                                                itemStyle={{ color: '#e2e8f0' }}
                                            />
                                            <Line type="monotone" dataKey="revenue" stroke="#34d399" strokeWidth={2} dot={false} activeDot={{ r: 6 }} name="Revenue" />
                                        </LineChart>
                                    </ResponsiveContainer>
                                </div>
                            )}
                        </div>

                        {/* Peak Hours & Status Mix */}
                        <div className="bg-slate-800 rounded-xl p-4 border border-slate-700 shadow-sm min-h-[300px]">
                            <h3 className="text-sm font-semibold text-slate-300 mb-4 flex items-center gap-2">
                                <Clock size={16} className="text-orange-400" />
                                Peak Hours (Activity)
                            </h3>
                            {loadingStats ? (
                                <div className="h-64 flex items-center justify-center"><Loader2 className="animate-spin text-slate-500" /></div>
                            ) : (
                                <div className="h-64 w-full">
                                    <ResponsiveContainer width="100%" height="100%">
                                        <BarChart data={analyticsData?.peak_hours || []}>
                                            <CartesianGrid strokeDasharray="3 3" stroke="#374151" vertical={false} />
                                            <XAxis dataKey="hour" stroke="#94a3b8" tick={{ fontSize: 12 }} tickFormatter={(val) => `${val}:00`} />
                                            <YAxis stroke="#94a3b8" tick={{ fontSize: 12 }} />
                                            <Tooltip
                                                contentStyle={{ backgroundColor: '#1e293b', border: 'none', borderRadius: '8px' }}
                                                cursor={{ fill: '#334155' }}
                                            />
                                            <Bar dataKey="appointments" fill="#818cf8" radius={[4, 4, 0, 0]} name="Appointments" />
                                        </BarChart>
                                    </ResponsiveContainer>
                                </div>
                            )}
                        </div>
                    </div>

                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-6">
                        {/* Status Breakdown */}
                        <div className="bg-slate-800 rounded-xl p-4 border border-slate-700 shadow-sm min-h-[300px]">
                            <h3 className="text-sm font-semibold text-slate-300 mb-4 flex items-center gap-2">
                                <PieChart size={16} className="text-sky-400" />
                                Appointment Status
                            </h3>
                            {loadingStats ? (
                                <div className="h-64 flex items-center justify-center"><Loader2 className="animate-spin text-slate-500" /></div>
                            ) : (
                                <div className="h-64 w-full flex items-center justify-center">
                                    <ResponsiveContainer width="100%" height="100%">
                                        <PieChart>
                                            <Pie
                                                data={analyticsData?.status_breakdown || []}
                                                cx="50%"
                                                cy="50%"
                                                innerRadius={60}
                                                outerRadius={80}
                                                paddingAngle={5}
                                                dataKey="value"
                                            >
                                                {(analyticsData?.status_breakdown || []).map((entry: any, index: number) => (
                                                    <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                                                ))}
                                            </Pie>
                                            <Tooltip contentStyle={{ backgroundColor: '#1e293b', border: 'none', borderRadius: '8px' }} />
                                            <Legend verticalAlign="bottom" height={36} iconType="circle" />
                                        </PieChart>
                                    </ResponsiveContainer>
                                </div>
                            )}
                        </div>

                        {/* Search Section (Retained) */}
                        <div className="bg-slate-800 rounded-xl shadow-sm border border-slate-700 p-4 md:p-6">
                            <h2 className="text-lg font-semibold text-white mb-4 flex items-center gap-2">
                                <Search size={20} className="text-indigo-400" />
                                Patient Database Search
                            </h2>

                            <div className="flex flex-col sm:flex-row gap-3 mb-4">
                                {/* Search Type Selector */}
                                <div className="flex rounded-lg border border-slate-700 overflow-hidden shrink-0">
                                    {[
                                        { key: 'patient_id', label: 'ID', icon: <Hash size={14} /> },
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
                    </div>

                    {/* Quick Access Accounting Actions */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-6">
                        <button
                            onClick={() => setShowDebtorsModal(true)}
                            className="bg-slate-800 hover:bg-slate-700 transition-colors p-4 rounded-xl border border-rose-900/50 flex flex-col items-center justify-center gap-3 shadow-sm group"
                        >
                            <div className="bg-rose-500/10 p-4 rounded-full group-hover:bg-rose-500/20 transition-colors">
                                <CreditCard size={32} className="text-rose-400" />
                            </div>
                            <div className="text-center">
                                <h3 className="font-semibold text-white">Pending Payments</h3>
                                <p className="text-sm text-rose-400 mt-1">{debtors.length} patient(s) need payment follow-up</p>
                            </div>
                        </button>

                        <button
                            onClick={() => setShowExpensesModal(true)}
                            className="bg-slate-800 hover:bg-slate-700 transition-colors p-4 rounded-xl border border-sky-900/50 flex flex-col items-center justify-center gap-3 shadow-sm group"
                        >
                            <div className="bg-sky-500/10 p-4 rounded-full group-hover:bg-sky-500/20 transition-colors">
                                <Receipt size={32} className="text-sky-400" />
                            </div>
                            <div className="text-center">
                                <h3 className="font-semibold text-white">Manage Expenses</h3>
                                <p className="text-sm text-slate-400 mt-1">Track one-off and monthly operations costs</p>
                            </div>
                        </button>
                    </div>
                </>
            )}

            {/* Modals */}
            {showDebtorsModal && (
                <DebtorsModal
                    isOpen={showDebtorsModal}
                    onClose={() => setShowDebtorsModal(false)}
                    debtors={debtors}
                    loading={loadingLedgers}
                />
            )}

            {showExpensesModal && (
                <ExpenseModal
                    isOpen={showExpensesModal}
                    onClose={() => setShowExpensesModal(false)}
                    clinicId={selectedClinicId}
                    expenses={expenses}
                    fetchExpenses={fetchStats} /* Re-fetch all to update net profit */
                    loading={loadingLedgers}
                />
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
    subtext?: string;
}

const colorMap: Record<string, { bg: string; text: string; icon: string }> = {
    emerald: { bg: 'bg-emerald-900/30', text: 'text-emerald-400', icon: 'text-emerald-400' },
    blue: { bg: 'bg-blue-900/30', text: 'text-blue-400', icon: 'text-blue-400' },
    purple: { bg: 'bg-purple-900/30', text: 'text-purple-400', icon: 'text-purple-400' },
    amber: { bg: 'bg-amber-900/30', text: 'text-amber-400', icon: 'text-amber-400' },
    sky: { bg: 'bg-sky-900/30', text: 'text-sky-400', icon: 'text-sky-400' },
    rose: { bg: 'bg-rose-900/30', text: 'text-rose-400', icon: 'text-rose-400' },
};

const StatCard: React.FC<StatCardProps> = ({ icon, label, value, color, loading, subtext }) => {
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
                <>
                    <p className={`text-2xl font-bold ${c.text}`}>{value}</p>
                    {subtext && <p className="text-[10px] text-slate-400 mt-1">{subtext}</p>}
                </>
            )}
        </div>
    );
};

// ── Modals ─────────────────────────────────────────────────────────────

interface DebtorsModalProps {
    isOpen: boolean;
    onClose: () => void;
    debtors: any[];
    loading: boolean;
}

const DebtorsModal: React.FC<DebtorsModalProps> = ({ isOpen, onClose, debtors, loading }) => {
    if (!isOpen) return null;

    return (
        <div className="fixed inset-0 bg-slate-900/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <div className="bg-slate-800 rounded-xl shadow-xl w-full max-w-3xl flex flex-col max-h-[90vh] border border-slate-700">
                <div className="p-4 border-b border-slate-700 flex justify-between items-center bg-slate-800 rounded-t-xl">
                    <h2 className="text-lg font-bold text-white flex items-center gap-2">
                        <CreditCard size={20} className="text-rose-400" />
                        Pending Payments (Debtors)
                    </h2>
                    <button onClick={onClose} className="text-slate-400 hover:text-white p-1 rounded-lg transition-colors">
                        ✕
                    </button>
                </div>

                <div className="p-4 overflow-y-auto flex-1">
                    {loading ? (
                        <div className="flex justify-center p-8"><Loader2 className="animate-spin text-slate-400" /></div>
                    ) : debtors.length === 0 ? (
                        <div className="text-center p-8 text-slate-400">
                            <p>No pending payments found.</p>
                        </div>
                    ) : (
                        <div className="overflow-x-auto">
                            <table className="w-full text-sm text-left">
                                <thead className="text-xs text-slate-400 uppercase bg-slate-700 rounded-lg">
                                    <tr>
                                        <th className="px-4 py-3">Patient</th>
                                        <th className="px-4 py-3">Phone</th>
                                        <th className="px-4 py-3">Date</th>
                                        <th className="px-4 py-3">Action</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {debtors.map((d, i) => (
                                        <tr key={i} className="border-b border-slate-700 hover:bg-slate-700/30">
                                            <td className="px-4 py-3 font-medium text-white">{d.patient_name}</td>
                                            <td className="px-4 py-3 text-slate-300">{d.patient_phone?.replace('@c.us', '') || '-'}</td>
                                            <td className="px-4 py-3 text-slate-300">{new Date(d.date).toLocaleDateString()}</td>
                                            <td className="px-4 py-3">
                                                {d.patient_phone && (
                                                    <a
                                                        href={`https://wa.me/${d.patient_phone.replace('@c.us', '')}`}
                                                        target="_blank"
                                                        rel="noopener noreferrer"
                                                        className="text-emerald-400 hover:text-emerald-300 flex items-center gap-1 text-xs"
                                                    >
                                                        <Phone size={12} /> WhatsApp
                                                    </a>
                                                )}
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
};


interface ExpenseModalProps {
    isOpen: boolean;
    onClose: () => void;
    clinicId: string;
    expenses: any[];
    fetchExpenses: () => void;
    loading: boolean;
}

const ExpenseModal: React.FC<ExpenseModalProps> = ({ isOpen, onClose, clinicId, expenses, fetchExpenses, loading }) => {
    const [amount, setAmount] = useState('');
    const [description, setDescription] = useState('');
    const [date, setDate] = useState(() => new Date().toISOString().split('T')[0]);
    const [isRecurring, setIsRecurring] = useState(false);
    const [adding, setAdding] = useState(false);

    if (!isOpen) return null;

    const handleAdd = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!amount || !description) return;
        setAdding(true);
        try {
            const res = await dbService.addClinicExpense(clinicId, parseFloat(amount), description, date, isRecurring);
            if (res.success) {
                setAmount('');
                setDescription('');
                setIsRecurring(false);
                fetchExpenses();
            } else {
                alert("Failed to add: " + res.message);
            }
        } finally {
            setAdding(false);
        }
    };

    const handleDelete = async (id: string) => {
        if (!window.confirm("Delete this expense?")) return;
        try {
            const res = await dbService.deleteClinicExpense(id);
            if (res.success) fetchExpenses();
        } catch (e) {
            console.error(e);
        }
    }

    return (
        <div className="fixed inset-0 bg-slate-900/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <div className="bg-slate-800 rounded-xl shadow-xl w-full max-w-4xl flex flex-col max-h-[90vh] border border-slate-700">
                <div className="p-4 border-b border-slate-700 flex justify-between items-center bg-slate-800 rounded-t-xl shrink-0">
                    <h2 className="text-lg font-bold text-white flex items-center gap-2">
                        <Receipt size={20} className="text-sky-400" />
                        Manage Expenses
                    </h2>
                    <button onClick={onClose} className="text-slate-400 hover:text-white p-1 rounded-lg transition-colors">
                        ✕
                    </button>
                </div>

                <div className="flex flex-col md:flex-row flex-1 overflow-hidden">
                    {/* Add New Form */}
                    <div className="w-full md:w-1/3 border-r border-slate-700 p-4 bg-slate-850 overflow-y-auto">
                        <h3 className="text-sm font-semibold mb-3 text-slate-300">Add New Expense</h3>
                        <form onSubmit={handleAdd} className="space-y-4">
                            <div>
                                <label className="block text-xs text-slate-400 mb-1">Description</label>
                                <input
                                    type="text" required value={description} onChange={e => setDescription(e.target.value)}
                                    placeholder="e.g. Electricity Bill"
                                    className="w-full px-3 py-2 bg-slate-700 border border-slate-600 rounded text-sm text-white"
                                />
                            </div>
                            <div>
                                <label className="block text-xs text-slate-400 mb-1">Amount</label>
                                <div className="relative">
                                    <span className="absolute left-3 top-2 text-slate-400 text-sm">$</span>
                                    <input
                                        type="number" required min="0" step="0.01" value={amount} onChange={e => setAmount(e.target.value)}
                                        className="w-full pl-7 pr-3 py-2 bg-slate-700 border border-slate-600 rounded text-sm text-white"
                                    />
                                </div>
                            </div>
                            <div>
                                <label className="block text-xs text-slate-400 mb-1">Date</label>
                                <input
                                    type="date" required value={date} onChange={e => setDate(e.target.value)}
                                    className="w-full px-3 py-2 bg-slate-700 border border-slate-600 rounded text-sm text-white"
                                />
                            </div>
                            <label className="flex items-center gap-2 cursor-pointer">
                                <input
                                    type="checkbox" checked={isRecurring} onChange={e => setIsRecurring(e.target.checked)}
                                    className="rounded border-slate-600 bg-slate-700 text-indigo-500 focus:ring-indigo-500"
                                />
                                <span className="text-sm text-slate-300">Constant / Recurring Monthly</span>
                            </label>

                            <button
                                type="submit" disabled={adding}
                                className="w-full bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg py-2 mt-4 text-sm font-medium flex items-center justify-center gap-2 disabled:opacity-50"
                            >
                                {adding ? <Loader2 size={16} className="animate-spin" /> : <Plus size={16} />}
                                Add Expense
                            </button>
                            <p className="text-[10px] text-slate-500 mt-2">
                                * Constant expenses are automatically prorated when calculating net profit for a filtered date range.
                            </p>
                        </form>
                    </div>

                    {/* List */}
                    <div className="w-full md:w-2/3 p-4 overflow-y-auto">
                        <h3 className="text-sm font-semibold mb-3 text-slate-300">Expense Ledger</h3>
                        {loading ? (
                            <div className="flex justify-center p-8"><Loader2 className="animate-spin text-slate-400" /></div>
                        ) : expenses.length === 0 ? (
                            <div className="text-center p-8 text-slate-400 border border-slate-700 rounded-lg border-dashed">
                                <p>No expenses recorded yet.</p>
                            </div>
                        ) : (
                            <div className="space-y-2">
                                {expenses.map((exp) => (
                                    <div key={exp.id} className="bg-slate-700/30 border border-slate-700 rounded-lg p-3 flex justify-between items-center group">
                                        <div>
                                            <p className="text-sm font-medium text-white flex items-center gap-2">
                                                {exp.description}
                                                {exp.is_recurring_monthly && <span className="text-[10px] bg-indigo-900/50 text-indigo-300 px-1.5 py-0.5 rounded">Recurring</span>}
                                            </p>
                                            <p className="text-xs text-slate-400">{new Date(exp.expense_date).toLocaleDateString()}</p>
                                        </div>
                                        <div className="flex items-center gap-4">
                                            <span className="font-mono text-rose-400 font-medium">-{exp.amount}</span>
                                            <button
                                                onClick={() => handleDelete(exp.id)}
                                                className="text-slate-500 hover:text-rose-400 opacity-0 group-hover:opacity-100 transition-opacity p-1"
                                                title="Delete Expense"
                                            >
                                                <Trash2 size={14} />
                                            </button>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
};
