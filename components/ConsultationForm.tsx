import React, { useState } from 'react';
import { 
  Edit3, FileText, User as UserIcon, RefreshCw, Phone, ClipboardList, Pill, CheckCircle, Save, X,
  HeartPulse, Wind, Utensils, TestTube, Activity, Brain, Droplet, Baby, ShieldPlus, Stethoscope, Plus
} from 'lucide-react';
import { MiniAudioRecorder } from './MiniAudioRecorder';
import { transcriptionService } from '../services/api';
import { generateTempId } from '../utils/helpers';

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
  loading, onSave, onReset
}) => {
  
  const [activeBranchId, setActiveBranchId] = useState<string | null>(null);

  const handleAppendText = (setter: React.Dispatch<React.SetStateAction<string>>, newText: string) => {
    setter(prev => {
      const trimmedPrev = prev.trim();
      if (!trimmedPrev) return newText;
      return `${trimmedPrev}\n${newText}`; // New line for lists
    });
    setIsDraftFilled(true);
  };

  const handleClearField = (e: React.MouseEvent, setter: React.Dispatch<React.SetStateAction<string>>) => {
    // Stop propagation to prevent bubbling issues
    e.stopPropagation();
    // Prevent default to stop any form submission or focus jumps
    e.preventDefault();
    
    // Direct clear without confirmation dialog to ensure responsiveness
    setter('');
  };

  const toggleBranch = (id: string) => {
    setActiveBranchId(prev => prev === id ? null : id);
  };

  const activeBranchSuggestions = MEDICAL_BRANCHES.find(b => b.id === activeBranchId)?.suggestions || [];

  return (
    <section id="notes-form" className={`bg-white p-8 rounded-xl shadow-sm border transition-all duration-500 ${isDraftFilled ? 'border-medical-200 ring-4 ring-medical-50' : 'border-slate-200'}`}>
      <div className="flex items-center justify-between mb-6">
        <h2 className="text-xl font-bold text-slate-800 flex items-center gap-2">
          {isDraftFilled ? <Edit3 className="text-medical-600" /> : <FileText className="text-medical-600" />}
          Consultation Note
        </h2>
        {isDraftFilled && (
          <span className="bg-amber-100 text-amber-800 px-3 py-1 rounded-full text-xs font-semibold flex items-center gap-1">
            Draft (Data Loaded)
          </span>
        )}
      </div>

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

        {/* History */}
        <div className="relative">
          <label className="block text-sm font-semibold text-slate-700 mb-2 flex items-center gap-2">
            <ClipboardList size={16} /> Clinical History
          </label>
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
                className="absolute top-2 right-14 z-30 p-2 bg-white text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-full transition-all border border-slate-200 shadow-sm"
                title="Clear History"
              >
                <X size={16} />
              </button>
            )}
            <MiniAudioRecorder 
              label="History"
              processAudio={(blob) => transcriptionService.processAudio(blob, 'history_recorder')}
              onRecordingComplete={(text) => handleAppendText(setHistory, text)}
            />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* Medications */}
          <div className="relative">
            <label className="block text-sm font-semibold text-slate-700 mb-2 flex items-center gap-2">
              <Pill size={16} /> Medications
            </label>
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
                  className="absolute top-2 right-14 z-30 p-2 bg-white text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-full transition-all border border-slate-200 shadow-sm"
                  title="Clear Medications"
                >
                  <X size={16} />
                </button>
              )}
              <MiniAudioRecorder 
                label="Medications"
                processAudio={(blob) => transcriptionService.processAudio(blob, 'medications_recorder')}
                onRecordingComplete={(text) => handleAppendText(setMedications, text)}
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
                  className="absolute top-2 right-14 z-30 p-2 bg-white text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-full transition-all border border-slate-200 shadow-sm"
                  title="Clear Instructions"
                >
                  <X size={16} />
                </button>
              )}
               <MiniAudioRecorder 
                label="Instructions"
                processAudio={(blob) => transcriptionService.processAudio(blob, 'instructions_recorder')}
                onRecordingComplete={(text) => handleAppendText(setInstructions, text)}
              />
            </div>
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
    </section>
  );
};