import React from 'react';
import { Loader2, Phone, CreditCard } from 'lucide-react';

export interface DebtorsModalProps {
    isOpen: boolean;
    onClose: () => void;
    debtors: any[];
    loading: boolean;
}

export const DebtorsModal: React.FC<DebtorsModalProps> = ({ isOpen, onClose, debtors, loading }) => {
    if (!isOpen) return null;

    return (
        <div className="fixed inset-0 bg-slate-900/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <div className="bg-slate-800 rounded-xl shadow-xl w-full max-w-3xl flex flex-col max-h-[90vh] border border-slate-700">
                <div className="p-4 border-b border-slate-700 flex justify-between items-center bg-slate-800 rounded-t-xl">
                    <h2 className="text-lg font-bold text-white flex items-center gap-2">
                        <CreditCard size={20} className="text-rose-400" />
                        Pending Payments (Debtors)
                    </h2>
                    <button onClick={onClose} className="text-slate-400 hover:text-white p-1 rounded-lg transition-colors">
                        ✕
                    </button>
                </div>

                <div className="p-4 overflow-y-auto flex-1">
                    {loading ? (
                        <div className="flex justify-center p-8"><Loader2 className="animate-spin text-slate-400" /></div>
                    ) : debtors.length === 0 ? (
                        <div className="text-center p-8 text-slate-400">
                            <p>No pending payments found.</p>
                        </div>
                    ) : (
                        <div className="overflow-x-auto">
                            <table className="w-full text-sm text-left">
                                <thead className="text-xs text-slate-400 uppercase bg-slate-700 rounded-lg">
                                    <tr>
                                        <th className="px-4 py-3">Patient</th>
                                        <th className="px-4 py-3">Phone</th>
                                        <th className="px-4 py-3">Date</th>
                                        <th className="px-4 py-3">Action</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {debtors.map((d, i) => (
                                        <tr key={i} className="border-b border-slate-700 hover:bg-slate-700/30">
                                            <td className="px-4 py-3 font-medium text-white">{d.patient_name}</td>
                                            <td className="px-4 py-3 text-slate-300">{d.patient_phone?.replace('@c.us', '') || '-'}</td>
                                            <td className="px-4 py-3 text-slate-300">{new Date(d.date).toLocaleDateString()}</td>
                                            <td className="px-4 py-3">
                                                {d.patient_phone && (
                                                    <a
                                                        href={`https://wa.me/${d.patient_phone.replace('@c.us', '')}`}
                                                        target="_blank"
                                                        rel="noopener noreferrer"
                                                        className="text-emerald-400 hover:text-emerald-300 flex items-center gap-1 text-xs"
                                                    >
                                                        <Phone size={12} /> WhatsApp
                                                    </a>
                                                )}
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
};
