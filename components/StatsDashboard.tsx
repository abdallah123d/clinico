import React, { useState, useEffect } from 'react';
import { dbService } from '../services/api';
import { DollarSign, Calendar, TrendingUp, X, Loader2 } from 'lucide-react';

interface StatsDashboardProps {
    onClose: () => void;
    clinicId?: string;
}

export const StatsDashboard: React.FC<StatsDashboardProps> = ({ onClose, clinicId }) => {
    const [loading, setLoading] = useState(true);
    const [period, setPeriod] = useState<'day' | 'month' | 'year' | 'all'>('day');
    const [stats, setStats] = useState<{ total: number; start_date: string } | null>(null);

    useEffect(() => {
        fetchStats();
    }, [period, clinicId]);

    const fetchStats = async () => {
        setLoading(true);
        const data = await dbService.getDoctorEarnings(period, undefined, clinicId);
        setStats({ total: Number(data.total), start_date: data.start_date });
        setLoading(false);
    };

    const formatCurrency = (amount: number) => {
        return new Intl.NumberFormat('en-US', {
            style: 'currency',
            currency: 'EGP', // Assuming EGP based on timezone, or default to USD
        }).format(amount);
    };

    return (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 p-4 animate-in fade-in duration-200">
            <div className="bg-white rounded-xl shadow-2xl w-full max-w-lg overflow-hidden flex flex-col max-h-[90vh]">

                {/* Header */}
                <div className="p-6 border-b border-slate-100 flex justify-between items-center bg-emerald-50">
                    <h3 className="text-xl font-bold text-emerald-900 flex items-center gap-2">
                        <TrendingUp className="text-emerald-600" />
                        Financial Report
                    </h3>
                    <button onClick={onClose} className="text-emerald-400 hover:text-emerald-700 transition-colors">
                        <X size={24} />
                    </button>
                </div>

                {/* Content */}
                <div className="p-8 flex flex-col items-center">

                    {/* Period Selector */}
                    <div className="flex bg-slate-100 p-1 rounded-lg mb-8 w-full">
                        {['day', 'month', 'year', 'all'].map((p) => (
                            <button
                                key={p}
                                onClick={() => setPeriod(p as any)}
                                className={`flex-1 py-2 text-sm font-medium rounded-md capitalize transition-all ${period === p ? 'bg-white text-emerald-700 shadow-sm' : 'text-slate-500 hover:text-slate-700'
                                    }`}
                            >
                                {p === 'all' ? 'Lifetime' : `This ${p}`}
                            </button>
                        ))}
                    </div>

                    {/* Big Number Display */}
                    <div className="text-center mb-8">
                        <p className="text-slate-500 text-sm font-medium mb-2 uppercase tracking-wide">Total Earnings ({period})</p>
                        {loading ? (
                            <div className="h-16 flex items-center justify-center">
                                <Loader2 className="animate-spin text-emerald-500" size={32} />
                            </div>
                        ) : (
                            <div className="text-5xl font-black text-slate-800 tracking-tight">
                                {stats ? formatCurrency(stats.total) : '---'}
                            </div>
                        )}
                        {!loading && stats && (
                            <p className="text-xs text-slate-400 mt-2">
                                Since {new Date(stats.start_date).toLocaleDateString('en-GB', { timeZone: 'Africa/Cairo' })}
                            </p>
                        )}
                    </div>

                    <div className="w-full bg-emerald-50 rounded-lg p-4 border border-emerald-100">
                        <div className="flex items-start gap-3">
                            <DollarSign className="text-emerald-600 mt-1" size={20} />
                            <div>
                                <h4 className="font-semibold text-emerald-900 text-sm">How is this calculated?</h4>
                                <p className="text-emerald-700 text-xs mt-1 leading-relaxed">
                                    This report sums up the "Checkout" or "Money Paid" value from all <strong>Confirmed</strong> or <strong>Completed</strong> appointments in the selected period.
                                </p>
                            </div>
                        </div>
                    </div>

                </div>
            </div>
        </div>
    );
};
