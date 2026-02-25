import React from 'react';
import { MessageCircle, X, Plus } from 'lucide-react';
import { PatientProfile } from '../../types';
import { formatPhoneForWA } from '../../utils/helpers';

export const FieldInput = ({ label, field, type = 'text', placeholder = '', icon: Icon, isReadonly, profile, updateField }: {
    label: string; field: keyof PatientProfile; type?: string; placeholder?: string; icon?: any;
    isReadonly: boolean; profile: PatientProfile | null; updateField: (field: keyof PatientProfile, value: any) => void;
}) => (
    <div>
        <label className="block text-[10px] font-semibold text-slate-500 uppercase tracking-wider mb-1 flex items-center gap-1">
            {Icon && <Icon size={10} />} {label}
        </label>
        {isReadonly ? (
            <div className="px-3 py-1.5 text-xs border border-slate-100 rounded-lg bg-slate-50 text-slate-700 min-h-[30px]">
                {(profile?.[field] as string) || <span className="text-slate-400 italic">—</span>}
            </div>
        ) : (
            <div className="relative group/phone">
                <input
                    type={type}
                    value={(profile?.[field] as string) || ''}
                    onChange={(e) => updateField(field, e.target.value)}
                    placeholder={placeholder}
                    className="w-full px-3 py-1.5 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-medical-400 bg-white hover:border-slate-300 transition-all pr-8"
                />
                {(field === 'phone_primary' || field === 'phone_secondary') && (profile?.[field] as string) && (
                    <button
                        type="button"
                        onClick={() => {
                            const cleanPhone = formatPhoneForWA(profile[field] as string);
                            window.open(`https://wa.me/${cleanPhone}`, '_blank');
                        }}
                        className="absolute right-2 top-1/2 -translate-y-1/2 text-green-600 hover:text-green-700 transition-colors"
                        title="Send WhatsApp Message"
                    >
                        <MessageCircle size={14} />
                    </button>
                )}
            </div>
        )}
    </div>
);

export const SelectInput = ({ label, field, options, icon: Icon, isReadonly, profile, updateField }: {
    label: string; field: keyof PatientProfile; options: { value: string; label: string }[]; icon?: any;
    isReadonly: boolean; profile: PatientProfile | null; updateField: (field: keyof PatientProfile, value: any) => void;
}) => {
    const currentValue = (profile?.[field] as string) || '';
    const displayLabel = options.find(o => o.value === currentValue)?.label || currentValue;
    return (
        <div>
            <label className="block text-[10px] font-semibold text-slate-500 uppercase tracking-wider mb-1 flex items-center gap-1">
                {Icon && <Icon size={10} />} {label}
            </label>
            {isReadonly ? (
                <div className="px-3 py-1.5 text-xs border border-slate-100 rounded-lg bg-slate-50 text-slate-700 min-h-[30px]">
                    {displayLabel || <span className="text-slate-400 italic">—</span>}
                </div>
            ) : (
                <select
                    value={currentValue}
                    onChange={(e) => updateField(field, e.target.value || null)}
                    className="w-full px-3 py-1.5 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-medical-400 bg-white hover:border-slate-300 transition-all"
                >
                    <option value="">Not set</option>
                    {options.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
                </select>
            )}
        </div>
    );
};

export const TextAreaInput = ({ label, field, placeholder = '', rows = 2, isReadonly, profile, updateField }: {
    label: string; field: keyof PatientProfile; placeholder?: string; rows?: number;
    isReadonly: boolean; profile: PatientProfile | null; updateField: (field: keyof PatientProfile, value: any) => void;
}) => (
    <div>
        <label className="block text-[10px] font-semibold text-slate-500 uppercase tracking-wider mb-1">{label}</label>
        {isReadonly ? (
            <div className="px-3 py-1.5 text-xs border border-slate-100 rounded-lg bg-slate-50 text-slate-700 min-h-[30px] whitespace-pre-wrap">
                {(profile?.[field] as string) || <span className="text-slate-400 italic">—</span>}
            </div>
        ) : (
            <textarea
                value={(profile?.[field] as string) || ''}
                onChange={(e) => updateField(field, e.target.value)}
                placeholder={placeholder}
                rows={rows}
                className="w-full px-3 py-1.5 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-medical-400 bg-white hover:border-slate-300 transition-all resize-none"
            />
        )}
    </div>
);

export const ChipArray = ({ field, color = 'blue', presets, showPresetState, setShowPresetState, inputValue, setInputValue, isReadonly, profile, addToArray, removeFromArray }: {
    field: keyof PatientProfile; color?: string; presets?: string[];
    showPresetState?: boolean; setShowPresetState?: (v: boolean) => void;
    inputValue: string; setInputValue: (v: string) => void;
    isReadonly: boolean; profile: PatientProfile | null;
    addToArray: (field: keyof PatientProfile, value: string) => void;
    removeFromArray: (field: keyof PatientProfile, value: string) => void;
}) => {
    const items = (profile?.[field] as string[]) || [];
    return (
        <div>
            <div className="flex flex-wrap gap-1.5 mb-2">
                {items.map((item, idx) => (
                    <span key={idx} className={`inline-flex items-center gap-1 px-2.5 py-1 bg-${color}-50 border border-${color}-200 rounded-full text-xs font-medium text-${color}-700`}>
                        {item}
                        {!isReadonly && (
                            <button type="button" onClick={() => removeFromArray(field, item)} className={`text-${color}-400 hover:text-red-500 transition-colors`}>
                                <X size={10} />
                            </button>
                        )}
                    </span>
                ))}
                {items.length === 0 && <span className="text-xs text-slate-400 italic">None added</span>}
            </div>
            {!isReadonly && (
                <>
                    <div className="flex items-center gap-2">
                        <input
                            type="text"
                            value={inputValue}
                            onChange={(e) => setInputValue(e.target.value)}
                            placeholder="Type and press Enter..."
                            className="flex-1 px-3 py-1.5 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-medical-400 bg-white"
                            onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                    e.preventDefault();
                                    addToArray(field, inputValue);
                                    setInputValue('');
                                }
                            }}
                        />
                        {presets && setShowPresetState && (
                            <button
                                type="button"
                                onClick={() => setShowPresetState(!showPresetState)}
                                className="px-2 py-1.5 text-[10px] text-slate-500 hover:text-medical-600 border border-slate-200 rounded-lg hover:border-medical-300 transition-all"
                            >
                                Presets
                            </button>
                        )}
                    </div>
                    {showPresetState && presets && (
                        <div className="mt-2 flex flex-wrap gap-1.5 p-2 bg-slate-50 border border-slate-200 rounded-lg max-h-32 overflow-y-auto">
                            {presets.filter(p => !items.includes(p)).map((preset) => (
                                <button
                                    key={preset}
                                    type="button"
                                    onClick={() => { addToArray(field, preset); }}
                                    className={`px-2 py-0.5 bg-white border border-${color}-200 rounded-full text-[10px] font-medium text-${color}-600 hover:bg-${color}-50 hover:border-${color}-400 transition-all flex items-center gap-0.5`}
                                >
                                    <Plus size={8} /> {preset}
                                </button>
                            ))}
                        </div>
                    )}
                </>
            )}
        </div>
    );
};
