-- ==============================================================================
-- Migration: Enable pg_cron and schedule database cleanup tasks
-- Description: Automatically purges old, bloated data from logging & staging tables.
-- ==============================================================================

-- 1. Enable the pg_cron extension (if not already enabled)
CREATE EXTENSION IF NOT EXISTS pg_cron;

-- ==============================================================================
-- Scheduled Jobs
-- Note: cron.schedule takes (job_name, schedule expression, sql command)
-- ==============================================================================

-- Job 1: Clean Up Staging Reservations (Hourly)
-- Removes abandoned cart items that are over 24 hours old.
SELECT cron.schedule(
  'cleanup-staging-reservations',
  '0 * * * *',
  $$ DELETE FROM public.patient_reservations_staging WHERE created_at < NOW() - INTERVAL '24 hours' $$
);

-- Job 2: Prune Audit Logs (Daily at Midnight)
-- Removes user activity logs that are older than 6 months.
SELECT cron.schedule(
  'prune-audit-logs',
  '0 0 * * *',
  $$ DELETE FROM public.audit_log WHERE created_at < NOW() - INTERVAL '6 months' $$
);

-- Job 3: Clear Email Logs (Daily at 1:00 AM)
-- Removes notification logs older than 30 days.
SELECT cron.schedule(
  'clear-email-logs',
  '0 1 * * *',
  $$ DELETE FROM public.email_logs WHERE created_at < NOW() - INTERVAL '30 days' $$
);

-- Job 4: Flush Rate Limits (Weekly on Sunday at 2:00 AM)
-- Removes rate limit entries where the last request was over 7 days ago.
SELECT cron.schedule(
  'refresh-rate-limits',
  '0 2 * * 0',
  $$ DELETE FROM public.rate_limits WHERE last_request < NOW() - INTERVAL '7 days' $$
);

-- Note: You can view scheduled jobs anytime with:
-- SELECT * FROM cron.job;

-- Note: You can unschedule a job with:
-- SELECT cron.unschedule('job_name');
