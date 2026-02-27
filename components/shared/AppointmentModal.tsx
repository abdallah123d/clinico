import React from 'react';
import { Plus, X, RefreshCw, Banknote } from 'lucide-react';
import { Appointment } from '../../types';

interface AppointmentModalProps {
    isOpen: boolean;
    onClose: () => void;
    onSubmit: (e: React.FormEvent) => void;
    newApt: { name: string; phone: string; date: string; moneyPaid: string; patientId: string };
    setNewApt: (apt: any) => void;
    processingAction: boolean;
    phoneLookupMatch: string | null;
    phoneLookupLoading?: boolean;
    onPhoneLookup?: () => void;
    onGenerateId: () => void;
}

export const AppointmentModal: React.FC<AppointmentModalProps> = ({
    isOpen,
    onClose,
    onSubmit,
    newApt,
    setNewApt,
    processingAction,
    phoneLookupMatch,
    phoneLookupLoading,
    onPhoneLookup,
    onGenerateId
}) => {
    if (!isOpen) return null;

    return (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <div className="bg-white rounded-xl shadow-2xl w-full max-w-md overflow-hidden animate-in fade-in zoom-in duration-200">
                <div className="p-4 border-b border-slate-100 bg-slate-50 flex justify-between items-center">
                    <h3 className="font-bold text-slate-800 flex items-center gap-2">
                        <Plus className="text-purple-600" size={20} />
                        Add New Appointment
                    </h3>
                    <button onClick={onClose} className="text-slate-400 hover:text-slate-600">
                        <X size={20} />
                    </button>
                </div>

                <form onSubmit={onSubmit} className="p-6 space-y-4">
                    <div>
                        <label className="block text-sm font-semibold text-slate-700 mb-1">Patient Name <span className="text-red-500">*</span></label>
                        <input
                            type="text"
                            required
                            className="w-full p-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-purple-500 outline-none"
                            placeholder="Full Name"
                            value={newApt.name}
                            onChange={e => setNewApt({ ...newApt, name: e.target.value })}
                        />
                    </div>

                    <div>
                        <label className="block text-sm font-semibold text-slate-700 mb-1">Phone Number <span className="text-red-500">*</span></label>
                        <div className="flex gap-2">
                            <input
                                type="tel"
                                required
                                className={`flex-1 p-2 border rounded-lg focus:ring-2 focus:ring-purple-500 outline-none font-mono ${phoneLookupMatch ? 'border-green-400 bg-green-50' : 'border-slate-300'}`}
                                placeholder="01xxxxxxxxx"
                                value={newApt.phone}
                                onChange={e => setNewApt({ ...newApt, phone: e.target.value })}
                            />
                            {onPhoneLookup && (
                                <button
                                    type="button"
                                    onClick={onPhoneLookup}
                                    disabled={phoneLookupLoading || newApt.phone.trim().length < 8}
                                    className="px-3 py-2 text-sm font-medium bg-slate-100 border border-slate-300 rounded-lg hover:bg-purple-50 hover:border-purple-300 hover:text-purple-700 transition-colors disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-1"
                                    title="Look up patient by phone number"
                                >
                                    {phoneLookupLoading ? <RefreshCw size={14} className="animate-spin" /> : '🔍'}
                                    Lookup
                                </button>
                            )}
                        </div>
                        {phoneLookupMatch && (
                            <p className="text-xs text-green-600 mt-1 font-medium">✓ {phoneLookupMatch}</p>
                        )}
                    </div>

                    <div>
                        <label className="block text-sm font-semibold text-slate-700 mb-1">Date & Time <span className="text-red-500">*</span></label>
                        <input
                            type="datetime-local"
                            required
                            className="w-full p-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-purple-500 outline-none text-slate-600"
                            value={newApt.date}
                            onChange={e => setNewApt({ ...newApt, date: e.target.value })}
                        />
                    </div>

                    <div>
                        <label className="block text-sm font-semibold text-slate-700 mb-1">Amount Paid</label>
                        <div className="relative">
                            <Banknote size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                            <input
                                type="text"
                                className="w-full p-2 pl-9 border border-slate-300 rounded-lg focus:ring-2 focus:ring-purple-500 outline-none"
                                placeholder="e.g. 200"
                                value={newApt.moneyPaid}
                                onChange={e => setNewApt({ ...newApt, moneyPaid: e.target.value })}
                            />
                        </div>
                    </div>

                    <div>
                        <label className="block text-sm font-semibold text-slate-700 mb-1">Patient ID (Auto-Generated)</label>
                        <div className="flex gap-2">
                            <input
                                type="text"
                                readOnly
                                className="w-full p-2 border border-slate-200 bg-slate-50 rounded-lg text-slate-500 font-mono"
                                value={newApt.patientId}
                            />
                            <button
                                type="button"
                                onClick={onGenerateId}
                                className="p-2 text-slate-400 hover:text-purple-600 bg-slate-50 border border-slate-200 rounded-lg"
                                title="Generate New ID"
                            >
                                <RefreshCw size={16} />
                            </button>
                        </div>
                    </div>

                    <div className="pt-4 flex justify-end gap-3">
                        <button
                            type="button"
                            onClick={onClose}
                            className="px-4 py-2 text-slate-600 hover:bg-slate-100 rounded-lg transition-colors font-medium text-sm"
                        >
                            Cancel
                        </button>
                        <button
                            type="submit"
                            disabled={processingAction}
                            className="px-6 py-2 bg-purple-600 text-white rounded-lg hover:bg-purple-700 transition-colors font-medium text-sm flex items-center gap-2"
                        >
                            {processingAction ? <RefreshCw size={16} className="animate-spin" /> : <Plus size={16} />}
                            Create Appointment
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
};
