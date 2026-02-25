import React, { useState } from 'react';
import { Loader2, Plus, Trash2, Receipt } from 'lucide-react';
import { dbService } from '../../services/api';

export interface ExpenseModalProps {
    isOpen: boolean;
    onClose: () => void;
    clinicId: string;
    expenses: any[];
    fetchExpenses: () => void;
    loading: boolean;
}

export const ExpenseModal: React.FC<ExpenseModalProps> = ({ isOpen, onClose, clinicId, expenses, fetchExpenses, loading }) => {
    const [amount, setAmount] = useState('');
    const [description, setDescription] = useState('');
    const [date, setDate] = useState(() => new Date().toISOString().split('T')[0]);
    const [isRecurring, setIsRecurring] = useState(false);
    const [adding, setAdding] = useState(false);

    if (!isOpen) return null;

    const handleAdd = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!amount || !description) return;
        setAdding(true);
        try {
            const res = await dbService.addClinicExpense(clinicId, parseFloat(amount), description, date, isRecurring);
            if (res.success) {
                setAmount('');
                setDescription('');
                setIsRecurring(false);
                fetchExpenses();
            } else {
                alert("Failed to add: " + res.message);
            }
        } finally {
            setAdding(false);
        }
    };

    const handleDelete = async (id: string) => {
        if (!window.confirm("Delete this expense?")) return;
        try {
            const res = await dbService.deleteClinicExpense(id);
            if (res.success) fetchExpenses();
        } catch (e) {
            console.error(e);
        }
    }

    return (
        <div className="fixed inset-0 bg-slate-900/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <div className="bg-slate-800 rounded-xl shadow-xl w-full max-w-4xl flex flex-col max-h-[90vh] border border-slate-700">
                <div className="p-4 border-b border-slate-700 flex justify-between items-center bg-slate-800 rounded-t-xl shrink-0">
                    <h2 className="text-lg font-bold text-white flex items-center gap-2">
                        <Receipt size={20} className="text-sky-400" />
                        Manage Expenses
                    </h2>
                    <button onClick={onClose} className="text-slate-400 hover:text-white p-1 rounded-lg transition-colors">
                        ✕
                    </button>
                </div>

                <div className="flex flex-col md:flex-row flex-1 overflow-hidden">
                    {/* Add New Form */}
                    <div className="w-full md:w-1/3 border-r border-slate-700 p-4 overflow-y-auto">
                        <h3 className="text-sm font-semibold mb-3 text-slate-300">Add New Expense</h3>
                        <form onSubmit={handleAdd} className="space-y-4">
                            <div>
                                <label className="block text-xs text-slate-400 mb-1">Description</label>
                                <input
                                    type="text" required value={description} onChange={e => setDescription(e.target.value)}
                                    placeholder="e.g. Electricity Bill"
                                    className="w-full px-3 py-2 bg-slate-700 border border-slate-600 rounded text-sm text-white"
                                />
                            </div>
                            <div>
                                <label className="block text-xs text-slate-400 mb-1">Amount</label>
                                <div className="relative">
                                    <span className="absolute left-3 top-2 text-slate-400 text-sm">$</span>
                                    <input
                                        type="number" required min="0" step="0.01" value={amount} onChange={e => setAmount(e.target.value)}
                                        className="w-full pl-7 pr-3 py-2 bg-slate-700 border border-slate-600 rounded text-sm text-white"
                                    />
                                </div>
                            </div>
                            <div>
                                <label className="block text-xs text-slate-400 mb-1">Date</label>
                                <input
                                    type="date" required value={date} onChange={e => setDate(e.target.value)}
                                    className="w-full px-3 py-2 bg-slate-700 border border-slate-600 rounded text-sm text-white"
                                />
                            </div>
                            <label className="flex items-center gap-2 cursor-pointer">
                                <input
                                    type="checkbox" checked={isRecurring} onChange={e => setIsRecurring(e.target.checked)}
                                    className="rounded border-slate-600 bg-slate-700 text-indigo-500 focus:ring-indigo-500"
                                />
                                <span className="text-sm text-slate-300">Constant / Recurring Monthly</span>
                            </label>

                            <button
                                type="submit" disabled={adding}
                                className="w-full bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg py-2 mt-4 text-sm font-medium flex items-center justify-center gap-2 disabled:opacity-50"
                            >
                                {adding ? <Loader2 size={16} className="animate-spin" /> : <Plus size={16} />}
                                Add Expense
                            </button>
                            <p className="text-[10px] text-slate-500 mt-2">
                                * Constant expenses are automatically prorated when calculating net profit for a filtered date range.
                            </p>
                        </form>
                    </div>

                    {/* List */}
                    <div className="w-full md:w-2/3 p-4 overflow-y-auto">
                        <h3 className="text-sm font-semibold mb-3 text-slate-300">Expense Ledger</h3>
                        {loading ? (
                            <div className="flex justify-center p-8"><Loader2 className="animate-spin text-slate-400" /></div>
                        ) : expenses.length === 0 ? (
                            <div className="text-center p-8 text-slate-400 border border-slate-700 rounded-lg border-dashed">
                                <p>No expenses recorded yet.</p>
                            </div>
                        ) : (
                            <div className="space-y-2">
                                {expenses.map((exp) => (
                                    <div key={exp.id} className="bg-slate-700/30 border border-slate-700 rounded-lg p-3 flex justify-between items-center group">
                                        <div>
                                            <p className="text-sm font-medium text-white flex items-center gap-2">
                                                {exp.description}
                                                {exp.is_recurring_monthly && <span className="text-[10px] bg-indigo-900/50 text-indigo-300 px-1.5 py-0.5 rounded">Recurring</span>}
                                            </p>
                                            <p className="text-xs text-slate-400">{new Date(exp.expense_date).toLocaleDateString()}</p>
                                        </div>
                                        <div className="flex items-center gap-4">
                                            <span className="font-mono text-rose-400 font-medium">-{exp.amount}</span>
                                            <button
                                                onClick={() => handleDelete(exp.id)}
                                                className="text-slate-500 hover:text-rose-400 opacity-0 group-hover:opacity-100 transition-opacity p-1"
                                                title="Delete Expense"
                                            >
                                                <Trash2 size={14} />
                                            </button>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
};
