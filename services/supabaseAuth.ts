import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { User } from '../types';

// Storage keys for persisting config
const STORAGE_KEY_URL = 'mediScribe_supabase_url';
const STORAGE_KEY_KEY = 'mediScribe_supabase_key';
const STORAGE_KEY_APPOINTMENTS_URL = 'mediScribe_appointments_url';
const STORAGE_KEY_HISTORY_URL = 'mediScribe_history_url';
const STORAGE_KEY_SAVE_URL = 'mediScribe_save_url';
const STORAGE_KEY_RECEPTION_URL = 'mediScribe_reception_url';
const STORAGE_KEY_RESERVATION_URL = 'mediScribe_reservation_url';
const STORAGE_KEY_PHOTOS_URL = 'mediScribe_photos_url';
const STORAGE_KEY_TRANSCRIPTION_URL = 'mediScribe_transcription_url';

// Default credentials (Hardcoded for this project)
const DEFAULT_URL = 'https://pjniksxdemjbvqhjqvrr.supabase.co';
const DEFAULT_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InBqbmlrc3hkZW1qYnZxaGpxdnJyIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NjgzMTQ2MjksImV4cCI6MjA4Mzg5MDYyOX0.RVrdVCanabkFvPiD5AapPvDtg-U_VJOWDo2fmjdYgvA';

// Load from storage or use defaults
let supabaseUrl = localStorage.getItem(STORAGE_KEY_URL) || DEFAULT_URL;
let supabaseKey = localStorage.getItem(STORAGE_KEY_KEY) || DEFAULT_KEY;
let appointmentsUrl = localStorage.getItem(STORAGE_KEY_APPOINTMENTS_URL) || '';
let historyUrl = localStorage.getItem(STORAGE_KEY_HISTORY_URL) || '';
let saveUrl = localStorage.getItem(STORAGE_KEY_SAVE_URL) || '';
let receptionUrl = localStorage.getItem(STORAGE_KEY_RECEPTION_URL) || '';
let reservationUrl = localStorage.getItem(STORAGE_KEY_RESERVATION_URL) || '';
let photosUrl = localStorage.getItem(STORAGE_KEY_PHOTOS_URL) || '';
let transcriptionUrl = localStorage.getItem(STORAGE_KEY_TRANSCRIPTION_URL) || 'https://medscripeai.rooyai.com/webhook/15fdd4ab-de32-4bfc-aed5-cda283520388';

// Initialize Client
let supabase: SupabaseClient | null = null;

try {
  supabase = createClient(supabaseUrl, supabaseKey);
} catch (e) {
  console.warn("Initial Supabase client creation failed (likely invalid URL).");
}

/**
 * Updates the Supabase configuration at runtime.
 * Called from the Settings UI.
 */
export const updateSupabaseConfig = (
  url: string,
  key: string,
  urls?: {
    appointments?: string;
    history?: string;
    save?: string;
    reception?: string;
    reservation?: string;
    photos?: string;
    transcription?: string;
  }
) => {
  supabaseUrl = url || DEFAULT_URL;
  supabaseKey = key || DEFAULT_KEY;

  if (urls) {
    appointmentsUrl = urls.appointments || '';
    historyUrl = urls.history || '';
    saveUrl = urls.save || '';
    receptionUrl = urls.reception || '';
    reservationUrl = urls.reservation || '';
    photosUrl = urls.photos || '';
    transcriptionUrl = urls.transcription || '';

    localStorage.setItem(STORAGE_KEY_APPOINTMENTS_URL, appointmentsUrl);
    localStorage.setItem(STORAGE_KEY_HISTORY_URL, historyUrl);
    localStorage.setItem(STORAGE_KEY_SAVE_URL, saveUrl);
    localStorage.setItem(STORAGE_KEY_RECEPTION_URL, receptionUrl);
    localStorage.setItem(STORAGE_KEY_RESERVATION_URL, reservationUrl);
    localStorage.setItem(STORAGE_KEY_PHOTOS_URL, photosUrl);
    localStorage.setItem(STORAGE_KEY_TRANSCRIPTION_URL, transcriptionUrl);
  }

  localStorage.setItem(STORAGE_KEY_URL, supabaseUrl);
  localStorage.setItem(STORAGE_KEY_KEY, supabaseKey);

  try {
    supabase = createClient(supabaseUrl, supabaseKey);
    console.log("Supabase client re-initialized with new settings.");
  } catch (e) {
    console.error("Failed to re-initialize Supabase client:", e);
    supabase = null;
  }
};

export const getSupabaseConfig = () => ({
  url: supabaseUrl,
  key: supabaseKey,
  appointmentsUrl,
  historyUrl,
  saveUrl,
  receptionUrl,
  reservationUrl,
  photosUrl,
  transcriptionUrl
});

/**
 * Returns the initialized Supabase client.
 * Useful for services that need to bypass the Auth wrapper or use RPCs.
 */
export const getSupabaseClient = () => supabase;

export const supabaseAuthService = {
  /**
   * Sign in with Email and Password
   * Role is determined by the database (user_roles table), not by client-side selection.
   */
  signIn: async (email: string, password: string): Promise<{ user: User | null; error: string | null }> => {
    if (!supabase) {
      return {
        user: null,
        error: "Supabase not configured. Please open Settings (top right) and check your Supabase URL."
      };
    }

    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email,
        password,
      });

      if (error) {
        if (error.message === "Invalid login credentials") {
          return { user: null, error: "Incorrect email or password." };
        }
        return { user: null, error: error.message };
      }

      if (data.user) {
        // Fetch role & clinics from database
        const { data: roleData, error: roleError } = await supabase.rpc('get_user_role');

        if (roleError) {
          console.error("Role lookup error:", roleError);
          return { user: null, error: "Failed to determine user role. Contact admin." };
        }

        if (!roleData || !roleData.found) {
          // No role assigned in DB — sign out and return error
          await supabase.auth.signOut();
          return { user: null, error: "No role assigned to this account. Please contact your administrator." };
        }

        const appUser: User = {
          id: data.user.id,
          email: data.user.email || '',
          name: data.user.user_metadata?.name || email.split('@')[0],
          role: roleData.role,
          clinics: roleData.clinics || [],
          activeClinicId: roleData.clinics?.[0]?.id || undefined
        };
        return { user: appUser, error: null };
      }

      return { user: null, error: 'Authentication successful but no user data returned.' };
    } catch (err) {
      console.error(err);
      return { user: null, error: 'Unexpected error during sign in.' };
    }
  },

  /**
   * Sign Up with Email and Password
   * Creates the auth account. Role must be assigned separately by an admin/doctor.
   */
  signUp: async (email: string, password: string, name?: string): Promise<{ success: boolean; error: string | null }> => {
    if (!supabase) {
      return { success: false, error: "Supabase not configured." };
    }

    try {
      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: {
          data: { name: name || email.split('@')[0] }
        }
      });

      if (error) {
        if (error.message.includes('already registered')) {
          return { success: false, error: 'This email is already registered.' };
        }
        return { success: false, error: error.message };
      }

      // Supabase v2: if email confirmation is ON and email already exists,
      // it returns a user with empty identities array (no error thrown)
      if (data.user && data.user.identities && data.user.identities.length === 0) {
        return { success: false, error: 'This email is already registered. Please sign in instead.' };
      }

      if (data.user) {
        // Sign out immediately — user can't access until a role is assigned
        await supabase.auth.signOut();
        return { success: true, error: null };
      }

      return { success: false, error: 'Signup failed. Please try again.' };
    } catch (err) {
      return { success: false, error: 'Unexpected error during sign up.' };
    }
  },

  /**
   * Sign In with Google OAuth
   */
  signInWithGoogle: async (): Promise<{ error: string | null }> => {
    if (!supabase) {
      return { error: "Supabase not configured." };
    }

    try {
      const { error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo: window.location.origin
        }
      });

      if (error) {
        return { error: error.message };
      }
      return { error: null };
    } catch (err) {
      return { error: 'Failed to initiate Google sign in.' };
    }
  },

  /**
   * Sign Out
   */
  signOut: async (): Promise<void> => {
    if (supabase) {
      await supabase.auth.signOut();
    }
  },

  /**
   * Get Current Session User
   */
  getCurrentUser: async (): Promise<User | null> => {
    if (!supabase) return null;

    try {
      const { data } = await supabase.auth.getUser();
      if (data.user) {
        return {
          id: data.user.id,
          email: data.user.email || '',
          name: data.user.user_metadata?.name || '',
          role: 'doctor'
        };
      }
    } catch (e) {
      // Ignore errors if session is invalid
    }
    return null;
  },

  /**
   * Get Current Session Access Token (JWT)
   */
  getSessionToken: async (): Promise<string | null> => {
    if (!supabase) return null;
    try {
      const { data } = await supabase.auth.getSession();
      return data.session?.access_token || null;
    } catch (e) {
      console.warn("Failed to get session token", e);
      return null;
    }
  }
};