import { supabaseAuthService } from './supabaseAuth';

// Re-export Webhook Services (Transcription, DB Retrieval/Save, Config)
export * from './webhookService';

// --- Supabase Auth (Active) ---
// This version of the API service uses the real Supabase client.
// To use this file, you can:
// 1. Rename this file to 'api.ts' (replacing the original).
// 2. OR change the import in App.tsx to: import { authService, ... } from './services/api.supabase';

export const authService = supabaseAuthService;
