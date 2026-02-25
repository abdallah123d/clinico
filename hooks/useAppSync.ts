import { useState, useEffect } from 'react';
import toast from 'react-hot-toast';
import { syncService } from '../services/syncService';

export const useAppSync = () => {
    const [isOnline, setIsOnline] = useState(navigator.onLine);
    const [offlinePendingCount, setOfflinePendingCount] = useState(0);

    const syncOfflineData = async () => {
        if (syncService.getQueueCount() === 0) return;

        const result = await syncService.processSyncQueue();

        // Update count immediately
        setOfflinePendingCount(syncService.getQueueCount());

        if (result.success > 0) {
            toast.success(`Synced ${result.success} offline records successfully!`);
        }
        if (result.failed > 0 && navigator.onLine) {
            console.warn(`[Sync] ${result.failed} records failed to sync. Will retry later.`);
        }
    };

    useEffect(() => {
        // Initial count
        setOfflinePendingCount(syncService.getQueueCount());

        const handleOnline = () => {
            setIsOnline(true);
            // Auto-sync when back online
            syncOfflineData();
        };

        const handleOffline = () => setIsOnline(false);

        // Custom event to update count from other components
        const handleQueueUpdate = () => setOfflinePendingCount(syncService.getQueueCount());

        window.addEventListener('online', handleOnline);
        window.addEventListener('offline', handleOffline);
        window.addEventListener('offline-queue-updated', handleQueueUpdate);

        return () => {
            window.removeEventListener('online', handleOnline);
            window.removeEventListener('offline', handleOffline);
            window.removeEventListener('offline-queue-updated', handleQueueUpdate);
        };
    }, []);

    return { isOnline, offlinePendingCount, syncOfflineData };
};
