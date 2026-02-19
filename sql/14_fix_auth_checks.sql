-- ============================================================================
-- FIX AUTHENTICATION CHECKS IN RPCS
-- ============================================================================

-- 1. Fix create_clinic (Robust null checks)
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
  v_uid uuid;
  v_role text;
  v_clinic_id uuid;
  v_current_count int;
  v_max_clinics int;
BEGIN
  v_uid := auth.uid();
  
  -- Check Auth
  IF v_uid IS NULL THEN
    RETURN jsonb_build_object('success', false, 'message', 'Not authenticated');
  END IF;

  -- Check Role
  SELECT role INTO v_role FROM user_roles WHERE user_id = v_uid;
  
  IF v_role IS NULL OR v_role != 'doctor' THEN
    RETURN jsonb_build_object('success', false, 'message', 'Only doctors can create clinics');
  END IF;

  -- Get Tier Limits
  SELECT 
    (t.max_clinics)::int INTO v_max_clinics
  FROM doctor_tiers dt
  JOIN tiers t ON t.id = dt.tier_id
  WHERE dt.doctor_id = v_uid;

  -- Default to Free tier if no record found
  IF v_max_clinics IS NULL THEN
    SELECT max_clinics INTO v_max_clinics FROM tiers WHERE id = 'free';
  END IF;

  -- Check Count
  SELECT count(*) INTO v_current_count FROM clinics WHERE doctor_id = v_uid;
  
  IF v_current_count >= v_max_clinics THEN
    RETURN jsonb_build_object(
      'success', false, 
      'message', 'Clinic limit reached for your tier (' || v_current_count || '/' || v_max_clinics || '). Please upgrade to add more.'
    );
  END IF;

  -- Create Clinic
  INSERT INTO clinics (doctor_id, name, address, phone, location, active_days)
  VALUES (v_uid, p_name, p_address, p_phone, p_location, coalesce(p_active_days, '{}'))
  RETURNING id INTO v_clinic_id;

  RETURN jsonb_build_object('success', true, 'clinic_id', v_clinic_id, 'message', 'Clinic created');
END;
$$;


-- 2. Fix assign_head (Robust null checks)
CREATE OR REPLACE FUNCTION assign_head(
  p_clinic_id uuid,
  p_head_email text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_uid uuid;
  v_doctor_role text;
  v_head_id uuid;
  v_head_role text;
  v_can_assign boolean;
BEGIN
  v_uid := auth.uid();
  
  -- Check Auth
  IF v_uid IS NULL THEN
    RETURN jsonb_build_object('success', false, 'message', 'Not authenticated');
  END IF;

  -- Check Role
  SELECT role INTO v_doctor_role FROM user_roles WHERE user_id = v_uid;
  
  IF v_doctor_role IS NULL OR v_doctor_role != 'doctor' THEN
    RETURN jsonb_build_object('success', false, 'message', 'Only doctors can assign heads');
  END IF;

  -- Check Feature Flag
  SELECT 
    COALESCE((t.features->>'head_role')::boolean, false) INTO v_can_assign
  FROM doctor_tiers dt
  JOIN tiers t ON t.id = dt.tier_id
  WHERE dt.doctor_id = v_uid;

  -- Apply overrides
  IF EXISTS (SELECT 1 FROM feature_flags WHERE doctor_id = v_uid AND feature_key = 'head_role' AND is_enabled = true) THEN
    v_can_assign := true;
  ELSIF EXISTS (SELECT 1 FROM feature_flags WHERE doctor_id = v_uid AND feature_key = 'head_role' AND is_enabled = false) THEN
    v_can_assign := false;
  END IF;

  IF v_can_assign IS NULL THEN v_can_assign := false; END IF;

  IF v_can_assign = false THEN
    RETURN jsonb_build_object('success', false, 'message', 'Your current tier does not support assigning Heads. Please upgrade.');
  END IF;

  -- Verify Clinic Ownership
  IF NOT EXISTS (SELECT 1 FROM clinics WHERE id = p_clinic_id AND doctor_id = v_uid) THEN
    RETURN jsonb_build_object('success', false, 'message', 'Clinic not found or not owned by you');
  END IF;

  -- Find User
  SELECT id INTO v_head_id FROM auth.users WHERE email = p_head_email;
  IF v_head_id IS NULL THEN
    RETURN jsonb_build_object('success', false, 'message', 'User not found. They must sign up first.');
  END IF;

  -- Check/Assign Role
  SELECT role INTO v_head_role FROM user_roles WHERE user_id = v_head_id;
  IF v_head_role IS NULL THEN
    INSERT INTO user_roles (user_id, role) VALUES (v_head_id, 'head');
  ELSIF v_head_role != 'head' THEN
    RETURN jsonb_build_object('success', false, 'message', 'This user already has the role: ' || v_head_role);
  END IF;

  -- Assign to Clinic
  INSERT INTO head_clinics (clinic_id, user_id)
  VALUES (p_clinic_id, v_head_id)
  ON CONFLICT (user_id, clinic_id) DO NOTHING;

  RETURN jsonb_build_object('success', true, 'message', 'Head assigned to clinic');
END;
$$;
