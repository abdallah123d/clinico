# Mediscribe-AI Architecture Overview

This document serves as the high-level technical blueprint for the Mediscribe-AI application. It outlines the technology stack, database schema, security rules, and core application workflows.

## 1. Technology Stack

### Frontend (Client-Side)
- **Framework:** React with TypeScript (via Vite).
- **Styling:** Tailwind CSS.
- **Icons:** `lucide-react`.
- **Notifications:** `react-hot-toast`.
- **Data Fetching & State:** React hooks (custom `useEffect`/`useState` management), direct Supabase JS Client calls.
- **Printing:** Dedicated CSS media queries (`@media print`) combined with React Portals to isolate print views (e.g., custom prescription layouts).

### Backend (Server-Side)
- **Database:** PostgreSQL (hosted on Supabase).
- **Authentication:** Supabase Auth (Email/Password & Google OAuth).
- **Object Storage:** Supabase Storage (for avatars, potentially audio files).
- **Serverless Compute:**
  - **Supabase Edge Functions:** Used for secure backend operations (e.g., `admin-api`, webhooks, integrations).
  - **Database RPCs (Remote Procedure Calls):** Heavy analytical calculations and complex database logic are pushed to Postgres functions (e.g., `get_clinic_analytics`).

### Frontend State Management & Hooks
To prevent "spaghetti code" and maintain a clean separation of concerns, the core business logic is heavily extracted from UI components into custom React hooks located in `src/hooks/`:
- `useAppSync`: Manages offline state, network connectivity listeners, and background sync queuing.
- `useAppointments`: Handles fetching the daily appointment list, tracking the active patient selection, and queue navigation (Next/Prev).
- `useEncounterForm`: Encapsulates the extensive state required for a patient visit, handling vitals saving, validation, and pushing confirmed records to the database and Webhooks.

### API Layer Architecture
The API layer acts as the bridge between React frontend components and the Supabase backend. Specifically, it was refactored to replace massive god-objects with domain-specific services:

1. `patientService.ts`: Deals with patient records, history, profiles, and encounters.
2. `appointmentService.ts`: Responsible for receptionist/doctor interactions with the daily schedule.
3. `clinicService.ts`: Handles clinic metadata, accounting, analytics, and staff assignments.
4. `doctorService.ts`: Manages individual doctor workflows (earnings, presets, profiles).
5. `mediaService.ts`: Uploads explicit photos and manages audio transcription endpoints.

To maintain backward compatibility, these separate modules are merged via the `api.ts` facade. This structure avoids prop-drilling or breaking imports across the broader codebase.

### Modular UI Decomposition
In large layout files, logic and styling are heavily decoupled using extraction:
- `ReceptionistDashboard.tsx` delegates schedule mapping to `AppointmentTable.tsx` and form entries to `AppointmentModal.tsx`.
- This ensures Data Fetching, State mutations, and Side-effects are controlled at the highest container component without bloating rendering logic.

---

## 2. Core Entities & Database Schema

The database is heavily relational and utilizes UUIDs for primary keys.

### Users & Access Control
- `public.users` (managed via Supabase Auth triggers): Core user identity.
- `public.doctor_display_names`: Stores custom names and `medical_qualification` for doctors to use on printed prescriptions.
- `public.tiers` & `public.doctor_subscriptions`: Manages feature flags, access levels, and billing tiers (e.g., Pro, Enterprise).

### Clinic & Organization Management
- `public.clinics`: Represents physical or virtual clinic locations. Owned by a Doctor (`doctor_id`).
- `public.clinic_staff`: Junction table assigning Users (Receptionists) to Clinics.
- `public.head_clinics`: Junction table assigning Users (Heads) to Clinics with elevated accounting/management privileges.

### Patient Data
- `public.patients`: Core patient demographic data.
- `public.patient_profiles`: Expanded medical history (allergies, chronic illnesses, blood type). Matches 1:1 with patients.

### Clinical Workflow
- `public.appointments`: Tracks patient visits, dates, status (pending, completed, missed), and `money_paid`.
- `public.patient_encounters`: The doctor's clinical notes, vitals, and diagnosis for a specific appointment.
- `public.prescription_invoices`: Generated output containing parsed medications and instructions to be printed or sent via WhatsApp.

### Accounting & Analytics
- `public.clinic_expenses`: Tracks standard and recurring monthly expenses for a clinic.
- `public.get_clinic_analytics` (RPC): Calculates net profit, total revenue, and aggregates appointment status over custom date ranges.

### System & Infrastructure
- `public.patient_reservations_staging`: Temporary holding table for incomplete bookings (e.g., pending WhatsApp confirmation).
- `public.webhook_configurations`: Stores external webhook URLs per clinic for pushing data to third-party services.
- `public.audit_log`, `public.email_logs`, `public.rate_limits`: System logging.

---

## 3. Security & Row Level Security (RLS)

Mediscribe-AI strictly adheres to the principle of least privilege using PostgreSQL RLS policies.

### The "Loop-Free" Authorization Model
To prevent infinite recursion (`42P17`) and performance degradation (`42501`), security policies are heavily optimized:

1. **Staff & Heads:** Policies on `clinic_staff` and `head_clinics` *only* query their own user ID (`user_id = auth.uid()`).
2. **Clinic Access:** Policies on `clinics` use `IN (SELECT clinic_id FROM clinic_staff WHERE user_id = auth.uid())` to grant staff read-only access.
3. **Doctor Ownership:** A `SECURITY DEFINER` function `is_clinic_owner(clinic_id)` is used for INSERT/UPDATE/DELETE policies to allow doctors to manage staff without creating circular table references.
4. **Patient Data Island:** Receptionists and Heads can only view patients and appointments that are linked to clinics they are assigned to. Doctors have global access to data generated within their owned clinics.

---

## 4. Key Workflows

### 1. Prescription Generation & Communication
- Doctor completes an Encounter -> System generates a `prescription_invoice` -> Frontend loads `PrescriptionPreview.tsx`.
- The preview dynamically fetches `clinic_details` and `doctor_display_names`.
- Users can Print (using the specialized A4 CSS layout) or click the WhatsApp button, which injects variables (e.g., `{DoctorName}`, `{ClinicName}`) into a configurable template and launches the WA web protocol.

### 2. Accounting & Head Dashboard
- The Head Dashboard pulls complex analytics specifically filtered by custom start/end dates.
- Revenue is calculated from `appointments.money_paid`.
- Expenses are calculated from `clinic_expenses`. "Constant" expenses are mathematically pro-rated based on the selected date window.
- The UI surfaces "Pending Payments" (completed appointments with $0 paid) for immediate ledger tracking.

### 3. Automated Data Retention
- A Supabase `pg_cron` infrastructure runs purely via SQL in the background.
- Empties staging queues hourly (> 24 hours).
- Truncates logs (Audit > 6 months, Email > 30 days) to prevent database bloat and performance index degradation, completely decoupled from the React application server.

---

## 5. Ongoing Refactoring & Deep Clean Audit

As part of continuous improvement, an audit identified the following areas for structural de-bloating and architectural alignment:

### 1. Monolithic Component Decomposition
Two specific components grew into "God Objects" and require dedicated extractions into `components/shared`:
- **`PatientProfilePanel.tsx`**: Contains complex editing state combined with the full UI for viewing visit history arrays. (Action: Extract `VisitHistoryTimeline` and `PatientEditForm`).
- **`HeadDashboard.tsx`**: Contains the dashboard UI, charts, and large inline modals. (Action: Extract `ExpenseModal.tsx` and `DebtorsModal.tsx`).

### 2. API Layer Alignment (Removing Direct Supabase Calls)
To enforce the service layer facade (`services/api.ts`), the following components need their direct `supabase` calls routed through dedicated services:
- **`AppointmentSidebar.tsx`**: Direct query to `doctor_display_names`. (Action: Route via `doctorService.ts`).
- **`PrescriptionPreview.tsx`**: Direct RPC to `confirm_prescription_invoice`. (Action: Route via `prescriptionService.ts`).

### 3. Logic Reusability (DRY)
- **`ReceptionistDashboard.tsx` & `AppointmentTable.tsx`**: Both duplicate the inline logic handling the `create_prescription_invoice` RPC. (Action: Extract a unified wrapper method into `prescriptionService.ts`).
