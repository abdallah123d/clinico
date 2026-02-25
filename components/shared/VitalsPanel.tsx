import React from 'react';
import { Heart, ChevronDown, ChevronRight } from 'lucide-react';
import { isDangerousVital } from '../PatientProfilePanel';

interface VitalsPanelProps {
    vitals: any;
    setVitals: (v: any) => void;
    showVitals: boolean;
    setShowVitals: (show: boolean) => void;
    onSaveVitals?: () => void;
    vitalsLoading?: boolean;
}

export const VitalsPanel: React.FC<VitalsPanelProps> = ({
    vitals,
    setVitals,
    showVitals,
    setShowVitals,
    onSaveVitals,
    vitalsLoading
}) => {
    if (!vitals || !setVitals) return null;

    return (
        <div className="mb-6">
            <button
                type="button"
                onClick={() => setShowVitals(!showVitals)}
                className="flex items-center gap-2 px-3 py-1.5 text-[11px] font-bold text-teal-700 bg-teal-50 hover:bg-teal-100 rounded-lg transition-colors border border-teal-200"
            >
                <Heart size={14} className={showVitals ? "text-teal-600" : "text-teal-500 animate-pulse"} />
                {showVitals ? 'Hide Vitals' : 'Add / View Vitals'}
                {showVitals ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
            </button>

            {showVitals && (
                <div className="mt-2 p-3 bg-gradient-to-r from-sky-50 to-teal-50 rounded-lg border border-sky-100 animate-in slide-in-from-top-2 fade-in duration-200">
                    <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-7 gap-2">
                        <div className="col-span-2 sm:col-span-2 md:col-span-2">
                            <label className="block text-[9px] font-bold text-slate-500 uppercase mb-0.5">BP (S/D)</label>
                            <div className="flex gap-1">
                                <input
                                    type="number"
                                    value={vitals.bp_systolic}
                                    onChange={e => setVitals({ ...vitals, bp_systolic: e.target.value })}
                                    placeholder="120"
                                    className={`w-full px-2 py-1 text-xs border rounded focus:ring-1 outline-none transition-colors ${isDangerousVital('bp_systolic', vitals.bp_systolic) ? 'border-red-500 bg-red-50 text-red-900 focus:ring-red-500' : 'border-slate-200 bg-white focus:ring-medical-400'}`}
                                />
                                <span className="text-slate-400 text-xs self-center">/</span>
                                <input
                                    type="number"
                                    value={vitals.bp_diastolic}
                                    onChange={e => setVitals({ ...vitals, bp_diastolic: e.target.value })}
                                    placeholder="80"
                                    className={`w-full px-2 py-1 text-xs border rounded focus:ring-1 outline-none transition-colors ${isDangerousVital('bp_diastolic', vitals.bp_diastolic) ? 'border-red-500 bg-red-50 text-red-900 focus:ring-red-500' : 'border-slate-200 bg-white focus:ring-medical-400'}`}
                                />
                            </div>
                        </div>
                        <div>
                            <label className="block text-[9px] font-bold text-slate-500 uppercase mb-0.5">HR (bpm)</label>
                            <input
                                type="number"
                                value={vitals.heart_rate}
                                onChange={e => setVitals({ ...vitals, heart_rate: e.target.value })}
                                placeholder="78"
                                className={`w-full px-2 py-1 text-xs border rounded focus:ring-1 outline-none transition-colors ${isDangerousVital('heart_rate', vitals.heart_rate) ? 'border-red-500 bg-red-50 text-red-900 focus:ring-red-500' : 'border-slate-200 bg-white focus:ring-medical-400'}`}
                            />
                        </div>
                        <div>
                            <label className="block text-[9px] font-bold text-slate-500 uppercase mb-0.5">Temp (°C)</label>
                            <input
                                type="number"
                                step="0.1"
                                value={vitals.temperature}
                                onChange={e => setVitals({ ...vitals, temperature: e.target.value })}
                                placeholder="37.0"
                                className={`w-full px-2 py-1 text-xs border rounded focus:ring-1 outline-none transition-colors ${isDangerousVital('temperature', vitals.temperature) ? 'border-red-500 bg-red-50 text-red-900 focus:ring-red-500' : 'border-slate-200 bg-white focus:ring-medical-400'}`}
                            />
                        </div>
                        <div>
                            <label className="block text-[9px] font-bold text-slate-500 uppercase mb-0.5">RBS (mg/dL)</label>
                            <input
                                type="number"
                                value={vitals.rbs}
                                onChange={e => setVitals({ ...vitals, rbs: e.target.value })}
                                placeholder="110"
                                className={`w-full px-2 py-1 text-xs border rounded focus:ring-1 outline-none transition-colors ${isDangerousVital('rbs', vitals.rbs) ? 'border-red-500 bg-red-50 text-red-900 focus:ring-red-500' : 'border-slate-200 bg-white focus:ring-medical-400'}`}
                            />
                        </div>
                        <div>
                            <label className="block text-[9px] font-bold text-slate-500 uppercase mb-0.5">RSP Rate</label>
                            <input
                                type="number"
                                value={vitals.respiratory_rate}
                                onChange={e => setVitals({ ...vitals, respiratory_rate: e.target.value })}
                                placeholder="18"
                                className={`w-full px-2 py-1 text-xs border rounded focus:ring-1 outline-none transition-colors ${isDangerousVital('respiratory_rate', vitals.respiratory_rate) ? 'border-red-500 bg-red-50 text-red-900 focus:ring-red-500' : 'border-slate-200 bg-white focus:ring-medical-400'}`}
                            />
                        </div>
                        <div>
                            <label className="block text-[9px] font-bold text-slate-500 uppercase mb-0.5">Weight (kg)</label>
                            <input
                                type="number"
                                step="0.1"
                                value={vitals.body_weight}
                                onChange={e => setVitals({ ...vitals, body_weight: e.target.value })}
                                placeholder="70"
                                className="w-full px-2 py-1 text-xs border border-slate-200 rounded focus:ring-1 focus:ring-medical-400 outline-none bg-white"
                            />
                        </div>
                        <div>
                            <label className="block text-[9px] font-bold text-slate-500 uppercase mb-0.5">HbA1c (%)</label>
                            <input
                                type="number"
                                step="0.1"
                                value={vitals.hba1c}
                                onChange={e => setVitals({ ...vitals, hba1c: e.target.value })}
                                placeholder="5.5"
                                className={`w-full px-2 py-1 text-xs border rounded focus:ring-1 outline-none transition-colors ${isDangerousVital('hba1c', vitals.hba1c) ? 'border-red-500 bg-red-50 text-red-900 focus:ring-red-500' : 'border-slate-200 bg-white focus:ring-medical-400'}`}
                            />
                        </div>
                    </div>
                    {onSaveVitals && (
                        <div className="mt-2 flex justify-end">
                            <button
                                type="button"
                                onClick={onSaveVitals}
                                disabled={vitalsLoading}
                                className="px-3 py-1 text-[11px] font-semibold bg-teal-500 text-white rounded-md hover:bg-teal-600 disabled:opacity-50 transition-colors flex items-center gap-1"
                            >
                                {vitalsLoading ? 'Saving...' : '❤ Save Vitals'}
                            </button>
                        </div>
                    )}
                </div>
            )}
        </div>
    );
};
