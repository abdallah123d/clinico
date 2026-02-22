import React, { useState, useEffect } from 'react';
import {
  Edit3, FileText, User as UserIcon, RefreshCw, Phone, ClipboardList, Pill, CheckCircle, Save, X,
  HeartPulse, Wind, Utensils, TestTube, Activity, Brain, Droplet, Baby, ShieldPlus, Stethoscope, Plus, Search,
  Trash2, ChevronDown, ChevronRight, Heart
} from 'lucide-react';
import { MiniAudioRecorder } from './MiniAudioRecorder';
import { transcriptionService, dbService } from '../services/api';
import { generateTempId } from '../utils/helpers';
import { isDangerousVital } from './PatientProfilePanel';

interface ConsultationFormProps {
  patientId: string;
  setPatientId: (val: string) => void;
  patientName: string;
  setPatientName: (val: string) => void;
  phoneNumber: string;
  setPhoneNumber: (val: string) => void;
  history: string;
  setHistory: React.Dispatch<React.SetStateAction<string>>;
  medications: string;
  setMedications: React.Dispatch<React.SetStateAction<string>>;
  instructions: string;
  setInstructions: React.Dispatch<React.SetStateAction<string>>;
  isDraftFilled: boolean;
  setIsDraftFilled: (val: boolean) => void;
  loading: boolean;
  onSave: () => void;
  onReset: () => void;
  // Vitals
  vitals?: {
    bp_systolic: string;
    bp_diastolic: string;
    heart_rate: string;
    temperature: string;
    rbs: string;
    respiratory_rate: string;
    body_weight: string;
    hba1c: string;
  };
  setVitals?: (v: any) => void;
  onSaveVitals?: () => void;
  vitalsLoading?: boolean;
}

// --- Medical Branches Data Configuration ---
const MEDICAL_BRANCHES = [
  {
    id: 'admission',
    name: 'Admission Panel',
    icon: Stethoscope,
    color: 'bg-slate-100 text-slate-700 hover:bg-slate-200',
    suggestions: ['CBC', 'Kidney Function Test (Creatinine/Urea)', 'Liver Function Test (ALT/AST)', 'Random Blood Sugar', 'Viral Markers (HCV, HBV, HIV)', 'Coagulation Profile (INR)', 'Urinalysis', 'ECG']
  },
  {
    id: 'cardio',
    name: 'Cardiovascular',
    icon: HeartPulse,
    color: 'bg-red-50 text-red-600 hover:bg-red-100',
    suggestions: ['ECG (12-lead)', 'Echocardiogram', 'Troponin I/T', 'CK-MB', 'Lipid Profile', 'Holter Monitor', 'Stress Test']
  },
  {
    id: 'resp',
    name: 'Respiratory',
    icon: Wind,
    color: 'bg-sky-50 text-sky-600 hover:bg-sky-100',
    suggestions: ['Chest X-Ray (PA View)', 'CT Chest', 'Spirometry', 'ABG', 'D-Dimer', 'Sputum Culture', 'Bronchoscopy']
  },
  {
    id: 'gi',
    name: 'GI & Hepatobiliary',
    icon: Utensils,
    color: 'bg-amber-50 text-amber-600 hover:bg-amber-100',
    suggestions: ['Abdominal Ultrasound', 'Liver Function Tests', 'Amylase & Lipase', 'H. Pylori Ag (Stool)', 'Stool Analysis', 'Endoscopy', 'Colonoscopy', 'Viral Markers']
  },
  {
    id: 'renal',
    name: 'Renal & Urinary',
    icon: TestTube,
    color: 'bg-yellow-50 text-yellow-600 hover:bg-yellow-100',
    suggestions: ['Urinalysis', 'Serum Creatinine & Urea', 'Electrolytes (Na, K, Ca)', 'Urine Culture', 'Pelvi-abdominal Ultrasound', 'ACR (Albumin/Creatinine Ratio)', '24h Urine Protein']
  },
  {
    id: 'endocrine',
    name: 'Endocrine',
    icon: Activity,
    color: 'bg-orange-50 text-orange-600 hover:bg-orange-100',
    suggestions: ['HbA1c', 'Thyroid Profile (TSH, Free T3, Free T4)', 'Serum Cortisol (8AM)', 'Prolactin', 'Vitamin D Level', 'PTH']
  },
  {
    id: 'neuro',
    name: 'Neurological',
    icon: Brain,
    color: 'bg-purple-50 text-purple-600 hover:bg-purple-100',
    suggestions: ['CT Brain', 'MRI Brain', 'EEG', 'Carotid Doppler', 'Lumbar Puncture (CSF Analysis)', 'Nerve Conduction Study']
  },
  {
    id: 'hema',
    name: 'Hem & Onc',
    icon: Droplet,
    color: 'bg-rose-50 text-rose-600 hover:bg-rose-100',
    suggestions: ['CBC with Differential', 'Peripheral Blood Smear', 'Coagulation Profile', 'Iron Profile', 'Tumor Markers (CEA, CA19-9, PSA)', 'Bone Marrow Biopsy']
  },
  {
    id: 'rheum',
    name: 'Rheum & Immuno',
    icon: ShieldPlus,
    color: 'bg-indigo-50 text-indigo-600 hover:bg-indigo-100',
    suggestions: ['ESR & CRP', 'ANA', 'Rheumatoid Factor', 'Anti-CCP', 'Serum Uric Acid', 'C3, C4 Complement']
  },
  {
    id: 'obs',
    name: 'OBS & Gyn',
    icon: Baby,
    color: 'bg-pink-50 text-pink-600 hover:bg-pink-100',
    suggestions: ['Pelvic Ultrasound', 'Beta-HCG (Digital)', 'Pap Smear', 'Vaginal Swab', 'Mammogram', 'Fetal Anomaly Scan']
  },
];

export const ConsultationForm: React.FC<ConsultationFormProps> = ({
  patientId, setPatientId,
  patientName, setPatientName,
  phoneNumber, setPhoneNumber,
  history, setHistory,
  medications, setMedications,
  instructions, setInstructions,
  isDraftFilled, setIsDraftFilled,
  loading, onSave, onReset,
  vitals, setVitals, onSaveVitals, vitalsLoading
}) => {

  const [activeBranchId, setActiveBranchId] = useState<string | null>(null);
  const [showVitals, setShowVitals] = useState<boolean>(false);
  const [medSearchTerm, setMedSearchTerm] = useState('');
  const [filteredMeds, setFilteredMeds] = useState<string[]>([]);
  const [isMedListVisible, setIsMedListVisible] = useState(false);

  // --- Custom Drug State ---
  const [customDrugs, setCustomDrugs] = useState<{ id: string; name: string }[]>([]);
  const [showAddDrug, setShowAddDrug] = useState(false);
  const [newDrugName, setNewDrugName] = useState('');
  const [addingDrug, setAddingDrug] = useState(false);
  const [showManageDrugs, setShowManageDrugs] = useState(false);

  // --- Custom Instructions State ---
  const [customInstructions, setCustomInstructions] = useState<{ id: string; content: string; category: string }[]>([]);
  const [showCustomInstructions, setShowCustomInstructions] = useState(false);
  const [showAddInstruction, setShowAddInstruction] = useState(false);
  const [newInstructionContent, setNewInstructionContent] = useState('');
  const [newInstructionCategory, setNewInstructionCategory] = useState('General');
  const [addingInstruction, setAddingInstruction] = useState(false);

  const DEFAULT_MEDICATIONS = React.useMemo(() => [
    "Panadol (Paracetamol)", "Augmentin (Amoxicillin/Clavulanic Acid)", "Controloc (Pantoprazole)", "Concor (Bisoprolol)",
    "Voltaren (Diclofenac Sodium)", "Clexane (Enoxaparin)", "Glucophage (Metformin)", "Hibiotic (Amoxicillin/Clavulanic Acid)",
    "Cataflam (Diclofenac Potassium)", "Alphintern (Chymotrypsin/Trypsin)", "Nexium (Esomeprazole)", "Adolor (Ketorolac)",
    "Plavix (Clopidogrel)", "Brufen (Ibuprofen)", "Janumet (Sitagliptin/Metformin)", "Flumox (Amoxicillin/Flucloxacillin)",
    "Zithromax (Azithromycin)", "Exforge (Amlodipine/Valsartan)", "Lipitor (Atorvastatin)", "Antopral (Pantoprazole)",
    "Curam (Amoxicillin/Clavulanic Acid)", "Buscopan (Hyoscine Butylbromide)", "Motinorm (Domperidone)", "Librax (Chlordiazepoxide/Clidinium)",
    "Ambezim-G (Chymotrypsin/Trypsin)", "Crestor (Rosuvastatin)", "Conventin (Gabapentin)", "Milga (Vit B1/B6/B12)",
    "Neuroton (Vit B-Complex)", "Diamicron (Gliclazide)", "Amaryl (Glimepiride)", "Lantus (Insulin Glargine)",
    "Eltroxin (Levothyroxine)", "Telfast (Fexofenadine)", "Zyrtec (Cetirizine)", "Ventolin (Salbutamol)",
    "Flagyl (Metronidazole)", "Amrizole (Metronidazole)", "Diclac (Diclofenac Sodium)", "Catafast (Diclofenac Potassium)",
    "Ketolac (Ketorolac)", "Cefotax (Cefotaxime)", "Ceftriaxone (Ceftriaxone)", "Epicephin (Ceftriaxone)",
    "Xoraxon (Ceftriaxone)", "Unictam (Sultamicillin)", "Tavanic (Levofloxacin)", "Eliquis (Apixaban)",
    "Xarelto (Rivaroxaban)", "Co-Tareg (Valsartan/HCTZ)", "Antodine (Famotidine)", "Zurcal (Pantoprazole)",
    "Gaptin (Gabapentin)", "Depovit B12 (Cyanocobalamin)", "Cerebrolysin (Peptides)", "Otrivin (Xylometazoline)",
    "Foradil (Formoterol)", "Erec (Sildenafil)", "Virecta (Sildenafil)", "Viagra (Sildenafil)",
    "Feroglobin (Iron/Minerals)", "Omega-3 Plus (Fish Oil)", "C-Retard (Vitamin C)", "Pravotin (Lactoferrin)",
    "Duphaston (Dydrogesterone)", "Gynera (Gestodene/Ethinylestradiol)", "Mucogel (Aluminum/Magnesium)",
    "Spasmo-canulase (Digestive Enzymes)", "Gastrogel (Aluminum/Magnesium)", "Cidophage (Metformin)",
    "Galvus Met (Vildagliptin/Metformin)", "Trajenta (Linagliptin)", "Ator (Atorvastatin)", "Thrombo (Clopidogrel)",
    "Avelox (Moxifloxacin)", "Zinnat (Cefuroxime)", "Dalacin C (Clindamycin)", "Garamycin (Gentamicin)",
    "Fucidin (Fusidic Acid)", "Kenacomb (Triamcinolone/Nystatin)", "Panderm (Nystatin/Neomycin)", "Betaderm (Betamethasone)",
    "Diprofos (Betamethasone)", "Solu-Cortef (Hydrocortisone)", "Dexamethazone (Dexamethasone)", "Neurobion (Vitamin B1/B6/B12)",
    "Osteocare (Calcium/Vitamin D)", "Cal-Mag (Calcium/Magnesium)", "Alpha-Neuroton (Vitamin B Complex)", "Stugeron (Cinnarizine)",
    "Betaserc (Betahistine)", "Arcalion (Sulbutiamine)", "No-Spa (Drotaverine)", "Visceral (Tiemonium Methylsulfate)",
    "Colospasmin (Mebeverine)", "Duspatalin (Mebeverine)", "Gastreg (Trimebutine)", "Normaten (Atenolol/Chlorthalidone)",
    "Capoten (Captopril)", "test (test)"
  ], []);

  // Merge default + custom drugs for autocomplete
  const ALL_MEDICATIONS = React.useMemo(() => {
    const customNames = customDrugs.map(d => d.name);
    const defaultFiltered = DEFAULT_MEDICATIONS.filter(d => !customNames.includes(d));
    return [...customNames, ...defaultFiltered];
  }, [DEFAULT_MEDICATIONS, customDrugs]);

  const activeBranchSuggestions = React.useMemo(() =>
    MEDICAL_BRANCHES.find(b => b.id === activeBranchId)?.suggestions || [],
    [activeBranchId]);

  // State for top items
  const [topMedications, setTopMedications] = useState<string[]>([]);
  const [topHistory, setTopHistory] = useState<string[]>([]);
  const [topInstructions, setTopInstructions] = useState<string[]>([]);

  // Fetch Top Items + Custom Lists on mount
  useEffect(() => {
    const fetchTopItems = async () => {
      const meds = await dbService.getDoctorTopItems('medication');
      setTopMedications(meds.map(i => i.content));

      const hist = await dbService.getDoctorTopItems('history');
      setTopHistory(hist.map(i => i.content));

      const inst = await dbService.getDoctorTopItems('instruction');
      setTopInstructions(inst.map(i => i.content));

      // Load custom drugs & instructions
      const drugs = await dbService.getCustomDrugs();
      setCustomDrugs(drugs);

      const customInst = await dbService.getCustomInstructions();
      setCustomInstructions(customInst);
    };
    fetchTopItems();
  }, []);

  // --- Custom Drug Handlers ---
  const handleAddCustomDrug = async () => {
    const name = newDrugName.trim();
    if (!name) return;
    setAddingDrug(true);
    const result = await dbService.addCustomDrug(name);
    if (result.success && result.id) {
      setCustomDrugs(prev => [...prev, { id: result.id!, name }]);
    }
    setNewDrugName('');
    setShowAddDrug(false);
    setAddingDrug(false);
  };

  const handleDeleteCustomDrug = async (id: string) => {
    await dbService.deleteCustomDrug(id);
    setCustomDrugs(prev => prev.filter(d => d.id !== id));
  };

  // --- Custom Instruction Handlers ---
  const handleAddCustomInstruction = async () => {
    const content = newInstructionContent.trim();
    if (!content) return;
    setAddingInstruction(true);
    const result = await dbService.addCustomInstruction(content, newInstructionCategory);
    if (result.success && result.id) {
      setCustomInstructions(prev => [...prev, { id: result.id!, content, category: newInstructionCategory }]);
    }
    setNewInstructionContent('');
    setNewInstructionCategory('General');
    setShowAddInstruction(false);
    setAddingInstruction(false);
  };

  const handleDeleteCustomInstruction = async (id: string) => {
    await dbService.deleteCustomInstruction(id);
    setCustomInstructions(prev => prev.filter(i => i.id !== id));
  };

  // Group custom instructions by category
  const groupedInstructions = React.useMemo(() => {
    const groups: Record<string, { id: string; content: string }[]> = {};
    customInstructions.forEach(item => {
      const cat = item.category || 'General';
      if (!groups[cat]) groups[cat] = [];
      groups[cat].push({ id: item.id, content: item.content });
    });
    return groups;
  }, [customInstructions]);

  const handleQuickAdd = (item: string, currentText: string, setText: (s: string) => void) => {
    const newText = currentText ? `${currentText}\n${item}` : item;
    setText(newText);
  };

  const renderQuickAdd = (items: string[], currentText: string, setText: (s: string) => void) => {
    if (items.length === 0) return null;
    return (
      <div className="flex flex-wrap gap-2 mb-2">
        <span className="text-xs text-slate-400 font-semibold self-center mr-1">Quick Add:</span>
        {items.map((item, idx) => (
          <button
            key={idx}
            onClick={() => handleQuickAdd(item, currentText, setText)}
            type="button"
            className="px-2 py-1 bg-slate-100 hover:bg-emerald-50 hover:text-emerald-600 text-slate-600 text-xs rounded-full transition-colors border border-slate-200"
          >
            + {item}
          </button>
        ))}
      </div>
    );
  };



  const handleAppendText = React.useCallback((setter: React.Dispatch<React.SetStateAction<string>>, newText: string) => {
    setter(prev => {
      const trimmedPrev = prev.trim();
      if (!trimmedPrev) return newText;
      return `${trimmedPrev}\n${newText}`;
    });
  }, []);

  const handleClearField = React.useCallback((e: React.MouseEvent, setter: React.Dispatch<React.SetStateAction<string>>) => {
    e.stopPropagation();
    e.preventDefault();
    setter('');
  }, []);

  const toggleBranch = React.useCallback((id: string) => {
    setActiveBranchId(prev => prev === id ? null : id);
  }, []);

  // Stable handlers for Recorders to prevent re-renders
  const processHistoryAudio = React.useCallback((blob: Blob) => transcriptionService.processAudio(blob, 'history_recorder'), []);
  const onHistoryComplete = React.useCallback((text: string) => handleAppendText(setHistory, text), [handleAppendText, setHistory]);

  const processMedsAudio = React.useCallback((blob: Blob) => transcriptionService.processAudio(blob, 'medications_recorder'), []);
  const onMedsComplete = React.useCallback((text: string) => handleAppendText(setMedications, text), [handleAppendText, setMedications]);

  const processInstrAudio = React.useCallback((blob: Blob) => transcriptionService.processAudio(blob, 'instructions_recorder'), []);
  const onInstrComplete = React.useCallback((text: string) => handleAppendText(setInstructions, text), [handleAppendText, setInstructions]);

  return (
    <section id="notes-form" className={`scroll-mt-24 bg-white p-8 rounded-xl shadow-sm border transition-all duration-500 ${isDraftFilled ? 'border-medical-200 ring-4 ring-medical-50' : 'border-slate-200'}`}>

      {/* Vitals Section */}
      {vitals && setVitals && (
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
                    <input type="number" value={vitals.bp_systolic} onChange={e => setVitals({ ...vitals, bp_systolic: e.target.value })} placeholder="120" className={`w-full px-2 py-1 text-xs border rounded focus:ring-1 outline-none transition-colors ${isDangerousVital('bp_systolic', vitals.bp_systolic) ? 'border-red-500 bg-red-50 text-red-900 focus:ring-red-500' : 'border-slate-200 bg-white focus:ring-medical-400'}`} />
                    <span className="text-slate-400 text-xs self-center">/</span>
                    <input type="number" value={vitals.bp_diastolic} onChange={e => setVitals({ ...vitals, bp_diastolic: e.target.value })} placeholder="80" className={`w-full px-2 py-1 text-xs border rounded focus:ring-1 outline-none transition-colors ${isDangerousVital('bp_diastolic', vitals.bp_diastolic) ? 'border-red-500 bg-red-50 text-red-900 focus:ring-red-500' : 'border-slate-200 bg-white focus:ring-medical-400'}`} />
                  </div>
                </div>
                <div>
                  <label className="block text-[9px] font-bold text-slate-500 uppercase mb-0.5">HR (bpm)</label>
                  <input type="number" value={vitals.heart_rate} onChange={e => setVitals({ ...vitals, heart_rate: e.target.value })} placeholder="78" className={`w-full px-2 py-1 text-xs border rounded focus:ring-1 outline-none transition-colors ${isDangerousVital('heart_rate', vitals.heart_rate) ? 'border-red-500 bg-red-50 text-red-900 focus:ring-red-500' : 'border-slate-200 bg-white focus:ring-medical-400'}`} />
                </div>
                <div>
                  <label className="block text-[9px] font-bold text-slate-500 uppercase mb-0.5">Temp (°C)</label>
                  <input type="number" step="0.1" value={vitals.temperature} onChange={e => setVitals({ ...vitals, temperature: e.target.value })} placeholder="37.0" className={`w-full px-2 py-1 text-xs border rounded focus:ring-1 outline-none transition-colors ${isDangerousVital('temperature', vitals.temperature) ? 'border-red-500 bg-red-50 text-red-900 focus:ring-red-500' : 'border-slate-200 bg-white focus:ring-medical-400'}`} />
                </div>
                <div>
                  <label className="block text-[9px] font-bold text-slate-500 uppercase mb-0.5">RBS (mg/dL)</label>
                  <input type="number" value={vitals.rbs} onChange={e => setVitals({ ...vitals, rbs: e.target.value })} placeholder="110" className={`w-full px-2 py-1 text-xs border rounded focus:ring-1 outline-none transition-colors ${isDangerousVital('rbs', vitals.rbs) ? 'border-red-500 bg-red-50 text-red-900 focus:ring-red-500' : 'border-slate-200 bg-white focus:ring-medical-400'}`} />
                </div>
                <div>
                  <label className="block text-[9px] font-bold text-slate-500 uppercase mb-0.5">RSP Rate</label>
                  <input type="number" value={vitals.respiratory_rate} onChange={e => setVitals({ ...vitals, respiratory_rate: e.target.value })} placeholder="18" className={`w-full px-2 py-1 text-xs border rounded focus:ring-1 outline-none transition-colors ${isDangerousVital('respiratory_rate', vitals.respiratory_rate) ? 'border-red-500 bg-red-50 text-red-900 focus:ring-red-500' : 'border-slate-200 bg-white focus:ring-medical-400'}`} />
                </div>
                <div>
                  <label className="block text-[9px] font-bold text-slate-500 uppercase mb-0.5">Weight (kg)</label>
                  <input type="number" step="0.1" value={vitals.body_weight} onChange={e => setVitals({ ...vitals, body_weight: e.target.value })} placeholder="70" className="w-full px-2 py-1 text-xs border border-slate-200 rounded focus:ring-1 focus:ring-medical-400 outline-none bg-white" />
                </div>
                <div>
                  <label className="block text-[9px] font-bold text-slate-500 uppercase mb-0.5">HbA1c (%)</label>
                  <input type="number" step="0.1" value={vitals.hba1c} onChange={e => setVitals({ ...vitals, hba1c: e.target.value })} placeholder="5.5" className={`w-full px-2 py-1 text-xs border rounded focus:ring-1 outline-none transition-colors ${isDangerousVital('hba1c', vitals.hba1c) ? 'border-red-500 bg-red-50 text-red-900 focus:ring-red-500' : 'border-slate-200 bg-white focus:ring-medical-400'}`} />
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
      )}

      <div className="space-y-6">

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {/* Patient ID Input for Saving */}
          <div className="grid grid-cols-1 gap-1">
            <label className="text-sm font-semibold text-slate-700 flex items-center gap-2">
              <UserIcon size={16} /> Patient ID
            </label>
            <div className="flex gap-2">
              <input
                type="number"
                value={patientId}
                onChange={(e) => setPatientId(e.target.value)}
                placeholder="12345"
                className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-medical-500 outline-none bg-slate-50 font-mono text-slate-600"
              />
              <button
                type="button"
                onClick={() => setPatientId(generateTempId())}
                className="p-2 text-slate-400 hover:text-medical-600 hover:bg-medical-50 rounded-lg"
                title="Generate New ID"
              >
                <RefreshCw size={18} />
              </button>
            </div>
          </div>

          {/* Patient Name */}
          <div className="grid grid-cols-1 gap-1">
            <label className="text-sm font-semibold text-slate-700 flex items-center gap-2">
              <UserIcon size={16} /> Patient Name
            </label>
            <input
              type="text"
              value={patientName}
              onChange={(e) => setPatientName(e.target.value)}
              placeholder="Full Name"
              className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-medical-500 outline-none text-slate-700"
            />
          </div>

          {/* Phone Number */}
          <div className="grid grid-cols-1 gap-1">
            <label className="text-sm font-semibold text-slate-700 flex items-center gap-2">
              <Phone size={16} /> Phone Number
            </label>
            <input
              type="tel"
              value={phoneNumber}
              onChange={(e) => setPhoneNumber(e.target.value)}
              placeholder="01xxxxxxxxx"
              className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-medical-500 outline-none text-slate-600 font-mono"
            />
            <p className="text-xs text-slate-400">Format: 01xxxxxxxxx</p>
          </div>
        </div>

        <label className="block text-sm font-semibold text-slate-700 mb-2 flex items-center justify-between gap-2">
          <span className="flex items-center gap-2"><ClipboardList size={16} /> Clinical History</span>
          <span className="text-[10px] text-slate-400 font-normal hidden sm:inline-block">Click items below to quick-add</span>
        </label>

        {/* Quick Add Buttons for Common Egyptian History */}
        {/* INSTRUCTIONS: To add more items, add an object to this array with { name: 'Condition', icon: IconName, color: 'text-color-class' } */}
        <div className="flex flex-wrap gap-2 mb-3">
          {[
            { name: 'Hypertension', icon: Activity, color: 'text-red-500 bg-red-50 border-red-200 hover:border-red-300' },
            { name: 'Diabetes Mellitus', icon: Droplet, color: 'text-blue-500 bg-blue-50 border-blue-200 hover:border-blue-300' },
            { name: 'Obesity', icon: UserIcon, color: 'text-amber-600 bg-amber-50 border-amber-200 hover:border-amber-300' },
            { name: 'HCV (Hepatitis C)', icon: TestTube, color: 'text-green-600 bg-green-50 border-green-200 hover:border-green-300' },
            { name: 'Schistosomiasis', icon: Activity, color: 'text-cyan-600 bg-cyan-50 border-cyan-200 hover:border-cyan-300' },
            { name: 'Chronic Kidney Disease', icon: Activity, color: 'text-purple-600 bg-purple-50 border-purple-200 hover:border-purple-300' },
            { name: 'Ischemic Heart Disease', icon: HeartPulse, color: 'text-rose-600 bg-rose-50 border-rose-200 hover:border-rose-300' },
            { name: 'Cigarette Smoking', icon: Wind, color: 'text-slate-600 bg-slate-100 border-slate-200 hover:border-slate-300' },
            { name: 'Irritable Bowel Syn.', icon: Utensils, color: 'text-orange-500 bg-orange-50 border-orange-200 hover:border-orange-300' },
            { name: 'Iron Deficiency Anemia', icon: Droplet, color: 'text-pink-600 bg-pink-50 border-pink-200 hover:border-pink-300' },
            { name: 'Pre Eclampsia', icon: Droplet, color: 'text-pink-600 bg-pink-50 border-pink-200 hover:border-pink-300' },
          ].map((item) => (
            <button
              key={item.name}
              type="button"
              onClick={() => handleAppendText(setHistory, `- History: ${item.name}`)}
              className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-full border text-[11px] font-medium transition-all hover:shadow-sm active:scale-95 ${item.color}`}
              title={`Add ${item.name}`}
            >
              <item.icon size={12} strokeWidth={2.5} />
              {item.name}
            </button>
          ))}
        </div>
        {renderQuickAdd(topHistory, history, setHistory)}

        <div className="relative group">
          <textarea
            value={history}
            onChange={(e) => setHistory(e.target.value)}
            placeholder="Patient history..."
            className="w-full h-32 p-4 border border-slate-300 rounded-lg focus:ring-2 focus:ring-medical-500 outline-none resize-none text-slate-700 leading-relaxed"
          />
          {history && (
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()} // Prevents focus loss from textarea
              onClick={(e) => handleClearField(e, setHistory)}
              className="absolute bottom-2 right-3 z-30 p-1.5 bg-slate-50 text-slate-400 hover:text-red-600 hover:bg-red-100 rounded-md transition-all border border-slate-200 shadow-sm opacity-50 hover:opacity-100 focus:opacity-100"
              title="Clear History"
            >
              <Trash2 size={14} />
            </button>
          )}
          <MiniAudioRecorder
            label="History"
            processAudio={processHistoryAudio}
            onRecordingComplete={onHistoryComplete}
          />
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Medications */}
        <div className="relative">
          <label className="block text-sm font-semibold text-slate-700 mb-2 flex items-center justify-between gap-2">
            <span className="flex items-center gap-2"><Pill size={16} /> Medications</span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowManageDrugs(v => !v)}
                className="text-[10px] text-medical-500 hover:text-medical-700 font-medium transition-colors"
              >
                {showManageDrugs ? 'Hide My Drugs' : `My Drugs (${customDrugs.length})`}
              </button>
              <button
                type="button"
                onClick={() => setShowAddDrug(v => !v)}
                className="flex items-center gap-0.5 text-[10px] text-emerald-500 hover:text-emerald-700 font-medium transition-colors"
              >
                <Plus size={10} /> Add Drug
              </button>
            </div>
          </label>

          {/* Add Custom Drug Inline Form */}
          {showAddDrug && (
            <div className="mb-3 p-3 bg-emerald-50 border border-emerald-200 rounded-lg animate-in fade-in slide-in-from-top-2 duration-200">
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={newDrugName}
                  onChange={(e) => setNewDrugName(e.target.value)}
                  placeholder="Enter drug name (e.g., Augmentin 1g)"
                  className="flex-1 px-3 py-1.5 text-xs border border-emerald-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-400 bg-white"
                  onKeyDown={(e) => { if (e.key === 'Enter') handleAddCustomDrug(); }}
                  autoFocus
                />
                <button
                  type="button"
                  onClick={handleAddCustomDrug}
                  disabled={addingDrug || !newDrugName.trim()}
                  className="px-3 py-1.5 bg-emerald-500 hover:bg-emerald-600 text-white text-xs rounded-lg font-medium disabled:opacity-50 transition-colors"
                >
                  {addingDrug ? '...' : 'Save'}
                </button>
                <button
                  type="button"
                  onClick={() => { setShowAddDrug(false); setNewDrugName(''); }}
                  className="p-1.5 text-slate-400 hover:text-red-500 transition-colors"
                >
                  <X size={14} />
                </button>
              </div>
            </div>
          )}

          {/* Manage Custom Drugs Panel */}
          {showManageDrugs && customDrugs.length > 0 && (
            <div className="mb-3 p-3 bg-blue-50 border border-blue-200 rounded-lg animate-in fade-in slide-in-from-top-2 duration-200">
              <div className="flex justify-between items-center mb-2">
                <span className="text-xs font-bold text-blue-600 uppercase tracking-wider">My Custom Drugs ({customDrugs.length})</span>
              </div>
              <div className="flex flex-wrap gap-2">
                {customDrugs.map((drug) => (
                  <div key={drug.id} className="flex items-center gap-1 px-2.5 py-1 bg-white border border-blue-200 rounded-full text-xs text-blue-700 font-medium group/drug">
                    <Pill size={10} className="text-blue-400" />
                    <span
                      className="cursor-pointer hover:text-medical-600"
                      onClick={() => handleAppendText(setMedications, `- ${drug.name}`)}
                      title="Click to add to medications"
                    >{drug.name}</span>
                    <button
                      type="button"
                      onClick={() => handleDeleteCustomDrug(drug.id)}
                      className="ml-0.5 p-0.5 text-slate-300 hover:text-red-500 opacity-0 group-hover/drug:opacity-100 transition-all"
                      title="Remove"
                    >
                      <Trash2 size={10} />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Medication Autocomplete Search */}
          <div className="relative mb-3 group/search">
            <div className="relative">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={medSearchTerm}
                placeholder="Search drugs (default + your custom list)..."
                className="w-full pl-9 pr-3 py-1.5 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-medical-500 bg-slate-50 focus:bg-white transition-all"
                onChange={(e) => {
                  const term = e.target.value;
                  setMedSearchTerm(term);

                  if (term.trim().length > 0) {
                    const filtered = ALL_MEDICATIONS.filter(m =>
                      m.toLowerCase().includes(term.toLowerCase())
                    );
                    setFilteredMeds(filtered);
                    setIsMedListVisible(true);
                  } else {
                    setFilteredMeds([]);
                    setIsMedListVisible(false);
                  }
                }}
                onFocus={() => {
                  if (medSearchTerm.trim().length > 0) setIsMedListVisible(true);
                }}
                onBlur={() => {
                  // Delayed close to allow click event to register
                  setTimeout(() => setIsMedListVisible(false), 200);
                }}
              />
            </div>

            {/* Dropdown Results */}
            {isMedListVisible && (
              <div className="absolute top-full left-0 right-0 bg-white border border-slate-200 rounded-lg shadow-lg mt-1 max-h-48 overflow-y-auto z-40 animate-in fade-in zoom-in-95 duration-100">
                {filteredMeds.length > 0 ? (
                  filteredMeds.map((med, idx) => {
                    const isCustom = customDrugs.some(d => d.name === med);
                    return (
                      <button
                        key={idx}
                        type="button"
                        className="w-full text-left px-3 py-2 text-xs hover:bg-medical-50 hover:text-medical-700 text-slate-700 font-medium truncate border-b border-slate-50 last:border-0 transition-colors flex items-center gap-2"
                        onMouseDown={(e) => {
                          e.preventDefault(); // Prevent blur
                          handleAppendText(setMedications, `- ${med}`);
                          setMedSearchTerm('');
                          setIsMedListVisible(false);
                        }}
                      >
                        <Pill size={10} className={isCustom ? 'text-emerald-500' : 'text-slate-400'} />
                        {med}
                        {isCustom && <span className="ml-auto text-[9px] text-emerald-500 font-semibold">CUSTOM</span>}
                      </button>
                    );
                  })
                ) : (
                  <div className="px-3 py-2 text-xs text-slate-400 italic">No matches found</div>
                )}
              </div>
            )}
          </div>

          {renderQuickAdd(topMedications, medications, setMedications)}

          <div className="relative group">
            <textarea
              value={medications}
              onChange={(e) => setMedications(e.target.value)}
              placeholder="Prescribed drugs..."
              className="w-full h-40 p-4 border border-slate-300 rounded-lg focus:ring-2 focus:ring-medical-500 outline-none resize-none text-slate-700"
            />
            {medications && (
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={(e) => handleClearField(e, setMedications)}
                className="absolute bottom-2 right-3 z-30 p-1.5 bg-slate-50 text-slate-400 hover:text-red-600 hover:bg-red-100 rounded-md transition-all border border-slate-200 shadow-sm opacity-50 hover:opacity-100 focus:opacity-100"
                title="Clear Medications"
              >
                <Trash2 size={14} />
              </button>
            )}
            <MiniAudioRecorder
              label="Medications"
              processAudio={processMedsAudio}
              onRecordingComplete={onMedsComplete}
            />
          </div>
        </div>

        {/* Instructions with Medical Branch Toolbar */}
        <div className="relative">
          <label className="block text-sm font-semibold text-slate-700 mb-2 flex items-center gap-2">
            <CheckCircle size={16} /> Instructions & Investigations
          </label>

          {/* Medical Branch Icons Toolbar */}
          <div className="mb-2 overflow-x-auto pb-2 scrollbar-hide">
            <div className="flex gap-2 min-w-max">
              {MEDICAL_BRANCHES.map((branch) => (
                <button
                  key={branch.id}
                  type="button"
                  onClick={() => toggleBranch(branch.id)}
                  className={`flex flex-col items-center justify-center p-2 rounded-lg transition-all min-w-[70px] border border-transparent ${branch.color} ${activeBranchId === branch.id ? 'ring-2 ring-offset-1 ring-medical-400 bg-white shadow-sm scale-105' : 'opacity-80 hover:opacity-100 hover:scale-105'}`}
                  title={branch.name}
                >
                  <branch.icon size={20} className="mb-1" />
                  <span className="text-[10px] font-bold text-center leading-tight max-w-[60px]">{branch.name.split(' ')[0]}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Suggestions Panel (Visible when a branch is selected) */}
          {activeBranchId && (
            <div className="mb-2 p-3 bg-slate-50 border border-slate-200 rounded-lg animate-in fade-in slide-in-from-top-2 duration-200">
              <div className="flex justify-between items-center mb-2">
                <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">
                  {MEDICAL_BRANCHES.find(b => b.id === activeBranchId)?.name} Suggestions
                </span>
                <button type="button" onClick={() => setActiveBranchId(null)} className="text-slate-400 hover:text-slate-600">
                  <X size={14} />
                </button>
              </div>
              <div className="flex flex-wrap gap-2">
                {activeBranchSuggestions.map((item) => (
                  <button
                    key={item}
                    type="button"
                    onClick={() => handleAppendText(setInstructions, `- Request: ${item}`)}
                    className="px-3 py-1 bg-white border border-slate-200 rounded-full text-xs font-medium text-slate-700 hover:border-medical-400 hover:text-medical-600 hover:shadow-sm transition-all flex items-center gap-1 group"
                  >
                    <Plus size={10} className="text-slate-400 group-hover:text-medical-500" />
                    {item}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* ── Expandable Custom Investigations & Instructions ── */}
          <div className="mb-2">
            <button
              type="button"
              onClick={() => setShowCustomInstructions(v => !v)}
              className="flex items-center gap-2 w-full px-3 py-2 bg-violet-50 hover:bg-violet-100 border border-violet-200 rounded-lg text-xs font-semibold text-violet-700 transition-all"
            >
              {showCustomInstructions ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
              <ClipboardList size={14} />
              My Custom Investigations & Instructions ({customInstructions.length})
              <button
                type="button"
                onClick={(e) => { e.stopPropagation(); setShowAddInstruction(v => !v); }}
                className="ml-auto flex items-center gap-0.5 text-[10px] text-emerald-500 hover:text-emerald-700 font-medium transition-colors"
              >
                <Plus size={10} /> Add
              </button>
            </button>

            {/* Add Custom Instruction Form */}
            {showAddInstruction && (
              <div className="mt-2 p-3 bg-emerald-50 border border-emerald-200 rounded-lg animate-in fade-in slide-in-from-top-2 duration-200">
                <div className="flex flex-col gap-2">
                  <input
                    type="text"
                    value={newInstructionContent}
                    onChange={(e) => setNewInstructionContent(e.target.value)}
                    placeholder="Enter instruction or investigation (e.g., MRI Brain with contrast)"
                    className="w-full px-3 py-1.5 text-xs border border-emerald-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-400 bg-white"
                    onKeyDown={(e) => { if (e.key === 'Enter') handleAddCustomInstruction(); }}
                    autoFocus
                  />
                  <div className="flex items-center gap-2">
                    <select
                      value={newInstructionCategory}
                      onChange={(e) => setNewInstructionCategory(e.target.value)}
                      className="px-2 py-1.5 text-xs border border-emerald-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-emerald-400"
                    >
                      <option value="General">General</option>
                      <option value="Lab">Lab</option>
                      <option value="Imaging">Imaging</option>
                      <option value="Procedure">Procedure</option>
                      <option value="Follow-up">Follow-up</option>
                      <option value="Lifestyle">Lifestyle</option>
                    </select>
                    <button
                      type="button"
                      onClick={handleAddCustomInstruction}
                      disabled={addingInstruction || !newInstructionContent.trim()}
                      className="px-3 py-1.5 bg-emerald-500 hover:bg-emerald-600 text-white text-xs rounded-lg font-medium disabled:opacity-50 transition-colors"
                    >
                      {addingInstruction ? '...' : 'Save'}
                    </button>
                    <button
                      type="button"
                      onClick={() => { setShowAddInstruction(false); setNewInstructionContent(''); }}
                      className="p-1.5 text-slate-400 hover:text-red-500 transition-colors"
                    >
                      <X size={14} />
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Custom Instructions List (expanded) */}
            {showCustomInstructions && customInstructions.length > 0 && (
              <div className="mt-2 p-3 bg-violet-50/50 border border-violet-200 rounded-lg animate-in fade-in slide-in-from-top-2 duration-200 max-h-64 overflow-y-auto">
                {(Object.entries(groupedInstructions) as [string, { id: string; content: string }[]][]).map(([category, items]) => (
                  <div key={category} className="mb-3 last:mb-0">
                    <span className="text-[10px] font-bold text-violet-500 uppercase tracking-wider mb-1 block">{category}</span>
                    <div className="flex flex-wrap gap-1.5">
                      {items.map((item) => (
                        <div key={item.id} className="flex items-center gap-1 group/inst">
                          <button
                            type="button"
                            onClick={() => handleAppendText(setInstructions, `- ${item.content}`)}
                            className="px-2.5 py-1 bg-white border border-violet-200 rounded-full text-xs font-medium text-violet-700 hover:border-medical-400 hover:text-medical-600 hover:shadow-sm transition-all flex items-center gap-1"
                          >
                            <Plus size={10} className="text-violet-400" />
                            {item.content}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteCustomInstruction(item.id)}
                            className="p-0.5 text-slate-300 hover:text-red-500 opacity-0 group-hover/inst:opacity-100 transition-all"
                            title="Remove"
                          >
                            <Trash2 size={10} />
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}
            {showCustomInstructions && customInstructions.length === 0 && (
              <div className="mt-2 p-3 bg-violet-50/50 border border-violet-200 rounded-lg text-xs text-slate-400 italic text-center">
                No custom instructions yet. Click "+ Add" to create your first one.
              </div>
            )}
          </div>

          {renderQuickAdd(topInstructions, instructions, setInstructions)}

          <div className="relative group">
            <textarea
              value={instructions}
              onChange={(e) => setInstructions(e.target.value)}
              placeholder="Patient instructions, investigations, and follow-up..."
              className="w-full h-40 p-4 border border-slate-300 rounded-lg focus:ring-2 focus:ring-medical-500 outline-none resize-none text-slate-700"
            />
            {instructions && (
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={(e) => handleClearField(e, setInstructions)}
                className="absolute bottom-2 right-3 z-30 p-1.5 bg-slate-50 text-slate-400 hover:text-red-600 hover:bg-red-100 rounded-md transition-all border border-slate-200 shadow-sm opacity-50 hover:opacity-100 focus:opacity-100"
                title="Clear Instructions"
              >
                <Trash2 size={14} />
              </button>
            )}
            <MiniAudioRecorder
              label="Instructions"
              processAudio={processInstrAudio}
              onRecordingComplete={onInstrComplete}
            />
          </div>
        </div>
      </div>


      <div className="mt-8 pt-6 border-t border-slate-100 flex justify-end gap-3">
        <button
          type="button"
          onClick={onReset}
          className="px-6 py-2 text-slate-600 hover:bg-slate-100 rounded-lg transition-colors font-medium"
        >
          Clear
        </button>
        <button
          type="button"
          onClick={onSave}
          disabled={loading || (!history && !medications)}
          className="px-8 py-3 bg-medical-600 hover:bg-medical-700 text-white rounded-lg shadow-md transition-all transform active:scale-95 font-semibold flex items-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {loading ? (
            'Saving...'
          ) : (
            <>
              <Save size={18} /> Confirm & Save Record
            </>
          )}
        </button>
      </div>
    </section >
  );
};