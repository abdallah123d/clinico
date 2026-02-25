import React from 'react';
import { Loader2 } from 'lucide-react';
import { colorMap } from '../../utils/constants';

export interface StatCardProps {
    icon: React.ReactNode;
    label: string;
    value: string | number;
    color: 'emerald' | 'blue' | 'purple' | 'amber' | 'sky' | 'rose';
    loading?: boolean;
    subtext?: string;
}

export const StatCard: React.FC<StatCardProps> = ({ icon, label, value, color, loading, subtext }) => {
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
