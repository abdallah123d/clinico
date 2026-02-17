-- ============================================
-- DROP ALL OLD FUNCTION OVERLOADS
-- ============================================

-- get_appointments_for_role (all possible signatures)
DROP FUNCTION IF EXISTS get_appointments_for_role(uuid, text, text);
DROP FUNCTION IF EXISTS get_appointments_for_role(uuid, text, text, uuid);
DROP FUNCTION IF EXISTS get_appointments_for_role(text, uuid);
DROP FUNCTION IF EXISTS get_appointments_for_role(text, uuid, text);
DROP FUNCTION IF EXISTS get_appointments_for_role();

-- get_patient_records
DROP FUNCTION IF EXISTS get_patient_records(uuid, bigint, date, text);
DROP FUNCTION IF EXISTS get_patient_records(uuid, bigint, date, text, uuid);
DROP FUNCTION IF EXISTS get_patient_records();

-- save_patient_encounter
DROP FUNCTION IF EXISTS save_patient_encounter(bigint, uuid, text, text, text, text, timestamp, text);
DROP FUNCTION IF EXISTS save_patient_encounter(bigint, uuid, text, text, text, text, timestamp, text, uuid);
DROP FUNCTION IF EXISTS save_patient_encounter();

-- get_doctor_earnings
DROP FUNCTION IF EXISTS get_doctor_earnings(text, date);
DROP FUNCTION IF EXISTS get_doctor_earnings(text, date, uuid);
DROP FUNCTION IF EXISTS get_doctor_earnings();

-- get_doctor_top_items
DROP FUNCTION IF EXISTS get_doctor_top_items(text);
DROP FUNCTION IF EXISTS get_doctor_top_items(text, uuid);
DROP FUNCTION IF EXISTS get_doctor_top_items();

-- get_user_role
DROP FUNCTION IF EXISTS get_user_role();

-- create_clinic
DROP FUNCTION IF EXISTS create_clinic(text, text, text);
DROP FUNCTION IF EXISTS create_clinic(text, text, text, text, text[]);
DROP FUNCTION IF EXISTS create_clinic();

-- get_doctor_clinics
DROP FUNCTION IF EXISTS get_doctor_clinics();

-- assign_receptionist
DROP FUNCTION IF EXISTS assign_receptionist(uuid, text);
DROP FUNCTION IF EXISTS assign_receptionist();

-- ============================================
-- RECREATE ALL FUNCTIONS (CLEAN)
-- ============================================

-- 1. GET APPOINTMENTS FOR ROLE
CREATE OR REPLACE FUNCTION get_appointments_for_role(
  p_role text,
  p_doctor_id uuid DEFAULT NULL,
  p_clinic_id uuid DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
AS $func$
DECLARE
  v_result jsonb;
  v_actual_doctor_id uuid;
BEGIN
  IF p_role = 'receptionist' THEN
    SELECT c.doctor_id INTO v_actual_doctor_id
    FROM clinic_staff cs
    JOIN clinics c ON c.id = cs.clinic_id
    WHERE cs.user_id = auth.uid()
    AND (p_clinic_id IS NULL OR c.id = p_clinic_id)
    LIMIT 1;

    IF v_actual_doctor_id IS NULL THEN
      RETURN '[]'::jsonb;
    END IF;
  ELSE
    v_actual_doctor_id := p_doctor_id;
  END IF;

  SELECT coalesce(jsonb_agg(
    jsonb_build_object(
      'id', a.id,
      'patient_id', a.patient_id,
      'pateint_name', a.pateint_name,
      'phone_number', a.phone_number,
      'visit_date', a.visit_date,
      'status', a.status,
      'money_paid', a.money_paid,
      'checkout', a.checkout,
      'clinic_id', a.clinic_id
    )
  ), '[]'::jsonb)
  INTO v_result
  FROM appointments a
  WHERE a.doctor_id = v_actual_doctor_id
  AND a.visit_date::date = CURRENT_DATE
  AND (p_clinic_id IS NULL OR a.clinic_id = p_clinic_id);

  RETURN v_result;
END;
$func$;

-- 2. GET PATIENT RECORDS
CREATE OR REPLACE FUNCTION get_patient_records(
  p_doctor_id uuid,
  p_patient_id bigint DEFAULT NULL,
  p_date date DEFAULT NULL,
  p_phone_number text DEFAULT NULL,
  p_clinic_id uuid DEFAULT NULL
)
RETURNS TABLE (
  id bigint,
  patient_id bigint,
  doctor_id uuid,
  medications text,
  history text,
  instructions text,
  status text,
  encounter_date timestamptz,
  phone_number text,
  created_at timestamptz,
  updated_at timestamptz,
  patient_name text,
  clinic_id uuid
)
LANGUAGE plpgsql
SECURITY DEFINER
AS $func$
DECLARE
  v_role text;
  v_is_doctor boolean := false;
BEGIN
  SELECT ur.role INTO v_role FROM user_roles ur WHERE ur.user_id = auth.uid();
  v_is_doctor := (v_role = 'doctor');

  RETURN QUERY
  SELECT
    pe.id,
    pe.patient_id,
    pe.doctor_id,
    pe.medications,
    pe.history,
    pe.instructions,
    pe.status,
    pe.encounter_date,
    pe.phone_number,
    pe.created_at,
    pe.updated_at,
    (
      SELECT a.pateint_name
      FROM appointments a
      WHERE a.patient_id = pe.patient_id
      ORDER BY a.visit_date DESC
      LIMIT 1
    ) AS patient_name,
    pe.clinic_id
  FROM patient_encounters pe
  WHERE pe.doctor_id = p_doctor_id
  AND (
    (p_patient_id IS NOT NULL AND pe.patient_id = p_patient_id)
    OR
    (p_date IS NOT NULL AND (pe.encounter_date)::date = p_date)
    OR
    (p_phone_number IS NOT NULL AND pe.phone_number ILIKE '%' || p_phone_number || '%')
  )
  AND (
    v_is_doctor
    OR (p_clinic_id IS NOT NULL AND pe.clinic_id = p_clinic_id)
  )
  ORDER BY pe.encounter_date DESC;
END;
$func$;

-- 3. SAVE PATIENT ENCOUNTER
CREATE OR REPLACE FUNCTION save_patient_encounter(
  p_patient_id bigint,
  p_doctor_id uuid,
  p_medications text,
  p_history text,
  p_instructions text,
  p_status text,
  p_date timestamp,
  p_phone_number text,
  p_clinic_id uuid DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
AS $func$
BEGIN
  UPDATE appointments
  SET status = 'confirmed'
  WHERE patient_id = p_patient_id
  AND visit_date::date = CURRENT_DATE
  AND (p_clinic_id IS NULL OR clinic_id = p_clinic_id);

  IF EXISTS (SELECT 1 FROM patient_encounters WHERE patient_id = p_patient_id) THEN
    UPDATE patient_encounters
    SET
      doctor_id = p_doctor_id,
      medications = p_medications,
      history = p_history,
      instructions = p_instructions,
      status = p_status,
      encounter_date = p_date,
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
$func$;

-- 4. GET DOCTOR EARNINGS
CREATE OR REPLACE FUNCTION get_doctor_earnings(
  p_period text,
  p_date date DEFAULT CURRENT_DATE,
  p_clinic_id uuid DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
AS $func$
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
      WHEN split_part(coalesce(a.checkout, '0'), ' ', 1) ~ '^[0-9\.]+$'
      THEN split_part(coalesce(a.checkout, '0'), ' ', 1)::numeric
      ELSE 0
    END
  ), 0)
  INTO v_total
  FROM appointments a
  JOIN patient_encounters pe ON pe.patient_id = a.patient_id
  WHERE pe.doctor_id = auth.uid()
  AND a.status IN ('confirmed', 'completed')
  AND pe.encounter_date >= v_start_date
  AND pe.encounter_date < v_end_date
  AND a.visit_date::date = pe.encounter_date::date
  AND (p_clinic_id IS NULL OR pe.clinic_id = p_clinic_id);

  RETURN jsonb_build_object('period', p_period, 'total', v_total, 'start_date', v_start_date);
END;
$func$;

-- 5. GET DOCTOR TOP ITEMS
CREATE OR REPLACE FUNCTION get_doctor_top_items(
  p_category text,
  p_clinic_id uuid DEFAULT NULL
)
RETURNS TABLE (content text, usage_count int)
LANGUAGE plpgsql
SECURITY DEFINER
AS $func$
BEGIN
  RETURN QUERY
  SELECT dci.content, dci.usage_count
  FROM doctor_common_items dci
  WHERE dci.doctor_id = auth.uid()
  AND dci.category = p_category
  ORDER BY dci.usage_count DESC, dci.last_used DESC
  LIMIT 10;
END;
$func$;

-- 6. GET USER ROLE
CREATE OR REPLACE FUNCTION get_user_role()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
AS $func$
DECLARE
  v_role text;
  v_clinics jsonb;
BEGIN
  SELECT role INTO v_role
  FROM user_roles
  WHERE user_id = auth.uid();

  IF v_role IS NULL THEN
    RETURN jsonb_build_object('found', false);
  END IF;

  IF v_role = 'doctor' THEN
    SELECT coalesce(jsonb_agg(
      jsonb_build_object(
        'id', c.id,
        'name', c.name,
        'address', c.address,
        'phone', c.phone,
        'location', c.location,
        'active_days', c.active_days
      )
    ), '[]'::jsonb)
    INTO v_clinics
    FROM clinics c
    WHERE c.doctor_id = auth.uid();
  ELSE
    SELECT coalesce(jsonb_agg(
      jsonb_build_object(
        'id', c.id,
        'name', c.name,
        'address', c.address,
        'phone', c.phone,
        'location', c.location,
        'active_days', c.active_days,
        'doctorId', c.doctor_id
      )
    ), '[]'::jsonb)
    INTO v_clinics
    FROM clinic_staff cs
    JOIN clinics c ON c.id = cs.clinic_id
    WHERE cs.user_id = auth.uid();
  END IF;

  RETURN jsonb_build_object(
    'found', true,
    'role', v_role,
    'clinics', v_clinics
  );
END;
$func$;

-- 7. CREATE CLINIC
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
AS $func$
DECLARE
  v_role text;
  v_clinic_id uuid;
BEGIN
  SELECT role INTO v_role FROM user_roles WHERE user_id = auth.uid();
  IF v_role != 'doctor' THEN
    RETURN jsonb_build_object('success', false, 'message', 'Only doctors can create clinics');
  END IF;

  INSERT INTO clinics (doctor_id, name, address, phone, location, active_days)
  VALUES (auth.uid(), p_name, p_address, p_phone, p_location, coalesce(p_active_days, '{}'))
  RETURNING id INTO v_clinic_id;

  RETURN jsonb_build_object('success', true, 'clinic_id', v_clinic_id, 'message', 'Clinic created');
END;
$func$;

-- 8. GET DOCTOR CLINICS
CREATE OR REPLACE FUNCTION get_doctor_clinics()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
AS $func$
BEGIN
  RETURN (
    SELECT coalesce(jsonb_agg(
      jsonb_build_object(
        'id', c.id,
        'name', c.name,
        'address', c.address,
        'phone', c.phone,
        'location', c.location,
        'active_days', c.active_days,
        'created_at', c.created_at
      )
    ), '[]'::jsonb)
    FROM clinics c
    WHERE c.doctor_id = auth.uid()
  );
END;
$func$;

-- 9. ASSIGN RECEPTIONIST
CREATE OR REPLACE FUNCTION assign_receptionist(
  p_clinic_id uuid,
  p_receptionist_email text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
AS $func$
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
    RETURN jsonb_build_object('success', false, 'message', 'User with this email not found. They must sign up first.');
  END IF;

  SELECT role INTO v_receptionist_role FROM user_roles WHERE user_id = v_receptionist_id;
  IF v_receptionist_role IS NULL THEN
    INSERT INTO user_roles (user_id, role) VALUES (v_receptionist_id, 'receptionist');
  ELSIF v_receptionist_role != 'receptionist' THEN
    RETURN jsonb_build_object('success', false, 'message', 'This user is registered as a doctor, not a receptionist');
  END IF;

  INSERT INTO clinic_staff (clinic_id, user_id, role)
  VALUES (p_clinic_id, v_receptionist_id, 'receptionist')
  ON CONFLICT (clinic_id, user_id) DO NOTHING;

  RETURN jsonb_build_object('success', true, 'message', 'Receptionist assigned to clinic');
END;
$func$;
