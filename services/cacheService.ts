/**
 * Simple in-memory + sessionStorage cache for data that rarely changes during a session.
 * Avoids redundant DB calls on re-renders and navigation.
 */

interface CacheEntry<T> {
    data: T;
    timestamp: number;
}

const memoryCache = new Map<string, CacheEntry<any>>();

const DEFAULT_TTL_MS = 10 * 60 * 1000; // 10 minutes

export const cacheService = {
    /**
     * Get a cached value. Returns null if expired or not found.
     */
    get<T>(key: string, ttlMs: number = DEFAULT_TTL_MS): T | null {
        // Try memory first
        const mem = memoryCache.get(key);
        if (mem && Date.now() - mem.timestamp < ttlMs) {
            return mem.data as T;
        }

        // Fall back to sessionStorage
        try {
            const stored = sessionStorage.getItem(`cache_${key}`);
            if (stored) {
                const entry: CacheEntry<T> = JSON.parse(stored);
                if (Date.now() - entry.timestamp < ttlMs) {
                    // Warm the memory cache
                    memoryCache.set(key, entry);
                    return entry.data;
                }
            }
        } catch (e) { /* ignore */ }

        return null;
    },

    /**
     * Set a cached value in both memory and sessionStorage.
     */
    set<T>(key: string, data: T): void {
        const entry: CacheEntry<T> = { data, timestamp: Date.now() };
        memoryCache.set(key, entry);
        try {
            sessionStorage.setItem(`cache_${key}`, JSON.stringify(entry));
        } catch (e) {
            // sessionStorage full — memory cache still works
        }
    },

    /**
     * Invalidate a specific key.
     */
    invalidate(key: string): void {
        memoryCache.delete(key);
        try { sessionStorage.removeItem(`cache_${key}`); } catch (e) { /* ignore */ }
    },

    /**
     * Clear all cached data.
     */
    clear(): void {
        memoryCache.clear();
        try {
            const keys = Object.keys(sessionStorage);
            keys.forEach(k => { if (k.startsWith('cache_')) sessionStorage.removeItem(k); });
        } catch (e) { /* ignore */ }
    },

    // Pre-defined cache keys
    KEYS: {
        DOCTOR_INIT: 'doctor_init_data',
        ANNOUNCEMENTS: 'system_announcements',
    }
};
