-- ============================================================================
-- FIX: Update assign_head and assign_receptionist to use correct tables
-- ============================================================================

-- 1. Fix assign_head: Use subscription_tiers/doctor_subscriptions and 'head_role_access' key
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
  -- FIX: Changed doctor_tiers -> doctor_subscriptions, tiers -> subscription_tiers
  -- FIX: Changed head_role -> head_role_access
  SELECT 
    COALESCE((t.features->>'head_role_access')::boolean, false) INTO v_can_assign
  FROM doctor_subscriptions dt
  JOIN subscription_tiers t ON t.id = dt.tier_id
  WHERE dt.doctor_id = v_uid;

  -- Apply overrides (checking both keys just in case, prioritizing explicit override)
  IF EXISTS (SELECT 1 FROM feature_flags WHERE doctor_id = v_uid AND feature_key = 'head_role_access' AND is_enabled = true) THEN
    v_can_assign := true;
  ELSIF EXISTS (SELECT 1 FROM feature_flags WHERE doctor_id = v_uid AND feature_key = 'head_role_access' AND is_enabled = false) THEN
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

  -- Auto-confirm Email
  UPDATE auth.users SET email_confirmed_at = now() WHERE id = v_head_id AND email_confirmed_at IS NULL;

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


-- 2. Fix assign_receptionist: Use correct tables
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
  -- FIX: Changed doctor_tiers -> doctor_subscriptions, tiers -> subscription_tiers
  SELECT 
    (t.max_receptionists_per_clinic)::int INTO v_max_staff
  FROM doctor_subscriptions dt
  JOIN subscription_tiers t ON t.id = dt.tier_id
  WHERE dt.doctor_id = auth.uid();

  -- Default to Free (if user has no subscription record)
  IF v_max_staff IS NULL THEN
    SELECT max_receptionists_per_clinic INTO v_max_staff FROM subscription_tiers WHERE id = 'free';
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

  -- Auto-confirm Email 
  UPDATE auth.users SET email_confirmed_at = now() WHERE id = v_receptionist_id AND email_confirmed_at IS NULL;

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
