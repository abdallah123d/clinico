-- ============================================================================
-- PATIENT RESERVATION SYSTEM
-- Adds clinic_type to clinics and creates booking RPC
-- ============================================================================

-- 1. Add clinic_type column
ALTER TABLE clinics ADD COLUMN IF NOT EXISTS clinic_type text;

-- 2. Update create_clinic RPC to accept clinic_type
CREATE OR REPLACE FUNCTION create_clinic(
  p_name text,
  p_address text DEFAULT NULL,
  p_phone text DEFAULT NULL,
  p_location text DEFAULT NULL,
  p_active_days text[] DEFAULT NULL,
  p_clinic_type text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_uid uuid;
  v_role text;
  v_clinic_id uuid;
  v_current_count int;
  v_max_clinics int;
BEGIN
  v_uid := auth.uid();
  
  IF v_uid IS NULL THEN
    RETURN jsonb_build_object('success', false, 'message', 'Not authenticated');
  END IF;

  SELECT role INTO v_role FROM user_roles WHERE user_id = v_uid;
  
  IF v_role IS NULL OR v_role != 'doctor' THEN
    RETURN jsonb_build_object('success', false, 'message', 'Only doctors can create clinics');
  END IF;

  SELECT 
    COALESCE((t.max_clinics)::int, st.max_clinics, 1) INTO v_max_clinics
  FROM doctor_subscriptions ds
  JOIN subscription_tiers st ON st.id = ds.tier_id
  LEFT JOIN doctor_tiers dt ON dt.doctor_id = v_uid
  LEFT JOIN tiers t ON t.id = dt.tier_id
  WHERE ds.doctor_id = v_uid;

  IF v_max_clinics IS NULL THEN
    SELECT (t.max_clinics)::int INTO v_max_clinics
    FROM doctor_tiers dt
    JOIN tiers t ON t.id = dt.tier_id
    WHERE dt.doctor_id = v_uid;
  END IF;

  IF v_max_clinics IS NULL THEN
    v_max_clinics := 1;
  END IF;

  SELECT count(*) INTO v_current_count FROM clinics WHERE doctor_id = v_uid;
  
  IF v_current_count >= v_max_clinics THEN
    RETURN jsonb_build_object(
      'success', false, 
      'message', 'Clinic limit reached for your tier (' || v_current_count || '/' || v_max_clinics || '). Please upgrade.'
    );
  END IF;

  INSERT INTO clinics (doctor_id, name, address, phone, location, active_days, clinic_type)
  VALUES (v_uid, p_name, p_address, p_phone, p_location, coalesce(p_active_days, '{}'), p_clinic_type)
  RETURNING id INTO v_clinic_id;

  RETURN jsonb_build_object('success', true, 'clinic_id', v_clinic_id, 'message', 'Clinic created');
END;
$$;

-- 3. Public RPC for booking a patient reservation
CREATE OR REPLACE FUNCTION book_patient_reservation(
  p_patient_name text,
  p_phone text,
  p_doctor_name text,
  p_clinic_type text,
  p_appointment_date text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_doctor_id uuid;
  v_clinic_id uuid;
  v_clinic_name text;
  v_patient_id bigint;
  v_apt_id bigint;
  v_visit_date timestamptz;
BEGIN
  -- Determine visit date (use provided date or fallback to now)
  IF p_appointment_date IS NOT NULL THEN
    BEGIN
      v_visit_date := p_appointment_date::timestamptz;
    EXCEPTION WHEN OTHERS THEN
      v_visit_date := NOW(); -- Fallback if date parsing fails
    END;
  ELSE
    v_visit_date := NOW();
  END IF;

  -- 1. Find doctor by display name (case-insensitive EXACT match)
  SELECT dd.doctor_id INTO v_doctor_id
  FROM doctor_display_names dd
  WHERE LOWER(TRIM(dd.display_name)) = LOWER(TRIM(p_doctor_name))
  LIMIT 1;

  IF v_doctor_id IS NULL THEN
    SELECT u.id INTO v_doctor_id
    FROM auth.users u
    WHERE LOWER(TRIM(u.raw_user_meta_data->>'name')) = LOWER(TRIM(p_doctor_name))
    LIMIT 1;
  END IF;

  IF v_doctor_id IS NULL THEN
    RETURN jsonb_build_object('success', false, 'message', 'Doctor not found (exact match required): ' || p_doctor_name);
  END IF;

  -- 2. Find clinic by type for this doctor
  SELECT c.id, c.name INTO v_clinic_id, v_clinic_name
  FROM clinics c
  WHERE c.doctor_id = v_doctor_id
    AND LOWER(TRIM(c.clinic_type)) = LOWER(TRIM(p_clinic_type))
  LIMIT 1;

  IF v_clinic_id IS NULL THEN
    SELECT c.id, c.name INTO v_clinic_id, v_clinic_name
    FROM clinics c
    WHERE c.doctor_id = v_doctor_id
      AND LOWER(c.clinic_type) ILIKE '%' || LOWER(TRIM(p_clinic_type)) || '%'
    LIMIT 1;
  END IF;

  IF v_clinic_id IS NULL THEN
    RETURN jsonb_build_object('success', false, 'message', 'No clinic of type "' || p_clinic_type || '" found for this doctor');
  END IF;

  -- 3. Generate a patient ID
  v_patient_id := abs(hashtext(p_phone))::bigint % 900000 + 100000;

  -- 4. Insert appointment
  INSERT INTO appointments (patient_id, pateint_name, phone_number, doctor_id, clinic_id, visit_date, status, money_paid)
  VALUES (v_patient_id, p_patient_name, p_phone, v_doctor_id, v_clinic_id, v_visit_date, 'pending', '0')
  RETURNING id INTO v_apt_id;

  RETURN jsonb_build_object(
    'success', true,
    'message', 'Reservation booked at ' || v_clinic_name,
    'appointment_id', v_apt_id,
    'patient_id', v_patient_id,
    'clinic_name', v_clinic_name,
    'visit_date', v_visit_date
  );
END;
$$;
