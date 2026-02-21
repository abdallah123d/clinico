-- ============================================================================
-- SCHEDULE RESERVATION PROCESSING (CRON JOB)
-- Automatically process pending reservations every minute
-- ============================================================================

-- Ensure the cron extension is enabled
CREATE EXTENSION IF NOT EXISTS pg_cron SCHEMA extensions;

-- Unschedule just in case it already exists to prevent duplicates
DO $$
BEGIN
  PERFORM cron.unschedule('process_reservations_custom_job');
EXCEPTION WHEN OTHERS THEN
  -- Ignore if it doesn't exist
END;
$$;

-- Schedule the job to run every minute (* * * * *)
SELECT cron.schedule(
  'process_reservations_custom_job',
  '* * * * *',
  'SELECT public.process_pending_reservations();'
);
