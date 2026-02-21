-- Update get_user_role to include whatsapp_template
CREATE OR REPLACE FUNCTION get_user_role()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_role text;
  v_clinics jsonb;
BEGIN
  -- Get the user's role
  SELECT role INTO v_role
  FROM user_roles
  WHERE user_id = auth.uid();

  IF v_role IS NULL THEN
    RETURN jsonb_build_object('found', false);
  END IF;

  IF v_role = 'doctor' THEN
    -- Get all clinics owned by doctor
    SELECT coalesce(jsonb_agg(
      jsonb_build_object(
        'id', c.id,
        'name', c.name,
        'address', c.address,
        'phone', c.phone,
        'location', c.location,
        'activeDays', c.active_days,
        'whatsapp_template', c.whatsapp_template
      )
    ), '[]'::jsonb)
    INTO v_clinics
    FROM clinics c
    WHERE c.doctor_id = auth.uid();
  ELSE
    -- Receptionist: get clinics they are assigned to
    SELECT coalesce(jsonb_agg(
      jsonb_build_object(
        'id', c.id,
        'name', c.name,
        'address', c.address,
        'phone', c.phone,
        'location', c.location,
        'active_days', c.active_days,
        'whatsapp_template', c.whatsapp_template,
        'doctorId', c.doctor_id
      )
    ), '[]'::jsonb)
    INTO v_clinics
    FROM clinic_staff cs
    JOIN clinics c ON c.id = cs.clinic_id
    WHERE cs.user_id = auth.uid();
  END IF;

  RETURN jsonb_build_object(
    'found', true,
    'role', v_role,
    'clinics', v_clinics
  );
END;
$$;


-- Update get_doctor_clinics to include whatsapp_template
CREATE OR REPLACE FUNCTION get_doctor_clinics()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  RETURN (
    SELECT coalesce(jsonb_agg(
      jsonb_build_object(
        'id', c.id,
        'name', c.name,
        'address', c.address,
        'phone', c.phone,
        'location', c.location,
        'active_days', c.active_days,
        'whatsapp_template', c.whatsapp_template,
        'created_at', c.created_at
      )
    ), '[]'::jsonb)
    FROM clinics c
    WHERE c.doctor_id = auth.uid()
  );
END;
$$;
