-- ==============================================================
-- 1. Create the Expense Tracking Table `clinic_expenses`
-- ==============================================================

CREATE TABLE IF NOT EXISTS public.clinic_expenses (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    clinic_id UUID REFERENCES public.clinics(id) ON DELETE CASCADE,
    amount NUMERIC NOT NULL CHECK (amount >= 0),
    description TEXT NOT NULL,
    expense_date DATE NOT NULL,
    is_recurring_monthly BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- RLS Policies for clinic_expenses
ALTER TABLE public.clinic_expenses ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Enable read access for clinic owners or doctors" ON public.clinic_expenses;
CREATE POLICY "Enable read access for clinic owners or doctors" ON public.clinic_expenses
  FOR SELECT USING (
    clinic_id IN (
      SELECT id FROM public.clinics WHERE doctor_id = auth.uid()
      UNION
      SELECT clinic_id FROM public.head_clinics WHERE user_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "Enable insert access for clinic owners or doctors" ON public.clinic_expenses;
CREATE POLICY "Enable insert access for clinic owners or doctors" ON public.clinic_expenses
  FOR INSERT WITH CHECK (
    clinic_id IN (
      SELECT id FROM public.clinics WHERE doctor_id = auth.uid()
      UNION
      SELECT clinic_id FROM public.head_clinics WHERE user_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "Enable update access for clinic owners or doctors" ON public.clinic_expenses;
CREATE POLICY "Enable update access for clinic owners or doctors" ON public.clinic_expenses
  FOR UPDATE USING (
    clinic_id IN (
      SELECT id FROM public.clinics WHERE doctor_id = auth.uid()
      UNION
      SELECT clinic_id FROM public.head_clinics WHERE user_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "Enable delete access for clinic owners or doctors" ON public.clinic_expenses;

CREATE POLICY "Enable delete access for clinic owners or doctors" ON public.clinic_expenses
  FOR DELETE USING (
    clinic_id IN (
      SELECT id FROM public.clinics WHERE doctor_id = auth.uid()
      UNION
      SELECT clinic_id FROM public.head_clinics WHERE user_id = auth.uid()
    )
  );

-- ==============================================================
-- 2. Create the `get_clinic_debtors` RPC
-- ==============================================================
CREATE OR REPLACE FUNCTION get_clinic_debtors(p_clinic_id UUID)
RETURNS JSON AS $$
DECLARE
    debtors_data JSON;
BEGIN
    SELECT COALESCE(json_agg(
        json_build_object(
            'appointment_id', a.id,
            'patient_id', a.patient_id,
            'patient_name', COALESCE(a.pateint_name, 'Unknown'),
            'patient_phone', a.phone_number,
            'date', a.visit_date,
            'status', a.status,
            'money_paid', COALESCE(NULLIF(a.money_paid, '')::NUMERIC, 0)
        ) ORDER BY a.visit_date DESC
    ), '[]'::json)
    INTO debtors_data
    FROM appointments a
    WHERE a.clinic_id = p_clinic_id
      AND a.status = 'completed'
      AND COALESCE(NULLIF(a.money_paid, '')::NUMERIC, 0) <= 0;

    RETURN debtors_data;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- ==============================================================
-- 3. Update the `get_clinic_analytics` RPC for custom dates & net profit
-- ==============================================================
-- Note: We overwrite the existing function with new parameters. 
-- Ensure the frontend calls this with exact start/end dates instead of period strings.
CREATE OR REPLACE FUNCTION get_clinic_analytics(p_clinic_id UUID, p_start_date DATE, p_end_date DATE)
RETURNS JSON AS $$
DECLARE
    v_total_revenue NUMERIC;
    v_total_appointments INT;
    v_cancelled_appointments INT;
    v_avg_daily_revenue NUMERIC;
    v_cancellation_rate NUMERIC;
    
    v_total_one_off_expenses NUMERIC;
    v_total_recurring_expenses NUMERIC;
    v_total_expenses NUMERIC;
    v_net_profit NUMERIC;
    
    v_days_in_range INT;
    
    v_revenue_trend JSON;
    v_peak_hours JSON;
    v_status_breakdown JSON;
BEGIN
    -- Calculate days in range (+1 to include both start and end dates)
    v_days_in_range := COALESCE((p_end_date - p_start_date) + 1, 1);
    IF v_days_in_range <= 0 THEN v_days_in_range := 1; END IF;

    -- 1. Metrics (Appointments & Revenue)
    SELECT 
        COALESCE(SUM(NULLIF(money_paid, '')::NUMERIC), 0),
        COUNT(id),
        COUNT(id) FILTER (WHERE status = 'cancelled')
    INTO 
        v_total_revenue, 
        v_total_appointments, 
        v_cancelled_appointments
    FROM appointments
    WHERE clinic_id = p_clinic_id
      AND DATE(visit_date) BETWEEN p_start_date AND p_end_date;

    v_avg_daily_revenue := ROUND(v_total_revenue / v_days_in_range, 2);
    
    IF v_total_appointments > 0 THEN
        v_cancellation_rate := ROUND((v_cancelled_appointments::NUMERIC / v_total_appointments::NUMERIC) * 100, 2);
    ELSE
        v_cancellation_rate := 0;
    END IF;

    -- 2. Expenses Calculation
    -- One-off expenses within date range
    SELECT COALESCE(SUM(amount), 0) INTO v_total_one_off_expenses
    FROM clinic_expenses
    WHERE clinic_id = p_clinic_id 
      AND is_recurring_monthly = FALSE
      AND expense_date BETWEEN p_start_date AND p_end_date;
      
    -- Recurring monthly expenses (prorated by days in range)
    SELECT COALESCE(SUM(amount), 0) INTO v_total_recurring_expenses
    FROM clinic_expenses
    WHERE clinic_id = p_clinic_id 
      AND is_recurring_monthly = TRUE;
      
    v_total_recurring_expenses := (v_total_recurring_expenses / 30.0) * v_days_in_range;
    
    v_total_expenses := ROUND(v_total_one_off_expenses + v_total_recurring_expenses, 2);
    v_net_profit := v_total_revenue - v_total_expenses;

    -- 3. Revenue Trend
    SELECT COALESCE(json_agg(json_build_object(
        'date', date_grp,
        'revenue', rev
    ) ORDER BY date_grp), '[]'::json)
    INTO v_revenue_trend
    FROM (
        SELECT DATE(visit_date) AS date_grp, COALESCE(SUM(NULLIF(money_paid, '')::NUMERIC), 0) AS rev
        FROM appointments
        WHERE clinic_id = p_clinic_id AND DATE(visit_date) BETWEEN p_start_date AND p_end_date
        GROUP BY DATE(visit_date)
    ) t;

    -- 4. Peak Hours
    SELECT COALESCE(json_agg(json_build_object(
        'hour', hr,
        'appointments', cnt
    ) ORDER BY hr), '[]'::json)
    INTO v_peak_hours
    FROM (
        SELECT EXTRACT(HOUR FROM visit_date::TIMESTAMP) AS hr, COUNT(*) AS cnt
        FROM appointments
        WHERE clinic_id = p_clinic_id AND DATE(visit_date) BETWEEN p_start_date AND p_end_date
        GROUP BY EXTRACT(HOUR FROM visit_date::TIMESTAMP)
    ) t;

    -- 5. Status Breakdown
    SELECT COALESCE(json_agg(json_build_object(
        'name', status_val,
        'value', cnt
    )), '[]'::json)
    INTO v_status_breakdown
    FROM (
        SELECT COALESCE(status, 'unknown') as status_val, COUNT(*) AS cnt
        FROM appointments
        WHERE clinic_id = p_clinic_id AND DATE(visit_date) BETWEEN p_start_date AND p_end_date
        GROUP BY status
    ) t;

    -- 6. Construct Final JSON
    RETURN json_build_object(
        'success', true,
        'metrics', json_build_object(
            'total_revenue', v_total_revenue,
            'avg_daily_revenue', v_avg_daily_revenue,
            'cancellation_rate', v_cancellation_rate,
            'total_appointments', v_total_appointments,
            'total_expenses', v_total_expenses,
            'net_profit', v_net_profit
        ),
        'revenue_trend', v_revenue_trend,
        'peak_hours', v_peak_hours,
        'status_breakdown', v_status_breakdown
    );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;
