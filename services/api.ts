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