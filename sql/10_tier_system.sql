-- ============================================================================
-- TIER & PRIVILEGE SYSTEM (Synced to production 'subscription_tiers')
-- ============================================================================

-- 1. Create Tiers Table
CREATE TABLE IF NOT EXISTS subscription_tiers (
  id text PRIMARY KEY, -- 'free', 'basic', 'professional', 'enterprise'
  name text NOT NULL,
  max_clinics int NOT NULL DEFAULT 1,
  max_receptionists_per_clinic int NOT NULL DEFAULT 1,
  max_transcriptions_per_day int NOT NULL DEFAULT 5,
  max_custom_items int NOT NULL DEFAULT 10,
  features jsonb NOT NULL DEFAULT '{}'::jsonb, -- Store boolean flags
  created_at timestamptz DEFAULT now()
);

-- Enable RLS
ALTER TABLE subscription_tiers ENABLE ROW LEVEL SECURITY;

-- Allow read access to authenticated users
DROP POLICY IF EXISTS "Authenticated users can view tiers" ON subscription_tiers;
CREATE POLICY "Authenticated users can view tiers" ON subscription_tiers FOR SELECT USING (auth.role() = 'authenticated');

-- 2. Insert Default Tiers
INSERT INTO subscription_tiers (id, name, max_clinics, max_receptionists_per_clinic, max_transcriptions_per_day, max_custom_items, features)
VALUES
('free', 'Free', 1, 1, 10, 40, '{}'),
('basic', 'Basic', 2, 2, 50, 100, '{
    "patient_profile": true,
    "prescription_invoice": true,
    "whatsapp_notifications": true
}'),
('professional', 'Professional', 5, 5, 999999, 999999, '{
    "patient_profile": true,
    "stats_dashboard": "advanced",
    "head_role_access": true,
    "priority_support": true,
    "prescription_invoice": true,
    "whatsapp_notifications": true
}'),
('enterprise', 'Enterprise', 999999, 999999, 999999, 999999, '{
    "patient_profile": true,
    "stats_dashboard": "advanced_export",
    "head_role_access": true,
    "priority_support": "dedicated",
    "prescription_invoice": true,
    "whatsapp_notifications": true
}')
ON CONFLICT (id) DO UPDATE SET
  max_clinics = EXCLUDED.max_clinics,
  max_receptionists_per_clinic = EXCLUDED.max_receptionists_per_clinic,
  max_transcriptions_per_day = EXCLUDED.max_transcriptions_per_day,
  max_custom_items = EXCLUDED.max_custom_items,
  features = EXCLUDED.features;

-- 3. Doctor Subscriptions Table
CREATE TABLE IF NOT EXISTS doctor_subscriptions (
  doctor_id uuid REFERENCES auth.users(id) ON DELETE CASCADE PRIMARY KEY,
  tier_id text REFERENCES subscription_tiers(id) DEFAULT 'free',
  is_trial boolean DEFAULT false,
  trial_ends_at timestamptz,
  is_active boolean DEFAULT true,
  updated_at timestamptz DEFAULT now()
);

-- Enable RLS
ALTER TABLE doctor_subscriptions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Doctors can view own subscription" ON doctor_subscriptions;

CREATE POLICY "Doctors can view own subscription"
  ON doctor_subscriptions FOR SELECT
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

-- 5. RPC: Get Doctor Tier
DROP FUNCTION IF EXISTS get_doctor_tier();
DROP FUNCTION IF EXISTS get_doctor_tier(uuid);
CREATE OR REPLACE FUNCTION get_doctor_tier(p_doctor_id uuid DEFAULT auth.uid())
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
  v_trial_ends_at timestamptz;
  v_is_active boolean;
  v_target_id uuid;
BEGIN
  v_target_id := p_doctor_id;
  
  -- Get doctor's assigned tier (default to 'free' if no record)
  SELECT tier_id, trial_ends_at, is_active 
  INTO v_tier_id, v_trial_ends_at, v_is_active 
  FROM doctor_subscriptions 
  WHERE doctor_id = v_target_id;
  
  IF v_tier_id IS NULL THEN
    v_tier_id := 'free';
    v_is_active := true;
    -- Auto-create record for robustness
    INSERT INTO doctor_subscriptions (doctor_id, tier_id) VALUES (v_target_id, 'free') ON CONFLICT DO NOTHING;
  END IF;

  -- Fetch base tier definition
  SELECT * INTO v_tier_data FROM subscription_tiers WHERE id = v_tier_id;
  
  v_features := v_tier_data.features;
  v_final_features := v_features;

  -- Apply overrides from feature_flags
  FOR v_override IN SELECT feature_key, is_enabled FROM feature_flags WHERE doctor_id = v_target_id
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
    'is_trial', (v_trial_ends_at IS NOT NULL AND v_trial_ends_at > now()),
    'trial_ends_at', v_trial_ends_at,
    'is_active', v_is_active
  );
END;
$$;
