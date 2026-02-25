import { useState, useCallback } from 'react';
import toast from 'react-hot-toast';
import { User, PatientRecord, Appointment } from '../types';
import { dbService, transcriptionService } from '../services/api';
import { syncService } from '../services/syncService';
import { generateTempId, formatPhoneForDisplay, formatPhoneForDB, isValidPhone, getEgyptISOString } from '../utils/helpers';
import { getSupabaseClient } from '../services/supabaseAuth';

export const useEncounterForm = (
    user: User | null,
    activeClinicId: string | undefined,
    isOnline: boolean,
    setAppointments: (updater: (prev: Appointment[]) => Appointment[]) => void,
    selectedAppointmentId: string | undefined,
    setSelectedAppointmentId: (id: string | undefined) => void
) => {
    const emptyVitals = { bp_systolic: '', bp_diastolic: '', heart_rate: '', temperature: '', rbs: '', respiratory_rate: '', body_weight: '', hba1c: '' };

    const [loading, setLoading] = useState(false);
    const [patientIdInput, setPatientIdInput] = useState(generateTempId());
    const [patientName, setPatientName] = useState('');
    const [phoneNumber, setPhoneNumber] = useState('');
    const [history, setHistory] = useState('');
    const [medications, setMedications] = useState('');
    const [instructions, setInstructions] = useState('');
    const [isDraftFilled, setIsDraftFilled] = useState(false);

    const [vitals, setVitals] = useState(emptyVitals);
    const [vitalsLoading, setVitalsLoading] = useState(false);

    const resetForm = useCallback(() => {
        setHistory('');
        setMedications('');
        setInstructions('');
        setPhoneNumber('');
        setPatientName('');
        setPatientIdInput(generateTempId());
        setIsDraftFilled(false);
        setSelectedAppointmentId(undefined);
        setVitals(emptyVitals);
    }, [emptyVitals, setSelectedAppointmentId]);

    const loadRecordIntoForm = useCallback((record: PatientRecord) => {
        setPatientIdInput(record.patientId);
        setHistory(record.history || '');
        setMedications(record.medications || '');
        setInstructions(record.instructions || '');
        setPhoneNumber(formatPhoneForDisplay(record.phoneNumber || ''));
        setPatientName(record.patientName || '');
        setIsDraftFilled(true);

        setTimeout(() => {
            const targetElement = document.getElementById('patient-profile-panel') || document.getElementById('notes-form');
            if (targetElement) targetElement.scrollIntoView({ behavior: 'smooth' });
        }, 50);
    }, []);

    const handleAppointmentSelect = useCallback(async (apt: Appointment) => {
        setSelectedAppointmentId(apt.id);

        setPatientIdInput(apt.patientId.toString());
        setPatientName(apt.name);
        setPhoneNumber(apt.phoneNumber);

        setHistory('');
        setMedications('');
        setInstructions('');

        setIsDraftFilled(true);

        setTimeout(() => {
            const targetElement = document.getElementById('patient-profile-panel') || document.getElementById('notes-form');
            if (targetElement) targetElement.scrollIntoView({ behavior: 'smooth' });
        }, 50);

        try {
            const records = await dbService.getRecordsByPatientId(apt.patientId, user?.id);
            if (records.length > 0) {
                const latestRecord = records[0];
                setHistory(latestRecord.history || '');
                setMedications(latestRecord.medications || '');
                setInstructions(latestRecord.instructions || '');
                if (!apt.phoneNumber && latestRecord.phoneNumber) {
                    setPhoneNumber(formatPhoneForDisplay(latestRecord.phoneNumber));
                }
            }
        } catch (e) {
            console.error("Background fetch for patient history failed", e);
        }
    }, [user, setSelectedAppointmentId]);

    const handleSaveVitals = async () => {
        if (!patientIdInput) {
            toast.error('Please enter a Patient ID first.');
            return;
        }
        setVitalsLoading(true);
        try {
            const supabase = getSupabaseClient();
            if (!supabase) throw new Error('Not connected');
            const currentClinic = user!.clinics?.find(c => c.id === activeClinicId);
            const doctorId = currentClinic?.doctorId || user!.id;
            const isUUID = (v: any) => typeof v === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
            const { data, error } = await supabase.rpc('save_vitals_only', {
                p_patient_id: Number(patientIdInput),
                p_doctor_id: isUUID(doctorId) ? doctorId : null,
                p_clinic_id: isUUID(activeClinicId) ? activeClinicId : null,
                p_bp_systolic: vitals.bp_systolic ? parseInt(vitals.bp_systolic) : null,
                p_bp_diastolic: vitals.bp_diastolic ? parseInt(vitals.bp_diastolic) : null,
                p_heart_rate: vitals.heart_rate ? parseInt(vitals.heart_rate) : null,
                p_temperature: vitals.temperature ? parseFloat(vitals.temperature) : null,
                p_rbs: vitals.rbs ? parseInt(vitals.rbs) : null,
                p_respiratory_rate: vitals.respiratory_rate ? parseInt(vitals.respiratory_rate) : null,
                p_body_weight: vitals.body_weight ? parseFloat(vitals.body_weight) : null,
                p_hba1c: vitals.hba1c ? parseFloat(vitals.hba1c) : null
            });
            if (error) throw error;
            toast.success('✅ Vitals saved successfully!');
        } catch (err: any) {
            toast.error(`Error saving vitals: ${err.message}`);
        } finally {
            setVitalsLoading(false);
        }
    };

    const handleConfirmAndSave = async () => {
        if (!patientIdInput) {
            toast.error("Please enter a Patient ID for this record.");
            return;
        }

        const patientIdInt = parseInt(patientIdInput, 10);
        if (isNaN(patientIdInt)) {
            toast.error("Patient ID must be an integer.");
            return;
        }

        if (phoneNumber && !isValidPhone(phoneNumber)) {
            toast.error("Invalid Phone Number Format. Expected 7 to 15 digits.");
            return;
        }

        setLoading(true);
        const recordData: PatientRecord & Record<string, any> = {
            id: generateTempId(),
            patientId: patientIdInput,
            patientName,
            doctorId: user!.id,
            doctorEmail: user!.email,
            date: getEgyptISOString(),
            phoneNumber: formatPhoneForDB(phoneNumber),
            history,
            medications,
            instructions,
            appointmentId: selectedAppointmentId || undefined,
            clinicId: activeClinicId,
            status: 'confirmed' as const,
            bp_systolic: vitals.bp_systolic ? parseInt(vitals.bp_systolic) : null,
            bp_diastolic: vitals.bp_diastolic ? parseInt(vitals.bp_diastolic) : null,
            heart_rate: vitals.heart_rate ? parseInt(vitals.heart_rate) : null,
            temperature: vitals.temperature ? parseFloat(vitals.temperature) : null,
            rbs: vitals.rbs ? parseInt(vitals.rbs) : null,
            respiratory_rate: vitals.respiratory_rate ? parseInt(vitals.respiratory_rate) : null,
            body_weight: vitals.body_weight ? parseFloat(vitals.body_weight) : null,
            hba1c: vitals.hba1c ? parseFloat(vitals.hba1c) : null
        };

        try {
            const dbResult = await dbService.savePatientEncounter(recordData);
            if (!dbResult.success) throw new Error(dbResult.message);

            let webhookSuccess = false;
            if (isOnline) {
                try {
                    await transcriptionService.sendConfirmedData(recordData);
                    webhookSuccess = true;
                } catch (webhookErr) {
                    console.error("Webhook Failed:", webhookErr);
                }
            }

            if (selectedAppointmentId) {
                setAppointments(prev => prev.map(apt =>
                    apt.id === selectedAppointmentId ? { ...apt, status: 'completed' } : apt
                ));
            }

            const statusMsg = `✅ Database: Saved Successfully\n${webhookSuccess ? '✅ Webhook: Sent Successfully' : (isOnline ? '⚠️ Webhook: Failed (Safe in DB)' : '⚠️ Webhook: Skipped (Offline)')}`;
            toast.success(statusMsg, { duration: 4000 });
            resetForm();

        } catch (error: any) {
            console.error("Save Error:", error);
            if (!navigator.onLine || error.message?.toLowerCase().includes('fetch') || error.message?.toLowerCase().includes('network')) {
                syncService.addToQueue(recordData);
                toast.error("⚠️ You are OFFLINE. Record saved locally. Will sync automatically.", { duration: 6000 });
                resetForm();
                if (selectedAppointmentId) {
                    setAppointments(prev => prev.map(apt => apt.id === selectedAppointmentId ? { ...apt, status: 'completed' } : apt));
                }
                return;
            }
            toast.error(`Error processing record: ${error.message}`);
        } finally {
            setLoading(false);
        }
    };

    return {
        loading,
        patientIdInput, setPatientIdInput,
        patientName, setPatientName,
        phoneNumber, setPhoneNumber,
        history, setHistory,
        medications, setMedications,
        instructions, setInstructions,
        isDraftFilled, setIsDraftFilled,
        vitals, setVitals,
        vitalsLoading,
        resetForm,
        loadRecordIntoForm,
        handleAppointmentSelect,
        handleSaveVitals,
        handleConfirmAndSave
    };
};
