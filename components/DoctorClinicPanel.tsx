import React from 'react';
import { User } from '../types';
import { MapPin, Calendar, Building } from 'lucide-react';

interface DoctorClinicPanelProps {
    user: User;
    activeClinicId?: string;
    onClinicChange: (clinicId: string) => void;
}

export const DoctorClinicPanel: React.FC<DoctorClinicPanelProps> = ({ user, activeClinicId, onClinicChange }) => {
    if (!user || user.role !== 'doctor' || !user.clinics || user.clinics.length === 0) {
        return null;
    }

    // Use the passed activeClinicId, or fall back to user's default, or first clinic
    const effectiveClinicId = activeClinicId || user.activeClinicId || user.clinics[0].id;
    const activeClinic = user.clinics.find(c => c.id === effectiveClinicId) || user.clinics[0];

    const handleClinicSwitch = (e: React.ChangeEvent<HTMLSelectElement>) => {
        onClinicChange(e.target.value);
    };

    const styles = {
        container: {
            display: 'flex',
            flexDirection: 'row' as const,
            justifyContent: 'space-between',
            alignItems: 'center',
            padding: '12px 24px',
            backgroundColor: '#ffffff',
            borderBottom: '1px solid #e2e8f0',
            boxShadow: '0 1px 2px 0 rgba(0, 0, 0, 0.05)',
            marginTop: '-1px',
            position: 'relative' as const,
            zIndex: 10,
        },
        section: {
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            color: '#475569',
            fontSize: '0.9rem',
        },
        activeItem: {
            color: '#0f172a',
            fontWeight: 600,
        },
        select: {
            padding: '6px 12px',
            borderRadius: '6px',
            border: '1px solid #cbd5e1',
            fontSize: '0.9rem',
            backgroundColor: 'white',
            cursor: 'pointer',
            outline: 'none',
            minWidth: '200px',
        },
        icon: {
            width: '18px',
            height: '18px',
            color: '#64748b',
        },
        tag: {
            backgroundColor: '#f1f5f9',
            padding: '2px 8px',
            borderRadius: '4px',
            fontSize: '0.8rem',
            color: '#475569',
            marginLeft: '4px',
        }
    };

    return (
        <div style={styles.container}>
            {/* Clinic Selector / Display */}
            <div style={styles.section}>
                <Building style={styles.icon} />
                {user.clinics.length > 1 ? (
                    <select
                        value={activeClinic.id}
                        onChange={handleClinicSwitch}
                        style={styles.select}
                    >
                        {user.clinics.map(clinic => (
                            <option key={clinic.id} value={clinic.id}>
                                {clinic.name}
                            </option>
                        ))}
                    </select>
                ) : (
                    <span style={styles.activeItem}>{activeClinic.name}</span>
                )}
            </div>

            {/* Location Display */}
            <div style={styles.section}>
                <MapPin style={styles.icon} />
                <span>{activeClinic.location || activeClinic.address || 'No location set'}</span>
            </div>

            {/* Active Days Display */}
            <div style={styles.section}>
                <Calendar style={styles.icon} />
                <span>
                    Active Days:
                    {(() => {
                        // Handle camelCase (frontend type) or snake_case (raw DB result)
                        const days = activeClinic.activeDays || (activeClinic as any).active_days;

                        if (days && days.length > 0) {
                            return days.map((day: string) => (
                                <span key={day} style={styles.tag}>{day.slice(0, 3)}</span>
                            ));
                        }
                        return <span style={{ marginLeft: '4px', fontStyle: 'italic', color: '#94a3b8' }}>None set</span>;
                    })()}
                </span>
            </div>
        </div>
    );
};
