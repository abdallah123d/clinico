-- ============================================
-- UPDATE EXISTING RPCs TO SUPPORT clinic_id
-- ============================================

-- 1. GET APPOINTMENTS (Now clinic-scoped)
-- ============================================
CREATE OR REPLACE FUNCTION get_appointments_for_role(
  p_doctor_id uuid,
  p_email text,
  p_role text,
  p_clinic_id uuid DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_result jsonb;
  v_actual_doctor_id uuid;
BEGIN
  IF p_role = 'receptionist' THEN
    -- Get the doctor_id from the clinic the receptionist is assigned to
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
$$;

-- 2. GET PATIENT RECORDS (clinic-scoped)
-- ============================================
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
AS $$
DECLARE
  v_role text;
  v_is_doctor boolean := false;
BEGIN
  -- Check caller role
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
  -- Doctor: search all clinics; Receptionist: their clinic only
  AND (
    v_is_doctor
    OR (p_clinic_id IS NOT NULL AND pe.clinic_id = p_clinic_id)
  )
  ORDER BY pe.encounter_date DESC;
END;
$$;

-- 3. SAVE PATIENT ENCOUNTER (with clinic_id)
-- ============================================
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
AS $$
BEGIN
  -- Update appointment status
  UPDATE appointments
  SET status = 'confirmed'
  WHERE patient_id = p_patient_id
  AND visit_date::date = CURRENT_DATE
  AND (p_clinic_id IS NULL OR clinic_id = p_clinic_id);

  -- Upsert encounter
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
$$;

-- 4. GET DOCTOR EARNINGS (clinic-scoped)
-- ============================================
CREATE OR REPLACE FUNCTION get_doctor_earnings(
  p_period text,
  p_date date DEFAULT CURRENT_DATE,
  p_clinic_id uuid DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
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
$$;

-- 5. GET DOCTOR TOP ITEMS (clinic-scoped)
-- ============================================
CREATE OR REPLACE FUNCTION get_doctor_top_items(
  p_category text,
  p_clinic_id uuid DEFAULT NULL
)
RETURNS TABLE (content text, usage_count int)
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  RETURN QUERY
  SELECT dci.content, dci.usage_count
  FROM doctor_common_items dci
  WHERE dci.doctor_id = auth.uid()
  AND dci.category = p_category
  ORDER BY dci.usage_count DESC, dci.last_used DESC
  LIMIT 10;
END;
$$;
