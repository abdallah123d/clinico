-- ============================================================================
-- SECURE HEAD ASSIGNMENT RPC
-- ============================================================================

-- Redefine assign_head to check for 'head_role' feature flag
CREATE OR REPLACE FUNCTION assign_head(
  p_clinic_id uuid,
  p_head_email text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_doctor_role text;
  v_head_id uuid;
  v_head_role text;
  v_can_assign boolean;
  v_tier_data jsonb;
BEGIN
  -- 1. Check Role
  SELECT role INTO v_doctor_role FROM user_roles WHERE user_id = auth.uid();
  IF v_doctor_role != 'doctor' THEN
    RETURN jsonb_build_object('success', false, 'message', 'Only doctors can assign heads');
  END IF;

  -- 2. Check Feature Flag (Head Role)
  -- We use the get_doctor_tier function logic inline or call it if available.
  -- Calling get_doctor_tier() is cleaner but might be slower. Let's query directly for speed.
  SELECT 
    COALESCE((t.features->>'head_role')::boolean, false) INTO v_can_assign
  FROM doctor_tiers dt
  JOIN tiers t ON t.id = dt.tier_id
  WHERE dt.doctor_id = auth.uid();

  -- Apply overrides
  IF EXISTS (SELECT 1 FROM feature_flags WHERE doctor_id = auth.uid() AND feature_key = 'head_role' AND is_enabled = true) THEN
    v_can_assign := true;
  ELSIF EXISTS (SELECT 1 FROM feature_flags WHERE doctor_id = auth.uid() AND feature_key = 'head_role' AND is_enabled = false) THEN
    v_can_assign := false;
  END IF;

  -- Default to Free tier if no record (which is disabled now)
  IF v_can_assign IS NULL THEN
    v_can_assign := false; 
  END IF;

  IF v_can_assign = false THEN
    RETURN jsonb_build_object('success', false, 'message', 'Your current tier does not support assigning Heads. Please upgrade.');
  END IF;

  -- 3. Verify Clinic Ownership
  IF NOT EXISTS (SELECT 1 FROM clinics WHERE id = p_clinic_id AND doctor_id = auth.uid()) THEN
    RETURN jsonb_build_object('success', false, 'message', 'Clinic not found or not owned by you');
  END IF;

  -- 4. Find User
  SELECT id INTO v_head_id FROM auth.users WHERE email = p_head_email;
  IF v_head_id IS NULL THEN
    RETURN jsonb_build_object('success', false, 'message', 'User not found. They must sign up first.');
  END IF;

  -- 5. Check/Assign Role
  SELECT role INTO v_head_role FROM user_roles WHERE user_id = v_head_id;
  IF v_head_role IS NULL THEN
    INSERT INTO user_roles (user_id, role) VALUES (v_head_id, 'head');
  ELSIF v_head_role != 'head' THEN
    RETURN jsonb_build_object('success', false, 'message', 'This user already has the role: ' || v_head_role);
  END IF;

  -- 6. Assign to Clinic
  INSERT INTO head_clinics (clinic_id, user_id)
  VALUES (p_clinic_id, v_head_id)
  ON CONFLICT (user_id, clinic_id) DO NOTHING;

  RETURN jsonb_build_object('success', true, 'message', 'Head assigned to clinic');
END;
$$;
