
import { PatientRecord, WebhookResponse, Appointment, ReceptionistActionPayload } from '../types';
import { supabaseAuthService, getSupabaseConfig } from './supabaseAuth';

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
  console.log(`[Multipart Debug] Parsing buffer of ${buffer.byteLength} bytes with boundary: ${boundary}`);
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
          if (uint8[k] === 45 && uint8[k-1] === 45) { // --
             endOfLastPart = k - 1;
             foundEnd = true;
             break;
          }
       }
       
       // If no -- found, maybe it just ends?
       if (!foundEnd) {
           // Strip trailing newlines
           while (endOfLastPart > startIndex && (uint8[endOfLastPart-1] === 10 || uint8[endOfLastPart-1] === 13)) {
               endOfLastPart--;
           }
       }

       if (endOfLastPart > startIndex) {
            const part = uint8.slice(startIndex, endOfLastPart);
            const blob = processMultipartPart(part);
            if(blob) blobs.push(blob);
       }
  }

  console.log(`[Multipart Debug] Extracted ${blobs.length} parts.`);
  return blobs;
};

const processMultipartPart = (part: Uint8Array): Blob | null => {
    // Look for double CRLF (\r\n\r\n) OR (\n\n) separating headers from body
    let bodyStart = 0;
    
    for(let i=0; i < Math.min(part.length - 4, 1024); i++) {
        // Check \r\n\r\n
        if(part[i] === 13 && part[i+1] === 10 && part[i+2] === 13 && part[i+3] === 10) {
            bodyStart = i + 4;
            break;
        }
        // Check \n\n
        if(part[i] === 10 && part[i+1] === 10) {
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
             for(let i=0; i < Math.min(part.length, 200); i++) {
                 if(part[i] === 10) {
                     if (i + 1 < part.length && part[i+1] === 0xFF) { bodyStart = i + 1; break; }
                 }
             }
         }
    }

    // Strip trailing CRLF often left by the boundary split
    let bodyEnd = part.length;
    while (bodyEnd > bodyStart && (part[bodyEnd-1] === 10 || part[bodyEnd-1] === 13)) {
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
const findAllImagesInJson = (obj: any): string[] => {
    let images: string[] = [];
    
    if (!obj) return images;

    if (Array.isArray(obj)) {
        obj.forEach(item => {
            images = [...images, ...findAllImagesInJson(item)];
        });
        return images;
    }

    if (typeof obj === 'string') {
        // Check if string looks like an image URL or Base64
        const s = obj.trim();
        if (s.match(/^https?:\/\/.*\.(jpg|jpeg|png|webp|gif)/i) || 
            s.startsWith('data:image') || 
            (s.length > 1000 && !s.includes(' '))) {
            
            if (s.startsWith('http') || s.startsWith('data:')) return [s];
            if (s.length > 50 && !s.includes(' ')) return [`data:image/jpeg;base64,${s}`];
        }
        return [];
    }

    if (typeof obj === 'object') {
        // If object has specific image keys, prioritize them, otherwise scan values
        if (obj.url && typeof obj.url === 'string') images.push(obj.url);
        else if (obj.data && typeof obj.data === 'string') {
            const s = obj.data;
            if (s.startsWith('http') || s.startsWith('data:')) images.push(s);
            else images.push(`data:image/jpeg;base64,${s}`);
        }
        else {
            Object.values(obj).forEach(val => {
                images = [...images, ...findAllImagesInJson(val)];
            });
        }
    }

    return images;
}


// --- Database Service (Via Edge Function Proxy) ---
export const dbService = {
  saveRecord: async (record: any): Promise<any> => {
    console.log("📝 [Local Log] Saving Record:", record);
    await new Promise(resolve => setTimeout(resolve, 300));
    return record;
  },

  /**
   * Fetches daily appointments via Proxy (Target: appointments).
   */
  getDailyAppointments: async (doctorId: string, doctorEmail: string, userRole: string): Promise<Appointment[]> => {
    const PROXY_URL = getProxyUrl('appointments');
    const today = new Date().toISOString().split('T')[0];
    const headers = await getAuthHeaders();
    
    (headers as any)['X-User-Role'] = userRole;

    const payload = { 
      doctorId,
      doctorEmail,
      date: today
    };

    console.log("➡️ [Appointments] Requesting:", payload);

    try {
      const response = await fetch(PROXY_URL, {
        method: 'POST',
        headers,
        body: JSON.stringify(payload)
      });

      if (!response.ok) {
        console.warn(`[Appointments] Fetch failed: ${response.status} ${response.statusText}`);
        return []; 
      }

      const data = await response.json();
      console.log("⬅️ [Appointments] Raw Response:", data);
      
      let items: any[] = [];
      if (Array.isArray(data)) {
        if (data.length > 0 && data[0] && typeof data[0] === 'object' && Array.isArray(data[0][""])) {
             items = data[0][""];
        } else {
             items = data;
        }
      } else if (data && typeof data === 'object') {
        if (Array.isArray(data[""])) {
          items = data[""];
        } else if (Array.isArray(data.output)) {
          items = data.output;
        } else if (Array.isArray(data.data)) {
          items = data.data;
        }
      }
      
      if (!Array.isArray(items)) {
          console.warn("⚠️ [Appointments] Parsed items is not an array:", items);
          return [];
      }

      const validItems = items.filter(item => item && typeof item === 'object');

      const mapped = validItems.map((item: any) => {
        const rawTime = item.time || item.visit_date || "00:00";
        let displayTime = rawTime;
        
        if (typeof rawTime === 'string' && rawTime.includes(' ') && rawTime.length > 12) {
            const parts = rawTime.split(' ');
            if (parts.length >= 2) {
                displayTime = parts.slice(1).join(' ');
            }
        }

        const moneyPaidVal = item.checkout || item.moneyPaid || item.money_paid || item.amount || item.fees;

        return {
          id: item.id ? String(item.id) : `apt-${Math.random()}`,
          patientId: item.patientId || item.patient_id || "0",
          name: item.name || item.patientName || item.pateint_name || "Unknown",
          phoneNumber: item.phoneNumber || item.phone || item.patient_phone || "",
          time: displayTime,
          fullDateTime: rawTime,
          status: (item.status === 'completed' || item.status === 'cancelled') ? item.status : 'pending',
          moneyPaid: moneyPaidVal !== undefined && moneyPaidVal !== null ? String(moneyPaidVal) : ""
        };
      });

      console.log("✅ [Appointments] Mapped Items:", mapped);
      return mapped;

    } catch (error) {
      console.error("❌ [Appointments] Error:", error);
      return [];
    }
  },

  /**
   * Sends a Receptionist Action via Proxy (Target: reception).
   */
  sendReceptionistAction: async (payload: ReceptionistActionPayload): Promise<boolean> => {
    const PROXY_URL = getProxyUrl('reception');
    const headers = await getAuthHeaders();
    console.log(`➡️ [Receptionist] Sending Action [${payload.action}]:`, payload);

    try {
      const response = await fetch(PROXY_URL, {
        method: 'POST',
        headers,
        body: JSON.stringify(payload)
      });

      if (!response.ok) {
        throw new Error(`Proxy/Webhook Error: ${response.status}`);
      }
      console.log("⬅️ [Receptionist] Action Success");
      return true;
    } catch (error) {
      console.error("❌ [Receptionist] Action Failed:", error);
      throw error;
    }
  },

  /**
   * Fetches patient history via Proxy (Target: history).
   */
  getRecordsByPatientId: async (patientId: string | number, doctorId?: string, date?: string): Promise<PatientRecord[]> => {
    const PROXY_URL = getProxyUrl('history');
    const headers = await getAuthHeaders();
    
    let idInt: number | undefined = undefined;

    if (patientId !== '' && patientId !== undefined && patientId !== null) {
       const parsed = typeof patientId === 'string' ? parseInt(patientId, 10) : patientId;
       if (!isNaN(parsed)) {
          idInt = parsed;
       } else if (typeof patientId === 'string' && patientId.trim() !== '') {
          throw new Error("Patient ID must be a valid integer.");
       }
    }
    
    if (idInt === undefined && !date) {
       return [];
    }

    const payload: any = { 
      doctorId: doctorId 
    };

    if (idInt !== undefined) {
      payload.patientId = idInt;
    }
    if (date) {
      payload.date = date;
    }

    console.log("➡️ [History] Requesting Records:", payload);

    try {
      const response = await fetch(PROXY_URL, {
        method: 'POST',
        headers,
        body: JSON.stringify(payload)
      });

      if (!response.ok) {
        throw new Error(`History Retrieval failed: ${response.status} ${response.statusText}`);
      }

      const data = await response.json();
      console.log("⬅️ [History] Raw Response:", data);
      
      const normalize = (item: any): PatientRecord => {
        const root = item.output || item;
        return {
          id: root.id || `ext-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
          patientId: root.patientId?.toString() || root.patient_id?.toString() || (idInt ? idInt.toString() : 'Unknown'),
          date: root.date || new Date().toISOString(),
          history: root.history || root.History || '',
          medications: root.medications || root.Medications || '',
          instructions: root.instructions || root.Instructions || '',
          phoneNumber: root.phoneNumber || root.PhoneNumber || root.phone || root.Phone || root.phone_number || '',
          doctorId: root.doctorId || root.doctor_id || '',
          doctorEmail: root.doctorEmail || root.doctor_email || '',
          status: 'confirmed'
        };
      };

      let records: PatientRecord[] = [];

      if (Array.isArray(data)) {
        records = data.map(normalize);
      } else if (data && typeof data === 'object') {
        if (Array.isArray(data.records)) {
          records = data.records.map(normalize);
        } else if (Array.isArray(data.data)) {
          records = data.data.map(normalize);
        } else if (data.patientId !== undefined || data.patient_id !== undefined || data.history !== undefined || data.History !== undefined) {
            records = [normalize(data)];
        }
      }

      console.log("✅ [History] Processed Records:", records);
      return records;
    } catch (error) {
      console.error("❌ [History] Error:", error);
      throw error;
    }
  }
};

// --- Photo Service (Upload/Retrieve) ---
export const photoService = {
  
  // Upload photo (Receptionist)
  uploadPatientPhoto: async (patientId: string, file: File): Promise<boolean> => {
    const PROXY_URL = getProxyUrl('photos');
    const token = await supabaseAuthService.getSessionToken();
    const { key } = getSupabaseConfig();
    
    const formData = new FormData();
    formData.append('file', file);
    formData.append('patientId', patientId);
    formData.append('action', 'upload'); 

    const headers: any = {
        'apikey': key
    };
    if (token) headers['Authorization'] = `Bearer ${token}`;
    
    console.log(`➡️ [Photo Upload] Sending file for Patient ${patientId}: ${file.name} (${file.size} bytes)`);

    try {
      const response = await fetch(PROXY_URL, {
        method: 'POST',
        headers,
        body: formData
      });

      if (!response.ok) {
        throw new Error(`Upload failed: ${response.statusText}`);
      }
      console.log("⬅️ [Photo Upload] Success");
      return true;
    } catch (error) {
      console.error("❌ [Photo Upload] Error:", error);
      throw error;
    }
  },

  // Retrieve Photos (Doctor) - Robustly Handle Binary vs JSON vs Multipart
  getPatientPhotos: async (patientId: string): Promise<string[]> => {
    const PROXY_URL = getProxyUrl('photos');
    const headers = await getAuthHeaders();
    
    (headers as any)['X-Operation'] = 'retrieve';

    console.log(`➡️ [Photo Retrieval] Requesting photos for Patient ${patientId}`);

    try {
      const response = await fetch(PROXY_URL, {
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
         console.log("🔍 [Photo Debug] Multipart boundary detected:", boundary);
         const blobs = parseMultipart(arrayBuffer, boundary);
         if (blobs.length > 0) {
            console.log(`✅ [Photo Debug] Extracted ${blobs.length} images from Multipart.`);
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
             } catch(e) { }
        }
      } catch (e) { }

      if (isJson && jsonData) {
             console.log("🔍 [Photo Debug] JSON Response Detected");
             const foundImages = findAllImagesInJson(jsonData);
             if (foundImages.length > 0) {
                 console.log(`✅ [Photo Debug] Recursively found ${foundImages.length} images in JSON.`);
                 return foundImages;
             }
      }

      // --- Scenario C: Concatenated Binary Files (EOI-Aware) ---
      const uint8 = new Uint8Array(arrayBuffer);
      const starts: { pos: number, type: string }[] = [];
      const validStarts: { pos: number, type: string }[] = [];
      
      // 1. Scan for all potential Start of Image markers
      for(let i=0; i < uint8.length - 12; i++) { 
        if (uint8[i] === 0xFF && uint8[i+1] === 0xD8) starts.push({ pos: i, type: 'jpeg' }); // JPEG SOI
        else if (uint8[i] === 0x89 && uint8[i+1] === 0x50 && uint8[i+2] === 0x4E && uint8[i+3] === 0x47) starts.push({ pos: i, type: 'png' }); // PNG Signature
      }

      console.log(`🔍 [Photo Debug] Binary Scan found ${starts.length} potential start markers.`);

      if (starts.length > 0) {
         // Always accept the first marker
         validStarts.push(starts[0]);

         for (let i = 1; i < starts.length; i++) {
            const currentStart = starts[i];
            const prevStart = validStarts[validStarts.length-1];
            
            // For JPEGs, check if we saw an EOI (FF D9) after the previous start but before this current start
            // This filters out thumbnails embedded inside the EXIF of the previous image
            if (currentStart.type === 'jpeg' && prevStart.type === 'jpeg') {
                let foundEOI = false;
                // Scan backwards from current start to previous start
                // We only need to find ONE EOI in between to confirm separation
                for (let k = currentStart.pos - 2; k > prevStart.pos + 200; k--) {
                    if (uint8[k] === 0xFF && uint8[k+1] === 0xD9) {
                        foundEOI = true;
                        break;
                    }
                }
                
                if (foundEOI) {
                    validStarts.push(currentStart);
                } else {
                     console.log(`   - Skipping embedded JPEG marker at ${currentStart.pos} (No EOI found since ${prevStart.pos})`);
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
         console.log(`✅ [Photo Debug] Splitting into ${validStarts.length} images.`);
         const potentialBlobs: Blob[] = [];
         for(let i=0; i<validStarts.length; i++) {
             const start = validStarts[i].pos;
             const end = (i === validStarts.length - 1) ? uint8.length : validStarts[i+1].pos;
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
  }
};

// --- Transcription Service (Audio Processing & Data Save) ---
export const transcriptionService = {
  
  // Send Audio for Transcription
  processAudio: async (audioBlob: Blob, source: string = 'recorder'): Promise<WebhookResponse> => {
    const PROXY_URL = getProxyUrl('transcription');
    const token = await supabaseAuthService.getSessionToken();
    const { key } = getSupabaseConfig();
    
    const formData = new FormData();
    // Explicitly set the filename to .webm to ensure the backend receives it as such.
    formData.append('file', audioBlob, 'recording.webm');
    formData.append('source', source);

    const headers: any = {
        'apikey': key
    };
    if (token) headers['Authorization'] = `Bearer ${token}`;

    console.log(`➡️ [Transcription] Sending audio (${audioBlob.size} bytes) from ${source}`);

    try {
      const response = await fetch(PROXY_URL, {
        method: 'POST',
        headers,
        body: formData
      });

      if (!response.ok) {
        throw new Error(`Transcription failed: ${response.statusText}`);
      }

      let data = await response.json();
      console.log("⬅️ [Transcription] Response:", data);
      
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
    const PROXY_URL = getProxyUrl('save');
    const headers = await getAuthHeaders();
    
    console.log("➡️ [Save] Sending confirmed data:", data);

    try {
      const response = await fetch(PROXY_URL, {
        method: 'POST',
        headers,
        body: JSON.stringify(data)
      });

      if (!response.ok) {
        throw new Error(`Save failed: ${response.statusText}`);
      }
      console.log("⬅️ [Save] Success");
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
