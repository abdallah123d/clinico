import React, { useState, useEffect } from 'react';
import { getSupabaseClient } from '../services/supabaseAuth';
import { AlertCircle, Info, AlertTriangle, X } from 'lucide-react';

interface Announcement {
    id: string;
    message: string;
    type: 'info' | 'warning' | 'error';
    created_at: string;
}

interface SystemBannerProps {
    initialAnnouncements?: Announcement[];
}

export const SystemBanner: React.FC<SystemBannerProps> = ({ initialAnnouncements }) => {
    const [announcements, setAnnouncements] = useState<Announcement[]>([]);
    const [dismissedIds, setDismissedIds] = useState<Set<string>>(new Set());

    useEffect(() => {
        const savedDismissed = localStorage.getItem('mediscribe_dismissed_announcements');
        if (savedDismissed) {
            try {
                setDismissedIds(new Set(JSON.parse(savedDismissed)));
            } catch (e) {
                console.error('Failed to parse dismissed announcements', e);
            }
        }

        // If initial announcements provided by parent, use them and skip first fetch
        if (initialAnnouncements && initialAnnouncements.length >= 0) {
            setAnnouncements(initialAnnouncements);
        } else {
            fetchActiveAnnouncements();
        }
        const timer = setInterval(fetchActiveAnnouncements, 5 * 60 * 1000); // Poll every 5 mins
        return () => clearInterval(timer);
    }, []);

    const fetchActiveAnnouncements = async () => {
        const supabase = getSupabaseClient();
        if (!supabase) return;

        try {
            const { data, error } = await supabase
                .from('system_announcements')
                .select('*')
                .eq('is_active', true)
                .order('created_at', { ascending: false });

            if (error) {
                console.error("Error fetching announcements:", error);
                return;
            }

            if (data) {
                setAnnouncements(data);
            }
        } catch (err) {
            console.error("Failed to fetch active announcements:", err);
        }
    };

    const handleDismiss = (id: string) => {
        const newDismissed = new Set(dismissedIds);
        newDismissed.add(id);
        setDismissedIds(newDismissed);
        localStorage.setItem('mediscribe_dismissed_announcements', JSON.stringify(Array.from(newDismissed)));
    };

    const visibleAnnouncements = announcements.filter(ann => !dismissedIds.has(ann.id));

    if (visibleAnnouncements.length === 0) {
        return null;
    }

    return (
        <div className="w-full relative z-50 flex flex-col items-center">
            {visibleAnnouncements.map((ann) => {
                let bgClass = 'bg-blue-600 outline-blue-700';
                let textClass = 'text-blue-50';
                let Icon = Info;

                if (ann.type === 'warning') {
                    bgClass = 'bg-amber-500 outline-amber-600';
                    textClass = 'text-amber-950';
                    Icon = AlertTriangle;
                } else if (ann.type === 'error') {
                    bgClass = 'bg-red-600 outline-red-700';
                    textClass = 'text-red-50';
                    Icon = AlertCircle;
                }

                return (
                    <div
                        key={ann.id}
                        className={`w-full ${bgClass} ${textClass} px-4 py-2 flex items-center justify-between outline outline-1 outline-offset-[-1px] shadow-sm transform transition-all duration-300 ease-in-out origin-top`}
                    >
                        <div className="max-w-7xl mx-auto flex items-center gap-3 w-full px-4 sm:px-6 lg:px-8">
                            <Icon size={18} className="flex-shrink-0" />
                            <p className="text-sm font-medium pr-8">{ann.message}</p>
                        </div>
                        <button
                            onClick={() => handleDismiss(ann.id)}
                            className={`p-1 rounded-md opacity-80 hover:opacity-100 transition-opacity flex-shrink-0`}
                            title="Dismiss"
                        >
                            <X size={16} />
                        </button>
                    </div>
                );
            })}
        </div>
    );
};
