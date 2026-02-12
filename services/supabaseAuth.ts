import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { User } from '../types';

// Storage keys for persisting config
const STORAGE_KEY_URL = 'mediScribe_supabase_url';
const STORAGE_KEY_KEY = 'mediScribe_supabase_key';

// Default credentials (Hardcoded for this project)
const DEFAULT_URL = 'https://pjniksxdemjbvqhjqvrr.supabase.co';
const DEFAULT_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InBqbmlrc3hkZW1qYnZxaGpxdnJyIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NjgzMTQ2MjksImV4cCI6MjA4Mzg5MDYyOX0.RVrdVCanabkFvPiD5AapPvDtg-U_VJOWDo2fmjdYgvA';

// Load from storage or use defaults
let supabaseUrl = localStorage.getItem(STORAGE_KEY_URL) || DEFAULT_URL;
let supabaseKey = localStorage.getItem(STORAGE_KEY_KEY) || DEFAULT_KEY;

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
export const updateSupabaseConfig = (url: string, key: string) => {
  supabaseUrl = url || DEFAULT_URL;
  supabaseKey = key || DEFAULT_KEY;
  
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
  key: supabaseKey
});

export const supabaseAuthService = {
  /**
   * Sign in with Email and Password
   */
  signIn: async (email: string, password: string): Promise<{ user: User | null; error: string | null }> => {
    // 1. Check if configured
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
        // Handle specific error for invalid login to be more user friendly
        if (error.message === "Invalid login credentials") {
            return { user: null, error: "Incorrect email or password." };
        }
        return { user: null, error: error.message };
      }

      if (data.user) {
        // Map Supabase User to App User
        const appUser: User = {
          id: data.user.id,
          email: data.user.email || '',
          name: data.user.user_metadata?.name || email.split('@')[0], // Fallback to email prefix if no name
          role: 'doctor'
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