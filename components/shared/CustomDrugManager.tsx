import React from 'react';
import { Pill, Trash2, X, Plus, Search } from 'lucide-react';
import { ALL_MEDICATIONS } from '../../utils/constants';

interface CustomDrugManagerProps {
    customDrugs: { id: string; name: string }[];
    showAddDrug: boolean;
    setShowAddDrug: React.Dispatch<React.SetStateAction<boolean>>;
    showManageDrugs: boolean;
    setShowManageDrugs: React.Dispatch<React.SetStateAction<boolean>>;
    newDrugName: string;
    setNewDrugName: (name: string) => void;
    addingDrug: boolean;
    handleAddCustomDrug: () => void;
    handleDeleteCustomDrug: (id: string) => void;
    handleAppendText: (setter: React.Dispatch<React.SetStateAction<string>>, text: string) => void;
    setMedications: React.Dispatch<React.SetStateAction<string>>;
    medSearchTerm: string;
    setMedSearchTerm: (term: string) => void;
    isMedListVisible: boolean;
    setIsMedListVisible: React.Dispatch<React.SetStateAction<boolean>>;
    filteredMeds: string[];
    setFilteredMeds: React.Dispatch<React.SetStateAction<string[]>>;
}

export const CustomDrugManager: React.FC<CustomDrugManagerProps> = ({
    customDrugs,
    showAddDrug, setShowAddDrug,
    showManageDrugs, setShowManageDrugs,
    newDrugName, setNewDrugName,
    addingDrug, handleAddCustomDrug, handleDeleteCustomDrug,
    handleAppendText, setMedications,
    medSearchTerm, setMedSearchTerm,
    isMedListVisible, setIsMedListVisible,
    filteredMeds, setFilteredMeds
}) => {
    return (
        <>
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
        </>
    );
};
