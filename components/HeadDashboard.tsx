import React, { useState, useEffect } from 'react';
import { User, Clinic } from '../types';
import { dbService } from '../services/api';
import {
    Building2, DollarSign, Users, Search, Calendar, Loader2,
    TrendingUp, Phone, Hash, ChevronDown, Activity, AlertCircle, Clock,
    CreditCard, Receipt, Plus, Trash2
} from 'lucide-react';
import { PatientProfilePanel } from './PatientProfilePanel';
import { StatCard } from './shared/StatCard';
import {
    LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
    PieChart, Pie, Cell, BarChart, Bar, Legend
} from 'recharts';

import { DebtorsModal } from './shared/DebtorsModal';
import { ExpenseModal } from './shared/ExpenseModal';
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


