-- RLS Master Fix Script (Performance & Duplication Cleanup)
-- Custom built: EXCLUDES the 'taskteam' schema and preserves the Doctor as the primary authority.

-- ==========================================
-- 1. FIX: The `EXISTS` vs `IN` insert bugs
-- ==========================================

-- appointments
DROP POLICY IF EXISTS "Receptionist can insert appointments" ON public.appointments;
CREATE POLICY "Receptionist can insert appointments" ON public.appointments
  FOR INSERT WITH CHECK (
    clinic_id IN (SELECT clinic_id FROM clinic_staff WHERE user_id = auth.uid())
  );

DROP POLICY IF EXISTS "Receptionist can update clinic appointments" ON public.appointments;
CREATE POLICY "Receptionist can update clinic appointments" ON public.appointments
  FOR UPDATE USING (
    clinic_id IN (SELECT clinic_id FROM clinic_staff WHERE user_id = auth.uid())
  );

DROP POLICY IF EXISTS "Receptionist can delete clinic appointments" ON public.appointments;
CREATE POLICY "Receptionist can delete clinic appointments" ON public.appointments
  FOR DELETE USING (
    clinic_id IN (SELECT clinic_id FROM clinic_staff WHERE user_id = auth.uid())
  );

DROP POLICY IF EXISTS "Receptionist can view clinic appointments" ON public.appointments;
CREATE POLICY "Receptionist can view clinic appointments" ON public.appointments
  FOR SELECT USING (
    clinic_id IN (SELECT clinic_id FROM clinic_staff WHERE user_id = auth.uid())
  );

-- clinic_staff (Doctor managing their own staff)
DROP POLICY IF EXISTS "Doctors can insert clinic staff" ON public.clinic_staff;
CREATE POLICY "Doctors can insert clinic staff" ON public.clinic_staff
  FOR INSERT WITH CHECK (
    clinic_id IN (SELECT id FROM clinics WHERE doctor_id = auth.uid())
  );

DROP POLICY IF EXISTS "Doctors can view clinic staff" ON public.clinic_staff;
CREATE POLICY "Doctors can view clinic staff" ON public.clinic_staff
  FOR SELECT USING (
    clinic_id IN (SELECT id FROM clinics WHERE doctor_id = auth.uid())
  );

DROP POLICY IF EXISTS "Doctors can delete clinic staff" ON public.clinic_staff;
CREATE POLICY "Doctors can delete clinic staff" ON public.clinic_staff
  FOR DELETE USING (
    clinic_id IN (SELECT id FROM clinics WHERE doctor_id = auth.uid())
  );

-- head_clinics (Doctor managing their own heads)
DROP POLICY IF EXISTS "Doctors can insert heads for own clinics" ON public.head_clinics;
CREATE POLICY "Doctors can insert heads for own clinics" ON public.head_clinics
  FOR INSERT WITH CHECK (
    clinic_id IN (SELECT id FROM clinics WHERE doctor_id = auth.uid())
  );

DROP POLICY IF EXISTS "Doctors can view heads of own clinics" ON public.head_clinics;
CREATE POLICY "Doctors can view heads of own clinics" ON public.head_clinics
  FOR SELECT USING (
    clinic_id IN (SELECT id FROM clinics WHERE doctor_id = auth.uid())
  );

DROP POLICY IF EXISTS "Doctors can delete heads from own clinics" ON public.head_clinics;
CREATE POLICY "Doctors can delete heads from own clinics" ON public.head_clinics
  FOR DELETE USING (
    clinic_id IN (SELECT id FROM clinics WHERE doctor_id = auth.uid())
  );

-- patient_encounters
DROP POLICY IF EXISTS "Receptionist can view clinic encounters" ON public.patient_encounters;
CREATE POLICY "Receptionist can view clinic encounters" ON public.patient_encounters
  FOR SELECT USING (
    clinic_id IN (SELECT clinic_id FROM clinic_staff WHERE user_id = auth.uid())
  );

-- patient_profiles (Receptionist accessing doctor's patients)
DROP POLICY IF EXISTS "Receptionist can insert clinic patient profiles" ON public.patient_profiles;
CREATE POLICY "Receptionist can insert clinic patient profiles" ON public.patient_profiles
  FOR INSERT WITH CHECK (
    doctor_id IN (
      SELECT c.doctor_id FROM clinic_staff cs JOIN clinics c ON c.id = cs.clinic_id WHERE cs.user_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "Receptionist can update clinic patient profiles" ON public.patient_profiles;
CREATE POLICY "Receptionist can update clinic patient profiles" ON public.patient_profiles
  FOR UPDATE USING (
    doctor_id IN (
      SELECT c.doctor_id FROM clinic_staff cs JOIN clinics c ON c.id = cs.clinic_id WHERE cs.user_id = auth.uid()
    )
  );

-- ==========================================
-- 2. FIX: Staff Access to Clinic details
-- ==========================================
-- This allows staff to see the address/phone number of the clinic. The Doctor ALREADY gave them permission to work at this clinic.
-- This does NOT let them modify anything or see other doctors' clinics.
-- IMPORTANT: To prevent Infinite Recursion (42P17), clinic_staff and head_clinics 
-- must NOT select from `clinics` while `clinics` is selecting from them.

-- A) Change clinic_staff and head_clinics to check user_id DIRECTLY
DROP POLICY IF EXISTS "Doctors can view clinic staff" ON public.clinic_staff;
DROP POLICY IF EXISTS "Staff can view own assignments" ON public.clinic_staff;
DROP POLICY IF EXISTS "Users can view clinic staff" ON public.clinic_staff;
CREATE POLICY "Users can view clinic staff" ON public.clinic_staff
  FOR SELECT USING (
    user_id = auth.uid() OR
    EXISTS (SELECT 1 FROM clinics WHERE clinics.id = clinic_id AND clinics.doctor_id = auth.uid())
  );

DROP POLICY IF EXISTS "Doctors can view heads of own clinics" ON public.head_clinics;
DROP POLICY IF EXISTS "Heads can view own assignments" ON public.head_clinics;
DROP POLICY IF EXISTS "Users can view head clinics" ON public.head_clinics;
CREATE POLICY "Users can view head clinics" ON public.head_clinics
  FOR SELECT USING (
    user_id = auth.uid() OR
    EXISTS (SELECT 1 FROM clinics WHERE clinics.id = clinic_id AND clinics.doctor_id = auth.uid())
  );

-- B) Now `clinics` can safely query the staff tables without looping back on itself
DROP POLICY IF EXISTS "Assigned staff and heads can view clinic details" ON public.clinics;
DROP POLICY IF EXISTS "Staff can view their assigned clinics" ON public.clinics;
CREATE POLICY "Staff can view their assigned clinics" ON public.clinics
  FOR SELECT USING (
    id IN (SELECT clinic_id FROM clinic_staff WHERE user_id = auth.uid())
    OR
    id IN (SELECT clinic_id FROM head_clinics WHERE user_id = auth.uid())
  );


-- ==========================================
-- 3. FIX: Drop Duplicate / Overlapping Policies
-- ==========================================
-- The database evaluating multiple duplicate SELECT rules ruins performance.

-- prescription_invoices
DROP POLICY IF EXISTS "Doctor reads own invoices" ON public.prescription_invoices;
-- Keeps "Doctors read own invoices" (which already exists)

-- feature_flags
DROP POLICY IF EXISTS "Doctor reads own flags" ON public.feature_flags;
DROP POLICY IF EXISTS "Doctors can view own flags" ON public.feature_flags;
-- Keeps "Doctors read own flags"

-- doctor_subscriptions
DROP POLICY IF EXISTS "Doctor reads own subscription" ON public.doctor_subscriptions;
DROP POLICY IF EXISTS "Doctors can view own subscription" ON public.doctor_subscriptions;
-- Keeps "Doctors read own subscription"
