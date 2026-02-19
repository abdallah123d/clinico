-- ═══════════════════════════════════════════════════════════════════════════════
-- Migration 08: Patient Medical Profiles
-- 
-- Creates a persistent, comprehensive medical profile per patient per doctor.
-- Scoped to doctor_id (single-doctor ownership, matching existing RLS).
-- ═══════════════════════════════════════════════════════════════════════════════

-- ─── TABLE ──────────────────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS patient_profiles (
  id                      uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  patient_id              bigint NOT NULL,
  doctor_id               uuid NOT NULL REFERENCES auth.users(id),
  clinic_id               uuid REFERENCES clinics(id),

  -- ── Demographics ──────────────────────────────────────────────────────────
  full_name               text,
  date_of_birth           date,
  gender                  text CHECK (gender IN ('male', 'female', 'other')),
  national_id             text,
  phone_primary           text,
  phone_secondary         text,
  address                 text,
  occupation              text,
  marital_status          text CHECK (marital_status IN ('single', 'married', 'divorced', 'widowed')),
  blood_type              text CHECK (blood_type IN ('A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-')),

  -- ── Anthropometrics ───────────────────────────────────────────────────────
  height_cm               numeric,
  weight_kg               numeric,

  -- ── Medical History ───────────────────────────────────────────────────────
  chronic_diseases        text[] DEFAULT '{}',
  surgical_history        text DEFAULT '',
  past_hospitalizations   text DEFAULT '',

  -- ── Allergies ─────────────────────────────────────────────────────────────
  drug_allergies          text[] DEFAULT '{}',
  food_allergies          text[] DEFAULT '{}',
  other_allergies         text DEFAULT '',

  -- ── Family & Social ───────────────────────────────────────────────────────
  family_history          text DEFAULT '',
  smoking_status          text CHECK (smoking_status IS NULL OR smoking_status IN ('never', 'former', 'current')),
  alcohol_use             text CHECK (alcohol_use IS NULL OR alcohol_use IN ('none', 'social', 'regular')),
  special_habits          text DEFAULT '',

  -- ── Insurance ─────────────────────────────────────────────────────────────
  insurance_provider      text DEFAULT '',
  insurance_id            text DEFAULT '',
  emergency_contact_name  text DEFAULT '',
  emergency_contact_phone text DEFAULT '',

  -- ── Doctor Notes ──────────────────────────────────────────────────────────
  doctor_notes            text DEFAULT '',

  -- ── Timestamps ────────────────────────────────────────────────────────────
  created_at              timestamptz DEFAULT now(),
  updated_at              timestamptz DEFAULT now(),

  -- Each doctor can have ONE profile per patient
  UNIQUE (patient_id, doctor_id)
);

-- ─── RLS ────────────────────────────────────────────────────────────────────────

ALTER TABLE patient_profiles ENABLE ROW LEVEL SECURITY;

-- Doctors can only see their own patients' profiles
CREATE POLICY "Doctor can view own patient profiles"
  ON patient_profiles FOR SELECT
  USING (auth.uid() = doctor_id);

CREATE POLICY "Doctor can insert own patient profiles"
  ON patient_profiles FOR INSERT
  WITH CHECK (auth.uid() = doctor_id);

CREATE POLICY "Doctor can update own patient profiles"
  ON patient_profiles FOR UPDATE
  USING (auth.uid() = doctor_id);

CREATE POLICY "Doctor can delete own patient profiles"
  ON patient_profiles FOR DELETE
  USING (auth.uid() = doctor_id);

-- ── Receptionist: View profiles for patients in assigned clinic's doctor ──
CREATE POLICY "Receptionist can view clinic patient profiles"
  ON patient_profiles FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM clinic_staff cs
      JOIN clinics c ON c.id = cs.clinic_id
      WHERE cs.user_id = auth.uid()
        AND c.doctor_id = patient_profiles.doctor_id
    )
  );

-- ── Receptionist: Insert profiles (add new patient profile) ──
CREATE POLICY "Receptionist can insert clinic patient profiles"
  ON patient_profiles FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM clinic_staff cs
      JOIN clinics c ON c.id = cs.clinic_id
      WHERE cs.user_id = auth.uid()
        AND c.doctor_id = patient_profiles.doctor_id
    )
  );

-- ── Receptionist: Update (edit) profiles — NO DELETE policy = cannot delete ──
CREATE POLICY "Receptionist can update clinic patient profiles"
  ON patient_profiles FOR UPDATE
  USING (
    EXISTS (
      SELECT 1 FROM clinic_staff cs
      JOIN clinics c ON c.id = cs.clinic_id
      WHERE cs.user_id = auth.uid()
        AND c.doctor_id = patient_profiles.doctor_id
    )
  );

-- ── Head: View only (no insert/update/delete) ──
CREATE POLICY "Head can view clinic patient profiles"
  ON patient_profiles FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM clinic_staff cs
      WHERE cs.user_id = auth.uid()
        AND cs.clinic_id = patient_profiles.clinic_id
    )
  );

-- ─── INDEXES ────────────────────────────────────────────────────────────────────

CREATE INDEX IF NOT EXISTS idx_patient_profiles_doctor_id ON patient_profiles(doctor_id);
CREATE INDEX IF NOT EXISTS idx_patient_profiles_patient_id ON patient_profiles(patient_id);
CREATE INDEX IF NOT EXISTS idx_patient_profiles_lookup ON patient_profiles(patient_id, doctor_id);


-- ═══════════════════════════════════════════════════════════════════════════════
-- RPC: get_patient_profile (role-aware)
-- Doctors: uses auth.uid() as doctor_id
-- Receptionist/Head: must pass p_doctor_id explicitly
-- ═══════════════════════════════════════════════════════════════════════════════

DROP FUNCTION IF EXISTS get_patient_profile(bigint);
DROP FUNCTION IF EXISTS get_patient_profile(bigint, uuid);

CREATE OR REPLACE FUNCTION get_patient_profile(
  p_patient_id bigint,
  p_doctor_id uuid DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_role text;
  v_doctor_id uuid;
  v_profile jsonb;
BEGIN
  -- Determine role
  SELECT ur.role INTO v_role FROM user_roles ur WHERE ur.user_id = auth.uid();

  IF v_role = 'doctor' THEN
    v_doctor_id := auth.uid();
  ELSIF v_role IN ('receptionist', 'head') THEN
    -- Use provided doctor_id, or resolve from clinic_staff
    IF p_doctor_id IS NOT NULL THEN
      -- Verify the caller is assigned to a clinic owned by this doctor
      IF NOT EXISTS (
        SELECT 1 FROM clinic_staff cs
        JOIN clinics c ON c.id = cs.clinic_id
        WHERE cs.user_id = auth.uid()
          AND c.doctor_id = p_doctor_id
      ) THEN
        RETURN jsonb_build_object('found', false, 'message', 'Not authorized for this doctor');
      END IF;
      v_doctor_id := p_doctor_id;
    ELSE
      -- Fallback: pick the first assigned doctor
      SELECT c.doctor_id INTO v_doctor_id
      FROM clinic_staff cs
      JOIN clinics c ON c.id = cs.clinic_id
      WHERE cs.user_id = auth.uid()
      LIMIT 1;
    END IF;
  ELSE
    RETURN jsonb_build_object('found', false, 'message', 'Unauthorized role');
  END IF;

  IF v_doctor_id IS NULL THEN
    RETURN jsonb_build_object('found', false);
  END IF;

  SELECT jsonb_build_object(
    'id', pp.id,
    'patient_id', pp.patient_id,
    'doctor_id', pp.doctor_id,
    'clinic_id', pp.clinic_id,
    'full_name', pp.full_name,
    'date_of_birth', pp.date_of_birth,
    'gender', pp.gender,
    'national_id', pp.national_id,
    'phone_primary', pp.phone_primary,
    'phone_secondary', pp.phone_secondary,
    'address', pp.address,
    'occupation', pp.occupation,
    'marital_status', pp.marital_status,
    'blood_type', pp.blood_type,
    'height_cm', pp.height_cm,
    'weight_kg', pp.weight_kg,
    'chronic_diseases', pp.chronic_diseases,
    'surgical_history', pp.surgical_history,
    'past_hospitalizations', pp.past_hospitalizations,
    'drug_allergies', pp.drug_allergies,
    'food_allergies', pp.food_allergies,
    'other_allergies', pp.other_allergies,
    'family_history', pp.family_history,
    'smoking_status', pp.smoking_status,
    'alcohol_use', pp.alcohol_use,
    'special_habits', pp.special_habits,
    'insurance_provider', pp.insurance_provider,
    'insurance_id', pp.insurance_id,
    'emergency_contact_name', pp.emergency_contact_name,
    'emergency_contact_phone', pp.emergency_contact_phone,
    'doctor_notes', pp.doctor_notes,
    'created_at', pp.created_at,
    'updated_at', pp.updated_at
  )
  INTO v_profile
  FROM patient_profiles pp
  WHERE pp.patient_id = p_patient_id
    AND pp.doctor_id = v_doctor_id;

  IF v_profile IS NULL THEN
    RETURN jsonb_build_object('found', false);
  END IF;

  RETURN v_profile || jsonb_build_object('found', true);
END;
$$;


-- ═══════════════════════════════════════════════════════════════════════════════
-- RPC: upsert_patient_profile (role-aware)
-- Doctors: uses auth.uid() as doctor_id
-- Receptionist: resolves doctor_id from clinic_staff based on p_data->>'doctor_id'
-- Head: BLOCKED (cannot insert or update)
-- ═══════════════════════════════════════════════════════════════════════════════

DROP FUNCTION IF EXISTS upsert_patient_profile(jsonb);

CREATE OR REPLACE FUNCTION upsert_patient_profile(p_data jsonb)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_role text;
  v_doctor_id uuid;
  v_patient_id bigint;
  v_result_id uuid;
BEGIN
  -- Determine role
  SELECT ur.role INTO v_role FROM user_roles ur WHERE ur.user_id = auth.uid();

  -- Head cannot upsert
  IF v_role = 'head' THEN
    RETURN jsonb_build_object('success', false, 'message', 'Head users have read-only access');
  END IF;

  IF v_role = 'doctor' THEN
    v_doctor_id := auth.uid();
  ELSIF v_role = 'receptionist' THEN
    -- Receptionist must specify doctor_id, or we resolve from their clinic assignment
    IF p_data->>'doctor_id' IS NOT NULL THEN
      v_doctor_id := (p_data->>'doctor_id')::uuid;
      -- Verify assignment
      IF NOT EXISTS (
        SELECT 1 FROM clinic_staff cs
        JOIN clinics c ON c.id = cs.clinic_id
        WHERE cs.user_id = auth.uid()
          AND c.doctor_id = v_doctor_id
      ) THEN
        RETURN jsonb_build_object('success', false, 'message', 'Not authorized for this doctor');
      END IF;
    ELSE
      -- Fallback: pick the first assigned doctor
      SELECT c.doctor_id INTO v_doctor_id
      FROM clinic_staff cs
      JOIN clinics c ON c.id = cs.clinic_id
      WHERE cs.user_id = auth.uid()
      LIMIT 1;
    END IF;
  ELSE
    RETURN jsonb_build_object('success', false, 'message', 'Unauthorized role');
  END IF;

  v_patient_id := (p_data->>'patient_id')::bigint;

  IF v_patient_id IS NULL THEN
    RETURN jsonb_build_object('success', false, 'message', 'patient_id is required');
  END IF;

  IF v_doctor_id IS NULL THEN
    RETURN jsonb_build_object('success', false, 'message', 'Could not determine doctor');
  END IF;

  INSERT INTO patient_profiles (
    patient_id, doctor_id, clinic_id,
    full_name, date_of_birth, gender, national_id,
    phone_primary, phone_secondary, address, occupation,
    marital_status, blood_type,
    height_cm, weight_kg,
    chronic_diseases, surgical_history, past_hospitalizations,
    drug_allergies, food_allergies, other_allergies,
    family_history, smoking_status, alcohol_use, special_habits,
    insurance_provider, insurance_id,
    emergency_contact_name, emergency_contact_phone,
    doctor_notes,
    updated_at
  ) VALUES (
    v_patient_id,
    v_doctor_id,
    (p_data->>'clinic_id')::uuid,
    p_data->>'full_name',
    (p_data->>'date_of_birth')::date,
    p_data->>'gender',
    p_data->>'national_id',
    p_data->>'phone_primary',
    p_data->>'phone_secondary',
    p_data->>'address',
    p_data->>'occupation',
    p_data->>'marital_status',
    p_data->>'blood_type',
    (p_data->>'height_cm')::numeric,
    (p_data->>'weight_kg')::numeric,
    COALESCE((SELECT array_agg(x)::text[] FROM jsonb_array_elements_text(p_data->'chronic_diseases') x), '{}'),
    COALESCE(p_data->>'surgical_history', ''),
    COALESCE(p_data->>'past_hospitalizations', ''),
    COALESCE((SELECT array_agg(x)::text[] FROM jsonb_array_elements_text(p_data->'drug_allergies') x), '{}'),
    COALESCE((SELECT array_agg(x)::text[] FROM jsonb_array_elements_text(p_data->'food_allergies') x), '{}'),
    COALESCE(p_data->>'other_allergies', ''),
    COALESCE(p_data->>'family_history', ''),
    p_data->>'smoking_status',
    p_data->>'alcohol_use',
    COALESCE(p_data->>'special_habits', ''),
    COALESCE(p_data->>'insurance_provider', ''),
    COALESCE(p_data->>'insurance_id', ''),
    COALESCE(p_data->>'emergency_contact_name', ''),
    COALESCE(p_data->>'emergency_contact_phone', ''),
    COALESCE(p_data->>'doctor_notes', ''),
    now()
  )
  ON CONFLICT (patient_id, doctor_id)
  DO UPDATE SET
    clinic_id               = EXCLUDED.clinic_id,
    full_name               = EXCLUDED.full_name,
    date_of_birth           = EXCLUDED.date_of_birth,
    gender                  = EXCLUDED.gender,
    national_id             = EXCLUDED.national_id,
    phone_primary           = EXCLUDED.phone_primary,
    phone_secondary         = EXCLUDED.phone_secondary,
    address                 = EXCLUDED.address,
    occupation              = EXCLUDED.occupation,
    marital_status          = EXCLUDED.marital_status,
    blood_type              = EXCLUDED.blood_type,
    height_cm               = EXCLUDED.height_cm,
    weight_kg               = EXCLUDED.weight_kg,
    chronic_diseases        = EXCLUDED.chronic_diseases,
    surgical_history        = EXCLUDED.surgical_history,
    past_hospitalizations   = EXCLUDED.past_hospitalizations,
    drug_allergies          = EXCLUDED.drug_allergies,
    food_allergies          = EXCLUDED.food_allergies,
    other_allergies         = EXCLUDED.other_allergies,
    family_history          = EXCLUDED.family_history,
    smoking_status          = EXCLUDED.smoking_status,
    alcohol_use             = EXCLUDED.alcohol_use,
    special_habits          = EXCLUDED.special_habits,
    insurance_provider      = EXCLUDED.insurance_provider,
    insurance_id            = EXCLUDED.insurance_id,
    emergency_contact_name  = EXCLUDED.emergency_contact_name,
    emergency_contact_phone = EXCLUDED.emergency_contact_phone,
    doctor_notes            = EXCLUDED.doctor_notes,
    updated_at              = now()
  RETURNING id INTO v_result_id;

  RETURN jsonb_build_object(
    'success', true,
    'id', v_result_id,
    'message', 'Profile saved successfully'
  );
END;
$$;
