// ── Egyptian Timezone Utilities ─────────────────────────────────────────────
export const EGYPT_TIMEZONE = 'Africa/Cairo';

/** Format a date to Egyptian locale date string (e.g. "22/02/2026") */
export const formatEgyptDate = (date: Date | string): string => {
  const d = typeof date === 'string' ? new Date(date) : date;
  return d.toLocaleDateString('en-GB', { timeZone: EGYPT_TIMEZONE });
};

/** Format a date to Egyptian locale date+time string */
export const formatEgyptDateTime = (date: Date | string): string => {
  const d = typeof date === 'string' ? new Date(date) : date;
  return d.toLocaleString('en-GB', { timeZone: EGYPT_TIMEZONE });
};

/** Format a date to Egyptian time only (e.g. "02:09 AM") */
export const formatEgyptTime = (date: Date | string): string => {
  const d = typeof date === 'string' ? new Date(date) : date;
  return d.toLocaleTimeString('en-US', { timeZone: EGYPT_TIMEZONE, hour: '2-digit', minute: '2-digit' });
};

/** Get current date as YYYY-MM-DD string in Egyptian timezone */
export const getEgyptDateStr = (): string => {
  const now = new Date();
  const parts = now.toLocaleDateString('en-CA', { timeZone: EGYPT_TIMEZONE }).split('/'); // en-CA gives YYYY-MM-DD
  return parts.join('-'); // Already YYYY-MM-DD from en-CA
};

/** Get current ISO string adjusted to Egypt time (for DB saves) */
export const getEgyptISOString = (): string => {
  return new Date().toLocaleString('sv-SE', { timeZone: EGYPT_TIMEZONE }).replace(' ', 'T');
};

// Helper to generate unique patient IDs (timestamp-based, 10 digits, near-zero collision risk)
export const generateTempId = () => {
  const ts = Date.now() % 10000000; // last 7 digits of timestamp (changes every ms)
  const rand = Math.floor(100 + Math.random() * 900); // 3-digit random suffix
  return `${ts}${rand}`;
};

// Helper: Format DB phone (201xxxxxxxxx@c.us) to Display (+201xxxxxxxxx or 01xxxxxxxxx)
export const formatPhoneForDisplay = (dbPhone: string) => {
  if (!dbPhone) return '';
  // Check if it matches expected DB format: ...@c.us
  if (dbPhone.endsWith('@c.us')) {
    const clean = dbPhone.replace('@c.us', '');
    // If it's a standard Egyptian number, display as local 01... for backwards compatibility
    if (clean.length === 12 && clean.startsWith('201')) {
      return '0' + clean.slice(2);
    }
    // Otherwise, prepend a + for international numbers if missing
    return clean.startsWith('+') ? clean : '+' + clean;
  }
  // Return raw if it doesn't match standard patterns or is already clean
  return dbPhone;
};

// Helper: Format Display phone to DB (Internationalized with local Egyptian fallback)
export const formatPhoneForDB = (displayPhone: string) => {
  if (!displayPhone) return '';
  let clean = displayPhone.trim().replace(/\s+/g, '');

  // If user typed a local Egyptian number (01xxxxxxxxx)
  if (clean.startsWith('01') && clean.length === 11) {
    clean = '20' + clean.substring(1);
  }
  // If user typed international with +
  else if (clean.startsWith('+')) {
    clean = clean.substring(1); // Standardize DB to not have + prefix, handled by WA API
  }

  // Enforce WA standard suffix
  if (!clean.endsWith('@c.us')) {
    clean = `${clean}@c.us`;
  }

  return clean;
};

// Helper: Format Display phone to WhatsApp Link (Clean digits)
export const formatPhoneForWA = (displayPhone: string) => {
  if (!displayPhone) return '';
  // Remove @c.us if present from old data strings
  let clean = displayPhone.replace('@c.us', '');
  // Remove all non-digits except +
  clean = clean.replace(/[^\d+]/g, '');

  // If local Egyptian
  if (clean.startsWith('01') && clean.length === 11) {
    return '20' + clean.substring(1);
  }
  // If starts with +
  if (clean.startsWith('+')) {
    return clean.substring(1);
  }
  return clean;
};

export const isValidPhone = (phone: string) => {
  if (!phone) return false;
  // Allows + prefix, dashes, spaces, and between 7 to 15 digits
  const clean = phone.replace(/[\s-]/g, '');
  return /^\+?\d{7,15}$/.test(clean);
};

// --- Audio Recording Helpers ---

export const getSupportedMimeType = () => {
  if (typeof window === 'undefined' || typeof MediaRecorder === 'undefined') return '';

  // Strictly enforce WebM/Opus as requested for AI Transcription
  // This provides the best quality-to-size ratio for Whisper
  if (MediaRecorder.isTypeSupported('audio/webm;codecs=opus')) {
    return 'audio/webm;codecs=opus';
  }

  // Fallback to standard webm container if the specific codec string isn't fully supported
  // Most modern browsers treating 'audio/webm' usually default to Opus anyway
  if (MediaRecorder.isTypeSupported('audio/webm')) {
    return 'audio/webm';
  }

  // If WebM is not supported (e.g., some older iOS versions without configuration), 
  // return empty to let the browser choose its native default (usually mp4/aac), 
  // though the user requested strictly WebM/Opus.
  return '';
};

export const getAudioConstraints = () => ({
  audio: {
    channelCount: 1,         // Force Mono (Critical for Whisper)
    noiseSuppression: true,  // Remove background hiss
    echoCancellation: true,  // Prevent feedback
    autoGainControl: true,   // Normalize volume
    sampleRate: 48000        // High fidelity sample rate
  }
});
