import { User } from '../types';
import { supabaseAuthService, updateSupabaseConfig as updateSupabase, getSupabaseConfig as getSupabase } from './supabaseAuth';

// Re-export Webhook Services (Transcription, DB Retrieval/Save, Config)
export * from './webhookService';

// Export Supabase Helpers (for Settings UI)
export const updateSupabaseConfig = updateSupabase;
export const getSupabaseConfig = getSupabase;

// --- Authentication Service Configuration ---

// OPTION B: Supabase Authentication (Active)
// ----------------------------------------------------------------------------
export const authService = supabaseAuthService;


// OPTION A: Mock Authentication (Inactive)
// ----------------------------------------------------------------------------
/*
export const authService = {
  signIn: async (email: string, password: string): Promise<{ user: User | null; error: string | null }> => {
    // Simulate network delay
    await new Promise(resolve => setTimeout(resolve, 800));

    if (email && password) {
      return {
        user: {
          id: 'mock-doctor-id',
          email: email,
          name: 'Dr. Mock',
          role: 'doctor'
        },
        error: null
      };
    }

    return { user: null, error: 'Invalid credentials' };
  },

  signOut: async (): Promise<void> => {
    // Mock sign out
  },

  getCurrentUser: async (): Promise<User | null> => {
    return null;
  }
};
*/

// HMR trigger