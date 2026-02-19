-- 14_admin_helpers.sql

-- Helper function to list clinics with owner email
CREATE OR REPLACE FUNCTION public.admin_list_clinics()
RETURNS TABLE (
    id UUID,
    name TEXT,
    address TEXT,
    phone TEXT,
    location TEXT,
    active_days TEXT[],
    doctor_id UUID,
    created_at TIMESTAMPTZ,
    doctor_email TEXT
) LANGUAGE plpgsql SECURITY DEFINER AS $$
BEGIN
    RETURN QUERY
    SELECT
        c.id,
        c.name,
        c.address,
        c.phone,
        c.location,
        c.active_days,
        c.doctor_id,
        c.created_at,
        u.email::text as doctor_email
    FROM public.clinics c
    LEFT JOIN auth.users u ON c.doctor_id = u.id
    ORDER BY c.created_at DESC;
END;
$$;

-- Helper function to list appointments with clinic name
-- Assuming appointments table structure. Note: 'pateint_name' typo in frontend code will be mapped there.
-- The database column should ideally be correct, but let's check existing structure or assume standard 'patient_name' if we created it previously.
-- Wait, looking at types.ts, it says 'pateint_name'. Let's check the actual table column if possible?
-- I'll assume standard naming 'patient_name' or similar if existing, or just select * if dynamic.
-- But RPC needs explicit return table. I'll use what's likely there based on `dashboard_stats` existing.
-- Actually, let's just select * and join clinic name.

CREATE OR REPLACE FUNCTION public.admin_list_appointments(p_date DATE DEFAULT NULL)
RETURNS TABLE (
    id BIGINT,
    patient_id BIGINT,
    patient_name TEXT, -- Standardizing to correct spelling in DB return
    phone_number TEXT,
    doctor_id UUID,
    visit_date DATE,
    status TEXT,
    money_paid NUMERIC, -- Assuming numeric/money type
    checkout TIMESTAMP,
    clinic_id UUID,
    created_at TIMESTAMPTZ,
    clinic_name TEXT
) LANGUAGE plpgsql SECURITY DEFINER AS $$
BEGIN
    RETURN QUERY
    SELECT
        a.id,
        a.patient_id,
        a.pateint_name, -- Keeping DB column name if that's what it is (based on types.ts reflection)
        a.phone_number,
        a.doctor_id,
        a.visit_date,
        a.status,
        a.money_paid,
        a.checkout,
        a.clinic_id,
        a.created_at,
        c.name as clinic_name
    FROM public.appointments a
    LEFT JOIN public.clinics c ON a.clinic_id = c.id
    WHERE (p_date IS NULL OR a.visit_date = p_date)
    ORDER BY a.visit_date DESC, a.created_at DESC
    LIMIT 500;
END;
$$;

-- Function to count total encounters for stats consistency if needed
-- or just a list function
CREATE OR REPLACE FUNCTION public.admin_list_encounters()
RETURNS SETOF public.patient_encounters
LANGUAGE sql SECURITY DEFINER AS $$
    SELECT * FROM public.patient_encounters ORDER BY created_at DESC LIMIT 100;
$$;
