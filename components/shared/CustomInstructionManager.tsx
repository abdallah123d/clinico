import React from 'react';
import { ClipboardList, Plus, Trash2, ChevronDown, ChevronRight } from 'lucide-react';

interface CustomInstructionManagerProps {
    showCustomInstructions: boolean;
    setShowCustomInstructions: React.Dispatch<React.SetStateAction<boolean>>;
    customInstructions: { id: string; content: string; category?: string }[];
    showAddInstruction: boolean;
    setShowAddInstruction: React.Dispatch<React.SetStateAction<boolean>>;
    newInstructionContent: string;
    setNewInstructionContent: (content: string) => void;
    newInstructionCategory: string;
    setNewInstructionCategory: (category: string) => void;
    addingInstruction: boolean;
    handleAddCustomInstruction: () => void;
    groupedInstructions: Record<string, { id: string; content: string }[]>;
    handleAppendText: (setter: React.Dispatch<React.SetStateAction<string>>, text: string) => void;
    setInstructions: React.Dispatch<React.SetStateAction<string>>;
    handleDeleteCustomInstruction: (id: string) => void;
}

export const CustomInstructionManager: React.FC<CustomInstructionManagerProps> = ({
    showCustomInstructions, setShowCustomInstructions,
    customInstructions,
    showAddInstruction, setShowAddInstruction,
    newInstructionContent, setNewInstructionContent,
    newInstructionCategory, setNewInstructionCategory,
    addingInstruction, handleAddCustomInstruction,
    groupedInstructions, handleAppendText, setInstructions,
    handleDeleteCustomInstruction
}) => {
    return (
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
                                <option value="Lab Test">Lab Test</option>
                                <option value="Imaging">Imaging</option>
                                <option value="Procedure">Procedure</option>
                                <option value="Dietary">Dietary</option>
                            </select>
                            <button
                                type="button"
                                onClick={handleAddCustomInstruction}
                                disabled={addingInstruction || !newInstructionContent.trim()}
                                className="flex-1 px-3 py-1.5 bg-emerald-500 hover:bg-emerald-600 text-white text-xs rounded-lg font-medium disabled:opacity-50 transition-colors"
                            >
                                {addingInstruction ? 'Saving...' : 'Save Template'}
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
    );
};
