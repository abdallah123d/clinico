-- Update get_appointments_for_role to support date filtering
DROP FUNCTION IF EXISTS get_appointments_for_role(text, uuid, uuid, date);
DROP FUNCTION IF EXISTS get_appointments_for_role(text, uuid, uuid);
CREATE OR REPLACE FUNCTION get_appointments_for_role(
  p_role text,
  p_doctor_id uuid DEFAULT NULL,
  p_clinic_id uuid DEFAULT NULL,
  p_date date DEFAULT CURRENT_DATE
)
RETURNS TABLE (
  id bigint,
  patient_id bigint,
  doctor_id uuid,
  clinic_id uuid,
  visit_date text,
  status text,
  pateint_name text,
  phone_number text,
  money_paid text
)
LANGUAGE plpgsql
SECURITY DEFINER
AS $fn$
DECLARE
  v_start_date timestamptz;
  v_end_date timestamptz;
BEGIN
  -- Filter by the specific date (all day)
  v_start_date := date_trunc('day', p_date);
  v_end_date := v_start_date + interval '1 day';

  RETURN QUERY
  SELECT
    a.id,
    a.patient_id,
    a.doctor_id,
    a.clinic_id,
    to_char(a.visit_date, 'DD/MM/YYYY HH12:MI AM') as visit_date,
    a.status,
    a.pateint_name,
    a.phone_number,
    a.money_paid
  FROM appointments a
  WHERE
    a.visit_date >= v_start_date AND a.visit_date < v_end_date
    AND (
      -- Doctor: Own appointments
      (p_role = 'doctor' AND a.doctor_id = auth.uid())
      OR
      -- Receptionist: Assigned clinics
      (p_role = 'receptionist' AND EXISTS (
        SELECT 1 FROM clinic_staff cs WHERE cs.user_id = auth.uid() AND cs.clinic_id = a.clinic_id
      ))
      OR
      -- Head: Managed clinics
      (p_role = 'head' AND EXISTS (
        SELECT 1 FROM head_clinics hc WHERE hc.user_id = auth.uid() AND hc.clinic_id = a.clinic_id
      ))
    )
    AND (p_clinic_id IS NULL OR a.clinic_id = p_clinic_id)
  ORDER BY a.visit_date ASC;
END;
$fn$;
