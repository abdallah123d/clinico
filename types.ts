
export interface User {
  id: string;
  email: string;
  name: string;
  role: 'doctor' | 'receptionist';
}

export interface PatientRecord {
  id: string;
  patientId: string;
  date: string;
  history: string;
  medications: string;
  instructions: string;
  phoneNumber?: string;
  doctorId: string;
  doctorEmail: string;
  status: 'draft' | 'confirmed';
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
}

export interface ReceptionistActionPayload {
  action: 'edit' | 'cancel' | 'delete' | 'add';
  appointmentId?: string;
  patientId: string;
  patientName: string;
  doctorId: string;
  changes?: {
    status?: string;
    time?: string;
    name?: string;
    phoneNumber?: string;
    moneyPaid?: string;
  };
}

export enum RecorderState {
  IDLE = 'idle',
  RECORDING = 'recording',
  PAUSED = 'paused',
  PROCESSING = 'processing',
  REVIEW = 'review',
  COMPLETED = 'completed'
}
