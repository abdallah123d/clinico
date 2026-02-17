-- ============================================================================
-- HEAD ROLE MIGRATION SCRIPT
-- Run this on your existing database to add the Head role feature.
-- ============================================================================

-- 1. Update user_roles CHECK constraint to allow 'head' role
ALTER TABLE user_roles DROP CONSTRAINT IF EXISTS user_roles_role_check;
ALTER TABLE user_roles ADD CONSTRAINT user_roles_role_check CHECK (role IN ('doctor', 'receptionist', 'head'));

-- 2. Create head_clinics table
CREATE TABLE IF NOT EXISTS head_clinics (
  id            uuid        DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id       uuid        REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  clinic_id     uuid        REFERENCES clinics(id) ON DELETE CASCADE NOT NULL,
  created_at    timestamptz DEFAULT now(),
  UNIQUE(user_id, clinic_id)
);

ALTER TABLE head_clinics ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Heads can view own assignments"
  ON head_clinics FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Doctors can view heads of own clinics"
  ON head_clinics FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM clinics c
      WHERE c.id = head_clinics.clinic_id
      AND c.doctor_id = auth.uid()
    )
  );

CREATE POLICY "Doctors can insert heads for own clinics"
  ON head_clinics FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM clinics c
      WHERE c.id = head_clinics.clinic_id
      AND c.doctor_id = auth.uid()
    )
  );

CREATE POLICY "Doctors can delete heads from own clinics"
  ON head_clinics FOR DELETE
  USING (
    EXISTS (
      SELECT 1 FROM clinics c
      WHERE c.id = head_clinics.clinic_id
      AND c.doctor_id = auth.uid()
    )
  );


-- 3. Update get_user_role() to support 'head' role
CREATE OR REPLACE FUNCTION get_user_role()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
AS $fn$
DECLARE
  v_role text;
  v_clinics jsonb;
BEGIN
  SELECT role INTO v_role FROM user_roles WHERE user_id = auth.uid();

  IF v_role IS NULL THEN
    RETURN jsonb_build_object('found', false);
  END IF;

  IF v_role = 'doctor' THEN
    SELECT coalesce(jsonb_agg(jsonb_build_object(
      'id', c.id, 'name', c.name, 'address', c.address,
      'phone', c.phone, 'location', c.location, 'active_days', c.active_days
    )), '[]'::jsonb) INTO v_clinics
    FROM clinics c WHERE c.doctor_id = auth.uid();
  ELSIF v_role = 'head' THEN
    SELECT coalesce(jsonb_agg(jsonb_build_object(
      'id', c.id, 'name', c.name, 'address', c.address,
      'phone', c.phone, 'location', c.location, 'active_days', c.active_days,
      'doctorId', c.doctor_id
    )), '[]'::jsonb) INTO v_clinics
    FROM head_clinics hc JOIN clinics c ON c.id = hc.clinic_id
    WHERE hc.user_id = auth.uid();
  ELSE
    SELECT coalesce(jsonb_agg(jsonb_build_object(
      'id', c.id, 'name', c.name, 'address', c.address,
      'phone', c.phone, 'location', c.location, 'active_days', c.active_days,
      'doctorId', c.doctor_id
    )), '[]'::jsonb) INTO v_clinics
    FROM clinic_staff cs JOIN clinics c ON c.id = cs.clinic_id
    WHERE cs.user_id = auth.uid();
  END IF;

  RETURN jsonb_build_object('found', true, 'role', v_role, 'clinics', v_clinics);
END;
$fn$;


-- 4. Update get_patient_records() — add head authorization
DROP FUNCTION IF EXISTS get_patient_records(uuid,bigint,date,text,uuid);
CREATE OR REPLACE FUNCTION get_patient_records(
  p_doctor_id uuid DEFAULT NULL, p_patient_id bigint DEFAULT NULL,
  p_date date DEFAULT NULL, p_phone_number text DEFAULT NULL,
  p_clinic_id uuid DEFAULT NULL
)
RETURNS TABLE (
  id bigint, patient_id bigint, doctor_id uuid,
  medications text, history text, instructions text, status text,
  encounter_date text, phone_number text,
  created_at text, updated_at timestamptz,
  patient_name text, clinic_id uuid
)
LANGUAGE plpgsql SECURITY DEFINER AS $fn$
BEGIN
  RETURN QUERY
  SELECT pe.id, pe.patient_id, pe.doctor_id, pe.medications, pe.history, pe.instructions, pe.status,
    to_char(pe.encounter_date, 'YYYY-MM-DD HH12:MI AM') as encounter_date,
    pe.phone_number,
    to_char(pe.created_at, 'YYYY-MM-DD HH12:MI AM') as created_at,
    pe.updated_at,
    (SELECT a.pateint_name FROM appointments a WHERE a.patient_id = pe.patient_id ORDER BY a.visit_date DESC LIMIT 1) AS patient_name,
    pe.clinic_id
  FROM patient_encounters pe
  WHERE
  -- Enforce Security: Doctor (owner), Staff, OR Head
  (
    pe.doctor_id = auth.uid()
    OR EXISTS (
      SELECT 1 FROM clinic_staff cs
      WHERE cs.user_id = auth.uid() AND cs.clinic_id = pe.clinic_id
    )
    OR EXISTS (
      SELECT 1 FROM head_clinics hc
      WHERE hc.user_id = auth.uid() AND hc.clinic_id = pe.clinic_id
    )
  )
  AND (p_doctor_id IS NULL OR pe.doctor_id = p_doctor_id)
  AND (p_clinic_id IS NULL OR pe.clinic_id = p_clinic_id)
  AND (
    (p_patient_id IS NOT NULL AND pe.patient_id = p_patient_id) OR
    (p_date IS NOT NULL AND pe.encounter_date::date = p_date) OR
    (p_phone_number IS NOT NULL AND pe.phone_number ILIKE '%' || p_phone_number || '%')
  )
  ORDER BY pe.encounter_date DESC;
END; $fn$;


-- 5. Update get_doctor_earnings() — add head authorization
-- Drop ALL old overloads first to avoid PostgREST PGRST203 ambiguity
DROP FUNCTION IF EXISTS get_doctor_earnings(uuid, text, date);
DROP FUNCTION IF EXISTS get_doctor_earnings(text, date, uuid);
CREATE OR REPLACE FUNCTION get_doctor_earnings(
  p_clinic_id uuid DEFAULT NULL,
  p_period text DEFAULT 'day',
  p_date date DEFAULT CURRENT_DATE
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
AS $fn$
DECLARE
  v_total numeric := 0;
  v_start_date timestamptz;
  v_end_date timestamptz;
BEGIN
  IF p_period = 'day' THEN
    v_start_date := date_trunc('day', p_date);
    v_end_date := v_start_date + interval '1 day';
  ELSIF p_period = 'month' THEN
    v_start_date := date_trunc('month', p_date);
    v_end_date := v_start_date + interval '1 month';
  ELSIF p_period = 'year' THEN
    v_start_date := date_trunc('year', p_date);
    v_end_date := v_start_date + interval '1 year';
  ELSE
    v_start_date := '2000-01-01'::timestamptz;
    v_end_date := now() + interval '100 years';
  END IF;

  SELECT coalesce(sum(
    CASE
      WHEN NULLIF(regexp_replace(a.money_paid, '[^0-9.]', '', 'g'), '') IS NOT NULL
      THEN regexp_replace(a.money_paid, '[^0-9.]', '', 'g')::numeric
      ELSE 0
    END
  ), 0) INTO v_total
  FROM appointments a
  JOIN clinics c ON c.id = a.clinic_id
  WHERE (
    c.doctor_id = auth.uid()
    OR EXISTS (SELECT 1 FROM clinic_staff cs2 WHERE cs2.user_id = auth.uid() AND cs2.clinic_id = c.id)
    OR EXISTS (SELECT 1 FROM head_clinics hc WHERE hc.user_id = auth.uid() AND hc.clinic_id = c.id)
  )
  AND a.status IN ('confirmed', 'completed')
  AND a.visit_date >= v_start_date AND a.visit_date < v_end_date
  AND (p_clinic_id IS NULL OR a.clinic_id = p_clinic_id);

  RETURN jsonb_build_object('period', p_period, 'total', v_total, 'start_date', v_start_date);
END;
$fn$;


-- 6. New RPC: assign_head (Doctor assigns Head by email)
CREATE OR REPLACE FUNCTION assign_head(
  p_clinic_id uuid,
  p_head_email text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
AS $fn$
DECLARE
  v_doctor_role text;
  v_head_id uuid;
  v_head_role text;
BEGIN
  SELECT role INTO v_doctor_role FROM user_roles WHERE user_id = auth.uid();
  IF v_doctor_role != 'doctor' THEN
    RETURN jsonb_build_object('success', false, 'message', 'Only doctors can assign heads');
  END IF;

  IF NOT EXISTS (SELECT 1 FROM clinics WHERE id = p_clinic_id AND doctor_id = auth.uid()) THEN
    RETURN jsonb_build_object('success', false, 'message', 'Clinic not found or not owned by you');
  END IF;

  SELECT id INTO v_head_id FROM auth.users WHERE email = p_head_email;
  IF v_head_id IS NULL THEN
    RETURN jsonb_build_object('success', false, 'message', 'User not found. They must sign up first.');
  END IF;

  SELECT role INTO v_head_role FROM user_roles WHERE user_id = v_head_id;
  IF v_head_role IS NULL THEN
    INSERT INTO user_roles (user_id, role) VALUES (v_head_id, 'head');
  ELSIF v_head_role != 'head' THEN
    RETURN jsonb_build_object('success', false, 'message', 'This user already has the role: ' || v_head_role);
  END IF;

  INSERT INTO head_clinics (clinic_id, user_id)
  VALUES (p_clinic_id, v_head_id)
  ON CONFLICT (user_id, clinic_id) DO NOTHING;

  RETURN jsonb_build_object('success', true, 'message', 'Head assigned to clinic');
END;
$fn$;


-- 7. New RPC: get_clinic_heads (Doctor views heads per clinic)
CREATE OR REPLACE FUNCTION get_clinic_heads(p_clinic_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
AS $fn$
DECLARE
  v_result jsonb;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM clinics WHERE id = p_clinic_id AND doctor_id = auth.uid()) THEN
    RETURN '[]'::jsonb;
  END IF;

  SELECT coalesce(jsonb_agg(jsonb_build_object(
    'id', hc.id,
    'user_id', hc.user_id,
    'email', u.email,
    'created_at', to_char(hc.created_at, 'YYYY-MM-DD HH12:MI AM')
  )), '[]'::jsonb) INTO v_result
  FROM head_clinics hc
  JOIN auth.users u ON u.id = hc.user_id
  WHERE hc.clinic_id = p_clinic_id;

  RETURN v_result;
END;
$fn$;


-- 8. New RPC: remove_clinic_head (Doctor removes head)
CREATE OR REPLACE FUNCTION remove_clinic_head(p_clinic_id uuid, p_user_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
AS $fn$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM clinics WHERE id = p_clinic_id AND doctor_id = auth.uid()) THEN
    RETURN jsonb_build_object('success', false, 'message', 'Clinic not found or not owned by you');
  END IF;

  DELETE FROM head_clinics WHERE clinic_id = p_clinic_id AND user_id = p_user_id;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'message', 'Head not found in this clinic');
  END IF;

  RETURN jsonb_build_object('success', true, 'message', 'Head removed from clinic');
END;
$fn$;


-- 9. New RPC: get_clinic_patient_count (day/month/year counts)
DROP FUNCTION IF EXISTS get_clinic_patient_count(uuid,text,date);
CREATE OR REPLACE FUNCTION get_clinic_patient_count(
  p_clinic_id uuid,
  p_period text DEFAULT 'day',
  p_date date DEFAULT CURRENT_DATE
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
AS $fn$
DECLARE
  v_count bigint := 0;
  v_start_date timestamptz;
  v_end_date timestamptz;
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM clinics c WHERE c.id = p_clinic_id AND (
      c.doctor_id = auth.uid()
      OR EXISTS (SELECT 1 FROM clinic_staff cs WHERE cs.user_id = auth.uid() AND cs.clinic_id = c.id)
      OR EXISTS (SELECT 1 FROM head_clinics hc WHERE hc.user_id = auth.uid() AND hc.clinic_id = c.id)
    )
  ) THEN
    RETURN jsonb_build_object('count', 0, 'period', p_period);
  END IF;

  IF p_period = 'day' THEN
    v_start_date := date_trunc('day', p_date);
    v_end_date := v_start_date + interval '1 day';
  ELSIF p_period = 'month' THEN
    v_start_date := date_trunc('month', p_date);
    v_end_date := v_start_date + interval '1 month';
  ELSIF p_period = 'year' THEN
    v_start_date := date_trunc('year', p_date);
    v_end_date := v_start_date + interval '1 year';
  ELSE
    v_start_date := '2000-01-01'::timestamptz;
    v_end_date := now() + interval '100 years';
  END IF;

  SELECT count(*) INTO v_count
  FROM appointments a
  WHERE a.clinic_id = p_clinic_id
  AND a.visit_date >= v_start_date AND a.visit_date < v_end_date;

  RETURN jsonb_build_object('count', v_count, 'period', p_period, 'start_date', v_start_date);
END;
$fn$;
