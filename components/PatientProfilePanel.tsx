import React, { useState, useEffect, useCallback } from 'react';
import {
    User as UserIcon, Heart, AlertTriangle, ShieldAlert,
    ChevronDown, ChevronRight, Save, Loader2, X,
    Droplet, Ruler, Weight, Phone, MapPin, Briefcase,
    Baby, Shield, FileText, Plus, Cigarette, Wine,
    Stethoscope, Scissors, Building2, CreditCard, MessageCircle,
    Activity, Thermometer, Clock, History, Send, CheckCircle, ArrowRightLeft
} from 'lucide-react';
import { dbService } from '../services/api';
import { getSupabaseClient } from '../services/supabaseAuth';
import { PatientProfile } from '../types';
import { formatPhoneForWA, formatEgyptDate } from '../utils/helpers';
import { CHRONIC_PRESETS, COMMON_DRUG_ALLERGIES } from '../utils/constants';
import { FieldInput, SelectInput, TextAreaInput, ChipArray } from './shared/FormInputs';

// ── Encounter type for visit history ──────────────────────────────────────────
interface EncounterVitals {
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


interface PatientProfilePanelProps {
    patientId: string;
    patientName?: string;
    phoneNumber?: string;
    clinicId?: string;
    mode?: 'full' | 'edit' | 'readonly';
    doctorId?: string;
    onLoadVisit?: (data: { history: string; medications: string; instructions: string }) => void;
}


// ── Vitals Helper ────────────────────────────────────────────────────────────
export const isDangerousVital = (type: string, value: string | number | undefined): boolean => {
    if (!value || value === '') return false;
    const num = Number(value);
    if (isNaN(num)) return false;

    switch (type) {
        case 'bp_systolic': return num < 90 || num > 160;
        case 'bp_diastolic': return num < 60 || num > 100;
        case 'heart_rate': return num < 60 || num > 100;
        case 'temperature': return num < 35.0 || num > 38.0;
        case 'rbs': return num < 70 || num > 200;
        case 'respiratory_rate': return num < 12 || num > 20;
        case 'hba1c': return num > 6.5;
        default: return false;
    }
};

export const PatientProfilePanel: React.FC<PatientProfilePanelProps> = ({
    patientId, patientName, phoneNumber, clinicId, mode = 'full', doctorId, onLoadVisit
}) => {
    const isReadonly = mode === 'readonly';
    const [profile, setProfile] = useState<PatientProfile | null>(null);
    const [isExpanded, setIsExpanded] = useState(false);
    const [activeTab, setActiveTab] = useState<string>('demographics');
    const [loading, setLoading] = useState(false);
    const [saving, setSaving] = useState(false);
    const [hasChanges, setHasChanges] = useState(false);
    const [saveMessage, setSaveMessage] = useState('');

    // Visit history state
    const [encounters, setEncounters] = useState<EncounterVitals[]>([]);
    const [showHistory, setShowHistory] = useState(false);
    const [expandedVisitId, setExpandedVisitId] = useState<number | null>(null);
    const [loadingEncounters, setLoadingEncounters] = useState(false);

    // Chip input states
    const [newChronicInput, setNewChronicInput] = useState('');
    const [newDrugAllergyInput, setNewDrugAllergyInput] = useState('');
    const [newFoodAllergyInput, setNewFoodAllergyInput] = useState('');
    const [showChronicPresets, setShowChronicPresets] = useState(false);
    const [showAllergyPresets, setShowAllergyPresets] = useState(false);

    // Referral state
    const [referralEmail, setReferralEmail] = useState('');
    const [referralStep, setReferralStep] = useState<'input' | 'confirm' | 'done'>('input');
    const [referralLoading, setReferralLoading] = useState(false);
    const [referralResult, setReferralResult] = useState<any>(null);
    const [referralError, setReferralError] = useState('');

    // Load profile and encounters when a patient is selected (appointment clicked)
    useEffect(() => {
        if (!patientId || patientId === '') return;
        loadProfile();
        loadEncounters();
    }, [patientId]);

    const loadProfile = async () => {
        setLoading(true);
        try {
            const data = await dbService.getPatientProfile(patientId, doctorId);
            if (data.found) {
                setProfile(data as PatientProfile);
            } else {
                // Initialize empty profile
                setProfile({
                    patient_id: parseInt(patientId, 10),
                    full_name: patientName || '',
                    phone_primary: phoneNumber || '',
                    clinic_id: clinicId,
                    chronic_diseases: [],
                    drug_allergies: [],
                    food_allergies: [],
                });
            }
            setHasChanges(false);
        } catch (err) {
            console.error('Failed to load profile:', err);
        } finally {
            setLoading(false);
        }
    };

    const loadEncounters = async () => {
        setLoadingEncounters(true);
        try {
            const supabase = getSupabaseClient();
            if (!supabase) return;
            const { data, error } = await supabase
                .from('patient_encounters')
                .select('id, encounter_date, history, medications, instructions, bp_systolic, bp_diastolic, heart_rate, temperature, rbs, respiratory_rate, body_weight, hba1c')
                .eq('patient_id', parseInt(patientId, 10))
                .order('encounter_date', { ascending: false })
                .limit(20);
            if (error) throw error;
            setEncounters((data || []) as EncounterVitals[]);
        } catch (err) {
            console.error('Failed to load encounters:', err);
        } finally {
            setLoadingEncounters(false);
        }
    };

    const updateField = useCallback((field: keyof PatientProfile, value: any) => {
        setProfile(prev => prev ? { ...prev, [field]: value } : prev);
        setHasChanges(true);
    }, []);

    const handleSave = async () => {
        if (!profile) return;
        setSaving(true);
        setSaveMessage('');
        try {
            const saveData: Record<string, any> = {
                ...profile,
                patient_id: parseInt(patientId, 10),
                clinic_id: clinicId,
            };
            if (doctorId) saveData.doctor_id = doctorId;
            // Remove meta fields
            delete saveData.found;
            delete saveData.id;
            delete saveData.doctor_id;
            delete saveData.created_at;
            delete saveData.updated_at;

            const result = await dbService.upsertPatientProfile(saveData);
            if (result.success) {
                setHasChanges(false);
                setSaveMessage('✅ Saved');
                setTimeout(() => setSaveMessage(''), 2000);
            } else {
                setSaveMessage('❌ ' + result.message);
            }
        } catch (err: any) {
            setSaveMessage('❌ Error: ' + err.message);
        } finally {
            setSaving(false);
        }
    };

    // Array helpers
    const addToArray = (field: keyof PatientProfile, value: string) => {
        if (!value.trim() || !profile) return;
        const current = (profile[field] as string[]) || [];
        if (!current.includes(value.trim())) {
            updateField(field, [...current, value.trim()]);
        }
    };

    const removeFromArray = (field: keyof PatientProfile, value: string) => {
        if (!profile) return;
        const current = (profile[field] as string[]) || [];
        updateField(field, current.filter(v => v !== value));
    };

    // BMI calculation
    const bmi = profile?.height_cm && profile?.weight_kg
        ? (profile.weight_kg / ((profile.height_cm / 100) ** 2)).toFixed(1)
        : null;

    const bmiCategory = bmi
        ? parseFloat(bmi) < 18.5 ? 'Underweight'
            : parseFloat(bmi) < 25 ? 'Normal'
                : parseFloat(bmi) < 30 ? 'Overweight'
                    : 'Obese'
        : '';

    const bmiColor = bmi
        ? parseFloat(bmi) < 18.5 ? 'text-blue-600'
            : parseFloat(bmi) < 25 ? 'text-green-600'
                : parseFloat(bmi) < 30 ? 'text-amber-600'
                    : 'text-red-600'
        : '';

    // Age calculation
    const age = profile?.date_of_birth
        ? Math.floor((Date.now() - new Date(profile.date_of_birth).getTime()) / (365.25 * 24 * 60 * 60 * 1000))
        : null;

    const drugAllergyCount = profile?.drug_allergies?.length || 0;

    // ── Pregnancy calculations (Naegele's Rule) ────────────────────────────────
    const pregnancyInfo = (() => {
        if (profile?.gender !== 'female' || !profile?.lmp_date) return null;
        const lmp = new Date(profile.lmp_date);
        const today = new Date();
        const edd = new Date(lmp);
        edd.setFullYear(edd.getFullYear() + 1);
        edd.setMonth(edd.getMonth() - 3);
        edd.setDate(edd.getDate() + 7);
        const diffMs = today.getTime() - lmp.getTime();
        const totalDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));
        if (totalDays < 0) return null; // future date
        const gestWeeks = Math.floor(totalDays / 7);
        const gestDays = totalDays % 7;
        const daysRemaining = Math.max(0, Math.ceil((edd.getTime() - today.getTime()) / (1000 * 60 * 60 * 24)));
        const progressPercent = Math.min(100, Math.max(0, (totalDays / 280) * 100));
        const trimester = gestWeeks < 13 ? '1st' : gestWeeks < 28 ? '2nd' : '3rd';
        const isPostDue = totalDays > 280;
        return { edd, gestWeeks, gestDays, daysRemaining, progressPercent, trimester, isPostDue, totalDays };
    })();

    // Latest encounter vitals for the header strip
    const latestEnc = encounters.length > 0 ? encounters[0] : null;
    const lastVisitDate = latestEnc?.encounter_date ? formatEgyptDate(latestEnc.encounter_date) : null;

    if (!patientId) return null;

    const TABS = [
        { id: 'demographics', label: 'Demographics', icon: UserIcon },
        { id: 'vitals', label: 'Vitals', icon: Heart },
        { id: 'medical', label: 'Medical Hx', icon: Stethoscope },
        { id: 'allergies', label: 'Allergies', icon: ShieldAlert },
        { id: 'family', label: 'Family & Social', icon: Baby },
        { id: 'insurance', label: 'Insurance', icon: CreditCard },
        { id: 'notes', label: 'Notes', icon: FileText },
        ...(!isReadonly ? [{ id: 'referral', label: 'Referral', icon: ArrowRightLeft }] : []),
    ];

    const handleReferralPreview = () => {
        if (!referralEmail.trim() || !referralEmail.includes('@')) {
            setReferralError('Please enter a valid email address');
            return;
        }
        setReferralError('');
        setReferralStep('confirm');
    };

    const handleReferralConfirm = async () => {
        if (!doctorId) {
            setReferralError('Doctor ID is missing');
            return;
        }
        setReferralLoading(true);
        setReferralError('');
        try {
            const result = await dbService.transferPatientToDoctor(patientId, doctorId, referralEmail.trim());
            if (result.success) {
                setReferralResult(result);
                setReferralStep('done');
            } else {
                setReferralError(result.message || 'Transfer failed');
                setReferralStep('input');
            }
        } catch (err: any) {
            setReferralError(err.message || 'Transfer failed');
            setReferralStep('input');
        } finally {
            setReferralLoading(false);
        }
    };

    const resetReferral = () => {
        setReferralEmail('');
        setReferralStep('input');
        setReferralResult(null);
        setReferralError('');
    };


    return (
        <div id="patient-profile-panel" className="scroll-mt-24 bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden transition-all duration-300">
            {/* ── Header Bar ──────────────────────────────────────────────────── */}
            <button
                type="button"
                onClick={() => setIsExpanded(v => !v)}
                className="w-full flex flex-col sm:flex-row sm:items-center gap-3 px-4 py-3 bg-gradient-to-r from-indigo-50 to-violet-50 hover:from-indigo-100 hover:to-violet-100 transition-all"
            >
                <div className="flex items-center gap-3 w-full sm:w-auto flex-1 min-w-0">
                    {isExpanded ? <ChevronDown size={16} className="text-indigo-500 shrink-0" /> : <ChevronRight size={16} className="text-indigo-500 shrink-0" />}

                    <div className="flex items-center gap-2 flex-1 min-w-0">
                        <div className="w-8 h-8 bg-indigo-500 rounded-full flex items-center justify-center text-white text-xs font-bold shrink-0">
                            {(profile?.full_name || patientName || '?')[0]?.toUpperCase()}
                        </div>
                        <div className="text-left min-w-0">
                            <div className="text-sm font-semibold text-slate-800 truncate">
                                {profile?.full_name || patientName || `Patient #${patientId}`}
                            </div>
                            <div className="flex flex-wrap items-center gap-1.5 mt-0.5">
                                {age !== null && (
                                    <span className="px-2 py-0.5 bg-blue-100 border border-blue-200 rounded-full text-[11px] font-bold text-blue-700">
                                        {age}y
                                    </span>
                                )}
                                {profile?.gender && (
                                    <span className={`px-2 py-0.5 rounded-full text-[11px] font-bold border ${profile.gender === 'male'
                                        ? 'bg-sky-100 border-sky-200 text-sky-700'
                                        : profile.gender === 'female'
                                            ? 'bg-pink-100 border-pink-200 text-pink-700'
                                            : 'bg-gray-100 border-gray-200 text-gray-700'
                                        }`}>
                                        {profile.gender === 'male' ? '♂ Male' : profile.gender === 'female' ? '♀ Female' : 'Other'}
                                    </span>
                                )}
                            </div>
                        </div>
                    </div>
                </div>

                {/* Quick badges */}
                <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto sm:shrink-0 justify-start sm:justify-end pl-7 sm:pl-0">
                    {profile?.blood_type && (
                        <span className="px-2 py-0.5 bg-red-50 border border-red-200 rounded-full text-[10px] font-bold text-red-600 flex items-center gap-1">
                            <Droplet size={8} /> {profile.blood_type}
                        </span>
                    )}
                    {drugAllergyCount > 0 && (
                        <span className="px-2 py-0.5 bg-red-100 border border-red-300 rounded-full text-[10px] font-bold text-red-700 flex items-center gap-1 animate-pulse">
                            <AlertTriangle size={8} /> {drugAllergyCount} Allergy
                        </span>
                    )}
                    {(profile?.chronic_diseases?.length || 0) > 0 && (
                        <span className="px-2 py-0.5 bg-amber-50 border border-amber-200 rounded-full text-[10px] font-bold text-amber-700 flex items-center gap-1">
                            <Heart size={8} /> {profile!.chronic_diseases!.length} Chronic
                        </span>
                    )}
                    {bmi && (
                        <span className={`px-2 py-0.5 bg-slate-50 border border-slate-200 rounded-full text-[10px] font-bold ${bmiColor}`}>
                            BMI {bmi}
                        </span>
                    )}
                    {pregnancyInfo && (
                        <span className="px-2 py-0.5 bg-rose-100 border border-rose-300 rounded-full text-[10px] font-bold text-rose-700 flex items-center gap-1">
                            <Baby size={8} /> {pregnancyInfo.gestWeeks}w{pregnancyInfo.gestDays}d
                        </span>
                    )}
                    {loading && <Loader2 size={14} className="animate-spin text-indigo-400" />}
                </div>
            </button>

            {/* ── Vitals Strip (always visible) ───────────────────────────────── */}
            {latestEnc && (latestEnc.bp_systolic || latestEnc.heart_rate || latestEnc.temperature || latestEnc.rbs || latestEnc.respiratory_rate) && (
                <div className="px-4 py-2 bg-gradient-to-r from-sky-50 to-teal-50 border-t border-b border-sky-100 flex flex-wrap items-center gap-3 text-[11px]">
                    {latestEnc.bp_systolic && latestEnc.bp_diastolic && (
                        <span className={isDangerousVital('bp_systolic', latestEnc.bp_systolic) || isDangerousVital('bp_diastolic', latestEnc.bp_diastolic) ? "flex items-center gap-1 font-bold text-red-700 bg-red-100 px-1.5 py-0.5 rounded animate-pulse" : "flex items-center gap-1 font-medium text-emerald-600"}><Activity size={10} /> BP: {latestEnc.bp_systolic}/{latestEnc.bp_diastolic}</span>
                    )}
                    {latestEnc.heart_rate && (
                        <span className={isDangerousVital('heart_rate', latestEnc.heart_rate) ? "flex items-center gap-1 font-bold text-red-700 bg-red-100 px-1.5 py-0.5 rounded animate-pulse" : "flex items-center gap-1 font-medium text-emerald-600"}><Heart size={10} /> HR: {latestEnc.heart_rate}</span>
                    )}
                    {latestEnc.temperature && (
                        <span className={isDangerousVital('temperature', latestEnc.temperature) ? "flex items-center gap-1 font-bold text-red-700 bg-red-100 px-1.5 py-0.5 rounded animate-pulse" : "flex items-center gap-1 font-medium text-emerald-600"}><Thermometer size={10} /> T: {latestEnc.temperature}°C</span>
                    )}
                    {latestEnc.rbs && (
                        <span className={isDangerousVital('rbs', latestEnc.rbs) ? "flex items-center gap-1 font-bold text-red-700 bg-red-100 px-1.5 py-0.5 rounded animate-pulse" : "flex items-center gap-1 font-medium text-emerald-600"}><Droplet size={10} /> RBS: {latestEnc.rbs}</span>
                    )}
                    {latestEnc.respiratory_rate && (
                        <span className={isDangerousVital('respiratory_rate', latestEnc.respiratory_rate) ? "flex items-center gap-1 font-bold text-red-700 bg-red-100 px-1.5 py-0.5 rounded animate-pulse" : "flex items-center gap-1 font-medium text-emerald-600"}>RSP: {latestEnc.respiratory_rate}</span>
                    )}
                    {latestEnc.body_weight && (
                        <span className="flex items-center gap-1 font-medium text-slate-600">Wt: {latestEnc.body_weight}kg</span>
                    )}
                    {latestEnc.hba1c && (
                        <span className={isDangerousVital('hba1c', latestEnc.hba1c) ? "flex items-center gap-1 font-bold text-red-700 bg-red-100 px-1.5 py-0.5 rounded animate-pulse" : "flex items-center gap-1 font-medium text-emerald-600"}>A1c: {latestEnc.hba1c}%</span>
                    )}
                    <span className="ml-auto flex items-center gap-1 text-slate-400"><Clock size={10} /> {lastVisitDate}</span>
                </div>
            )}

            {/* ── Pregnancy Strip (always visible for pregnant patients) ────────── */}
            {pregnancyInfo && (
                <div className="px-4 py-2.5 bg-gradient-to-r from-rose-50 to-pink-50 border-t border-b border-rose-100 flex flex-wrap items-center gap-4 text-[11px]">
                    <span className="flex items-center gap-1.5 font-bold text-rose-700">
                        <Baby size={12} className="text-rose-500" /> Pregnant
                    </span>
                    <span className="flex items-center gap-1 font-semibold text-rose-600">
                        EDD: <strong>{pregnancyInfo.edd.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}</strong>
                    </span>
                    <span className="flex items-center gap-1 font-semibold text-slate-700">
                        GA: <strong>{pregnancyInfo.gestWeeks}w {pregnancyInfo.gestDays}d</strong>
                    </span>
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${pregnancyInfo.trimester === '1st' ? 'bg-green-100 text-green-700 border-green-200'
                        : pregnancyInfo.trimester === '2nd' ? 'bg-blue-100 text-blue-700 border-blue-200'
                            : 'bg-purple-100 text-purple-700 border-purple-200'
                        }`}>
                        {pregnancyInfo.trimester} Trimester
                    </span>
                    {pregnancyInfo.isPostDue && (
                        <span className="flex items-center gap-1 font-bold text-red-600 bg-red-100 px-1.5 py-0.5 rounded animate-pulse">
                            <AlertTriangle size={10} /> Overdue
                        </span>
                    )}
                    <span className="ml-auto text-rose-400 font-medium">
                        {pregnancyInfo.isPostDue
                            ? `${pregnancyInfo.totalDays - 280}d overdue`
                            : `${pregnancyInfo.daysRemaining}d remaining`
                        }
                    </span>
                </div>
            )}

            {/* ── Visit History Toggle (always visible below vitals) ──────────── */}
            {encounters.length > 0 && (
                <button
                    type="button"
                    onClick={(e) => { e.stopPropagation(); setShowHistory(v => !v); }}
                    className="w-full flex items-center justify-between px-4 py-2 text-xs font-semibold text-indigo-600 hover:bg-indigo-50 transition-colors border-b border-slate-100"
                >
                    <span className="flex items-center gap-1.5"><History size={12} /> Visit History ({encounters.length})</span>
                    {showHistory ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                </button>
            )}

            {/* ── Visit History Changelog ──────────────────────────────────────── */}
            {showHistory && encounters.length > 0 && (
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

            {/* ── Drug Allergy Alert ──────────────────────────────────────────── */}
            {drugAllergyCount > 0 && isExpanded && (
                <div className="px-4 py-2 bg-red-50 border-b border-red-200 flex items-center gap-2">
                    <AlertTriangle size={14} className="text-red-600 shrink-0" />
                    <span className="text-xs font-semibold text-red-700">Drug Allergies:</span>
                    <div className="flex flex-wrap gap-1">
                        {profile!.drug_allergies!.map((a, i) => (
                            <span key={i} className="px-2 py-0.5 bg-red-100 border border-red-300 rounded-full text-[10px] font-bold text-red-800">{a}</span>
                        ))}
                    </div>
                </div>
            )}

            {/* ── Expanded Content ────────────────────────────────────────────── */}
            {isExpanded && (
                <div className="animate-in fade-in slide-in-from-top-2 duration-200">
                    {/* Tab Bar */}
                    <div className="flex border-b border-slate-200 overflow-x-auto scrollbar-hide bg-slate-50">
                        {TABS.map(tab => (
                            <button
                                key={tab.id}
                                type="button"
                                onClick={() => setActiveTab(tab.id)}
                                className={`flex items-center gap-1.5 px-4 py-2.5 text-[11px] font-semibold whitespace-nowrap transition-all border-b-2 ${activeTab === tab.id
                                    ? 'border-indigo-500 text-indigo-700 bg-white'
                                    : 'border-transparent text-slate-500 hover:text-slate-700 hover:bg-slate-100'
                                    }`}
                            >
                                <tab.icon size={12} />
                                {tab.label}
                            </button>
                        ))}
                    </div>

                    {/* Tab Content */}
                    <div className="p-4 space-y-4 max-h-[500px] overflow-y-auto">

                        {/* ── Demographics Tab ───────────────────────────────────────── */}
                        {activeTab === 'demographics' && (
                            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                                <FieldInput label="Full Name" field="full_name" placeholder="Patient full name" icon={UserIcon} isReadonly={isReadonly} profile={profile} updateField={updateField} />
                                <FieldInput label="Date of Birth" field="date_of_birth" type="date" isReadonly={isReadonly} profile={profile} updateField={updateField} />
                                <SelectInput label="Gender" field="gender" options={[
                                    { value: 'male', label: 'Male' },
                                    { value: 'female', label: 'Female' },
                                    { value: 'other', label: 'Other' }
                                ]} isReadonly={isReadonly} profile={profile} updateField={updateField} />
                                <FieldInput label="National ID" field="national_id" placeholder="National ID number" icon={Shield} isReadonly={isReadonly} profile={profile} updateField={updateField} />
                                <FieldInput label="Phone (Primary)" field="phone_primary" placeholder="01xxxxxxxxx" icon={Phone} isReadonly={isReadonly} profile={profile} updateField={updateField} />
                                <FieldInput label="Phone (Secondary)" field="phone_secondary" placeholder="Alt phone" icon={Phone} isReadonly={isReadonly} profile={profile} updateField={updateField} />
                                <FieldInput label="Address" field="address" placeholder="City / area" icon={MapPin} isReadonly={isReadonly} profile={profile} updateField={updateField} />
                                <FieldInput label="Occupation" field="occupation" placeholder="Job / work" icon={Briefcase} isReadonly={isReadonly} profile={profile} updateField={updateField} />
                                <SelectInput label="Marital Status" field="marital_status" options={[
                                    { value: 'single', label: 'Single' },
                                    { value: 'married', label: 'Married' },
                                    { value: 'divorced', label: 'Divorced' },
                                    { value: 'widowed', label: 'Widowed' }
                                ]} isReadonly={isReadonly} profile={profile} updateField={updateField} />
                                <SelectInput label="Blood Type" field="blood_type" icon={Droplet} options={[
                                    { value: 'A+', label: 'A+' }, { value: 'A-', label: 'A-' },
                                    { value: 'B+', label: 'B+' }, { value: 'B-', label: 'B-' },
                                    { value: 'AB+', label: 'AB+' }, { value: 'AB-', label: 'AB-' },
                                    { value: 'O+', label: 'O+' }, { value: 'O-', label: 'O-' },
                                ]} isReadonly={isReadonly} profile={profile} updateField={updateField} />
                            </div>
                        )}

                        {/* ── Vitals Tab ─────────────────────────────────────────────── */}
                        {activeTab === 'vitals' && (
                            <div>
                                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 mb-4">
                                    <FieldInput label="Height (cm)" field="height_cm" type="number" placeholder="170" icon={Ruler} isReadonly={isReadonly} profile={profile} updateField={updateField} />
                                    <FieldInput label="Weight (kg)" field="weight_kg" type="number" placeholder="70" icon={Weight} isReadonly={isReadonly} profile={profile} updateField={updateField} />
                                    <div>
                                        <label className="block text-[10px] font-semibold text-slate-500 uppercase tracking-wider mb-1">BMI (auto)</label>
                                        <div className={`px-3 py-1.5 text-xs border border-slate-200 rounded-lg bg-slate-50 ${bmiColor} font-bold`}>
                                            {bmi ? `${bmi} — ${bmiCategory}` : '—'}
                                        </div>
                                    </div>
                                </div>

                                {/* ── Pregnancy Due Date Calculator (Female only) ─────────── */}
                                {profile?.gender === 'female' && (
                                    <div className="mt-4 bg-gradient-to-br from-rose-50 to-pink-50 border border-rose-200 rounded-xl p-4 relative overflow-hidden">
                                        {/* Decorative bg */}
                                        <div className="absolute top-0 right-0 opacity-5 text-rose-400 pointer-events-none" style={{ fontSize: '120px', lineHeight: 1, transform: 'translate(20px, -20px)' }}>🤰</div>

                                        <h5 className="text-xs font-bold text-rose-700 uppercase tracking-widest mb-3 flex items-center gap-1.5">
                                            <Baby size={14} className="text-rose-500" />
                                            Pregnancy Due Date Calculator
                                        </h5>

                                        {/* LMP Input */}
                                        <div className="mb-4">
                                            <FieldInput
                                                label="Last Menstrual Period (LMP)"
                                                field="lmp_date"
                                                type="date"
                                                placeholder="Select LMP date"
                                                isReadonly={isReadonly}
                                                profile={profile}
                                                updateField={updateField}
                                            />
                                        </div>

                                        {/* Computed Results — using shared pregnancyInfo */}
                                        {profile?.lmp_date && !pregnancyInfo && (
                                            <div className="bg-amber-50 border border-amber-200 rounded-lg p-3 text-xs text-amber-700 font-medium flex items-center gap-2">
                                                <AlertTriangle size={14} />
                                                LMP date is in the future. Please enter a valid past date.
                                            </div>
                                        )}

                                        {pregnancyInfo && (
                                            <div className="space-y-3">
                                                {/* Main Stats Row */}
                                                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                                                    <div className="bg-white rounded-lg border border-rose-100 p-3 text-center shadow-sm">
                                                        <p className="text-[9px] font-bold text-rose-400 uppercase tracking-widest mb-1">Due Date</p>
                                                        <p className="text-base font-black text-rose-700">{pregnancyInfo.edd.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}</p>
                                                    </div>
                                                    <div className="bg-white rounded-lg border border-rose-100 p-3 text-center shadow-sm">
                                                        <p className="text-[9px] font-bold text-rose-400 uppercase tracking-widest mb-1">Gestational Age</p>
                                                        <p className="text-base font-black text-slate-800">{pregnancyInfo.gestWeeks}<span className="text-xs font-semibold text-slate-500">w</span> {pregnancyInfo.gestDays}<span className="text-xs font-semibold text-slate-500">d</span></p>
                                                    </div>
                                                    <div className="bg-white rounded-lg border border-rose-100 p-3 text-center shadow-sm">
                                                        <p className="text-[9px] font-bold text-rose-400 uppercase tracking-widest mb-1">Trimester</p>
                                                        <span className={`inline-block px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${pregnancyInfo.trimester === '1st' ? 'bg-green-100 text-green-700 border-green-200'
                                                            : pregnancyInfo.trimester === '2nd' ? 'bg-blue-100 text-blue-700 border-blue-200'
                                                                : 'bg-purple-100 text-purple-700 border-purple-200'
                                                            }`}>{pregnancyInfo.trimester}</span>
                                                    </div>
                                                    <div className="bg-white rounded-lg border border-rose-100 p-3 text-center shadow-sm">
                                                        <p className="text-[9px] font-bold text-rose-400 uppercase tracking-widest mb-1">{pregnancyInfo.isPostDue ? 'Overdue By' : 'Days Left'}</p>
                                                        <p className={`text-base font-black ${pregnancyInfo.isPostDue ? 'text-red-600' : 'text-slate-800'}`}>
                                                            {pregnancyInfo.isPostDue ? `${pregnancyInfo.totalDays - 280} days` : `${pregnancyInfo.daysRemaining}`}
                                                        </p>
                                                    </div>
                                                </div>

                                                {/* Progress Bar */}
                                                <div>
                                                    <div className="flex justify-between items-center mb-1">
                                                        <span className="text-[10px] font-semibold text-rose-500">Progress</span>
                                                        <span className="text-[10px] font-bold text-rose-600">{Math.min(40, pregnancyInfo.gestWeeks)} / 40 weeks</span>
                                                    </div>
                                                    <div className="w-full bg-rose-100 rounded-full h-2.5 overflow-hidden">
                                                        <div
                                                            className={`h-2.5 rounded-full transition-all duration-500 ${pregnancyInfo.isPostDue ? 'bg-red-500' : 'bg-gradient-to-r from-rose-400 to-pink-500'}`}
                                                            style={{ width: `${pregnancyInfo.progressPercent}%` }}
                                                        ></div>
                                                    </div>
                                                    <div className="flex justify-between mt-1">
                                                        <span className="text-[9px] text-slate-400">T1 (0–12w)</span>
                                                        <span className="text-[9px] text-slate-400">T2 (13–27w)</span>
                                                        <span className="text-[9px] text-slate-400">T3 (28–40w)</span>
                                                    </div>
                                                </div>

                                                {/* Post-due warning */}
                                                {pregnancyInfo.isPostDue && (
                                                    <div className="bg-red-50 border border-red-200 rounded-lg p-2.5 text-xs text-red-700 font-semibold flex items-center gap-2">
                                                        <AlertTriangle size={14} className="text-red-500" />
                                                        Patient is past estimated due date ({pregnancyInfo.totalDays - 280} days overdue)
                                                    </div>
                                                )}
                                            </div>
                                        )}
                                    </div>
                                )}
                            </div>
                        )}

                        {/* ── Medical History Tab ────────────────────────────────────── */}
                        {activeTab === 'medical' && (
                            <div className="space-y-4">
                                <div>
                                    <label className="block text-[10px] font-semibold text-slate-500 uppercase tracking-wider mb-2 flex items-center gap-1">
                                        <Heart size={10} /> Chronic Diseases
                                    </label>
                                    <ChipArray
                                        field="chronic_diseases"
                                        color="amber"
                                        presets={CHRONIC_PRESETS}
                                        showPresetState={showChronicPresets}
                                        setShowPresetState={setShowChronicPresets}
                                        inputValue={newChronicInput}
                                        setInputValue={setNewChronicInput}
                                        isReadonly={isReadonly}
                                        profile={profile}
                                        addToArray={addToArray}
                                        removeFromArray={removeFromArray}
                                    />
                                </div>
                                <TextAreaInput label="Surgical History" field="surgical_history" placeholder="Previous surgeries..." isReadonly={isReadonly} profile={profile} updateField={updateField} />
                                <TextAreaInput label="Past Hospitalizations" field="past_hospitalizations" placeholder="Major admissions..." isReadonly={isReadonly} profile={profile} updateField={updateField} />
                            </div>
                        )}

                        {/* ── Allergies Tab ──────────────────────────────────────────── */}
                        {activeTab === 'allergies' && (
                            <div className="space-y-4">
                                <div>
                                    <label className="block text-[10px] font-semibold text-red-500 uppercase tracking-wider mb-2 flex items-center gap-1">
                                        <ShieldAlert size={10} /> Drug Allergies (CRITICAL)
                                    </label>
                                    <ChipArray
                                        field="drug_allergies"
                                        color="red"
                                        presets={COMMON_DRUG_ALLERGIES}
                                        showPresetState={showAllergyPresets}
                                        setShowPresetState={setShowAllergyPresets}
                                        inputValue={newDrugAllergyInput}
                                        setInputValue={setNewDrugAllergyInput}
                                        isReadonly={isReadonly}
                                        profile={profile}
                                        addToArray={addToArray}
                                        removeFromArray={removeFromArray}
                                    />
                                </div>
                                <div>
                                    <label className="block text-[10px] font-semibold text-slate-500 uppercase tracking-wider mb-2">Food Allergies</label>
                                    <ChipArray
                                        field="food_allergies"
                                        color="orange"
                                        inputValue={newFoodAllergyInput}
                                        setInputValue={setNewFoodAllergyInput}
                                        isReadonly={isReadonly}
                                        profile={profile}
                                        addToArray={addToArray}
                                        removeFromArray={removeFromArray}
                                    />
                                </div>
                                <TextAreaInput label="Other Allergies" field="other_allergies" placeholder="Latex, contrast dye, etc." isReadonly={isReadonly} profile={profile} updateField={updateField} />
                            </div>
                        )}

                        {/* ── Family & Social Tab ────────────────────────────────────── */}
                        {activeTab === 'family' && (
                            <div className="space-y-4">
                                <TextAreaInput label="Family History" field="family_history" placeholder="Hereditary conditions (DM, HTN, cancer...)" rows={3} isReadonly={isReadonly} profile={profile} updateField={updateField} />
                                <div className="grid grid-cols-2 gap-3">
                                    <SelectInput label="Smoking Status" field="smoking_status" icon={Cigarette} options={[
                                        { value: 'never', label: 'Never' },
                                        { value: 'former', label: 'Former' },
                                        { value: 'current', label: 'Current' },
                                    ]} isReadonly={isReadonly} profile={profile} updateField={updateField} />
                                    <SelectInput label="Alcohol Use" field="alcohol_use" icon={Wine} options={[
                                        { value: 'none', label: 'None' },
                                        { value: 'social', label: 'Social' },
                                        { value: 'regular', label: 'Regular' },
                                    ]} isReadonly={isReadonly} profile={profile} updateField={updateField} />
                                </div>
                                <TextAreaInput label="Special Habits" field="special_habits" placeholder="Other relevant habits..." isReadonly={isReadonly} profile={profile} updateField={updateField} />
                            </div>
                        )}

                        {/* ── Insurance Tab ──────────────────────────────────────────── */}
                        {activeTab === 'insurance' && (
                            <div className="grid grid-cols-2 gap-3">
                                <FieldInput label="Insurance Provider" field="insurance_provider" placeholder="Company name" icon={Building2} isReadonly={isReadonly} profile={profile} updateField={updateField} />
                                <FieldInput label="Insurance / Policy ID" field="insurance_id" placeholder="Policy number" icon={CreditCard} isReadonly={isReadonly} profile={profile} updateField={updateField} />
                                <FieldInput label="Emergency Contact Name" field="emergency_contact_name" placeholder="Contact name" icon={UserIcon} isReadonly={isReadonly} profile={profile} updateField={updateField} />
                                <FieldInput label="Emergency Contact Phone" field="emergency_contact_phone" placeholder="01xxxxxxxxx" icon={Phone} isReadonly={isReadonly} profile={profile} updateField={updateField} />
                            </div>
                        )}

                        {/* ── Notes Tab ──────────────────────────────────────────────── */}
                        {activeTab === 'notes' && (
                            <TextAreaInput label="Doctor Notes (Persistent)" field="doctor_notes" placeholder="General notes about this patient..." rows={5} isReadonly={isReadonly} profile={profile} updateField={updateField} />
                        )}

                        {/* ── Referral Tab ──────────────────────────────────────── */}
                        {activeTab === 'referral' && !isReadonly && (
                            <div className="space-y-4">
                                <div className="flex items-center gap-2 mb-2">
                                    <ArrowRightLeft size={16} className="text-violet-500" />
                                    <h4 className="text-sm font-bold text-slate-700">Transfer Patient Records</h4>
                                </div>
                                <p className="text-xs text-slate-500">
                                    Copy all records (encounters, profile, appointments, prescriptions) to another doctor.
                                    Your original records will be <strong>kept intact</strong>.
                                </p>

                                {referralStep === 'input' && (
                                    <div className="space-y-3">
                                        <div>
                                            <label className="block text-[10px] font-semibold text-slate-500 uppercase tracking-wider mb-1">Target Doctor Email</label>
                                            <input
                                                type="email"
                                                value={referralEmail}
                                                onChange={(e) => setReferralEmail(e.target.value)}
                                                placeholder="doctor@example.com"
                                                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:ring-2 focus:ring-violet-200 focus:border-violet-400 outline-none transition-all"
                                            />
                                        </div>
                                        {referralError && (
                                            <div className="flex items-center gap-2 text-xs text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
                                                <AlertTriangle size={12} /> {referralError}
                                            </div>
                                        )}
                                        <button
                                            type="button"
                                            onClick={handleReferralPreview}
                                            className="flex items-center gap-2 px-4 py-2 bg-violet-500 hover:bg-violet-600 text-white text-xs font-semibold rounded-lg transition-all shadow-sm"
                                        >
                                            <Send size={12} /> Preview Transfer
                                        </button>
                                    </div>
                                )}

                                {referralStep === 'confirm' && (
                                    <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 space-y-3">
                                        <div className="flex items-center gap-2 text-sm font-bold text-amber-800">
                                            <AlertTriangle size={16} className="text-amber-500" />
                                            Confirm Transfer
                                        </div>
                                        <p className="text-xs text-amber-700">
                                            You are about to <strong>copy all records</strong> for <strong>{profile?.full_name || patientName || `Patient #${patientId}`}</strong> to <strong>{referralEmail}</strong>.
                                            This includes encounters, profiles, appointments, and prescription invoices.
                                        </p>
                                        <p className="text-xs text-amber-600 italic">
                                            Records will be assigned to the target doctor's first active clinic.
                                        </p>
                                        <div className="flex items-center gap-3 pt-1">
                                            <button
                                                type="button"
                                                onClick={handleReferralConfirm}
                                                disabled={referralLoading}
                                                className="flex items-center gap-2 px-4 py-2 bg-violet-600 hover:bg-violet-700 text-white text-xs font-bold rounded-lg transition-all shadow-sm disabled:opacity-50"
                                            >
                                                {referralLoading ? <Loader2 size={12} className="animate-spin" /> : <CheckCircle size={12} />}
                                                {referralLoading ? 'Transferring...' : 'Confirm Transfer'}
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => setReferralStep('input')}
                                                disabled={referralLoading}
                                                className="px-4 py-2 text-xs font-medium text-slate-600 hover:text-slate-800 transition-colors"
                                            >
                                                Cancel
                                            </button>
                                        </div>
                                    </div>
                                )}

                                {referralStep === 'done' && referralResult && (
                                    <div className="bg-green-50 border border-green-200 rounded-xl p-4 space-y-3">
                                        <div className="flex items-center gap-2 text-sm font-bold text-green-800">
                                            <CheckCircle size={16} className="text-green-500" />
                                            Transfer Complete
                                        </div>
                                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                                            {[['Encounters', referralResult.records_transferred?.encounters],
                                            ['Profiles', referralResult.records_transferred?.profiles],
                                            ['Appointments', referralResult.records_transferred?.appointments],
                                            ['Invoices', referralResult.records_transferred?.invoices]].map(([label, count]) => (
                                                <div key={label as string} className="bg-white rounded-lg border border-green-100 p-2 text-center">
                                                    <div className="text-[10px] text-green-500 font-bold uppercase">{label}</div>
                                                    <div className="text-lg font-black text-green-700">{count || 0}</div>
                                                </div>
                                            ))}
                                        </div>
                                        <button
                                            type="button"
                                            onClick={resetReferral}
                                            className="px-4 py-1.5 text-xs font-medium text-violet-600 hover:text-violet-800 border border-violet-200 rounded-lg hover:bg-violet-50 transition-all"
                                        >
                                            Transfer Another
                                        </button>
                                    </div>
                                )}
                            </div>
                        )}
                    </div>

                    {/* ── Save Bar ─────────────────────────────────────────────────── */}
                    {!isReadonly && (
                        <div className="flex items-center justify-between px-4 py-2.5 bg-slate-50 border-t border-slate-200">
                            <div className="flex items-center gap-2 text-xs">
                                {saveMessage && <span className="text-xs font-medium">{saveMessage}</span>}
                                {hasChanges && !saveMessage && <span className="text-amber-600 font-medium">● Unsaved changes</span>}
                                {!hasChanges && !saveMessage && profile?.updated_at && (
                                    <span className="text-slate-400">Last updated: {formatEgyptDate(profile.updated_at)}</span>
                                )}
                            </div>
                            <button
                                type="button"
                                onClick={handleSave}
                                disabled={saving || !hasChanges}
                                className="flex items-center gap-1.5 px-4 py-1.5 bg-indigo-500 hover:bg-indigo-600 text-white text-xs font-semibold rounded-lg transition-all disabled:opacity-40 disabled:cursor-not-allowed shadow-sm hover:shadow"
                            >
                                {saving ? <Loader2 size={12} className="animate-spin" /> : <Save size={12} />}
                                {saving ? 'Saving...' : 'Save Profile'}
                            </button>
                        </div>
                    )}
                    {isReadonly && profile?.updated_at && (
                        <div className="px-4 py-2 bg-slate-50 border-t border-slate-200">
                            <span className="text-xs text-slate-400">Last updated: {formatEgyptDate(profile.updated_at)}</span>
                        </div>
                    )}
                </div>
            )}
        </div>
    );
};
