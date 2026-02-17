-- ============================================================================
-- MEDISCRIBE FULL DATABASE RECONSTRUCTION
-- ============================================================================
-- ⚠️  WARNING: This script DROPS ALL existing tables and data!
--     Back up your data first if needed.
-- ============================================================================
-- Run this ONCE in Supabase SQL Editor.
-- It will: DROP everything → CREATE tables → Enable RLS → CREATE policies → CREATE RPCs
-- ============================================================================

-- ============================
-- STEP 0: CLEAN SLATE — Drop everything
-- ============================

-- Drop all functions (all possible overloads)
DROP FUNCTION IF EXISTS get_appointments_for_role(text, uuid, uuid);
DROP FUNCTION IF EXISTS get_appointments_for_role(uuid, text, text, uuid);
DROP FUNCTION IF EXISTS get_appointments_for_role(uuid, text, text);
DROP FUNCTION IF EXISTS get_appointments_for_role(text, uuid);
DROP FUNCTION IF EXISTS get_appointments_for_role();

DROP FUNCTION IF EXISTS get_patient_records(uuid, bigint, date, text, uuid);
DROP FUNCTION IF EXISTS get_patient_records(uuid, bigint, date, text);
DROP FUNCTION IF EXISTS get_patient_records();

DROP FUNCTION IF EXISTS save_patient_encounter(bigint, uuid, text, text, text, text, timestamp, text, uuid);
DROP FUNCTION IF EXISTS save_patient_encounter(bigint, uuid, text, text, text, text, timestamp, text);
DROP FUNCTION IF EXISTS save_patient_encounter();

DROP FUNCTION IF EXISTS get_doctor_earnings(text, date, uuid);
DROP FUNCTION IF EXISTS get_doctor_earnings(text, date);
DROP FUNCTION IF EXISTS get_doctor_earnings();

DROP FUNCTION IF EXISTS get_doctor_top_items(text, uuid);
DROP FUNCTION IF EXISTS get_doctor_top_items(text);
DROP FUNCTION IF EXISTS get_doctor_top_items();

DROP FUNCTION IF EXISTS handle_receptionist_action(jsonb);
DROP FUNCTION IF EXISTS handle_receptionist_action();

DROP FUNCTION IF EXISTS set_doctor_display_name(text);
DROP FUNCTION IF EXISTS set_doctor_display_name();

DROP FUNCTION IF EXISTS get_doctor_display_name();

DROP FUNCTION IF EXISTS get_user_role();

DROP FUNCTION IF EXISTS create_clinic(text, text, text, text, text[]);
DROP FUNCTION IF EXISTS create_clinic(text, text, text);
DROP FUNCTION IF EXISTS create_clinic();

DROP FUNCTION IF EXISTS get_doctor_clinics();

DROP FUNCTION IF EXISTS assign_receptionist(uuid, text);
DROP FUNCTION IF EXISTS assign_receptionist();

-- Drop tables (order matters for foreign keys)
DROP TABLE IF EXISTS head_clinics CASCADE;
DROP TABLE IF EXISTS clinic_staff CASCADE;
DROP TABLE IF EXISTS patient_encounters CASCADE;
DROP TABLE IF EXISTS appointments CASCADE;
DROP TABLE IF EXISTS clinics CASCADE;
DROP TABLE IF EXISTS user_roles CASCADE;
DROP TABLE IF EXISTS doctor_display_names CASCADE;
DROP TABLE IF EXISTS doctor_common_items CASCADE;


-- ============================================================================
-- STEP 1: CREATE TABLES
-- ============================================================================

-- ─── 1A. USER ROLES ─────────────────────────────────────────────────────────
-- Maps each auth user to a role (doctor or receptionist).
-- One row per user. Looked up on every login via get_user_role().
-- ─────────────────────────────────────────────────────────────────────────────
CREATE TABLE user_roles (
  id            uuid        DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id       uuid        REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  role          text        NOT NULL CHECK (role IN ('doctor', 'receptionist', 'head')),
  created_at    timestamptz DEFAULT now(),
  UNIQUE(user_id)
);

ALTER TABLE user_roles ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own role"
  ON user_roles FOR SELECT
  USING (auth.uid() = user_id);


-- ─── 1B. CLINICS ────────────────────────────────────────────────────────────
-- Each doctor can own multiple clinics.
-- Clinics have a name, address, phone, location (city/area), and active_days.
-- ─────────────────────────────────────────────────────────────────────────────
CREATE TABLE clinics (
  id            uuid        DEFAULT gen_random_uuid() PRIMARY KEY,
  doctor_id     uuid        REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  name          text        NOT NULL,
  address       text,
  phone         text,
  location      text,
  active_days   text[]      DEFAULT '{}',
  created_at    timestamptz DEFAULT now()
);

ALTER TABLE clinics ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Doctors can view own clinics"
  ON clinics FOR SELECT
  USING (auth.uid() = doctor_id);

CREATE POLICY "Doctors can insert own clinics"
  ON clinics FOR INSERT
  WITH CHECK (auth.uid() = doctor_id);

CREATE POLICY "Doctors can update own clinics"
  ON clinics FOR UPDATE
  USING (auth.uid() = doctor_id);


-- ─── 1C. CLINIC STAFF ──────────────────────────────────────────────────────
-- Links receptionists to clinics they work at.
-- A receptionist can be assigned to one or more clinics.
-- ─────────────────────────────────────────────────────────────────────────────
CREATE TABLE clinic_staff (
  id            uuid        DEFAULT gen_random_uuid() PRIMARY KEY,
  clinic_id     uuid        REFERENCES clinics(id) ON DELETE CASCADE NOT NULL,
  user_id       uuid        REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  role          text        NOT NULL DEFAULT 'receptionist' CHECK (role IN ('receptionist')),
  created_at    timestamptz DEFAULT now(),
  UNIQUE(clinic_id, user_id)
);

ALTER TABLE clinic_staff ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Staff can view own assignments"
  ON clinic_staff FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Doctors can view clinic staff"
  ON clinic_staff FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM clinics c
      WHERE c.id = clinic_staff.clinic_id
      AND c.doctor_id = auth.uid()
    )
  );

CREATE POLICY "Doctors can insert clinic staff"
  ON clinic_staff FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM clinics c
      WHERE c.id = clinic_staff.clinic_id
      AND c.doctor_id = auth.uid()
    )
  );

CREATE POLICY "Doctors can delete clinic staff"
  ON clinic_staff FOR DELETE
  USING (
    EXISTS (
      SELECT 1 FROM clinics c
      WHERE c.id = clinic_staff.clinic_id
      AND c.doctor_id = auth.uid()
    )
  );


-- ─── 1C2. HEAD CLINICS ─────────────────────────────────────────────────────
-- Links Head (supervisor) users to clinics they can oversee.
-- A head can be assigned to one or more clinics by the clinic's doctor.
-- ─────────────────────────────────────────────────────────────────────────────
CREATE TABLE head_clinics (
  id            uuid        DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id       uuid        REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  clinic_id     uuid        REFERENCES clinics(id) ON DELETE CASCADE NOT NULL,
  created_at    timestamptz DEFAULT now(),
  UNIQUE(user_id, clinic_id)
);

ALTER TABLE head_clinics ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Heads can view own assignments"
  ON head_clinics FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Doctors can view heads of own clinics"
  ON head_clinics FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM clinics c
      WHERE c.id = head_clinics.clinic_id
      AND c.doctor_id = auth.uid()
    )
  );

CREATE POLICY "Doctors can insert heads for own clinics"
  ON head_clinics FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM clinics c
      WHERE c.id = head_clinics.clinic_id
      AND c.doctor_id = auth.uid()
    )
  );

CREATE POLICY "Doctors can delete heads from own clinics"
  ON head_clinics FOR DELETE
  USING (
    EXISTS (
      SELECT 1 FROM clinics c
      WHERE c.id = head_clinics.clinic_id
      AND c.doctor_id = auth.uid()
    )
  );


-- ─── 1D. APPOINTMENTS ──────────────────────────────────────────────────────
-- Daily patient appointment queue. Created by receptionists.
-- Links to a clinic and doctor. Tracks payment via checkout field.
-- ─────────────────────────────────────────────────────────────────────────────
CREATE TABLE appointments (
  id            bigint      GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  patient_id    bigint      NOT NULL,
  pateint_name  text,                             -- NOTE: legacy typo preserved
  phone_number  text,
  doctor_id     uuid        REFERENCES auth.users(id),
  visit_date    timestamptz DEFAULT now(),
  status        text        DEFAULT 'pending',     -- pending | confirmed | cancelled
  money_paid    text,
  checkout      text,                              -- e.g. "150 EGP"
  clinic_id     uuid        REFERENCES clinics(id),
  created_at    timestamptz DEFAULT now()
);

ALTER TABLE appointments ENABLE ROW LEVEL SECURITY;

-- Doctors see their own appointments
CREATE POLICY "Doctors can view own appointments"
  ON appointments FOR SELECT
  USING (auth.uid() = doctor_id);

-- Receptionists see appointments for clinics they work at
CREATE POLICY "Receptionist can view clinic appointments"
  ON appointments FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM clinic_staff cs
      WHERE cs.user_id = auth.uid()
      AND cs.clinic_id = appointments.clinic_id
    )
  );

-- Receptionists can insert appointments
CREATE POLICY "Receptionist can insert appointments"
  ON appointments FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM clinic_staff cs
      WHERE cs.user_id = auth.uid()
      AND cs.clinic_id = appointments.clinic_id
    )
  );

-- Doctors and assigned receptionists can update appointments
CREATE POLICY "Doctors can update own appointments"
  ON appointments FOR UPDATE
  USING (auth.uid() = doctor_id);

CREATE POLICY "Receptionist can update clinic appointments"
  ON appointments FOR UPDATE
  USING (
    EXISTS (
      SELECT 1 FROM clinic_staff cs
      WHERE cs.user_id = auth.uid()
      AND cs.clinic_id = appointments.clinic_id
    )
  );


-- ─── 1E. PATIENT ENCOUNTERS ────────────────────────────────────────────────
-- Medical records. One per patient (upserted on save).
-- Contains medications, history, instructions from the doctor.
-- ─────────────────────────────────────────────────────────────────────────────
CREATE TABLE patient_encounters (
  id              bigint      PRIMARY KEY,
  patient_id      bigint      NOT NULL,
  doctor_id       uuid        REFERENCES auth.users(id),
  medications     text,
  history         text,
  instructions    text,
  status          text        DEFAULT 'active',
  encounter_date  timestamptz DEFAULT now(),
  phone_number    text,
  clinic_id       uuid        REFERENCES clinics(id),
  created_at      timestamptz DEFAULT now(),
  updated_at      timestamptz DEFAULT now()
);

ALTER TABLE patient_encounters ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Doctors can view own encounters"
  ON patient_encounters FOR SELECT
  USING (auth.uid() = doctor_id);

CREATE POLICY "Receptionist can view clinic encounters"
  ON patient_encounters FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM clinic_staff cs
      WHERE cs.user_id = auth.uid()
      AND cs.clinic_id = patient_encounters.clinic_id
    )
  );

CREATE POLICY "Doctors can insert encounters"
  ON patient_encounters FOR INSERT
  WITH CHECK (auth.uid() = doctor_id);

CREATE POLICY "Doctors can update encounters"
  ON patient_encounters FOR UPDATE
  USING (auth.uid() = doctor_id);


-- ─── 1F. DOCTOR DISPLAY NAMES ──────────────────────────────────────────────
-- One-time-set display name for each doctor (e.g. "Dr. Ahmed Mohamed").
-- Once set, it cannot be changed (enforced by RPC logic).
-- ─────────────────────────────────────────────────────────────────────────────
CREATE TABLE doctor_display_names (
  id            uuid        DEFAULT gen_random_uuid() PRIMARY KEY,
  doctor_id     uuid        REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  display_name  text        NOT NULL,
  created_at    timestamptz DEFAULT now(),
  UNIQUE(doctor_id)
);

ALTER TABLE doctor_display_names ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Doctors can view own display name"
  ON doctor_display_names FOR SELECT
  USING (auth.uid() = doctor_id);

CREATE POLICY "Doctors can insert own display name"
  ON doctor_display_names FOR INSERT
  WITH CHECK (auth.uid() = doctor_id);


-- ─── 1G. DOCTOR COMMON ITEMS ───────────────────────────────────────────────
-- Tracks most frequently used medications, history items, and instructions.
-- Used for auto-complete / quick-add feature in ConsultationForm.
-- ─────────────────────────────────────────────────────────────────────────────
CREATE TABLE doctor_common_items (
  id            uuid        DEFAULT gen_random_uuid() PRIMARY KEY,
  doctor_id     uuid        REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  category      text        NOT NULL CHECK (category IN ('medication', 'history', 'instruction')),
  content       text        NOT NULL,
  usage_count   int         DEFAULT 1,
  last_used     timestamptz DEFAULT now(),
  created_at    timestamptz DEFAULT now(),
  UNIQUE(doctor_id, category, content)
);

ALTER TABLE doctor_common_items ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Doctors can view own items"
  ON doctor_common_items FOR SELECT
  USING (auth.uid() = doctor_id);

CREATE POLICY "Doctors can insert own items"
  ON doctor_common_items FOR INSERT
  WITH CHECK (auth.uid() = doctor_id);

CREATE POLICY "Doctors can update own items"
  ON doctor_common_items FOR UPDATE
  USING (auth.uid() = doctor_id);


-- ============================================================================
-- STEP 2: CREATE ALL RPC FUNCTIONS
-- ============================================================================

-- ─── 2A. GET USER ROLE (called on login) ────────────────────────────────────
CREATE OR REPLACE FUNCTION get_user_role()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
AS $fn$
DECLARE
  v_role text;
  v_clinics jsonb;
BEGIN
  SELECT role INTO v_role FROM user_roles WHERE user_id = auth.uid();

  IF v_role IS NULL THEN
    RETURN jsonb_build_object('found', false);
  END IF;

  IF v_role = 'doctor' THEN
    SELECT coalesce(jsonb_agg(jsonb_build_object(
      'id', c.id, 'name', c.name, 'address', c.address,
      'phone', c.phone, 'location', c.location, 'active_days', c.active_days
    )), '[]'::jsonb) INTO v_clinics
    FROM clinics c WHERE c.doctor_id = auth.uid();
  ELSIF v_role = 'head' THEN
    SELECT coalesce(jsonb_agg(jsonb_build_object(
      'id', c.id, 'name', c.name, 'address', c.address,
      'phone', c.phone, 'location', c.location, 'active_days', c.active_days,
      'doctorId', c.doctor_id
    )), '[]'::jsonb) INTO v_clinics
    FROM head_clinics hc JOIN clinics c ON c.id = hc.clinic_id
    WHERE hc.user_id = auth.uid();
  ELSE
    SELECT coalesce(jsonb_agg(jsonb_build_object(
      'id', c.id, 'name', c.name, 'address', c.address,
      'phone', c.phone, 'location', c.location, 'active_days', c.active_days,
      'doctorId', c.doctor_id
    )), '[]'::jsonb) INTO v_clinics
    FROM clinic_staff cs JOIN clinics c ON c.id = cs.clinic_id
    WHERE cs.user_id = auth.uid();
  END IF;

  RETURN jsonb_build_object('found', true, 'role', v_role, 'clinics', v_clinics);
END;
$fn$;


-- ─── 2B. GET APPOINTMENTS FOR ROLE ─────────────────────────────────────────
CREATE OR REPLACE FUNCTION get_appointments_for_role(
  p_role text,
  p_doctor_id uuid DEFAULT NULL,
  p_clinic_id uuid DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
AS $fn$
DECLARE
  v_result jsonb;
BEGIN
  IF p_role = 'receptionist' THEN
    -- Receptionist: filter by clinic_id only (no doctor_id needed)
    IF p_clinic_id IS NULL THEN RETURN '[]'::jsonb; END IF;

    -- Verify the user is either assigned staff OR the clinic owner
    IF NOT EXISTS (
      SELECT 1 FROM clinic_staff cs WHERE cs.user_id = auth.uid() AND cs.clinic_id = p_clinic_id
      UNION ALL
      SELECT 1 FROM clinics c WHERE c.id = p_clinic_id AND c.doctor_id = auth.uid()
    ) THEN
      RETURN '[]'::jsonb;
    END IF;

    SELECT coalesce(jsonb_agg(jsonb_build_object(
      'id', a.id, 'patient_id', a.patient_id, 'pateint_name', a.pateint_name,
      'phone_number', a.phone_number,
      'visit_date', to_char(a.visit_date, 'YYYY-MM-DD HH12:MI AM'),
      'status', a.status, 'money_paid', a.money_paid,
      'checkout', a.checkout, 'clinic_id', a.clinic_id
    )), '[]'::jsonb) INTO v_result
    FROM appointments a
    WHERE a.clinic_id = p_clinic_id
    AND (
      a.visit_date::date = CURRENT_DATE
      OR a.status = 'pending'
    );

  ELSE
    -- Doctor: filter by doctor_id (+ optional clinic_id)
    SELECT coalesce(jsonb_agg(jsonb_build_object(
      'id', a.id, 'patient_id', a.patient_id, 'pateint_name', a.pateint_name,
      'phone_number', a.phone_number,
      'visit_date', to_char(a.visit_date, 'YYYY-MM-DD HH12:MI AM'),
      'status', a.status, 'money_paid', a.money_paid,
      'checkout', a.checkout, 'clinic_id', a.clinic_id
    )), '[]'::jsonb) INTO v_result
    FROM appointments a
    WHERE a.doctor_id = p_doctor_id
    AND a.visit_date::date = CURRENT_DATE
    AND (p_clinic_id IS NULL OR a.clinic_id = p_clinic_id);
  END IF;

  RETURN v_result;
END;
$fn$;


-- ─── 2C. GET PATIENT RECORDS ───────────────────────────────────────────────
-- Doctor: always matches doctor_id, optionally filters by clinic_id.
-- Receptionist: matches clinic_id only (no doctor_id needed).
-- Both: OR search by patient_id, date, or phone_number.
DROP FUNCTION IF EXISTS get_patient_records(uuid,bigint,date,text,uuid);
CREATE OR REPLACE FUNCTION get_patient_records(
  p_doctor_id uuid DEFAULT NULL, p_patient_id bigint DEFAULT NULL,
  p_date date DEFAULT NULL, p_phone_number text DEFAULT NULL,
  p_clinic_id uuid DEFAULT NULL
)
RETURNS TABLE (
  id bigint, patient_id bigint, doctor_id uuid,
  medications text, history text, instructions text, status text,
  encounter_date text, phone_number text, -- Changed to text for formatted date
  created_at text, updated_at timestamptz, -- Changed created_at to text
  patient_name text, clinic_id uuid
)
LANGUAGE plpgsql SECURITY DEFINER AS $fn$
BEGIN
  RETURN QUERY
  SELECT pe.id, pe.patient_id, pe.doctor_id, pe.medications, pe.history, pe.instructions, pe.status,
    to_char(pe.encounter_date, 'YYYY-MM-DD HH12:MI AM') as encounter_date,
    pe.phone_number,
    to_char(pe.created_at, 'YYYY-MM-DD HH12:MI AM') as created_at,
    pe.updated_at,
    (SELECT a.pateint_name FROM appointments a WHERE a.patient_id = pe.patient_id ORDER BY a.visit_date DESC LIMIT 1) AS patient_name,
    pe.clinic_id
  FROM patient_encounters pe
  WHERE
  -- Enforce Security: User must be Doctor (owner), Staff, OR Head of the clinic
  (
    pe.doctor_id = auth.uid()
    OR EXISTS (
      SELECT 1 FROM clinic_staff cs
      WHERE cs.user_id = auth.uid() AND cs.clinic_id = pe.clinic_id
    )
    OR EXISTS (
      SELECT 1 FROM head_clinics hc
      WHERE hc.user_id = auth.uid() AND hc.clinic_id = pe.clinic_id
    )
  )
  AND (p_doctor_id IS NULL OR pe.doctor_id = p_doctor_id)
  AND (p_clinic_id IS NULL OR pe.clinic_id = p_clinic_id)
  AND (
    (p_patient_id IS NOT NULL AND pe.patient_id = p_patient_id) OR
    (p_date IS NOT NULL AND pe.encounter_date::date = p_date) OR
    (p_phone_number IS NOT NULL AND pe.phone_number ILIKE '%' || p_phone_number || '%')
  )
  ORDER BY pe.encounter_date DESC;
END; $fn$;


-- ─── 2D. SAVE PATIENT ENCOUNTER ────────────────────────────────────────────
CREATE OR REPLACE FUNCTION save_patient_encounter(
  p_patient_id bigint, p_doctor_id uuid,
  p_medications text, p_history text, p_instructions text,
  p_status text, p_date timestamp, p_phone_number text,
  p_clinic_id uuid DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
AS $fn$
BEGIN
  -- Mark today's appointment as confirmed
  UPDATE appointments SET status = 'confirmed'
  WHERE patient_id = p_patient_id AND visit_date::date = CURRENT_DATE
  AND (p_clinic_id IS NULL OR clinic_id = p_clinic_id);

  -- Upsert encounter
  IF EXISTS (SELECT 1 FROM patient_encounters WHERE patient_id = p_patient_id) THEN
    UPDATE patient_encounters SET
      doctor_id = p_doctor_id, medications = p_medications,
      history = p_history, instructions = p_instructions,
      status = p_status, encounter_date = p_date,
      phone_number = p_phone_number,
      clinic_id = COALESCE(p_clinic_id, clinic_id),
      updated_at = now()
    WHERE patient_id = p_patient_id;
    RETURN jsonb_build_object('success', true, 'message', 'Encounter updated');
  ELSE
    INSERT INTO patient_encounters (
      id, patient_id, doctor_id, medications, history, instructions,
      status, encounter_date, phone_number, clinic_id, created_at, updated_at
    ) VALUES (
      p_patient_id, p_patient_id, p_doctor_id, p_medications, p_history,
      p_instructions, p_status, p_date, p_phone_number, p_clinic_id, now(), now()
    );
    RETURN jsonb_build_object('success', true, 'message', 'Encounter created');
  END IF;
END;
$fn$;


-- ─── 2E. HANDLE RECEPTIONIST ACTION ────────────────────────────────────────
CREATE OR REPLACE FUNCTION handle_receptionist_action(payload jsonb)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
AS $fn$
DECLARE
  v_action text;
  v_patient_id bigint;
  v_patient_name text;
  v_doctor_id uuid;
  v_appointment_id bigint;
  v_clinic_id uuid;
  v_changes jsonb;
  v_status text;
  v_phone text;
  v_money text;
  v_name text;
BEGIN
  v_action       := payload->>'action';
  v_patient_id   := (payload->>'patientId')::bigint;
  v_patient_name := payload->>'patientName';
  v_doctor_id    := (payload->>'doctorId')::uuid;
  v_appointment_id := (payload->>'appointmentId')::bigint;
  v_clinic_id    := (payload->>'clinicId')::uuid;
  v_changes      := payload->'changes';

  IF v_action = 'add' THEN
    INSERT INTO appointments (patient_id, pateint_name, phone_number, doctor_id, visit_date, status, money_paid, clinic_id)
    VALUES (
      v_patient_id,
      v_patient_name,
      v_changes->>'phoneNumber',
      v_doctor_id,
      CASE WHEN (v_changes->>'time') IS NOT NULL
           THEN date_trunc('minute', (v_changes->>'time')::timestamptz)
           ELSE date_trunc('minute', now()) END,
      'pending',
      v_changes->>'moneyPaid',
      v_clinic_id
    );
    RETURN jsonb_build_object('success', true, 'message', 'Appointment added');

  ELSIF v_action = 'edit' THEN
    v_status := v_changes->>'status';
    v_phone  := v_changes->>'phoneNumber';
    v_money  := v_changes->>'moneyPaid';
    v_name   := v_changes->>'name';

    UPDATE appointments SET
      status       = COALESCE(v_status, status),
      phone_number = COALESCE(v_phone, phone_number),
      money_paid   = COALESCE(v_money, money_paid),
      pateint_name = COALESCE(v_name, pateint_name),
      clinic_id    = COALESCE(v_clinic_id, clinic_id),
      -- Update visit_date if time is provided (truncated to minute)
      visit_date   = CASE WHEN (v_changes->>'time') IS NOT NULL
                          THEN date_trunc('minute', (v_changes->>'time')::timestamptz)
                          ELSE visit_date END
    WHERE id = v_appointment_id;
    RETURN jsonb_build_object('success', true, 'message', 'Appointment updated');

  ELSIF v_action = 'cancel' THEN
    UPDATE appointments SET status = 'cancelled' WHERE id = v_appointment_id;
    RETURN jsonb_build_object('success', true, 'message', 'Appointment cancelled');

  ELSIF v_action = 'delete' THEN
    DELETE FROM appointments WHERE id = v_appointment_id;
    RETURN jsonb_build_object('success', true, 'message', 'Appointment deleted');

  ELSE
    RETURN jsonb_build_object('success', false, 'message', 'Unknown action: ' || v_action);
  END IF;
END;
$fn$;


-- ─── 2F. SET DOCTOR DISPLAY NAME (one-time) ────────────────────────────────
CREATE OR REPLACE FUNCTION set_doctor_display_name(p_name text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
AS $fn$
BEGIN
  IF EXISTS (SELECT 1 FROM doctor_display_names WHERE doctor_id = auth.uid()) THEN
    RETURN jsonb_build_object('success', false, 'message', 'Display name already set');
  END IF;

  INSERT INTO doctor_display_names (doctor_id, display_name)
  VALUES (auth.uid(), p_name);

  RETURN jsonb_build_object('success', true, 'message', 'Display name set');
END;
$fn$;


-- ─── 2G. GET DOCTOR DISPLAY NAME ───────────────────────────────────────────
CREATE OR REPLACE FUNCTION get_doctor_display_name()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
AS $fn$
DECLARE
  v_name text;
BEGIN
  SELECT display_name INTO v_name FROM doctor_display_names WHERE doctor_id = auth.uid();

  IF v_name IS NULL THEN
    RETURN jsonb_build_object('found', false);
  END IF;

  RETURN jsonb_build_object('found', true, 'name', v_name);
END;
$fn$;


-- ─── 2H. GET DOCTOR EARNINGS ───────────────────────────────────────────────
-- Sums money_paid from appointments directly. Filtered per clinic.
-- Doctor is identified via clinic ownership (clinics.doctor_id = auth.uid()).
CREATE OR REPLACE FUNCTION get_doctor_earnings(
  p_period text,
  p_date date DEFAULT CURRENT_DATE,
  p_clinic_id uuid DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
AS $fn$
DECLARE
  v_total numeric := 0;
  v_start_date timestamptz;
  v_end_date timestamptz;
BEGIN
  IF p_period = 'day' THEN
    v_start_date := date_trunc('day', p_date);
    v_end_date := v_start_date + interval '1 day';
  ELSIF p_period = 'month' THEN
    v_start_date := date_trunc('month', p_date);
    v_end_date := v_start_date + interval '1 month';
  ELSIF p_period = 'year' THEN
    v_start_date := date_trunc('year', p_date);
    v_end_date := v_start_date + interval '1 year';
  ELSE
    v_start_date := '2000-01-01'::timestamptz;
    v_end_date := now() + interval '100 years';
  END IF;

  SELECT coalesce(sum(
    CASE
      -- Robust parsing: strips everything except digits and decimal points
      WHEN NULLIF(regexp_replace(a.money_paid, '[^0-9.]', '', 'g'), '') IS NOT NULL
      THEN regexp_replace(a.money_paid, '[^0-9.]', '', 'g')::numeric
      ELSE 0
    END
  ), 0) INTO v_total
  FROM appointments a
  JOIN clinics c ON c.id = a.clinic_id
  WHERE (
    c.doctor_id = auth.uid()
    OR EXISTS (SELECT 1 FROM clinic_staff cs2 WHERE cs2.user_id = auth.uid() AND cs2.clinic_id = c.id)
    OR EXISTS (SELECT 1 FROM head_clinics hc WHERE hc.user_id = auth.uid() AND hc.clinic_id = c.id)
  )
  AND a.status IN ('confirmed', 'completed')
  AND a.visit_date >= v_start_date AND a.visit_date < v_end_date
  AND (p_clinic_id IS NULL OR a.clinic_id = p_clinic_id);

  RETURN jsonb_build_object('period', p_period, 'total', v_total, 'start_date', v_start_date);
END;
$fn$;


-- ─── 2I. GET DOCTOR TOP ITEMS ──────────────────────────────────────────────
CREATE OR REPLACE FUNCTION get_doctor_top_items(
  p_category text,
  p_clinic_id uuid DEFAULT NULL
)
RETURNS TABLE (content text, usage_count int)
LANGUAGE plpgsql
SECURITY DEFINER
AS $fn$
BEGIN
  RETURN QUERY
  SELECT dci.content, dci.usage_count
  FROM doctor_common_items dci
  WHERE dci.doctor_id = auth.uid() AND dci.category = p_category
  ORDER BY dci.usage_count DESC, dci.last_used DESC
  LIMIT 10;
END;
$fn$;


-- ─── 2J. CREATE CLINIC ─────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION create_clinic(
  p_name text,
  p_address text DEFAULT NULL,
  p_phone text DEFAULT NULL,
  p_location text DEFAULT NULL,
  p_active_days text[] DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
AS $fn$
DECLARE
  v_role text;
  v_clinic_id uuid;
  v_clinic_count int;
BEGIN
  SELECT role INTO v_role FROM user_roles WHERE user_id = auth.uid();
  IF v_role != 'doctor' THEN
    RETURN jsonb_build_object('success', false, 'message', 'Only doctors can create clinics');
  END IF;

  -- Enforce 5-clinic limit per doctor
  SELECT count(*) INTO v_clinic_count FROM clinics WHERE doctor_id = auth.uid();
  IF v_clinic_count >= 5 THEN
    RETURN jsonb_build_object('success', false, 'message', 'Maximum of 5 clinics per doctor reached');
  END IF;

  INSERT INTO clinics (doctor_id, name, address, phone, location, active_days)
  VALUES (auth.uid(), p_name, p_address, p_phone, p_location, coalesce(p_active_days, '{}'))
  RETURNING id INTO v_clinic_id;

  RETURN jsonb_build_object('success', true, 'clinic_id', v_clinic_id, 'message', 'Clinic created');
END;
$fn$;


-- ─── 2K. GET DOCTOR CLINICS ────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION get_doctor_clinics()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
AS $fn$
BEGIN
  RETURN (
    SELECT coalesce(jsonb_agg(jsonb_build_object(
      'id', c.id, 'name', c.name, 'address', c.address,
      'phone', c.phone, 'location', c.location,
      'active_days', c.active_days, 'created_at', c.created_at
    )), '[]'::jsonb)
    FROM clinics c WHERE c.doctor_id = auth.uid()
  );
END;
$fn$;


-- ─── 2L. ASSIGN RECEPTIONIST ───────────────────────────────────────────────
CREATE OR REPLACE FUNCTION assign_receptionist(
  p_clinic_id uuid,
  p_receptionist_email text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
AS $fn$
DECLARE
  v_doctor_role text;
  v_receptionist_id uuid;
  v_receptionist_role text;
BEGIN
  SELECT role INTO v_doctor_role FROM user_roles WHERE user_id = auth.uid();
  IF v_doctor_role != 'doctor' THEN
    RETURN jsonb_build_object('success', false, 'message', 'Only doctors can assign receptionists');
  END IF;

  IF NOT EXISTS (SELECT 1 FROM clinics WHERE id = p_clinic_id AND doctor_id = auth.uid()) THEN
    RETURN jsonb_build_object('success', false, 'message', 'Clinic not found or not owned by you');
  END IF;

  SELECT id INTO v_receptionist_id FROM auth.users WHERE email = p_receptionist_email;
  IF v_receptionist_id IS NULL THEN
    RETURN jsonb_build_object('success', false, 'message', 'User not found. They must sign up first.');
  END IF;

  SELECT role INTO v_receptionist_role FROM user_roles WHERE user_id = v_receptionist_id;
  IF v_receptionist_role IS NULL THEN
    INSERT INTO user_roles (user_id, role) VALUES (v_receptionist_id, 'receptionist');
  ELSIF v_receptionist_role != 'receptionist' THEN
    RETURN jsonb_build_object('success', false, 'message', 'This user is a doctor, not a receptionist');
  END IF;

  INSERT INTO clinic_staff (clinic_id, user_id, role)
  VALUES (p_clinic_id, v_receptionist_id, 'receptionist')
  ON CONFLICT (clinic_id, user_id) DO NOTHING;

  RETURN jsonb_build_object('success', true, 'message', 'Receptionist assigned');
END;
$fn$;


-- ─── 2M. GET CLINIC STAFF ──────────────────────────────────────────────────
-- Returns all staff assigned to a clinic. Only the clinic owner can call this.
CREATE OR REPLACE FUNCTION get_clinic_staff(p_clinic_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
AS $fn$
DECLARE
  v_result jsonb;
BEGIN
  -- Security: Only clinic owner can view staff
  IF NOT EXISTS (SELECT 1 FROM clinics WHERE id = p_clinic_id AND doctor_id = auth.uid()) THEN
    RETURN '[]'::jsonb;
  END IF;

  SELECT coalesce(jsonb_agg(jsonb_build_object(
    'id', cs.id,
    'user_id', cs.user_id,
    'email', u.email,
    'role', cs.role,
    'created_at', to_char(cs.created_at, 'YYYY-MM-DD HH12:MI AM')
  )), '[]'::jsonb) INTO v_result
  FROM clinic_staff cs
  JOIN auth.users u ON u.id = cs.user_id
  WHERE cs.clinic_id = p_clinic_id;

  RETURN v_result;
END;
$fn$;


-- ─── 2N. REMOVE CLINIC STAFF ──────────────────────────────────────────────
-- Removes a staff member from a clinic. Only the clinic owner can call this.
CREATE OR REPLACE FUNCTION remove_clinic_staff(p_clinic_id uuid, p_user_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
AS $fn$
BEGIN
  -- Security: Only clinic owner can remove staff
  IF NOT EXISTS (SELECT 1 FROM clinics WHERE id = p_clinic_id AND doctor_id = auth.uid()) THEN
    RETURN jsonb_build_object('success', false, 'message', 'Clinic not found or not owned by you');
  END IF;

  DELETE FROM clinic_staff WHERE clinic_id = p_clinic_id AND user_id = p_user_id;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'message', 'Staff member not found in this clinic');
  END IF;

  RETURN jsonb_build_object('success', true, 'message', 'Staff member removed');
END;
$fn$;


-- ─── 2O. ASSIGN HEAD (Doctor assigns a Head to a clinic) ──────────────────
CREATE OR REPLACE FUNCTION assign_head(
  p_clinic_id uuid,
  p_head_email text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
AS $fn$
DECLARE
  v_doctor_role text;
  v_head_id uuid;
  v_head_role text;
BEGIN
  -- Security: Only doctors can assign heads
  SELECT role INTO v_doctor_role FROM user_roles WHERE user_id = auth.uid();
  IF v_doctor_role != 'doctor' THEN
    RETURN jsonb_build_object('success', false, 'message', 'Only doctors can assign heads');
  END IF;

  -- Security: Must own the clinic
  IF NOT EXISTS (SELECT 1 FROM clinics WHERE id = p_clinic_id AND doctor_id = auth.uid()) THEN
    RETURN jsonb_build_object('success', false, 'message', 'Clinic not found or not owned by you');
  END IF;

  -- Find the head user by email
  SELECT id INTO v_head_id FROM auth.users WHERE email = p_head_email;
  IF v_head_id IS NULL THEN
    RETURN jsonb_build_object('success', false, 'message', 'User not found. They must sign up first.');
  END IF;

  -- Check/assign head role
  SELECT role INTO v_head_role FROM user_roles WHERE user_id = v_head_id;
  IF v_head_role IS NULL THEN
    INSERT INTO user_roles (user_id, role) VALUES (v_head_id, 'head');
  ELSIF v_head_role != 'head' THEN
    RETURN jsonb_build_object('success', false, 'message', 'This user already has the role: ' || v_head_role);
  END IF;

  -- Insert into head_clinics
  INSERT INTO head_clinics (clinic_id, user_id)
  VALUES (p_clinic_id, v_head_id)
  ON CONFLICT (user_id, clinic_id) DO NOTHING;

  RETURN jsonb_build_object('success', true, 'message', 'Head assigned to clinic');
END;
$fn$;


-- ─── 2P. GET CLINIC HEADS (Doctor views heads per clinic) ─────────────────
CREATE OR REPLACE FUNCTION get_clinic_heads(p_clinic_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
AS $fn$
DECLARE
  v_result jsonb;
BEGIN
  -- Security: Only clinic owner can view heads
  IF NOT EXISTS (SELECT 1 FROM clinics WHERE id = p_clinic_id AND doctor_id = auth.uid()) THEN
    RETURN '[]'::jsonb;
  END IF;

  SELECT coalesce(jsonb_agg(jsonb_build_object(
    'id', hc.id,
    'user_id', hc.user_id,
    'email', u.email,
    'created_at', to_char(hc.created_at, 'YYYY-MM-DD HH12:MI AM')
  )), '[]'::jsonb) INTO v_result
  FROM head_clinics hc
  JOIN auth.users u ON u.id = hc.user_id
  WHERE hc.clinic_id = p_clinic_id;

  RETURN v_result;
END;
$fn$;


-- ─── 2Q. REMOVE CLINIC HEAD ──────────────────────────────────────────────
CREATE OR REPLACE FUNCTION remove_clinic_head(p_clinic_id uuid, p_user_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
AS $fn$
BEGIN
  -- Security: Only clinic owner can remove heads
  IF NOT EXISTS (SELECT 1 FROM clinics WHERE id = p_clinic_id AND doctor_id = auth.uid()) THEN
    RETURN jsonb_build_object('success', false, 'message', 'Clinic not found or not owned by you');
  END IF;

  DELETE FROM head_clinics WHERE clinic_id = p_clinic_id AND user_id = p_user_id;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'message', 'Head not found in this clinic');
  END IF;

  RETURN jsonb_build_object('success', true, 'message', 'Head removed from clinic');
END;
$fn$;


-- ─── 2R. GET CLINIC PATIENT COUNT (day/month/year) ────────────────────────
-- Returns the number of appointments for a clinic in a given period.
-- Authorized for doctors (owner), staff, and heads.
DROP FUNCTION IF EXISTS get_clinic_patient_count(uuid,text,date);
CREATE OR REPLACE FUNCTION get_clinic_patient_count(
  p_clinic_id uuid,
  p_period text DEFAULT 'day',
  p_date date DEFAULT CURRENT_DATE
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
AS $fn$
DECLARE
  v_count bigint := 0;
  v_start_date timestamptz;
  v_end_date timestamptz;
BEGIN
  -- Security: Must be clinic owner, staff, or head
  IF NOT EXISTS (
    SELECT 1 FROM clinics c WHERE c.id = p_clinic_id AND (
      c.doctor_id = auth.uid()
      OR EXISTS (SELECT 1 FROM clinic_staff cs WHERE cs.user_id = auth.uid() AND cs.clinic_id = c.id)
      OR EXISTS (SELECT 1 FROM head_clinics hc WHERE hc.user_id = auth.uid() AND hc.clinic_id = c.id)
    )
  ) THEN
    RETURN jsonb_build_object('count', 0, 'period', p_period);
  END IF;

  IF p_period = 'day' THEN
    v_start_date := date_trunc('day', p_date);
    v_end_date := v_start_date + interval '1 day';
  ELSIF p_period = 'month' THEN
    v_start_date := date_trunc('month', p_date);
    v_end_date := v_start_date + interval '1 month';
  ELSIF p_period = 'year' THEN
    v_start_date := date_trunc('year', p_date);
    v_end_date := v_start_date + interval '1 year';
  ELSE
    v_start_date := '2000-01-01'::timestamptz;
    v_end_date := now() + interval '100 years';
  END IF;

  SELECT count(*) INTO v_count
  FROM appointments a
  WHERE a.clinic_id = p_clinic_id
  AND a.visit_date >= v_start_date AND a.visit_date < v_end_date;

  RETURN jsonb_build_object('count', v_count, 'period', p_period, 'start_date', v_start_date);
END;
$fn$;


-- ============================================================================
-- STEP 3: SEED YOUR ROLE (change YOUR_USER_ID)
-- ============================================================================
-- After running this script, execute the following with YOUR actual auth user ID:
--
--   INSERT INTO user_roles (user_id, role) VALUES ('YOUR-UUID-HERE', 'doctor');
--
-- Then create a clinic from the Settings UI in the app.
-- ============================================================================
