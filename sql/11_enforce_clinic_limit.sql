-- ============================================================================
-- ENFORCE TIER LIMITS IN RPCS
-- ============================================================================

-- 1. Redefine create_clinic to check tier limits dynamically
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
AS $$
DECLARE
  v_role text;
  v_clinic_id uuid;
  v_current_count int;
  v_max_clinics int;
  v_tier_data jsonb;
BEGIN
  -- Check Role
  SELECT role INTO v_role FROM user_roles WHERE user_id = auth.uid();
  IF v_role != 'doctor' THEN
    RETURN jsonb_build_object('success', false, 'message', 'Only doctors can create clinics');
  END IF;

  -- Get Tier Limits (using the check_clinic_limit logic or direct query)
  -- We'll query directly for speed/simplicity within the transaction
  SELECT 
    (t.max_clinics)::int INTO v_max_clinics
  FROM doctor_tiers dt
  JOIN tiers t ON t.id = dt.tier_id
  WHERE dt.doctor_id = auth.uid();

  -- Default to Free tier if no record found
  IF v_max_clinics IS NULL THEN
    SELECT max_clinics INTO v_max_clinics FROM tiers WHERE id = 'free';
  END IF;

  -- Check Count
  SELECT count(*) INTO v_current_count FROM clinics WHERE doctor_id = auth.uid();
  
  IF v_current_count >= v_max_clinics THEN
    RETURN jsonb_build_object(
      'success', false, 
      'message', 'Clinic limit reached for your tier (' || v_current_count || '/' || v_max_clinics || '). Please upgrade to add more.'
    );
  END IF;

  -- Create Clinic
  INSERT INTO clinics (doctor_id, name, address, phone, location, active_days)
  VALUES (auth.uid(), p_name, p_address, p_phone, p_location, coalesce(p_active_days, '{}'))
  RETURNING id INTO v_clinic_id;

  RETURN jsonb_build_object('success', true, 'clinic_id', v_clinic_id, 'message', 'Clinic created');
END;
$$;


-- 2. Redefine assign_receptionist to check tier limits for staff
CREATE OR REPLACE FUNCTION assign_receptionist(
  p_clinic_id uuid,
  p_receptionist_email text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_doctor_role text;
  v_receptionist_id uuid;
  v_receptionist_role text;
  v_current_staff_count int;
  v_max_staff int;
BEGIN
  -- Check Role
  SELECT role INTO v_doctor_role FROM user_roles WHERE user_id = auth.uid();
  IF v_doctor_role != 'doctor' THEN
    RETURN jsonb_build_object('success', false, 'message', 'Only doctors can assign receptionists');
  END IF;

  -- Verify Clinic Ownership
  IF NOT EXISTS (SELECT 1 FROM clinics WHERE id = p_clinic_id AND doctor_id = auth.uid()) THEN
    RETURN jsonb_build_object('success', false, 'message', 'Clinic not found or not owned by you');
  END IF;

  -- Get Tier Limits for Staff
  SELECT 
    (t.max_receptionists_per_clinic)::int INTO v_max_staff
  FROM doctor_tiers dt
  JOIN tiers t ON t.id = dt.tier_id
  WHERE dt.doctor_id = auth.uid();

  -- Default to Free
  IF v_max_staff IS NULL THEN
    SELECT max_receptionists_per_clinic INTO v_max_staff FROM tiers WHERE id = 'free';
  END IF;

  -- Check Current Staff Count for this clinic
  SELECT count(*) INTO v_current_staff_count 
  FROM clinic_staff 
  WHERE clinic_id = p_clinic_id AND role = 'receptionist';

  IF v_current_staff_count >= v_max_staff THEN
    RETURN jsonb_build_object(
      'success', false, 
      'message', 'Receptionist limit reached for this clinic (' || v_current_staff_count || '/' || v_max_staff || ').'
    );
  END IF;

  -- Proceed with assignment...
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
$$;
