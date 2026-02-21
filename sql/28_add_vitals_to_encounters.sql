-- Add vitals tracking columns to patient_encounters for per-visit snapshots

ALTER TABLE public.patient_encounters
  ADD COLUMN IF NOT EXISTS bp_systolic integer,
  ADD COLUMN IF NOT EXISTS bp_diastolic integer,
  ADD COLUMN IF NOT EXISTS heart_rate integer,
  ADD COLUMN IF NOT EXISTS temperature numeric(4,1),
  ADD COLUMN IF NOT EXISTS rbs integer,
  ADD COLUMN IF NOT EXISTS respiratory_rate integer;
