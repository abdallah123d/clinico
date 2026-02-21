-- Rebuild the create_prescription_invoice RPC to centralize data gathering

CREATE OR REPLACE FUNCTION public.create_prescription_invoice(
  p_patient_id bigint,
  p_doctor_id uuid,
  p_clinic_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_patient_name text;
  v_patient_phone text;
  v_doctor_name text;
  v_clinic_name text;
  v_medications text;
  v_instructions text;
  v_diagnosis text := ''; -- Optional, keeping it empty by default for now unless we add it to encounters
  v_new_invoice_id uuid;
  v_result jsonb;
BEGIN

  -- 1. Get patient name and phone from the latest appointment
  SELECT pateint_name, phone_number INTO v_patient_name, v_patient_phone
  FROM appointments
  WHERE patient_id = p_patient_id
  ORDER BY visit_date DESC
  LIMIT 1;

  -- 2. Get Doctor Display Name
  SELECT display_name INTO v_doctor_name
  FROM doctor_display_names
  WHERE doctor_id = p_doctor_id;

  IF v_doctor_name IS NULL THEN
    v_doctor_name := 'Doctor';
  END IF;

  -- 3. Get Clinic Name
  IF p_clinic_id IS NOT NULL THEN
    SELECT name INTO v_clinic_name
    FROM clinics
    WHERE id = p_clinic_id;
  END IF;

  -- 4. Get Latest Encounter Data (Medications, Instructions) for this patient & doctor
  SELECT medications, instructions INTO v_medications, v_instructions
  FROM patient_encounters
  WHERE patient_id = p_patient_id AND doctor_id = p_doctor_id
  ORDER BY encounter_date DESC
  LIMIT 1;

  -- 5. Insert the new invoice
  INSERT INTO public.prescription_invoices (
    doctor_id, clinic_id, patient_id, patient_name,
    patient_phone, doctor_name, clinic_name, medications,
    instructions, diagnosis, status
  ) VALUES (
    p_doctor_id, p_clinic_id, p_patient_id, v_patient_name,
    v_patient_phone, v_doctor_name, v_clinic_name, v_medications,
    v_instructions, v_diagnosis, 'preview'
  ) RETURNING id INTO v_new_invoice_id;

  -- 6. Fetch the newly inserted row and return it as JSONB
  SELECT row_to_json(i)::jsonb INTO v_result
  FROM public.prescription_invoices i
  WHERE i.id = v_new_invoice_id;

  RETURN v_result;

END;
$$;
