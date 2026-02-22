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

// Helper: Format DB phone (201xxxxxxxxx@c.us) to Display (01xxxxxxxxx)
export const formatPhoneForDisplay = (dbPhone: string) => {
  if (!dbPhone) return '';
  // Check if it matches expected DB format: 20... @c.us
  if (dbPhone.endsWith('@c.us')) {
    const clean = dbPhone.replace('@c.us', '');
    // Expect 20... -> Replace 20 with 0 for display
    if (clean.startsWith('20')) {
      return '0' + clean.slice(2);
    }
  }
  // Return raw if it doesn't match standard patterns or is already clean
  return dbPhone;
};

// Helper: Format Display phone (01xxxxxxxxx) to DB (201xxxxxxxxx@c.us)
export const formatPhoneForDB = (displayPhone: string) => {
  if (!displayPhone) return '';
  let clean = displayPhone.trim();
  if (clean.startsWith('0')) {
    clean = clean.substring(1); // Remove leading 0
  }
  return `20${clean}@c.us`;
};

// Helper: Format Display phone (01xxxxxxxxx) to WhatsApp wa.me Link (201xxxxxxxxx)
export const formatPhoneForWA = (displayPhone: string) => {
  if (!displayPhone) return '';
  let clean = displayPhone.replace(/\D/g, '');
  if (clean.startsWith('0')) {
    clean = clean.substring(1); // Remove leading 0
  }
  // If we're left with a 10 digit Egyptian number (e.g. 1002124988)
  if (clean.length === 10 && clean.startsWith('1')) {
    return `20${clean}`;
  }
  // If the user already provided the country code but with out + (e.g. 20100...)
  if (clean.length === 12 && clean.startsWith('20')) {
    return clean;
  }
  // Fallback
  return clean;
};

export const isValidEgyptPhone = (phone: string) => {
  // Simple check: Starts with 01 and is 11 digits long
  return /^01\d{9}$/.test(phone);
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
