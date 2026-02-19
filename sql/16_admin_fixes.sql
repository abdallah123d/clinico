-- 16_admin_fixes.sql

-- 1. List Subscriptions RPC
DROP FUNCTION IF EXISTS list_subscriptions();

CREATE OR REPLACE FUNCTION list_subscriptions()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  RETURN (
    SELECT coalesce(jsonb_agg(
      jsonb_build_object(
        'doctor_id', u.id,
        'doctor_email', u.email,
        'tier_id', COALESCE(dt.tier_id, 'free'),
        'tier_name', COALESCE(t.name, 'Free'),
        'is_active', COALESCE(dt.is_active, true),
        'trial_ends_at', dt.trial_ends_at,
        'started_at', dt.updated_at
      )
    ), '[]'::jsonb)
    FROM auth.users u
    JOIN user_roles ur ON ur.user_id = u.id AND ur.role = 'doctor'
    LEFT JOIN doctor_tiers dt ON dt.doctor_id = u.id
    LEFT JOIN tiers t ON t.id = COALESCE(dt.tier_id, 'free')
  );
END;
$$;

-- 2. Admin Assign Role RPC
CREATE OR REPLACE FUNCTION admin_assign_role(p_user_id uuid, p_role text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  -- 1. Update public.user_roles
  INSERT INTO user_roles (user_id, role)
  VALUES (p_user_id, p_role)
  ON CONFLICT (user_id)
  DO UPDATE SET role = p_role;

  -- 2. Update auth.users metadata
  UPDATE auth.users
  SET raw_user_meta_data = 
    COALESCE(raw_user_meta_data, '{}'::jsonb) || jsonb_build_object('role', p_role)
  WHERE id = p_user_id;

  RETURN jsonb_build_object('success', true);
END;
$$;

-- 3. Admin List Users RPC (Source of Truth for Roles)
CREATE OR REPLACE FUNCTION admin_list_users()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  RETURN (
    SELECT coalesce(jsonb_agg(
      jsonb_build_object(
        'id', u.id,
        'email', u.email,
        'role', COALESCE(ur.role, 'unassigned'),
        'created_at', u.created_at,
        'last_sign_in_at', u.last_sign_in_at,
        'user_metadata', u.raw_user_meta_data
      ) ORDER BY u.created_at DESC
    ), '[]'::jsonb)
    FROM auth.users u
    LEFT JOIN user_roles ur ON ur.user_id = u.id
  );
END;
$$;
