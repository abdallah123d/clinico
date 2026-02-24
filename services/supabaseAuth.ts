import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { User } from '../types';

// Credentials pulled from Environment Variables (.env)
const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL || '';
const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY || '';

if (!SUPABASE_URL || !SUPABASE_ANON_KEY) {
  console.error("🚨 Supabase Configuration Missing! Please ensure you have a .env file with VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY set.");
}

// Webhooks (Hardcoded)
const transcriptionUrl = 'https://medscripeai.rooyai.com/webhook/15fdd4ab-de32-4bfc-aed5-cda283520388';

// Initialize Client
let supabase: SupabaseClient | null = null;

try {
  if (SUPABASE_URL && SUPABASE_ANON_KEY) {
    supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
  }
} catch (e) {
  console.warn("Initial Supabase client creation failed (likely invalid URL).");
}

/**
 * Legacy update function. 
 * Kept for backwards compatibility if called elsewhere, but we now enforce hardcoded config.
 */
export const updateSupabaseConfig = () => {
  console.warn("updateSupabaseConfig called, but configuration is now hardcoded. Ignored.");
};

export const getSupabaseConfig = () => ({
  url: SUPABASE_URL,
  key: SUPABASE_ANON_KEY,
  appointmentsUrl: '',
  historyUrl: '',
  saveUrl: '',
  receptionUrl: '',
  reservationUrl: '',
  photosUrl: '',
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