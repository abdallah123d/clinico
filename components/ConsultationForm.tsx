import React, { useState, useEffect } from 'react';
import {
  Edit3, FileText, User as UserIcon, RefreshCw, Phone, ClipboardList, Pill, CheckCircle, Save, X,
  HeartPulse, Wind, Utensils, TestTube, Activity, Brain, Droplet, Baby, ShieldPlus, Stethoscope, Plus, Search,
  Trash2, ChevronDown, ChevronRight, Heart
} from 'lucide-react';
import { MiniAudioRecorder } from './MiniAudioRecorder';
import { transcriptionService, dbService } from '../services/api';
import { DoctorInitData } from '../services/doctorService';
import { generateTempId } from '../utils/helpers';
import { isDangerousVital } from './PatientProfilePanel';
import { MEDICAL_BRANCHES, ALL_MEDICATIONS } from '../utils/constants';
import { VitalsPanel } from './shared/VitalsPanel';
import { CustomDrugManager } from './shared/CustomDrugManager';
import { CustomInstructionManager } from './shared/CustomInstructionManager';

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
  // Consolidated init data from App.tsx (avoids 5 separate fetches)
  initData?: DoctorInitData | null;
}


export const ConsultationForm: React.FC<ConsultationFormProps> = ({
  patientId, setPatientId,
  patientName, setPatientName,
  phoneNumber, setPhoneNumber,
  history, setHistory,
  medications, setMedications,
  instructions, setInstructions,
  isDraftFilled, setIsDraftFilled,
  loading, onSave, onReset,
  vitals, setVitals, onSaveVitals, vitalsLoading,
  initData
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

  // Fetch Top Items + Custom Lists on mount (or use initData if available)
  useEffect(() => {
    // If consolidated init data is available, use it directly
    if (initData) {
      setTopMedications(initData.top_medications?.map(i => i.content) || []);
      setTopHistory(initData.top_history?.map(i => i.content) || []);
      setTopInstructions(initData.top_instructions?.map(i => i.content) || []);
      setCustomDrugs(initData.custom_drugs?.map(d => ({ id: d.id, name: d.content })) || []);
      setCustomInstructions(initData.custom_instructions?.map(i => ({ id: i.id, content: i.content, category: i.subcategory || 'General' })) || []);
      return;
    }

    // Fallback: fetch individually (only if initData not available)
    const fetchTopItems = async () => {
      const meds = await dbService.getDoctorTopItems('medication');
      setTopMedications(meds.map(i => i.content));

      const hist = await dbService.getDoctorTopItems('history');
      setTopHistory(hist.map(i => i.content));

      const inst = await dbService.getDoctorTopItems('instruction');
      setTopInstructions(inst.map(i => i.content));

      // Load custom drugs & instructions
      const drugs = await dbService.getCustomItems('drug');
      setCustomDrugs(drugs.map(d => ({ id: d.id, name: d.content })));

      const customInst = await dbService.getCustomItems('instruction');
      setCustomInstructions(customInst.map(i => ({ id: i.id, content: i.content, category: i.subcategory || 'General' })));
    };
    fetchTopItems();
  }, [initData]);

  // --- Custom Drug Handlers ---
  const handleAddCustomDrug = async () => {
    const name = newDrugName.trim();
    if (!name) return;
    setAddingDrug(true);
    const result = await dbService.addCustomItem('drug', name);
    if (result.success && result.id) {
      setCustomDrugs(prev => [...prev, { id: result.id!, name }]);
    }
    setNewDrugName('');
    setShowAddDrug(false);
    setAddingDrug(false);
  };

  const handleDeleteCustomDrug = async (id: string) => {
    await dbService.deleteCustomItem(id);
    setCustomDrugs(prev => prev.filter(d => d.id !== id));
  };

  // --- Custom Instruction Handlers ---
  const handleAddCustomInstruction = async () => {
    const content = newInstructionContent.trim();
    if (!content) return;
    setAddingInstruction(true);
    const result = await dbService.addCustomItem('instruction', content, newInstructionCategory);
    if (result.success && result.id) {
      setCustomInstructions(prev => [...prev, { id: result.id!, content, category: newInstructionCategory }]);
    }
    setNewInstructionContent('');
    setNewInstructionCategory('General');
    setShowAddInstruction(false);
    setAddingInstruction(false);
  };

  const handleDeleteCustomInstruction = async (id: string) => {
    await dbService.deleteCustomItem(id);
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
      <VitalsPanel
        vitals={vitals}
        setVitals={setVitals}
        showVitals={showVitals}
        setShowVitals={setShowVitals}
        onSaveVitals={onSaveVitals}
        vitalsLoading={vitalsLoading}
      />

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
        <CustomDrugManager
          customDrugs={customDrugs}
          showAddDrug={showAddDrug}
          setShowAddDrug={setShowAddDrug}
          showManageDrugs={showManageDrugs}
          setShowManageDrugs={setShowManageDrugs}
          newDrugName={newDrugName}
          setNewDrugName={setNewDrugName}
          addingDrug={addingDrug}
          handleAddCustomDrug={handleAddCustomDrug}
          handleDeleteCustomDrug={handleDeleteCustomDrug}
          handleAppendText={handleAppendText}
          setMedications={setMedications}
          medSearchTerm={medSearchTerm}
          setMedSearchTerm={setMedSearchTerm}
          isMedListVisible={isMedListVisible}
          setIsMedListVisible={setIsMedListVisible}
          filteredMeds={filteredMeds}
          setFilteredMeds={setFilteredMeds}
        />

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
        <CustomInstructionManager
          showCustomInstructions={showCustomInstructions}
          setShowCustomInstructions={setShowCustomInstructions}
          customInstructions={customInstructions}
          showAddInstruction={showAddInstruction}
          setShowAddInstruction={setShowAddInstruction}
          newInstructionContent={newInstructionContent}
          setNewInstructionContent={setNewInstructionContent}
          newInstructionCategory={newInstructionCategory}
          setNewInstructionCategory={setNewInstructionCategory}
          addingInstruction={addingInstruction}
          handleAddCustomInstruction={handleAddCustomInstruction}
          groupedInstructions={groupedInstructions}
          handleAppendText={handleAppendText}
          setInstructions={setInstructions}
          handleDeleteCustomInstruction={handleDeleteCustomInstruction}
        />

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