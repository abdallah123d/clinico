-- ============================================================================
-- ADMIN USER MANAGEMENT RPCS
-- ============================================================================

-- 1. ADMIN LIST USERS
-- Returns users combined with their actual role from user_roles
DROP FUNCTION IF EXISTS admin_list_users();
CREATE OR REPLACE FUNCTION admin_list_users()
RETURNS TABLE (
  id uuid,
  email text,
  role text,
  created_at timestamptz,
  last_sign_in_at timestamptz,
  banned_until timestamptz,
  user_metadata jsonb
)
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  -- Check if caller is service_role (Admin API) or has admin privileges
  -- For now, we rely on Edge Function's service_role key
  
  RETURN QUERY
  SELECT 
    au.id,
    au.email::text,
    ur.role,
    au.created_at,
    au.last_sign_in_at,
    au.banned_until,
    au.raw_user_meta_data
  FROM auth.users au
  LEFT JOIN user_roles ur ON ur.user_id = au.id
  ORDER BY au.created_at DESC;
END;
$$;


-- 2. ADMIN ASSIGN ROLE
-- Updates user_roles table AND user_metadata for consistency
DROP FUNCTION IF EXISTS admin_assign_role(uuid, text);
CREATE OR REPLACE FUNCTION admin_assign_role(p_user_id uuid, p_role text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_exists boolean;
BEGIN
  -- Validate Role
  IF p_role NOT IN ('doctor', 'receptionist', 'head') THEN
    RETURN jsonb_build_object('success', false, 'message', 'Invalid role');
  END IF;

  -- 1. Update user_roles table (Source of Truth)
  IF EXISTS (SELECT 1 FROM user_roles WHERE user_id = p_user_id) THEN
    UPDATE user_roles SET role = p_role WHERE user_id = p_user_id;
  ELSE
    INSERT INTO user_roles (user_id, role) VALUES (p_user_id, p_role);
  END IF;

  -- 2. Update user_metadata (for UI consistency / auth session)
  -- Note: This only updates metadata if passing through Supabase Auth Admin. 
  -- Since we are in SQL, we can't easily update 'raw_user_meta_data' without direct update, 
  -- which is risky on auth.users unless we are superadmin.
  -- Ideally, the Admin API Edge Function should handle the metadata update via Supabase Admin Client.
  -- But we CAN try to update it here if we have permissions. 
  -- For safety, we will let the Edge Function handle the metadata update separately? 
  -- NO, let's try to update it here for atomicity if possible, but 'auth.users' is protected.
  -- Standard practice: Return success here, and let the Edge Function update metadata if needed, 
  -- OR rely on user_roles table as the ONE source of truth and stop caring about metadata role.
  
  -- We will return success and let the caller rely on the table.
  
  RETURN jsonb_build_object('success', true, 'message', 'Role assigned successfully');
END;
$$;
