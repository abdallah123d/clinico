-- ============================================================================
-- ADMIN SUBSCRIPTION MANAGEMENT RPCS
-- ============================================================================

-- 1. LIST SUBSCRIPTIONS
-- Returns all doctors with their current tier and trial status
DROP FUNCTION IF EXISTS list_subscriptions();
CREATE OR REPLACE FUNCTION list_subscriptions()
RETURNS TABLE (
  doctor_id uuid,
  doctor_email text,
  doctor_name text,
  tier_id text,
  tier_name text,
  is_trial boolean,
  trial_ends_at timestamptz,
  is_active boolean,
  features jsonb
)
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  -- Check if caller is service_role (Admin API) or has specific admin claim
  -- For now we rely on the Edge Function's service_role key to bypass RLS,
  -- but this function should be callable by the admin user.
  
  RETURN QUERY
  SELECT 
    au.id AS doctor_id,
    au.email::text AS doctor_email,
    ddn.display_name AS doctor_name,
    COALESCE(dt.tier_id, 'free') AS tier_id,
    COALESCE(t.name, 'Free') AS tier_name,
    COALESCE(dt.is_trial, false) AS is_trial,
    dt.trial_ends_at,
    COALESCE(dt.is_active, true) AS is_active,
    (
      SELECT jsonb_object_agg(ff.feature_key, ff.is_enabled)
      FROM feature_flags ff
      WHERE ff.doctor_id = au.id
    ) AS features
  FROM auth.users au
  JOIN user_roles ur ON ur.user_id = au.id AND ur.role = 'doctor'
  LEFT JOIN doctor_tiers dt ON dt.doctor_id = au.id
  LEFT JOIN tiers t ON t.id = dt.tier_id
  LEFT JOIN doctor_display_names ddn ON ddn.doctor_id = au.id;
END;
$$;


-- 2. UPDATE SUBSCRIPTION
-- Updates a doctor's tier
DROP FUNCTION IF EXISTS update_subscription(uuid, text);
CREATE OR REPLACE FUNCTION update_subscription(p_doctor_id uuid, p_tier_id text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM tiers WHERE id = p_tier_id) THEN
    RETURN jsonb_build_object('success', false, 'message', 'Invalid tier ID');
  END IF;

  INSERT INTO doctor_tiers (doctor_id, tier_id, updated_at)
  VALUES (p_doctor_id, p_tier_id, now())
  ON CONFLICT (doctor_id) DO UPDATE SET
    tier_id = EXCLUDED.tier_id,
    updated_at = now();

  RETURN jsonb_build_object('success', true, 'message', 'Subscription updated');
END;
$$;


-- 3. START TRIAL
-- Starts a trial for a doctor
DROP FUNCTION IF EXISTS start_trial(uuid, int);
CREATE OR REPLACE FUNCTION start_trial(p_doctor_id uuid, p_days int)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  INSERT INTO doctor_tiers (doctor_id, is_trial, trial_ends_at, updated_at)
  VALUES (p_doctor_id, true, now() + (p_days || ' days')::interval, now())
  ON CONFLICT (doctor_id) DO UPDATE SET
    is_trial = true,
    trial_ends_at = now() + (p_days || ' days')::interval,
    updated_at = now();

  RETURN jsonb_build_object('success', true, 'message', 'Trial started');
END;
$$;


-- 4. TOGGLE FEATURE
-- Overrides a feature flag
DROP FUNCTION IF EXISTS toggle_feature(uuid, text, boolean);
CREATE OR REPLACE FUNCTION toggle_feature(p_doctor_id uuid, p_feature_key text, p_enabled boolean)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  INSERT INTO feature_flags (doctor_id, feature_key, is_enabled, updated_at)
  VALUES (p_doctor_id, p_feature_key, p_enabled, now())
  ON CONFLICT (doctor_id, feature_key) DO UPDATE SET
    is_enabled = EXCLUDED.is_enabled,
    updated_at = now();

  RETURN jsonb_build_object('success', true, 'message', 'Feature flag updated');
END;
$$;
