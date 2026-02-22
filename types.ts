
export interface Clinic {
  id: string;
  name: string;
  address?: string;
  phone?: string;
  doctorId: string;
  activeDays?: string[];
  location?: string;
  clinicType?: string;
  whatsapp_template?: string;
}

export interface User {
  id: string;
  email: string;
  name: string;
  role: 'doctor' | 'receptionist' | 'head';
  clinics?: Clinic[];
  activeClinicId?: string;
}

export interface PatientRecord {
  id: string;
  patientId: string;
  date: string;
  history: string;
  medications: string;
  instructions: string;
  appointmentId?: string;
  phoneNumber?: string;
  patientName?: string;
  doctorId: string;
  doctorEmail: string;
  clinicId?: string;
  status: 'draft' | 'confirmed' | 'offline-pending' | 'synced';
}

export interface WebhookResponse {
  history: string;
  medications: string;
  instructions: string;
}

export interface Appointment {
  id: string;
  patientId: number | string;
  name: string;
  phoneNumber: string;
  time: string;
  fullDateTime?: string;
  status: 'pending' | 'completed' | 'cancelled';
  moneyPaid?: string;
  clinicId?: string;
  clinicName?: string;
}

export interface ReceptionistActionPayload {
  action: 'edit' | 'cancel' | 'delete' | 'add';
  appointmentId?: string;
  patientId: string;
  patientName: string;
  doctorId: string;
  clinicId?: string;
  changes?: {
    status?: string;
    time?: string;
    name?: string;
    phoneNumber?: string;
    moneyPaid?: string;
  };
}

export interface PatientProfile {
  id?: string;
  patient_id: number;
  doctor_id?: string;
  clinic_id?: string;
  found?: boolean;

  // Demographics
  full_name?: string;
  date_of_birth?: string;
  gender?: 'male' | 'female' | 'other';
  national_id?: string;
  phone_primary?: string;
  phone_secondary?: string;
  address?: string;
  occupation?: string;
  marital_status?: 'single' | 'married' | 'divorced' | 'widowed';
  blood_type?: 'A+' | 'A-' | 'B+' | 'B-' | 'AB+' | 'AB-' | 'O+' | 'O-';

  // Anthropometrics
  height_cm?: number;
  weight_kg?: number;

  // Medical History
  chronic_diseases?: string[];
  surgical_history?: string;
  past_hospitalizations?: string;

  // Allergies
  drug_allergies?: string[];
  food_allergies?: string[];
  other_allergies?: string;

  // Family & Social
  family_history?: string;
  smoking_status?: 'never' | 'former' | 'current';
  alcohol_use?: 'none' | 'social' | 'regular';
  special_habits?: string;

  // Insurance
  insurance_provider?: string;
  insurance_id?: string;
  emergency_contact_name?: string;
  emergency_contact_phone?: string;

  // Obstetric
  lmp_date?: string;

  // Notes
  doctor_notes?: string;

  // Timestamps
  created_at?: string;
  updated_at?: string;
}

export interface PrescriptionInvoice {
  id?: string;
  encounter_id?: number;
  doctor_id?: string;
  clinic_id?: string;
  patient_id: number;
  patient_name: string;
  patient_phone: string;
  patient_age?: number;
  patient_gender?: string;
  doctor_name: string;
  clinic_name: string;
  medications: string;
  instructions: string;
  diagnosis?: string;
  invoice_date: string;
  status: 'preview' | 'confirmed' | 'sent';
  confirmed_by?: string;
  confirmed_at?: string;
  sent_via?: string[];
}

export enum RecorderState {
  IDLE = 'idle',
  RECORDING = 'recording',
  PAUSED = 'paused',
  PROCESSING = 'processing',
  REVIEW = 'review',
  COMPLETED = 'completed'
}
