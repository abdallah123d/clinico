import React from 'react';
import { User as UserIcon, Shield, Loader2 } from 'lucide-react';

interface DoctorProfileFormProps {
    doctorName: string;
    setDoctorName: (name: string) => void;
    doctorQualification: string;
    setDoctorQualification: (name: string) => void;
    loadingName: boolean;
    handleSetDoctorProfile: () => void;
}

export const DoctorProfileForm: React.FC<DoctorProfileFormProps> = ({
    doctorName, setDoctorName,
    doctorQualification, setDoctorQualification,
    loadingName, handleSetDoctorProfile
}) => {
    return (
        <div className="bg-purple-50 p-4 rounded-lg border border-purple-100 mb-6">
            <h4 className="text-sm font-bold text-purple-800 mb-3 flex items-center gap-2">
                <UserIcon size={16} /> Doctor Profile
            </h4>

            <div className="space-y-3">
                <div>
                    <label className="block text-xs font-semibold text-purple-700 mb-1">
                        Display Name
                    </label>
                    <input
                        className="w-full p-2 border border-purple-200 rounded text-sm bg-white focus:ring-2 focus:ring-purple-500"
                        placeholder="Dr. John Doe"
                        value={doctorName}
                        onChange={(e) => setDoctorName(e.target.value)}
                        disabled={loadingName}
                    />
                </div>

                <div>
                    <label className="block text-xs font-semibold text-purple-700 mb-1">
                        Medical Qualifications
                    </label>
                    <input
                        className="w-full p-2 border border-purple-200 rounded text-sm bg-white focus:ring-2 focus:ring-purple-500"
                        placeholder="e.g. Consultant Cardiologist, MD"
                        value={doctorQualification}
                        onChange={(e) => setDoctorQualification(e.target.value)}
                        disabled={loadingName}
                    />
                </div>

                <div className="flex justify-end pt-2">
                    <button
                        onClick={handleSetDoctorProfile}
                        disabled={loadingName || !doctorName.trim()}
                        className="px-4 py-2 bg-purple-600 text-white rounded-lg hover:bg-purple-700 disabled:opacity-50 text-sm font-medium transition-colors flex items-center gap-2"
                    >
                        {loadingName ? <Loader2 size={16} className="animate-spin" /> : <Shield size={16} />}
                        Save Profile
                    </button>
                </div>
            </div>
            <p className="text-[10px] text-purple-600 mt-3 border-t border-purple-100 pt-2">
                This information will be boldly displayed on the top of printed prescriptions.
            </p>
        </div>
    );
};
