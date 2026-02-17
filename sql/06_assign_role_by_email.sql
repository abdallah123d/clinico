-- Assign a role to a user by their auth ID
CREATE OR REPLACE FUNCTION assign_role_by_id(
  p_user_id uuid,
  p_role text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  -- Validate role
  IF p_role NOT IN ('doctor', 'receptionist', 'head') THEN
    RETURN jsonb_build_object('success', false, 'error', 'Invalid role. Must be doctor, receptionist, or head.');
  END IF;

  -- Check user exists
  IF NOT EXISTS (SELECT 1 FROM auth.users WHERE id = p_user_id) THEN
    RETURN jsonb_build_object('success', false, 'error', 'No user found with this ID.');
  END IF;

  -- Assign the role (upsert)
  INSERT INTO user_roles (user_id, role)
  VALUES (p_user_id, p_role)
  ON CONFLICT (user_id) DO UPDATE SET role = p_role;

  RETURN jsonb_build_object('success', true, 'user_id', p_user_id, 'role', p_role);
END;
$$;
