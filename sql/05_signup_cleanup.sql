-- =============================================================
-- Auto-cleanup: delete auth users with no role after 24 hours
-- =============================================================

-- 1. Enable pg_cron extension (if not already enabled)
CREATE EXTENSION IF NOT EXISTS pg_cron;

-- 2. Cleanup function
CREATE OR REPLACE FUNCTION cleanup_unassigned_users()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_count int := 0;
BEGIN
  -- Delete auth users who:
  --   a) Have no entry in user_roles
  --   b) Were created more than 24 hours ago
  DELETE FROM auth.users u
  WHERE NOT EXISTS (
    SELECT 1 FROM user_roles ur WHERE ur.user_id = u.id
  )
  AND u.created_at < now() - interval '24 hours';

  GET DIAGNOSTICS v_count = ROW_COUNT;
  RAISE NOTICE 'Cleaned up % unassigned user(s)', v_count;
END;
$$;

-- 3. Schedule: run every hour
SELECT cron.schedule(
  'cleanup-unassigned-users',   -- job name
  '0 * * * *',                  -- every hour at minute 0
  'SELECT cleanup_unassigned_users()'
);
