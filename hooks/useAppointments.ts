import { useState, useCallback, useEffect } from 'react';
import { Appointment, User } from '../types';
import { dbService } from '../services/api';
import { EGYPT_TIMEZONE } from '../utils/helpers';

export const useAppointments = (
    user: User | null,
    activeClinicId: string | undefined,
    selectedDate: Date,
    onAppointmentSelect: (apt: Appointment) => void
) => {
    const [appointments, setAppointments] = useState<Appointment[]>([]);
    const [loadingAppointments, setLoadingAppointments] = useState(false);
    const [selectedAppointmentId, setSelectedAppointmentId] = useState<string | undefined>(undefined);

    const fetchDailyAppointments = useCallback(async (silent = false) => {
        if (!user) return;
        if (!silent) setLoadingAppointments(true);
        try {
            const dateStr = selectedDate.toLocaleDateString('en-CA', { timeZone: EGYPT_TIMEZONE });
            const data = await dbService.getDailyAppointments(user.id, user.email, user.role, activeClinicId, dateStr);
            setAppointments(data);
        } catch (e) {
            console.error("Failed to fetch appointments", e);
        } finally {
            if (!silent) setLoadingAppointments(false);
        }
    }, [user, activeClinicId, selectedDate]);

    useEffect(() => {
        if (user) {
            // Debounce to prevent double-fire when user + activeClinicId change in rapid succession
            const timer = setTimeout(() => {
                fetchDailyAppointments();
            }, 50);
            return () => clearTimeout(timer);
        }
    }, [activeClinicId, selectedDate, user, fetchDailyAppointments]);

    const handleNextPatient = useCallback(() => {
        if (appointments.length === 0) return;

        const currentIndex = appointments.findIndex(a => a.id === selectedAppointmentId);
        if (currentIndex === -1) {
            onAppointmentSelect(appointments[0]);
        } else if (currentIndex < appointments.length - 1) {
            onAppointmentSelect(appointments[currentIndex + 1]);
        }
    }, [appointments, selectedAppointmentId, onAppointmentSelect]);

    const handlePreviousPatient = useCallback(() => {
        if (appointments.length === 0) return;

        const currentIndex = appointments.findIndex(a => a.id === selectedAppointmentId);
        if (currentIndex > 0) {
            onAppointmentSelect(appointments[currentIndex - 1]);
        }
    }, [appointments, selectedAppointmentId, onAppointmentSelect]);

    return {
        appointments,
        setAppointments,
        loadingAppointments,
        selectedAppointmentId,
        setSelectedAppointmentId,
        fetchDailyAppointments,
        handleNextPatient,
        handlePreviousPatient
    };
};
