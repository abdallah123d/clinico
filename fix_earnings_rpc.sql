-- Single quote version to avoid parser issues with $$
CREATE OR REPLACE FUNCTION get_doctor_earnings(p_period text, p_date date DEFAULT CURRENT_DATE)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
AS '
DECLARE
  v_total numeric := 0;
  v_start_date timestamptz;
  v_end_date timestamptz;
BEGIN
  IF p_period = ''day'' THEN
    v_start_date := date_trunc(''day'', p_date);
    v_end_date := v_start_date + interval ''1 day'';
  ELSIF p_period = ''month'' THEN
    v_start_date := date_trunc(''month'', p_date);
    v_end_date := v_start_date + interval ''1 month'';
  ELSIF p_period = ''year'' THEN
    v_start_date := date_trunc(''year'', p_date);
    v_end_date := v_start_date + interval ''1 year'';
  ELSE
    v_start_date := ''2000-01-01''::timestamptz;
    v_end_date := now() + interval ''100 years'';
  END IF;

  SELECT coalesce(sum(
    CASE 
      WHEN split_part(coalesce(a.checkout, ''0''), '' '', 1) ~ ''^[0-9\.]+$'' 
      THEN split_part(coalesce(a.checkout, ''0''), '' '', 1)::numeric 
      ELSE 0 
    END
  ), 0)
  INTO v_total
  FROM appointments a
  JOIN patient_encounters pe ON pe.patient_id = a.patient_id
  WHERE pe.doctor_id = auth.uid()
  AND a.status IN (''confirmed'', ''completed'')
  AND pe.encounter_date >= v_start_date 
  AND pe.encounter_date < v_end_date
  AND a.visit_date::date = pe.encounter_date::date;

  RETURN jsonb_build_object(''period'', p_period, ''total'', v_total, ''start_date'', v_start_date);
END;
';
