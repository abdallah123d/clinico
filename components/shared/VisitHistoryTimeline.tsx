import React, { useState } from 'react';
import { ChevronDown, ChevronRight, History } from 'lucide-react';
import { formatEgyptDate } from '../../utils/helpers';

// ── Shared Types & Helpers ────────────────────────────────────────────────────
export interface EncounterVitals {
    id: number;
    encounter_date: string;
    history?: string;
    medications?: string;
    instructions?: string;
    bp_systolic?: number;
    bp_diastolic?: number;
    heart_rate?: number;
    temperature?: number;
    rbs?: number;
    respiratory_rate?: number;
    body_weight?: number;
    hba1c?: number;
}

export const isDangerousVital = (type: string, value: string | number | undefined) => {
    if (!value) return false;
    const v = parseFloat(value.toString());
    switch (type) {
        case 'heart_rate': return v < 50 || v > 120;
        case 'bp_systolic': return v < 90 || v > 160;
        case 'bp_diastolic': return v < 60 || v > 100;
        case 'temperature': return v < 36 || v > 38.5;
        case 'rbs': return v < 70 || v > 250;
        case 'hba1c': return v > 7.0;
        case 'respiratory_rate': return v < 12 || v > 25;
        default: return false;
    }
};

// ── Component ────────────────────────────────────────────────────────────────
interface VisitHistoryTimelineProps {
    encounters: EncounterVitals[];
    onLoadVisit?: (data: { history: string; medications: string; instructions: string }) => void;
}

export const VisitHistoryTimeline: React.FC<VisitHistoryTimelineProps> = ({ encounters, onLoadVisit }) => {
    const [showHistory, setShowHistory] = useState(false);
    const [expandedVisitId, setExpandedVisitId] = useState<number | null>(null);

    if (encounters.length === 0) return null;

    return (
        <>
            <button
                type="button"
                onClick={(e) => { e.stopPropagation(); setShowHistory(v => !v); }}
                className="w-full flex items-center justify-between px-4 py-2 text-xs font-semibold text-indigo-600 hover:bg-indigo-50 transition-colors border-b border-slate-100"
            >
                <span className="flex items-center gap-1.5"><History size={12} /> Visit History ({encounters.length})</span>
                {showHistory ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
            </button>

            {showHistory && (
                <div className="max-h-[300px] overflow-y-auto border-b border-slate-200 bg-slate-50">
                    {encounters.map((enc) => (
                        <div key={enc.id} className="border-b border-slate-100 last:border-b-0">
                            <button
                                type="button"
                                onClick={() => setExpandedVisitId(expandedVisitId === enc.id ? null : enc.id)}
                                className="w-full flex items-center justify-between px-4 py-2.5 hover:bg-white transition-colors text-left"
                            >
                                <div className="flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-4 text-[11px] w-full pr-4">
                                    <span className="font-semibold text-slate-700 whitespace-nowrap">{formatEgyptDate(enc.encounter_date)}</span>
                                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-slate-400">
                                        {enc.bp_systolic && enc.bp_diastolic && (
                                            <span className={isDangerousVital('bp_systolic', enc.bp_systolic) || isDangerousVital('bp_diastolic', enc.bp_diastolic) ? 'bg-red-100 text-red-700 animate-pulse font-bold px-1 rounded' : ''}>
                                                BP:{enc.bp_systolic}/{enc.bp_diastolic}
                                            </span>
                                        )}
                                        {enc.heart_rate && (
                                            <span className={isDangerousVital('heart_rate', enc.heart_rate) ? 'bg-red-100 text-red-700 animate-pulse font-bold px-1 rounded' : ''}>
                                                HR:{enc.heart_rate}
                                            </span>
                                        )}
                                        {enc.temperature && (
                                            <span className={isDangerousVital('temperature', enc.temperature) ? 'bg-red-100 text-red-700 animate-pulse font-bold px-1 rounded' : ''}>
                                                T:{enc.temperature}
                                            </span>
                                        )}
                                        {enc.rbs && (
                                            <span className={isDangerousVital('rbs', enc.rbs) ? 'bg-red-100 text-red-700 animate-pulse font-bold px-1 rounded' : ''}>
                                                RBS:{enc.rbs}
                                            </span>
                                        )}
                                        {enc.respiratory_rate && (
                                            <span className={isDangerousVital('respiratory_rate', enc.respiratory_rate) ? 'bg-red-100 text-red-700 animate-pulse font-bold px-1 rounded' : ''}>
                                                RSP:{enc.respiratory_rate}
                                            </span>
                                        )}
                                        {enc.body_weight && <span>Wt:{enc.body_weight}kg</span>}
                                        {enc.hba1c && (
                                            <span className={isDangerousVital('hba1c', enc.hba1c) ? 'bg-red-100 text-red-700 animate-pulse font-bold px-1 rounded' : 'text-emerald-600 font-medium'}>
                                                A1c:{enc.hba1c}%
                                            </span>
                                        )}
                                    </div>
                                </div>
                                {expandedVisitId === enc.id ? <ChevronDown size={12} className="text-slate-400" /> : <ChevronRight size={12} className="text-slate-400" />}
                            </button>

                            {expandedVisitId === enc.id && (
                                <div className="px-4 pb-3 space-y-2 animate-in fade-in slide-in-from-top-1 duration-150">
                                    {enc.history && (
                                        <div className="text-[11px]"><strong className="text-slate-600">History:</strong> <span className="text-slate-500">{enc.history}</span></div>
                                    )}
                                    {enc.medications && (
                                        <div className="text-[11px]"><strong className="text-slate-600">Medications:</strong> <span className="text-slate-500 whitespace-pre-wrap">{enc.medications}</span></div>
                                    )}
                                    {enc.instructions && (
                                        <div className="text-[11px]"><strong className="text-slate-600">Instructions:</strong> <span className="text-slate-500 whitespace-pre-wrap">{enc.instructions}</span></div>
                                    )}
                                    {onLoadVisit && (
                                        <button
                                            type="button"
                                            onClick={() => onLoadVisit({ history: enc.history || '', medications: enc.medications || '', instructions: enc.instructions || '' })}
                                            className="mt-1 px-3 py-1 text-[10px] font-semibold bg-indigo-500 text-white rounded-md hover:bg-indigo-600 transition-colors"
                                        >
                                            Load into Form
                                        </button>
                                    )}
                                </div>
                            )}
                        </div>
                    ))}
                </div>
            )}
        </>
    );
};
