-- Add active_days and location to clinics table
ALTER TABLE clinics ADD COLUMN IF NOT EXISTS active_days text[] DEFAULT '{}';
ALTER TABLE clinics ADD COLUMN IF NOT EXISTS location text;
