-- ============================================================================
-- TIER & PRIVILEGE SYSTEM
-- ============================================================================

-- 1. Create Tiers Table
CREATE TABLE IF NOT EXISTS tiers (
  id text PRIMARY KEY, -- 'free', 'basic', 'pro'
  name text NOT NULL,
  max_clinics int NOT NULL DEFAULT 1,
  max_receptionists_per_clinic int NOT NULL DEFAULT 1,
  max_transcriptions_per_day int NOT NULL DEFAULT 5,
  max_custom_items int NOT NULL DEFAULT 10,
  features jsonb NOT NULL DEFAULT '{}'::jsonb, -- Store boolean flags
  created_at timestamptz DEFAULT now()
);

-- 2. Insert Default Tiers (Generous Free Tier as requested)
INSERT INTO tiers (id, name, max_clinics, max_receptionists_per_clinic, max_transcriptions_per_day, max_custom_items, features)
VALUES
('free', 'Free', 2, 2, 30, 40, '{
    "patient_profile": false,
    "prescription_invoice": true,
    "stats_dashboard": true,
    "head_role": false,
    "custom_drugs": true,
    "whatsapp_notifications": true,
    "audio_transcription": true
}'),
('basic', 'Basic', 5, 5, 60, 100, '{
    "patient_profile": true,
    "prescription_invoice": true,
    "stats_dashboard": true,
    "head_role": true,
    "custom_drugs": true,
    "whatsapp_notifications": true,
    "audio_transcription": true
}'),
('pro', 'Pro', 99, 10, 100, 999, '{
    "patient_profile": true,
    "prescription_invoice": true,
    "stats_dashboard": true,
    "head_role": true,
    "custom_drugs": true,
    "whatsapp_notifications": true,
    "audio_transcription": true
}')
ON CONFLICT (id) DO UPDATE SET
  max_clinics = EXCLUDED.max_clinics,
  max_receptionists_per_clinic = EXCLUDED.max_receptionists_per_clinic,
  max_transcriptions_per_day = EXCLUDED.max_transcriptions_per_day,
  max_custom_items = EXCLUDED.max_custom_items,
  features = EXCLUDED.features;

-- 3. Doctor Tiers Table (Subscriptions)
CREATE TABLE IF NOT EXISTS doctor_tiers (
  doctor_id uuid REFERENCES auth.users(id) ON DELETE CASCADE PRIMARY KEY,
  tier_id text REFERENCES tiers(id) DEFAULT 'free',
  is_trial boolean DEFAULT false,
  trial_ends_at timestamptz,
  is_active boolean DEFAULT true,
  updated_at timestamptz DEFAULT now()
);

-- Enable RLS
ALTER TABLE doctor_tiers ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Doctors can view own tier" ON doctor_tiers;

CREATE POLICY "Doctors can view own tier"
  ON doctor_tiers FOR SELECT
  USING (auth.uid() = doctor_id);

-- 4. Feature Flags (Overrides)
CREATE TABLE IF NOT EXISTS feature_flags (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  doctor_id uuid REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  feature_key text NOT NULL,
  is_enabled boolean NOT NULL,
  updated_at timestamptz DEFAULT now(),
  UNIQUE(doctor_id, feature_key)
);

ALTER TABLE feature_flags ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Doctors can view own flags" ON feature_flags;

CREATE POLICY "Doctors can view own flags"
  ON feature_flags FOR SELECT
  USING (auth.uid() = doctor_id);

-- 5. RPC: Get Doctor Tier (Used by tierService.ts)
DROP FUNCTION IF EXISTS get_doctor_tier();
CREATE OR REPLACE FUNCTION get_doctor_tier()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_tier_id text;
  v_tier_data record;
  v_features jsonb;
  v_override record;
  v_final_features jsonb;
BEGIN
  -- Get doctor's assigned tier (default to 'free' if no record)
  SELECT tier_id INTO v_tier_id FROM doctor_tiers WHERE doctor_id = auth.uid();
  
  IF v_tier_id IS NULL THEN
    v_tier_id := 'free';
    -- Auto-create record for robustness
    INSERT INTO doctor_tiers (doctor_id, tier_id) VALUES (auth.uid(), 'free') ON CONFLICT DO NOTHING;
  END IF;

  -- Fetch base tier definition
  SELECT * INTO v_tier_data FROM tiers WHERE id = v_tier_id;
  
  v_features := v_tier_data.features;
  v_final_features := v_features;

  -- Apply overrides from feature_flags
  FOR v_override IN SELECT feature_key, is_enabled FROM feature_flags WHERE doctor_id = auth.uid()
  LOOP
    v_final_features := jsonb_set(v_final_features, ARRAY[v_override.feature_key], to_jsonb(v_override.is_enabled));
  END LOOP;

  RETURN jsonb_build_object(
    'tier_id', v_tier_data.id,
    'tier_name', v_tier_data.name,
    'max_clinics', v_tier_data.max_clinics,
    'max_receptionists_per_clinic', v_tier_data.max_receptionists_per_clinic,
    'max_transcriptions_per_day', v_tier_data.max_transcriptions_per_day,
    'max_custom_items', v_tier_data.max_custom_items,
    'features', v_final_features,
    'is_trial', false, -- Placeholder for now
    'trial_ends_at', null,
    'is_active', true
  );
END;
$$;

-- 6. RPC: Check Clinic Limit
DROP FUNCTION IF EXISTS check_clinic_limit();
CREATE OR REPLACE FUNCTION check_clinic_limit()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_tier jsonb;
  v_max int;
  v_current int;
BEGIN
  v_tier := get_doctor_tier();
  v_max := (v_tier->>'max_clinics')::int;
  
  SELECT count(*) INTO v_current FROM clinics WHERE doctor_id = auth.uid();
  
  RETURN jsonb_build_object(
    'allowed', (v_current < v_max),
    'current', v_current,
    'max', v_max,
    'tier_id', v_tier->>'tier_id'
  );
END;
$$;
