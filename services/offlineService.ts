import { PatientRecord } from '../types';

const OFFLINE_QUEUE_KEY = 'mediscribe_offline_queue';

export const offlineService = {
    /**
     * Save an encounter to the offline queue
     */
    saveToQueue: (record: PatientRecord): void => {
        try {
            const queue = offlineService.getQueue();
            // Use temporary ID if needed, but for queue we just push
            // If record exists (by ID), update it
            const existingIndex = queue.findIndex(item =>
                (item.id && item.id === record.id) ||
                (item.patientId === record.patientId && item.date === record.date)
            );

            if (existingIndex >= 0) {
                queue[existingIndex] = { ...record, status: 'offline-pending' };
            } else {
                queue.push({ ...record, status: 'offline-pending' });
            }

            localStorage.setItem(OFFLINE_QUEUE_KEY, JSON.stringify(queue));
        } catch (error) {
            console.error('Error saving to offline queue:', error);
        }
    },

    /**
     * Get all items in the offline queue
     */
    getQueue: (): (PatientRecord & { status: string })[] => {
        try {
            const stored = localStorage.getItem(OFFLINE_QUEUE_KEY);
            return stored ? JSON.parse(stored) : [];
        } catch (error) {
            console.error('Error reading offline queue:', error);
            return [];
        }
    },

    /**
     * Remove an item from the queue (after successful sync)
     */
    removeFromQueue: (record: PatientRecord): void => {
        try {
            const queue = offlineService.getQueue();
            const newQueue = queue.filter(item =>
                !((item.id && item.id === record.id) ||
                    (item.patientId === record.patientId && item.date === record.date))
            );
            localStorage.setItem(OFFLINE_QUEUE_KEY, JSON.stringify(newQueue));
        } catch (error) {
            console.error('Error removing from offline queue:', error);
        }
    },

    /**
     * Clear the entire queue
     */
    clearQueue: (): void => {
        localStorage.removeItem(OFFLINE_QUEUE_KEY);
    },

    /**
     * Get count of pending items
     */
    getQueueCount: (): number => {
        return offlineService.getQueue().length;
    }
};
