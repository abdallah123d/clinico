-- ============================================================================
-- HEAD DASHBOARD ANALYTICS
-- ============================================================================

-- Function to get comprehensive analytics for a clinic
CREATE OR REPLACE FUNCTION get_clinic_analytics(
  p_clinic_id uuid,
  p_info_period text DEFAULT '30_days' -- '7_days', '30_days', 'This Year'
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_start_date timestamptz;
  v_revenue_trend jsonb;
  v_status_breakdown jsonb;
  v_peak_hours jsonb;
  v_total_revenue numeric := 0;
  v_total_appointments int := 0;
  v_cancelled_appointments int := 0;
  v_avg_daily_revenue numeric := 0;
  v_cancellation_rate numeric := 0;
  v_days_count int := 30;
BEGIN
  -- 1. Security Check
  IF NOT EXISTS (
    SELECT 1 FROM clinics c WHERE c.id = p_clinic_id AND (
      c.doctor_id = auth.uid()
      OR EXISTS (SELECT 1 FROM head_clinics hc WHERE hc.user_id = auth.uid() AND hc.clinic_id = c.id)
      OR EXISTS (SELECT 1 FROM clinic_staff cs WHERE cs.user_id = auth.uid() AND cs.clinic_id = c.id) -- Allow staff to see? Maybe.
    )
  ) THEN
    RETURN jsonb_build_object('success', false, 'message', 'Access denied');
  END IF;

  -- 2. Determine Date Range
  IF p_info_period = '7_days' THEN
    v_start_date := now() - interval '7 days';
    v_days_count := 7;
  ELSIF p_info_period = '90_days' THEN
      v_start_date := now() - interval '90 days';
      v_days_count := 90;
  ELSIF p_info_period = 'year' THEN
      v_start_date := date_trunc('year', now());
      v_days_count := extract(doy from now())::int; -- Days so far this year
  ELSE -- Default 30 days
    v_start_date := now() - interval '30 days';
    v_days_count := 30;
  END IF;

  -- 3. Revenue Trend (Daily)
  -- We aggregate by day. Note: 'money_paid' is text, needs cleaning.
  SELECT jsonb_agg(
    jsonb_build_object(
      'date', to_char(day_series, 'YYYY-MM-DD'),
      'revenue', COALESCE(daily_rev, 0),
      'appointments', COALESCE(daily_count, 0)
    )
  ) INTO v_revenue_trend
  FROM generate_series(v_start_date::date, CURRENT_DATE, '1 day'::interval) day_series
  LEFT JOIN (
    SELECT
      visit_date::date as v_date,
      SUM(
        CASE
          WHEN NULLIF(regexp_replace(money_paid, '[^0-9.]', '', 'g'), '') IS NOT NULL
          THEN regexp_replace(money_paid, '[^0-9.]', '', 'g')::numeric
          ELSE 0
        END
      ) as daily_rev,
      COUNT(*) as daily_count
    FROM appointments
    WHERE clinic_id = p_clinic_id
      AND visit_date >= v_start_date
      AND status IN ('completed', 'confirmed') -- Only count revenue for real apts
    GROUP BY 1
  ) data ON day_series::date = data.v_date;
  
  -- Calculate Total Revenue in Period
    SELECT
      SUM(
        CASE
          WHEN NULLIF(regexp_replace(money_paid, '[^0-9.]', '', 'g'), '') IS NOT NULL
          THEN regexp_replace(money_paid, '[^0-9.]', '', 'g')::numeric
          ELSE 0
        END
      ),
      COUNT(*)
    INTO v_total_revenue, v_total_appointments
    FROM appointments
    WHERE clinic_id = p_clinic_id
      AND visit_date >= v_start_date
      AND status IN ('completed', 'confirmed');

  v_total_revenue := COALESCE(v_total_revenue, 0);
  
  IF v_days_count > 0 THEN
      v_avg_daily_revenue := round(v_total_revenue / v_days_count, 2);
  END IF;


  -- 4. Appointment Status Breakdown
  SELECT jsonb_agg(
    jsonb_build_object(
      'name', status, -- e.g. 'completed', 'cancelled', 'pending'
      'value', count
    )
  ) INTO v_status_breakdown
  FROM (
    SELECT status, COUNT(*) as count
    FROM appointments
    WHERE clinic_id = p_clinic_id
      AND visit_date >= v_start_date
    GROUP BY status
  ) t;

  -- Calculate Cancellation Rate
  SELECT COUNT(*) INTO v_cancelled_appointments
  FROM appointments
  WHERE clinic_id = p_clinic_id
    AND visit_date >= v_start_date
    AND status = 'cancelled';
    
  v_cancelled_appointments := COALESCE(v_cancelled_appointments, 0);
  
  -- Total including cancelled for rate calc
  DECLARE
      v_all_apts_count int;
  BEGIN
      SELECT COUNT(*) INTO v_all_apts_count 
      FROM appointments 
      WHERE clinic_id = p_clinic_id AND visit_date >= v_start_date;
      
      IF v_all_apts_count > 0 THEN
          v_cancellation_rate := round((v_cancelled_appointments::numeric / v_all_apts_count::numeric) * 100, 1);
      ELSE
          v_cancellation_rate := 0;
      END IF;
  END;


  -- 5. Peak Hours (Heatmap data)
  -- Extract hour from visit_date
  SELECT jsonb_agg(
    jsonb_build_object(
      'hour', hr,
      'appointments', COALESCE(cnt, 0)
    ) ORDER BY hr
  ) INTO v_peak_hours
  FROM generate_series(8, 22) hr -- Assume clinic hours ~8am to 10pm usually
  LEFT JOIN (
    SELECT
      EXTRACT(HOUR FROM visit_date)::int as host_hour,
      COUNT(*) as cnt
    FROM appointments
    WHERE clinic_id = p_clinic_id
      AND visit_date >= v_start_date
    GROUP BY 1
  ) data ON hr = data.host_hour;


  -- Return Composite Object
  RETURN jsonb_build_object(
    'success', true,
    'revenue_trend', COALESCE(v_revenue_trend, '[]'::jsonb),
    'status_breakdown', COALESCE(v_status_breakdown, '[]'::jsonb),
    'peak_hours', COALESCE(v_peak_hours, '[]'::jsonb),
    'metrics', jsonb_build_object(
        'total_revenue', v_total_revenue,
        'avg_daily_revenue', v_avg_daily_revenue,
        'cancellation_rate', v_cancellation_rate,
        'total_appointments', v_total_appointments
    )
  );
END;
$$;
