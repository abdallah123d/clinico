import React from 'react';
import { Crown, Zap, ToggleRight, ToggleLeft } from 'lucide-react';
import { TierData } from '../../services/tierService';

interface TierFeaturesPanelProps {
    tierData: TierData | null;
}

export const TierFeaturesPanel: React.FC<TierFeaturesPanelProps> = ({ tierData }) => {
    if (!tierData) return null;

    return (
        <div className="bg-amber-50 p-4 rounded-lg border border-amber-100 mb-6">
            <h4 className="text-sm font-bold text-amber-800 mb-3 flex items-center gap-2">
                <Crown size={16} /> Subscription & Features
            </h4>

            {/* Current Tier Badge */}
            <div className="flex items-center gap-3 mb-4">
                <span className={`px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wide ${tierData.tier_id === 'enterprise' ? 'bg-amber-200 text-amber-900' :
                    tierData.tier_id === 'professional' ? 'bg-blue-200 text-blue-900' :
                        tierData.tier_id === 'basic' ? 'bg-emerald-200 text-emerald-900' :
                            'bg-slate-200 text-slate-700'
                    }`}>
                    <Zap size={10} className="inline mr-1" />
                    {tierData.tier_name}
                </span>
                {tierData.is_trial && tierData.trial_ends_at && (
                    <span className="text-[10px] text-amber-700 bg-amber-100 px-2 py-0.5 rounded-full">
                        Trial ends {new Date(tierData.trial_ends_at).toLocaleDateString('en-GB', { timeZone: 'Africa/Cairo' })}
                    </span>
                )}
            </div>

            {/* Limits */}
            <div className="grid grid-cols-2 gap-2 mb-4">
                <div className="bg-white p-2 rounded border border-amber-100 text-center">
                    <p className="text-[10px] text-amber-600 uppercase">Clinics</p>
                    <p className="text-sm font-bold text-slate-800">{tierData.max_clinics === -1 ? '∞' : tierData.max_clinics}</p>
                </div>
                <div className="bg-white p-2 rounded border border-amber-100 text-center">
                    <p className="text-[10px] text-amber-600 uppercase">Staff / Clinic</p>
                    <p className="text-sm font-bold text-slate-800">{tierData.max_receptionists_per_clinic === -1 ? '∞' : tierData.max_receptionists_per_clinic}</p>
                </div>
                <div className="bg-white p-2 rounded border border-amber-100 text-center">
                    <p className="text-[10px] text-amber-600 uppercase">Transcriptions/Day</p>
                    <p className="text-sm font-bold text-slate-800">{tierData.max_transcriptions_per_day === -1 ? '∞' : tierData.max_transcriptions_per_day}</p>
                </div>
                <div className="bg-white p-2 rounded border border-amber-100 text-center">
                    <p className="text-[10px] text-amber-600 uppercase">Custom Items</p>
                    <p className="text-sm font-bold text-slate-800">{tierData.max_custom_items === -1 ? '∞' : tierData.max_custom_items}</p>
                </div>
            </div>

            {/* Feature Flags */}
            <div className="space-y-1">
                <p className="text-[10px] font-bold text-amber-700 uppercase tracking-wide mb-2">Features</p>
                {Object.entries(tierData.features).map(([key, enabled]) => (
                    <div key={key} className="flex items-center justify-between py-1.5 px-2 bg-white rounded border border-amber-50">
                        <span className="text-xs text-slate-700 capitalize">{key.replace(/_/g, ' ')}</span>
                        {enabled ? (
                            <ToggleRight size={20} className="text-emerald-500" />
                        ) : (
                            <ToggleLeft size={20} className="text-slate-300" />
                        )}
                    </div>
                ))}
            </div>
        </div>
    );
};
