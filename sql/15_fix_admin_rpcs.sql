-- 15_fix_admin_rpcs.sql

-- Ensure update_subscription RPC exists and handles upserts correctly
DROP FUNCTION IF EXISTS update_subscription(uuid, text);

CREATE OR REPLACE FUNCTION update_subscription(p_doctor_id uuid, p_tier_id text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  -- Ensure tier exists
  IF NOT EXISTS (SELECT 1 FROM tiers WHERE id = p_tier_id) THEN
    RETURN jsonb_build_object('success', false, 'message', 'Invalid tier ID');
  END IF;

  INSERT INTO doctor_tiers (doctor_id, tier_id, is_active)
  VALUES (p_doctor_id, p_tier_id, true)
  ON CONFLICT (doctor_id)
  DO UPDATE SET tier_id = p_tier_id, updated_at = now();

  RETURN jsonb_build_object('success', true);
END;
$$;
