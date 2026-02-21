CREATE OR REPLACE FUNCTION update_clinic_whatsapp_template(
  p_clinic_id uuid,
  p_template text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_is_authorized boolean := false;
BEGIN
  -- 1. Check if the current user is the doctor who owns the clinic
  SELECT EXISTS (
    SELECT 1 FROM clinics 
    WHERE id = p_clinic_id AND doctor_id = auth.uid()
  ) INTO v_is_authorized;

  -- 2. If not the doctor, check if the user is clinic staff (e.g. receptionist)
  IF NOT v_is_authorized THEN
    SELECT EXISTS (
      SELECT 1 FROM clinic_staff 
      WHERE clinic_id = p_clinic_id AND user_id = auth.uid()
    ) INTO v_is_authorized;
  END IF;

  -- 3. Block unauthorized access
  IF NOT v_is_authorized THEN
    RETURN jsonb_build_object('success', false, 'message', 'Unauthorized. You do not have permission to update this clinic.');
  END IF;

  -- 4. Update the template
  UPDATE clinics
  SET whatsapp_template = p_template
  WHERE id = p_clinic_id;

  RETURN jsonb_build_object('success', true, 'message', 'WhatsApp template updated');
END;
$$;
