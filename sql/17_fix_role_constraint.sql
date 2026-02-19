-- 17_fix_role_constraint.sql

-- 1. Drop the restrictive check constraint
ALTER TABLE user_roles DROP CONSTRAINT IF EXISTS user_roles_role_check;

-- 2. Add a new, more permissive constraint (including 'head' and 'admin')
ALTER TABLE user_roles ADD CONSTRAINT user_roles_role_check 
  CHECK (role IN ('doctor', 'receptionist', 'head', 'admin'));

-- 3. Improve admin_assign_role to handle unassignment
CREATE OR REPLACE FUNCTION admin_assign_role(p_user_id uuid, p_role text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  -- If role is 'unassigned' or empty, remove the role
  IF p_role = 'unassigned' OR p_role IS NULL OR p_role = '' THEN
    DELETE FROM user_roles WHERE user_id = p_user_id;
    
    -- Update metadata to remove role
    UPDATE auth.users 
    SET raw_user_meta_data = raw_user_meta_data - 'role' 
    WHERE id = p_user_id;
    
    RETURN jsonb_build_object('success', true, 'message', 'Role removed');
  END IF;

  -- Otherwise, insert or update
  INSERT INTO user_roles (user_id, role)
  VALUES (p_user_id, p_role)
  ON CONFLICT (user_id)
  DO UPDATE SET role = p_role;

  -- Update metadata
  UPDATE auth.users
  SET raw_user_meta_data = 
    COALESCE(raw_user_meta_data, '{}'::jsonb) || jsonb_build_object('role', p_role)
  WHERE id = p_user_id;

  RETURN jsonb_build_object('success', true);
END;
$$;
