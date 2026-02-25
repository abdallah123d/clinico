import { User } from '../types';
import { supabaseAuthService, updateSupabaseConfig as updateSupabase, getSupabaseConfig as getSupabase } from './supabaseAuth';

import { patientService } from './patientService';
import { appointmentService } from './appointmentService';
import { clinicService } from './clinicService';
import { doctorService } from './doctorService';
import { prescriptionService } from './prescriptionService';

import { transcriptionService, photoService } from './mediaService';

// Export Supabase Helpers (for Settings UI)
export const updateSupabaseConfig = updateSupabase;
export const getSupabaseConfig = getSupabase;

// --- Authentication Service Configuration ---
export const authService = supabaseAuthService;

// --- Domain Services ---
export { transcriptionService, photoService };

// Composite dbService for backward compatibility with React components
export const dbService = {
    ...patientService,
    ...appointmentService,
    ...clinicService,
    ...doctorService,
    ...prescriptionService
};