-- Create the staging table to receive Google Sheet Data
CREATE TABLE IF NOT EXISTS patient_reservations_staging (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    patient_name text,
    phone text,
    doctor_name text,
    clinic_type text,
    appointment_date text,
    sync_status text DEFAULT 'pending', -- 'pending', 'synced', 'error'
    error_message text,
    appointment_id bigint REFERENCES appointments(id),
    created_at timestamptz DEFAULT now()
);

-- Turn on Row Level Security
ALTER TABLE patient_reservations_staging ENABLE ROW LEVEL SECURITY;

-- Allow inserts from any source (so the webhook can insert without high privileges)
CREATE POLICY "Enable insert for anybody" ON patient_reservations_staging FOR INSERT WITH CHECK (true);
CREATE POLICY "Enable select for authenticated" ON patient_reservations_staging FOR SELECT USING (auth.role() = 'authenticated');
CREATE POLICY "Enable all for service role" ON patient_reservations_staging USING (true);


-- Create the RPC that runs through the staging table and matches data
CREATE OR REPLACE FUNCTION process_pending_reservations()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_row record;
    v_doctor_id uuid;
    v_clinic_id uuid;
    v_patient_id bigint;
    v_apt_id bigint;
    v_visit_date timestamptz;
    v_processed int := 0;
    v_success int := 0;
    v_failed int := 0;
BEGIN
    FOR v_row IN SELECT * FROM patient_reservations_staging WHERE sync_status = 'pending' LOOP
        v_processed := v_processed + 1;
        
        -- Reset vars
        v_doctor_id := NULL;
        v_clinic_id := NULL;
        v_apt_id := NULL;
        v_patient_id := NULL;

        -- Date parsing
        IF v_row.appointment_date IS NOT NULL THEN
            BEGIN
                v_visit_date := v_row.appointment_date::timestamptz;
            EXCEPTION WHEN OTHERS THEN
                v_visit_date := NOW();
            END;
        ELSE
            v_visit_date := NOW();
        END IF;

        -- 1. Find Doctor
        -- Changed to Exact Match (case-insensitive) to prevent conflicts!
        SELECT dd.doctor_id INTO v_doctor_id
        FROM doctor_display_names dd
        WHERE LOWER(TRIM(dd.display_name)) = LOWER(TRIM(v_row.doctor_name))
        LIMIT 1;

        IF v_doctor_id IS NULL THEN
            SELECT u.id INTO v_doctor_id
            FROM auth.users u
            WHERE LOWER(TRIM(u.raw_user_meta_data->>'name')) = LOWER(TRIM(v_row.doctor_name))
            LIMIT 1;
        END IF;

        IF v_doctor_id IS NULL THEN
            UPDATE patient_reservations_staging 
            SET sync_status = 'error', error_message = 'Doctor not found (exact match required): ' || v_row.doctor_name
            WHERE id = v_row.id;            v_failed := v_failed + 1;
            CONTINUE;
        END IF;

        -- 2. Find Clinic
        SELECT c.id INTO v_clinic_id
        FROM clinics c
        WHERE c.doctor_id = v_doctor_id
          AND LOWER(TRIM(c.clinic_type)) = LOWER(TRIM(v_row.clinic_type))
        LIMIT 1;

        IF v_clinic_id IS NULL THEN
            SELECT c.id INTO v_clinic_id
            FROM clinics c
            WHERE c.doctor_id = v_doctor_id
              AND LOWER(c.clinic_type) ILIKE '%' || LOWER(TRIM(v_row.clinic_type)) || '%'
            LIMIT 1;
        END IF;

        IF v_clinic_id IS NULL THEN
            UPDATE patient_reservations_staging 
            SET sync_status = 'error', error_message = 'No clinic of type "' || v_row.clinic_type || '" found for this doctor'
            WHERE id = v_row.id;
            v_failed := v_failed + 1;
            CONTINUE;
        END IF;

        -- 3. Match successful: Insert Appointment
        v_patient_id := abs(hashtext(v_row.phone))::bigint % 900000 + 100000;

        INSERT INTO appointments (patient_id, pateint_name, phone_number, doctor_id, clinic_id, visit_date, status, money_paid)
        VALUES (v_patient_id, v_row.patient_name, v_row.phone, v_doctor_id, v_clinic_id, v_visit_date, 'pending', '0')
        RETURNING id INTO v_apt_id;

        -- Update staging table
        UPDATE patient_reservations_staging 
        SET sync_status = 'synced', appointment_id = v_apt_id, error_message = NULL
        WHERE id = v_row.id;

        v_success := v_success + 1;

    END LOOP;

    RETURN jsonb_build_object(
        'processed', v_processed,
        'success', v_success,
        'failed', v_failed
    );
END;
$$;
