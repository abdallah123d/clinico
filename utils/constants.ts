import {
    Activity, Baby, Brain, Droplet, HeartPulse,
    ShieldPlus, Stethoscope, TestTube, Utensils, Wind
} from 'lucide-react';

export const CHRONIC_PRESETS = [
    'Diabetes Mellitus (DM)', 'Hypertension (HTN)', 'Ischemic Heart Disease (IHD)',
    'Heart Failure (HF)', 'Atrial Fibrillation (AF)', 'COPD', 'Bronchial Asthma',
    'Chronic Kidney Disease (CKD)', 'Liver Cirrhosis', 'Hypothyroidism',
    'Hyperthyroidism', 'Rheumatoid Arthritis', 'SLE', 'Epilepsy',
    'Depression', 'Anxiety Disorder', 'Dyslipidemia', 'Gout',
    'Peptic Ulcer Disease', 'IBD (Crohn/UC)', 'Osteoporosis', 'BPH',
    'PCOS', 'Migraine'
];

export const ALL_MEDICATIONS = [
    // Antibiotics
    'Amoxicillin 500mg', 'Augmentin 1g', 'Azithromycin 500mg', 'Ciprofloxacin 500mg',
    'Levofloxacin 500mg', 'Metronidazole 500mg', 'Doxycycline 100mg', 'Ceftriaxone 1g IV',

    // Pain / Fever / NSAIDs
    'Panadol (Paracetamol) 500mg', 'Ibuprofen 400mg', 'Diclofenac 50mg', 'Naproxen 500mg',
    'Celecoxib 200mg', 'Tramadol 50mg', 'Ketorolac 30mg IV',

    // Gastrointestinal
    'Omeprazole 20mg', 'Pantoprazole 40mg', 'Esomeprazole 40mg', 'Domperidone 10mg',
    'Metoclopramide 10mg', 'Mebeverine 135mg', 'Lactulose Syrup', 'Ondansetron 4mg',

    // Cardiovascular
    'Amlodipine 5mg', 'Bisoprolol 5mg', 'Losartan 50mg', 'Valsartan 80mg',
    'Atorvastatin 20mg', 'Rosuvastatin 10mg', 'Aspirin Protect 100mg', 'Clopidogrel 75mg',

    // Diabetic & Endocrine
    'Metformin 500mg', 'Glimepiride 2mg', 'Sitagliptin 50mg', 'Empagliflozin 10mg',
    'Levothyroxine 50mcg', 'Insulin Glargine (Lantus)',

    // Respiratory & Allergy
    'Loratadine 10mg', 'Cetirizine 10mg', 'Salbutamol Inhaler', 'Symbicort Turbuhaler',
    'Prednisolone 5mg', 'Dexamethasone 8mg', 'Montelukast 10mg',

    // Neuro & Psych
    'Gabapentin 300mg', 'Pregabalin 75mg', 'Amitriptyline 25mg', 'Escitalopram 10mg',

    // Vitamins & Supplements
    'Vitamin D3 1000 IU', 'Vitamin B Complex', 'Iron Sulfate 325mg', 'Calcium 500mg'
];

export const COMMON_DRUG_ALLERGIES = [
    'Penicillin', 'Sulfonamides', 'NSAIDs', 'Aspirin', 'Cephalosporins',
    'Fluoroquinolones', 'Tetracyclines', 'Metformin', 'ACE Inhibitors',
    'Contrast Dye', 'Latex', 'Codeine', 'Morphine', 'Lidocaine'
];

export const MEDICAL_BRANCHES = [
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

export const colorMap: Record<string, { bg: string; text: string; icon: string }> = {
    emerald: { bg: 'bg-emerald-900/30', text: 'text-emerald-400', icon: 'text-emerald-400' },
    blue: { bg: 'bg-blue-900/30', text: 'text-blue-400', icon: 'text-blue-400' },
    purple: { bg: 'bg-purple-900/30', text: 'text-purple-400', icon: 'text-purple-400' },
    amber: { bg: 'bg-amber-900/30', text: 'text-amber-400', icon: 'text-amber-400' },
    sky: { bg: 'bg-sky-900/30', text: 'text-sky-400', icon: 'text-sky-400' },
    rose: { bg: 'bg-rose-900/30', text: 'text-rose-400', icon: 'text-rose-400' },
};
