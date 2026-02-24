
import { PatientRecord, WebhookResponse, Appointment, ReceptionistActionPayload } from '../types';
import { supabaseAuthService, getSupabaseConfig, getSupabaseClient } from './supabaseAuth';
import { syncService } from './syncService';

// ****************************************************************************
// ******************* PROXY CONFIGURATION ************************************
// ****************************************************************************

const FUNCTION_NAME = "smart-api";

// Helper to construct the Proxy URL
const getProxyUrl = (target: string): string => {
  const { url } = getSupabaseConfig();
  // Ensure no trailing slash on base URL
  const baseUrl = url.replace(/\/$/, '');
  return `${baseUrl}/functions/v1/${FUNCTION_NAME}?target=${target}`;
};

// --- Helper to get headers with Auth ---
const getAuthHeaders = async (contentType = 'application/json'): Promise<HeadersInit> => {
  const token = await supabaseAuthService.getSessionToken();
  const { key } = getSupabaseConfig();

  const headers: any = {
    'apikey': key, // Required by Supabase Gateway
  };

  if (contentType) {
    headers['Content-Type'] = contentType;
  }

  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  return headers;
};

// --- Helper: Parse Multipart Responses ---
const parseMultipart = (buffer: ArrayBuffer, boundary: string): Blob[] => {
  // console.log(`[Multipart Debug] Parsing buffer of ${buffer.byteLength} bytes with boundary: ${boundary}`);
  const uint8 = new Uint8Array(buffer);

  // Ensure boundary string starts with --
  const boundaryStr = boundary.startsWith('--') ? boundary : `--${boundary}`;
  const encoder = new TextEncoder();
  const boundaryBytes = encoder.encode(boundaryStr);

  const blobs: Blob[] = [];
  let startIndex = -1;

  for (let i = 0; i < uint8.length - boundaryBytes.length; i++) {
    let match = true;
    for (let j = 0; j < boundaryBytes.length; j++) {
      if (uint8[i + j] !== boundaryBytes[j]) {
        match = false;
        break;
      }
    }

    if (match) {
      if (startIndex !== -1) {
        // Capture the part between boundaries
        const part = uint8.slice(startIndex, i);
        const blob = processMultipartPart(part);
        if (blob) blobs.push(blob);
      }
      // Update start index to point after this boundary
      startIndex = i + boundaryBytes.length;
    }
  }

  // Handle last part (often followed by --)
  if (startIndex !== -1 && startIndex < uint8.length) {
    // Look for trailing -- indicating end of multipart
    let endOfLastPart = uint8.length;

    // Scan backwards for --
    let foundEnd = false;
    for (let k = endOfLastPart - 1; k > startIndex; k--) {
      if (uint8[k] === 45 && uint8[k - 1] === 45) { // --
        endOfLastPart = k - 1;
        foundEnd = true;
        break;
      }
    }

    // If no -- found, maybe it just ends?
    if (!foundEnd) {
      // Strip trailing newlines
      while (endOfLastPart > startIndex && (uint8[endOfLastPart - 1] === 10 || uint8[endOfLastPart - 1] === 13)) {
        endOfLastPart--;
      }
    }

    if (endOfLastPart > startIndex) {
      const part = uint8.slice(startIndex, endOfLastPart);
      const blob = processMultipartPart(part);
      if (blob) blobs.push(blob);
    }
  }

  // console.log(`[Multipart Debug] Extracted ${blobs.length} parts.`);
  return blobs;
};

const processMultipartPart = (part: Uint8Array): Blob | null => {
  // Look for double CRLF (\r\n\r\n) OR (\n\n) separating headers from body
  let bodyStart = 0;

  for (let i = 0; i < Math.min(part.length - 4, 1024); i++) {
    // Check \r\n\r\n
    if (part[i] === 13 && part[i + 1] === 10 && part[i + 2] === 13 && part[i + 3] === 10) {
      bodyStart = i + 4;
      break;
    }
    // Check \n\n
    if (part[i] === 10 && part[i + 1] === 10) {
      bodyStart = i + 2;
      break;
    }
  }

  // Fallback: If no headers found, check for image signature at start? 
  // Or just assume no headers if very short?
  if (bodyStart === 0) {
    // Heuristic: Does it look like an image start?
    if (
      (part[0] === 0xFF && part[1] === 0xD8) || // JPEG
      (part[0] === 0x89 && part[1] === 0x50)    // PNG
    ) {
      bodyStart = 0;
    } else {
      // Maybe headers are just 1 line?
      for (let i = 0; i < Math.min(part.length, 200); i++) {
        if (part[i] === 10) {
          if (i + 1 < part.length && part[i + 1] === 0xFF) { bodyStart = i + 1; break; }
        }
      }
    }
  }

  // Strip trailing CRLF often left by the boundary split
  let bodyEnd = part.length;
  while (bodyEnd > bodyStart && (part[bodyEnd - 1] === 10 || part[bodyEnd - 1] === 13)) {
    bodyEnd--;
  }

  if (bodyEnd <= bodyStart) {
    return null;
  }

  const body = part.slice(bodyStart, bodyEnd);

  // Determine type
  let type = 'image/jpeg';
  if (body[0] === 0x89 && body[1] === 0x50) type = 'image/png';
  else if (body[0] === 0x47 && body[1] === 0x49) type = 'image/gif';
  else if (body[0] === 0x52 && body[1] === 0x49) type = 'image/webp';

  return new Blob([body], { type });
};

// --- Helper: Sniff Boundary from Body ---
const sniffBoundary = (uint8: Uint8Array): string | null => {
  const decoder = new TextDecoder();
  const headerStr = decoder.decode(uint8.slice(0, 4096));
  const match = headerStr.match(/(?:^|[\r\n]+)--([^\r\n]+)/);

  if (match && match[1]) {
    const candidate = match[1].trim();
    const clean = candidate.replace(/--$/, '');
    return clean.length > 0 ? clean : null;
  }

  return null;
};

// --- Helper: Recursive JSON Image Finder ---
const findAllImagesInJson = (obj: any, depth = 0): string[] => {
  if (depth > 5) return []; // Limit recursion depth
  let images: string[] = [];

  if (!obj) return images;

  if (Array.isArray(obj)) {
    obj.forEach(item => {
      images = [...images, ...findAllImagesInJson(item, depth + 1)];
    });
    return images;
  }

  if (typeof obj === 'string') {
    const s = obj.trim();
    // Skip very long strings that aren't obviously data URIs to avoid regex performance hits
    if (s.length > 50000 && !s.startsWith('data:')) return [];

    if (s.match(/^https?:\/\/.*\.(jpg|jpeg|png|webp|gif)/i) ||
      s.startsWith('data:image') ||
      (s.length > 1000 && !s.includes(' '))) {

      if (s.startsWith('http') || s.startsWith('data:')) return [s];
      if (s.length > 50 && !s.includes(' ')) return [`data:image/jpeg;base64,${s}`];
    }
    return [];
  }

  if (typeof obj === 'object') {
    // If object has specific image keys, prioritize them
    if (obj.url && typeof obj.url === 'string') images.push(obj.url);
    else if (obj.data && typeof obj.data === 'string') {
      const s = obj.data;
      if (s.startsWith('http') || s.startsWith('data:')) images.push(s);
      else images.push(`data:image/jpeg;base64,${s}`);
    }
    else {
      Object.values(obj).forEach(val => {
        images = [...images, ...findAllImagesInJson(val, depth + 1)];
      });
    }
  }

  return images;
}


// --- Database Service (Via Edge Function Proxy) ---
export const dbService = {
  /**
   * Saves patient encounter to Supabase via RPC.
   * Upserts based on patient_id.
   */
  savePatientEncounter: async (record: PatientRecord): Promise<{ success: boolean; message: string }> => {
    const supabase = getSupabaseClient();
    if (!supabase) {
      return { success: false, message: "Supabase client not initialized" };
    }

    try {
      // UUID validation helper — prevents 22P02 errors
      const isUUID = (v: any) => typeof v === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);

      const { data, error } = await supabase.rpc('save_patient_encounter', {
        p_patient_id: Number(record.patientId),
        p_patient_name: record.patientName || 'Unknown Patient',
        p_doctor_id: record.doctorId,
        p_medications: record.medications,
        p_history: record.history,
        p_instructions: record.instructions,
        p_status: record.status,
        p_date: record.date,
        p_phone_number: record.phoneNumber,
        p_appointment_id: record.appointmentId ? Number(record.appointmentId) : null,
        p_clinic_id: isUUID(record.clinicId) ? record.clinicId : null,
        p_bp_systolic: (record as any).bp_systolic || null,
        p_bp_diastolic: (record as any).bp_diastolic || null,
        p_heart_rate: (record as any).heart_rate || null,
        p_temperature: (record as any).temperature || null,
        p_rbs: (record as any).rbs || null,
        p_respiratory_rate: (record as any).respiratory_rate || null,
        p_body_weight: (record as any).body_weight || null,
        p_hba1c: (record as any).hba1c || null
      });

      if (error) throw error;

      return { success: true, message: "Saved to Database" };
    } catch (error: any) {
      console.error("RPC Save Error:", error);
      return { success: false, message: `Database Save Failed: ${error.message}` };
    }
  },

  /**
   * Fetches daily appointments via Supabase RPC.
   */
  getDailyAppointments: async (doctorId: string, doctorEmail: string, userRole: string, clinicId?: string, date?: string): Promise<Appointment[]> => {
    // OFFLINE FALLBACK
    if (!navigator.onLine) {
      console.log("[Appointments] Offline: Loading from cache");
      return syncService.getCachedAppointments();
    }

    const supabase = getSupabaseClient();
    if (!supabase) {
      console.warn("Supabase client not initialized");
      return [];
    }

    try {
      const { data, error } = await supabase.rpc('get_appointments_for_role', {
        p_role: userRole,
        p_doctor_id: userRole === 'doctor' ? doctorId : null,
        p_clinic_id: clinicId || null,
        p_date: date || new Date().toLocaleDateString('en-CA', { timeZone: 'Africa/Cairo' })
      });

      if (error) {
        console.warn(`[Appointments] RPC failed: ${error.message}`);
        return [];
      }

      if (!data || !Array.isArray(data)) {
        console.warn("[Appointments] Invalid data returned from RPC:", data);
        return [];
      }

      const mapped = data.map((item: any) => {
        const rawTime = item.visit_date || item.time || "00:00";
        let displayTime = rawTime;

        if (typeof rawTime === 'string' && rawTime.includes(' ') && rawTime.length > 12) {
          const parts = rawTime.split(' ');
          if (parts.length >= 2) {
            displayTime = parts.slice(1).join(' ');
          }
        }

        const moneyPaidVal = item.checkout || item.money_paid || item.moneyPaid || "0";

        return {
          id: item.id ? String(item.id) : `apt-${Math.random()}`,
          patientId: item.patient_id || item.patientId || "0",
          name: item.pateint_name || item.patient_name || item.name || "Unknown",
          phoneNumber: item.patient_phone || item.phone_number || item.phoneNumber || "",
          time: displayTime,
          fullDateTime: rawTime,
          status: (item.status === 'completed' || item.status === 'confirmed' || item.status === 'cancelled')
            ? (item.status === 'confirmed' ? 'completed' : item.status)
            : 'pending',
          moneyPaid: moneyPaidVal !== undefined && moneyPaidVal !== null ? String(moneyPaidVal) : "",
          clinicId: item.clinic_id || undefined
        };
      });

      // Cache the appointments and kick off background prefetch
      syncService.cacheDailyAppointments(mapped);
      syncService.prefetchPatientData(mapped, userRole === 'doctor' ? doctorId : undefined);

      return mapped;

    } catch (error) {
      console.error("[Appointments] Error:", error);
      return [];
    }
  },

  /**
   * Sends a Receptionist Action via Supabase RPC.
   */
  sendReceptionistAction: async (payload: ReceptionistActionPayload): Promise<boolean> => {
    // console.log(`➡️ [Receptionist] Sending Action [${payload.action}] via RPC`);

    const supabase = getSupabaseClient();
    if (!supabase) {
      throw new Error("Supabase client not initialized");
    }

    try {
      const { data, error } = await supabase.rpc('handle_receptionist_action', { payload: payload });

      if (error) {
        throw error;
      }

      // console.log("⬅️ [Receptionist] Action Success:", data);
      return true;
    } catch (error) {
      console.error("❌ [Receptionist] Action Failed:", error);
      throw error;
    }
  },

  /**
   * Fetches patient history via Supabase RPC.
   * Supports search by Patient ID, Date, or Phone Number.
   */
  getRecordsByPatientId: async (patientId: string | number, doctorId?: string | null, date?: string, phoneNumber?: string, clinicId?: string): Promise<PatientRecord[]> => {
    // OFFLINE FALLBACK
    if (!navigator.onLine && patientId) {
      console.log(`[History] Offline: Loading history for patient ${patientId} from cache`);
      return syncService.getCachedRecords(patientId);
    }

    const supabase = getSupabaseClient();
    if (!supabase) {
      console.warn("Supabase client not initialized");
      return [];
    }

    const params: any = {
      p_doctor_id: doctorId || null,
      p_patient_id: null,
      p_date: null,
      p_phone_number: null,
      p_clinic_id: clinicId || null
    };

    if (patientId !== '' && patientId !== undefined && patientId !== null) {
      const parsed = typeof patientId === 'string' ? parseInt(patientId, 10) : patientId;
      if (!isNaN(parsed)) {
        params.p_patient_id = parsed;
      }
    }

    if (date) {
      params.p_date = date;
    }

    if (phoneNumber && phoneNumber.trim() !== '') {
      params.p_phone_number = phoneNumber.trim();
    }

    if (!params.p_patient_id && !params.p_date && !params.p_phone_number) {
      return [];
    }

    try {
      const { data, error } = await supabase.rpc('get_patient_records', params);

      if (error) {
        throw error;
      }

      if (!data || !Array.isArray(data)) {
        return [];
      }

      // Map RPC result (snake_case from patient_encounters table) to PatientRecord
      const records: PatientRecord[] = data.map((item: any) => ({
        id: item.id ? String(item.id) : `ext-${Date.now()}-${Math.random()}`,
        // CORRECTED: Prioritize patient_id
        patientId: item.patient_id?.toString() || item.pateint_id?.toString() || (params.p_patient_id ? params.p_patient_id.toString() : 'Unknown'),
        // Use encounter_date from DB, or created_at, or today
        date: item.encounter_date || item.created_at || new Date().toISOString(),
        history: item.history || '',
        medications: item.medications || '',
        instructions: item.instructions || '',
        phoneNumber: item.phone_number || item.patient_phone || '',
        patientName: item.patient_name || '', // Map name
        doctorId: item.doctor_id || doctorId || '',
        doctorEmail: '', // Not returned by RPC usually
        status: (item.status === 'confirmed' || item.status === 'draft') ? item.status : 'confirmed'
      }));

      // console.log("✅ [History] Processed Records:", records);
      return records;

    } catch (error) {
      console.error("❌ [History] Error:", error);
      throw error;
    }
  },
  /**
   * Sets the doctor's display name and optional qualification.
   */
  setDoctorDisplayName: async (name: string, qualification?: string): Promise<{ success: boolean; message: string }> => {
    const supabase = getSupabaseClient();
    if (!supabase) return { success: false, message: "Supabase client not initialized" };

    try {
      const { data, error } = await supabase.rpc('set_doctor_display_name', {
        p_name: name,
        p_qualification: qualification || null
      });
      if (error) throw error;
      return data; // { success: boolean, message: string }
    } catch (error: any) {
      console.error("RPC Set Name Error:", error);
      return { success: false, message: error.message };
    }
  },

  /**
   * Gets the doctor's display name and qualification.
   */
  getDoctorDisplayName: async (): Promise<{ found: boolean; name?: string; qualification?: string }> => {
    const supabase = getSupabaseClient();
    if (!supabase) return { found: false };

    try {
      const { data, error } = await supabase.rpc('get_doctor_display_name');
      if (error) throw error;
      return data; // { found: boolean, name?: string }
    } catch (error) {
      // console.warn("RPC Get Name Error (might be not set yet):", error);
      return { found: false };
    }
  },

  /**
   * Gets a specific doctor's display name and qualification by their ID.
   */
  getDoctorProfileInfo: async (doctorId: string): Promise<{ found: boolean; name?: string; qualification?: string }> => {
    const supabase = getSupabaseClient();
    if (!supabase) return { found: false };

    try {
      const { data, error } = await supabase.rpc('get_doctor_profile_info', { p_doctor_id: doctorId });
      if (error) throw error;
      return data;
    } catch (error) {
      console.warn("RPC Get Doctor Profile Info Error:", error);
      return { found: false };
    }
  },

  /**
   * Fetches top 10 common items for a category.
   */
  getDoctorTopItems: async (category: 'medication' | 'history' | 'instruction'): Promise<{ content: string; usage_count: number }[]> => {
    const supabase = getSupabaseClient();
    if (!supabase) return [];

    try {
      const { data, error } = await supabase.rpc('get_doctor_top_items', { p_category: category });
      if (error) throw error;
      return data || [];
    } catch (error) {
      console.error(`RPC Top Items Error (${category}):`, error);
      return [];
    }
  },

  /**
   * Fetches doctor earnings for a period (clinic-scoped).
   */
  getDoctorEarnings: async (period: 'day' | 'month' | 'year' | 'all', date?: string, clinicId?: string): Promise<{ period: string; total: number; start_date: string }> => {
    const supabase = getSupabaseClient();
    if (!supabase) return { period, total: 0, start_date: '' };

    try {
      const { data, error } = await supabase.rpc('get_doctor_earnings', {
        p_period: period,
        p_date: date || new Date().toLocaleDateString('en-CA', { timeZone: 'Africa/Cairo' }),
        p_clinic_id: clinicId || null
      });

      if (error) throw error;
      return data;
    } catch (error) {
      console.error("RPC Earnings Error:", error);
      return { period, total: 0, start_date: '' };
    }
  },

  // --- Clinic Management ---

  /**
   * Get all clinics for the current doctor.
   */
  getClinics: async (): Promise<{ id: string; name: string; address?: string; phone?: string }[]> => {
    const supabase = getSupabaseClient();
    if (!supabase) return [];

    try {
      const { data, error } = await supabase.rpc('get_doctor_clinics');
      if (error) throw error;
      return data || [];
    } catch (error) {
      console.error("RPC Get Clinics Error:", error);
      return [];
    }
  },

  /**
   * Create a new clinic.
   */
  createClinic: async (name: string, address?: string, phone?: string, location?: string, activeDays?: string[], clinicType?: string): Promise<{ success: boolean; clinic_id?: string; message: string }> => {
    const supabase = getSupabaseClient();
    if (!supabase) return { success: false, message: 'Supabase not initialized' };

    try {
      const { data, error } = await supabase.rpc('create_clinic', {
        p_name: name,
        p_address: address || null,
        p_phone: phone || null,
        p_location: location || null,
        p_active_days: activeDays || null,
        p_clinic_type: clinicType || null
      });
      if (error) throw error;
      return data;
    } catch (error: any) {
      console.error("RPC Create Clinic Error:", error);
      return { success: false, message: error.message };
    }
  },

  /**
   * Assign a receptionist to a clinic by email.
   */
  assignReceptionist: async (clinicId: string, email: string): Promise<{ success: boolean; message: string }> => {
    const supabase = getSupabaseClient();
    if (!supabase) return { success: false, message: 'Supabase not initialized' };

    try {
      const { data, error } = await supabase.rpc('assign_receptionist', {
        p_clinic_id: clinicId,
        p_receptionist_email: email
      });
      if (error) throw error;
      return data;
    } catch (error: any) {
      console.error("RPC Assign Receptionist Error:", error);
      return { success: false, message: error.message };
    }
  },

  /**
   * Get all staff assigned to a clinic (Doctor only).
   */
  getClinicStaff: async (clinicId: string): Promise<any[]> => {
    const supabase = getSupabaseClient();
    if (!supabase) return [];

    try {
      const { data, error } = await supabase.rpc('get_clinic_staff', {
        p_clinic_id: clinicId
      });
      if (error) throw error;
      return data || [];
    } catch (error: any) {
      console.error("RPC Get Clinic Staff Error:", error);
      return [];
    }
  },

  /**
   * Remove a staff member from a clinic (Doctor only).
   */
  removeClinicStaff: async (clinicId: string, userId: string): Promise<{ success: boolean; message: string }> => {
    const supabase = getSupabaseClient();
    if (!supabase) return { success: false, message: 'Supabase not initialized' };

    try {
      const { data, error } = await supabase.rpc('remove_clinic_staff', {
        p_clinic_id: clinicId,
        p_user_id: userId
      });
      if (error) throw error;
      return data;
    } catch (error: any) {
      console.error("RPC Remove Clinic Staff Error:", error);
      return { success: false, message: error.message };
    }
  },

  // ── Head Management RPCs ──────────────────────────────────────────────

  /**
   * Assign a Head to a clinic by email (Doctor only).
   */
  assignHead: async (clinicId: string, email: string): Promise<{ success: boolean; message: string }> => {
    const supabase = getSupabaseClient();
    if (!supabase) return { success: false, message: 'Supabase not initialized' };
    try {
      const { data, error } = await supabase.rpc('assign_head', {
        p_clinic_id: clinicId,
        p_head_email: email
      });
      if (error) throw error;
      return data;
    } catch (error: any) {
      console.error("RPC Assign Head Error:", error);
      return { success: false, message: error.message };
    }
  },

  /**
   * Get all heads assigned to a clinic (Doctor only).
   */
  getClinicHeads: async (clinicId: string): Promise<any[]> => {
    const supabase = getSupabaseClient();
    if (!supabase) return [];
    try {
      const { data, error } = await supabase.rpc('get_clinic_heads', { p_clinic_id: clinicId });
      if (error) throw error;
      return data || [];
    } catch (error: any) {
      console.error("RPC Get Clinic Heads Error:", error);
      return [];
    }
  },

  /**
   * Updates the WhatsApp template for a clinic.
   */
  updateWhatsAppTemplate: async (clinicId: string, template: string): Promise<{ success: boolean; message: string }> => {
    const supabase = getSupabaseClient();
    if (!supabase) return { success: false, message: 'Supabase not initialized' };

    try {
      const { data, error } = await supabase.rpc('update_clinic_whatsapp_template', {
        p_clinic_id: clinicId,
        p_template: template
      });
      if (error) throw error;
      return data;
    } catch (err: any) {
      console.error('Error updating WhatsApp template:', err);
      return { success: false, message: err.message || 'An error occurred' };
    }
  },
  /**
   * Remove a Head from a clinic (Doctor only).
   */
  removeClinicHead: async (clinicId: string, userId: string): Promise<{ success: boolean; message: string }> => {
    const supabase = getSupabaseClient();
    if (!supabase) return { success: false, message: 'Supabase not initialized' };
    try {
      const { data, error } = await supabase.rpc('remove_clinic_head', {
        p_clinic_id: clinicId,
        p_user_id: userId
      });
      if (error) throw error;
      return data;
    } catch (error: any) {
      console.error("RPC Remove Clinic Head Error:", error);
      return { success: false, message: error.message };
    }
  },

  /**
   * Get Clinic Details for Printing Invoice
   */
  getClinicDetailsForInvoice: async (clinicId: string): Promise<{ success: boolean; address?: string; phone?: string; location?: string; active_days?: string[] }> => {
    const supabase = getSupabaseClient();
    if (!supabase) return { success: false };
    try {
      const { data, error } = await supabase.rpc('get_clinic_details_for_invoice', { p_clinic_id: clinicId });
      if (error) throw error;
      return data;
    } catch (e: any) {
      console.error("RPC Get Clinic Details For Invoice Error:", e);
      return { success: false };
    }
  },

  /**
   * Get patient count for a clinic by period (day/month/year).
   */
  getClinicPatientCount: async (clinicId: string, period: string = 'day', date?: string): Promise<{ count: number; period: string }> => {
    const supabase = getSupabaseClient();
    if (!supabase) return { count: 0, period };
    try {
      const { data, error } = await supabase.rpc('get_clinic_patient_count', {
        p_clinic_id: clinicId,
        p_period: period,
        p_date: date || new Date().toLocaleDateString('en-CA', { timeZone: 'Africa/Cairo' })
      });
      if (error) throw error;
      return data || { count: 0, period };
    } catch (error: any) {
      console.error("RPC Get Clinic Patient Count Error:", error);
      return { count: 0, period };
    }
  },

  /**
   * Fetches comprehensive analytics for the Head Dashboard.
   * Updated to support Custom Date Range and Net Profit calculations.
   */
  getClinicAnalytics: async (clinicId: string, startDate: string, endDate: string): Promise<any> => {
    const supabase = getSupabaseClient();
    if (!supabase) return { success: false, message: 'Supabase not initialized' };
    try {
      const { data, error } = await supabase.rpc('get_clinic_analytics', {
        p_clinic_id: clinicId,
        p_start_date: startDate,
        p_end_date: endDate
      });

      if (error) throw error;
      return data;
    } catch (error: any) {
      console.error("RPC Get Clinic Analytics Error:", error);
      return { success: false, message: error.message };
    }
  },

  // ── Accounting & Financial Features ───────────────────────────────────

  /**
   * Fetches pending payments / debtors list for a clinic.
   */
  getClinicDebtors: async (clinicId: string): Promise<any[]> => {
    const supabase = getSupabaseClient();
    if (!supabase) return [];
    try {
      const { data, error } = await supabase.rpc('get_clinic_debtors', {
        p_clinic_id: clinicId
      });
      if (error) throw error;
      return data || [];
    } catch (error: any) {
      console.error("RPC Get Clinic Debtors Error:", error);
      return [];
    }
  },

  /**
   * Fetches the expense ledger for a clinic.
   */
  getClinicExpenses: async (clinicId: string): Promise<any[]> => {
    const supabase = getSupabaseClient();
    if (!supabase) return [];
    try {
      const { data, error } = await supabase
        .from('clinic_expenses')
        .select('*')
        .eq('clinic_id', clinicId)
        .order('expense_date', { ascending: false })
        .order('created_at', { ascending: false });

      if (error) throw error;
      return data || [];
    } catch (error: any) {
      console.error("Get Clinic Expenses Error:", error);
      return [];
    }
  },

  /**
   * Adds a new expense (one-off or recurring).
   */
  addClinicExpense: async (clinicId: string, amount: number, description: string, expenseDate: string, isRecurring: boolean): Promise<{ success: boolean; data?: any; message?: string }> => {
    const supabase = getSupabaseClient();
    if (!supabase) return { success: false, message: 'Supabase not initialized' };
    try {
      const { data, error } = await supabase
        .from('clinic_expenses')
        .insert({
          clinic_id: clinicId,
          amount,
          description,
          expense_date: expenseDate,
          is_recurring_monthly: isRecurring
        })
        .select()
        .single();

      if (error) throw error;
      return { success: true, data };
    } catch (error: any) {
      console.error("Add Clinic Expense Error:", error);
      return { success: false, message: error.message };
    }
  },

  /**
   * Deletes an expense record.
   */
  deleteClinicExpense: async (expenseId: string): Promise<{ success: boolean; message?: string }> => {
    const supabase = getSupabaseClient();
    if (!supabase) return { success: false, message: 'Supabase not initialized' };
    try {
      const { error } = await supabase
        .from('clinic_expenses')
        .delete()
        .eq('id', expenseId);

      if (error) throw error;
      return { success: true };
    } catch (error: any) {
      console.error("Delete Clinic Expense Error:", error);
      return { success: false, message: error.message };
    }
  },

  // ── Custom Drugs (per Doctor) ─────────────────────────────────────────

  /**
   * Get all custom drugs for the current doctor.
   */
  getCustomDrugs: async (): Promise<{ id: string; name: string }[]> => {
    const supabase = getSupabaseClient();
    if (!supabase) return [];
    try {
      const { data, error } = await supabase.rpc('get_doctor_custom_drugs');
      if (error) throw error;
      return data || [];
    } catch (error) {
      console.error("RPC Get Custom Drugs Error:", error);
      return [];
    }
  },

  /**
   * Add a custom drug for the current doctor.
   */
  addCustomDrug: async (name: string): Promise<{ success: boolean; id?: string; message: string }> => {
    const supabase = getSupabaseClient();
    if (!supabase) return { success: false, message: 'Supabase not initialized' };
    try {
      const { data, error } = await supabase.rpc('add_doctor_custom_drug', { p_name: name });
      if (error) throw error;
      return data;
    } catch (error: any) {
      console.error("RPC Add Custom Drug Error:", error);
      return { success: false, message: error.message };
    }
  },

  /**
   * Delete a custom drug by ID.
   */
  deleteCustomDrug: async (id: string): Promise<{ success: boolean; message: string }> => {
    const supabase = getSupabaseClient();
    if (!supabase) return { success: false, message: 'Supabase not initialized' };
    try {
      const { data, error } = await supabase.rpc('delete_doctor_custom_drug', { p_id: id });
      if (error) throw error;
      return data;
    } catch (error: any) {
      console.error("RPC Delete Custom Drug Error:", error);
      return { success: false, message: error.message };
    }
  },

  // ── Custom Instructions / Investigations (per Doctor) ─────────────────

  /**
   * Get all custom instructions for the current doctor.
   */
  getCustomInstructions: async (): Promise<{ id: string; content: string; category: string }[]> => {
    const supabase = getSupabaseClient();
    if (!supabase) return [];
    try {
      const { data, error } = await supabase.rpc('get_doctor_custom_instructions');
      if (error) throw error;
      return data || [];
    } catch (error) {
      console.error("RPC Get Custom Instructions Error:", error);
      return [];
    }
  },

  /**
   * Add a custom instruction for the current doctor.
   */
  addCustomInstruction: async (content: string, category: string = 'General'): Promise<{ success: boolean; id?: string; message: string }> => {
    const supabase = getSupabaseClient();
    if (!supabase) return { success: false, message: 'Supabase not initialized' };
    try {
      const { data, error } = await supabase.rpc('add_doctor_custom_instruction', {
        p_content: content,
        p_category: category
      });
      if (error) throw error;
      return data;
    } catch (error: any) {
      console.error("RPC Add Custom Instruction Error:", error);
      return { success: false, message: error.message };
    }
  },

  /**
   * Delete a custom instruction by ID.
   */
  deleteCustomInstruction: async (id: string): Promise<{ success: boolean; message: string }> => {
    const supabase = getSupabaseClient();
    if (!supabase) return { success: false, message: 'Supabase not initialized' };
    try {
      const { data, error } = await supabase.rpc('delete_doctor_custom_instruction', { p_id: id });
      if (error) throw error;
      return data;
    } catch (error: any) {
      console.error("RPC Delete Custom Instruction Error:", error);
      return { success: false, message: error.message };
    }
  },

  // ── Patient Profiles ──────────────────────────────────────────────────

  /**
   * Get patient profile for a given patient_id (scoped to current doctor).
   */
  getPatientProfile: async (patientId: number | string, doctorId?: string): Promise<any> => {
    // OFFLINE FALLBACK
    if (!navigator.onLine) {
      console.log(`[Profile] Offline: Loading profile for patient ${patientId} from cache`);
      return syncService.getCachedProfile(patientId) || { found: false };
    }

    const supabase = getSupabaseClient();
    if (!supabase) return { found: false };
    try {
      const { data, error } = await supabase.rpc('get_patient_profile', {
        p_patient_id: typeof patientId === 'string' ? parseInt(patientId, 10) : patientId,
        p_doctor_id: doctorId || null
      });
      if (error) throw error;
      return data || { found: false };
    } catch (error) {
      console.error("RPC Get Patient Profile Error:", error);
      return { found: false };
    }
  },

  /**
   * Create or update patient profile (upsert).
   */
  upsertPatientProfile: async (profileData: Record<string, any>): Promise<{ success: boolean; id?: string; message: string }> => {
    const supabase = getSupabaseClient();
    if (!supabase) return { success: false, message: 'Supabase not initialized' };
    try {
      const { data, error } = await supabase.rpc('upsert_patient_profile', {
        p_data: profileData
      });
      if (error) throw error;
      return data;
    } catch (error: any) {
      console.error("RPC Upsert Patient Profile Error:", error);
      return { success: false, message: error.message };
    }
  }
};


// --- Photo Service (Upload/Retrieve) ---
export const photoService = {

  // Upload photo (Receptionist)
  uploadPatientPhoto: async (patientId: string, file: File): Promise<boolean> => {
    const config = getSupabaseConfig();
    const targetUrl = config.photosUrl || getProxyUrl('photos');

    const formData = new FormData();
    formData.append('file', file);
    formData.append('patientId', patientId);
    formData.append('action', 'upload');

    const headers: any = {}; // Fetch handles multipart boundary

    // Always add Auth/ApiKey
    const token = await supabaseAuthService.getSessionToken();
    const { key } = config;
    headers['apikey'] = key;
    if (token) headers['Authorization'] = `Bearer ${token}`;

    console.log(`➡️ [Photo Upload] Sending file for Patient ${patientId}: ${file.name} (${file.size} bytes)`);

    try {
      const response = await fetch(targetUrl, {
        method: 'POST',
        headers,
        body: formData
      });

      if (!response.ok) {
        throw new Error(`Upload failed: ${response.statusText}`);
      }
      // console.log("⬅️ [Photo Upload] Success");
      return true;
    } catch (error) {
      console.error("❌ [Photo Upload] Error:", error);
      throw error;
    }
  },

  // Retrieve Photos (Doctor)
  getPatientPhotos: async (patientId: string): Promise<string[]> => {
    const config = getSupabaseConfig();
    const targetUrl = config.photosUrl || getProxyUrl('photos');

    const headers: any = { 'Content-Type': 'application/json' };

    // Always add Auth/ApiKey
    const authHeaders = await getAuthHeaders();
    Object.assign(headers, authHeaders);
    if (!config.photosUrl) {
      (headers as any)['X-Operation'] = 'retrieve';
    }

    console.log(`➡️ [Photo Retrieval] Requesting photos for Patient ${patientId}`);

    try {
      const response = await fetch(targetUrl, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          patientId,
          action: 'retrieve'
        })
      });

      if (!response.ok) {
        throw new Error(`Photo retrieval failed: ${response.statusText}`);
      }

      const contentType = response.headers.get('content-type') || '';
      const arrayBuffer = await response.arrayBuffer();

      console.log(`⬅️ [Photo Retrieval] Received ${arrayBuffer.byteLength} bytes. Content-Type: ${contentType}`);

      if (arrayBuffer.byteLength < 50) return [];

      // --- Scenario A: Multipart Response (With or Without Header) ---
      let boundary: string | null = null;
      if (contentType.includes('multipart')) {
        const boundaryMatch = contentType.match(/boundary=(?:"([^"]+)"|([^;]+))/i);
        boundary = boundaryMatch ? (boundaryMatch[1] || boundaryMatch[2]) : null;
      }
      if (!boundary) {
        const uint8 = new Uint8Array(arrayBuffer);
        boundary = sniffBoundary(uint8);
      }
      if (boundary) {
        // console.log("🔍 [Photo Debug] Multipart boundary detected:", boundary);
        const blobs = parseMultipart(arrayBuffer, boundary);
        if (blobs.length > 0) {
          // console.log(`✅ [Photo Debug] Extracted ${blobs.length} images from Multipart.`);
          return blobs.map(blob => URL.createObjectURL(blob));
        }
      }

      // --- Scenario B: JSON Response (Recursive Universal Search) ---
      let jsonData: any = null;
      let isJson = false;

      try {
        const textDecoder = new TextDecoder('utf-8');
        const snippet = textDecoder.decode(arrayBuffer.slice(0, 50000));
        const trimmed = snippet.trim();

        if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
          const fullText = textDecoder.decode(arrayBuffer);
          try {
            jsonData = JSON.parse(fullText);
            isJson = true;
          } catch (e) { }
        }
      } catch (e) { }

      if (isJson && jsonData) {
        // console.log("🔍 [Photo Debug] JSON Response Detected");
        const foundImages = findAllImagesInJson(jsonData);
        if (foundImages.length > 0) {
          // console.log(`✅ [Photo Debug] Recursively found ${foundImages.length} images in JSON.`);
          return foundImages;
        }
      }

      // --- Scenario C: Concatenated Binary Files (EOI-Aware) ---
      const uint8 = new Uint8Array(arrayBuffer);
      const starts: { pos: number, type: string }[] = [];
      const validStarts: { pos: number, type: string }[] = [];

      // 1. Scan for all potential Start of Image markers
      for (let i = 0; i < uint8.length - 12; i++) {
        if (uint8[i] === 0xFF && uint8[i + 1] === 0xD8) starts.push({ pos: i, type: 'jpeg' }); // JPEG SOI
        else if (uint8[i] === 0x89 && uint8[i + 1] === 0x50 && uint8[i + 2] === 0x4E && uint8[i + 3] === 0x47) starts.push({ pos: i, type: 'png' }); // PNG Signature
      }

      // console.log(`🔍 [Photo Debug] Binary Scan found ${starts.length} potential start markers.`);

      if (starts.length > 0) {
        // Always accept the first marker
        validStarts.push(starts[0]);

        for (let i = 1; i < starts.length; i++) {
          const currentStart = starts[i];
          const prevStart = validStarts[validStarts.length - 1];

          // For JPEGs, check if we saw an EOI (FF D9) after the previous start but before this current start
          // This filters out thumbnails embedded inside the EXIF of the previous image
          if (currentStart.type === 'jpeg' && prevStart.type === 'jpeg') {
            let foundEOI = false;
            // Scan backwards from current start to previous start
            // We only need to find ONE EOI in between to confirm separation
            for (let k = currentStart.pos - 2; k > prevStart.pos + 200; k--) {
              if (uint8[k] === 0xFF && uint8[k + 1] === 0xD9) {
                foundEOI = true;
                break;
              }
            }

            if (foundEOI) {
              validStarts.push(currentStart);
            } else {
              // console.log(`   - Skipping embedded JPEG marker at ${currentStart.pos} (No EOI found since ${prevStart.pos})`);
            }
          } else {
            // For mixed types or PNGs, just rely on distance for now (fallback)
            if (currentStart.pos - prevStart.pos > 3000) {
              validStarts.push(currentStart);
            }
          }
        }
      }

      if (validStarts.length > 1) {
        // console.log(`✅ [Photo Debug] Splitting into ${validStarts.length} images.`);
        const potentialBlobs: Blob[] = [];
        for (let i = 0; i < validStarts.length; i++) {
          const start = validStarts[i].pos;
          const end = (i === validStarts.length - 1) ? uint8.length : validStarts[i + 1].pos;
          const slice = uint8.slice(start, end);
          const type = validStarts[i].type === 'png' ? 'image/png' : 'image/jpeg';
          potentialBlobs.push(new Blob([slice], { type }));
        }
        return potentialBlobs.map(b => URL.createObjectURL(b));
      }

      // --- Scenario D: Single Binary Blob Fallback ---
      console.log("⚠️ [Photo Debug] Fallback to single binary image.");
      let fallbackType = 'image/jpeg';
      if (uint8[0] === 0x89 && uint8[1] === 0x50) fallbackType = 'image/png';
      else if (uint8[0] === 0x47 && uint8[1] === 0x49) fallbackType = 'image/gif';
      else if (uint8[0] === 0x52 && uint8[1] === 0x49) fallbackType = 'image/webp';

      const blob = new Blob([arrayBuffer], { type: fallbackType });
      const objectUrl = URL.createObjectURL(blob);
      return [objectUrl];

    } catch (error) {
      console.error("❌ [Photo Retrieval] Error:", error);
      return [];
    }
  },
};

// --- Transcription Service (Audio Processing & Data Save) ---
export const transcriptionService = {

  // Send Audio for Transcription
  processAudio: async (audioBlob: Blob, source: string = 'recorder'): Promise<WebhookResponse> => {
    const config = getSupabaseConfig();
    const defaultWebhook = 'https://medscripeai.rooyai.com/webhook/15fdd4ab-de32-4bfc-aed5-cda283520388';
    const targetUrl = (config.transcriptionUrl && config.transcriptionUrl.trim() !== '')
      ? config.transcriptionUrl
      : defaultWebhook;

    const formData = new FormData();
    // Explicitly set the filename to .webm to ensure the backend receives it as such.
    formData.append('file', audioBlob, 'recording.webm'); // standard naming
    formData.append('data', audioBlob, 'recording.webm'); // backup naming
    formData.append('source', source);

    const headers: any = {};

    // Always append auth tokens for extra security, even for direct webhook
    const token = await supabaseAuthService.getSessionToken();
    headers['apikey'] = config.key;
    if (token) headers['Authorization'] = `Bearer ${token}`;

    console.log(`➡️ [Transcription] Sending audio (${audioBlob.size} bytes) from ${source} to Webhook: ${targetUrl}`);

    try {
      const response = await fetch(targetUrl, {
        method: 'POST',
        headers,
        body: formData
      });

      if (!response.ok) {
        throw new Error(`Transcription failed: ${response.statusText}`);
      }

      let data = await response.json();
      // console.log("⬅️ [Transcription] Response:", data);

      // Handle array response (common with n8n/make)
      if (Array.isArray(data)) {
        data = data[0] || {};
      }

      // Fallback: Try to find any string property if standard keys are missing
      const findString = (obj: any): string => {
        if (typeof obj === 'string') return obj;
        if (!obj) return '';
        // Common keys where transcription might hide
        return obj.text || obj.transcription || obj.output || obj.result || obj.content || obj.message || '';
      };

      const fallbackText = findString(data);

      return {
        // If data has explicit history/meds/instructions, use them.
        // Otherwise, dump the general text into 'history' so it appears in the recorder output.
        history: data.history || fallbackText || '',
        medications: data.medications || '',
        instructions: data.instructions || ''
      };
    } catch (error) {
      console.error("❌ [Transcription] Error:", error);
      throw error;
    }
  },

  // Send Final Data to Webhook
  sendConfirmedData: async (data: any): Promise<boolean> => {
    const config = getSupabaseConfig();
    const targetUrl = config.saveUrl || getProxyUrl('save');

    const headers: any = { 'Content-Type': 'application/json' };
    // Always add Auth/ApiKey
    const authHeaders = await getAuthHeaders();
    Object.assign(headers, authHeaders);

    console.log("➡️ [Save] Sending confirmed data");

    try {
      const response = await fetch(targetUrl, {
        method: 'POST',
        headers,
        body: JSON.stringify(data)
      });

      if (!response.ok) {
        throw new Error(`Save failed: ${response.statusText}`);
      }
      // console.log("⬅️ [Save] Success");
      return true;
    } catch (error) {
      console.error("❌ [Save] Error:", error);
      throw error;
    }
  },

  // Test Connection to Proxy/N8N
  testConnection: async (): Promise<{ success: boolean; message: string }> => {
    const PROXY_URL = getProxyUrl('transcription');
    const headers = await getAuthHeaders();

    try {
      const response = await fetch(PROXY_URL, {
        method: 'POST',
        headers,
        body: JSON.stringify({ ping: true })
      });

      if (response.ok || response.status === 400 || response.status === 422) {
        return { success: true, message: "Connection Successful" };
      } else {
        const text = await response.text();
        return { success: false, message: `Error ${response.status}: ${text.slice(0, 100)}` };
      }
    } catch (e: any) {
      return { success: false, message: `Network Error: ${e.message}` };
    }
  }
};
