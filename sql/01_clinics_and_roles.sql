-- ============================================
-- 1. USER ROLES TABLE
-- ============================================
CREATE TABLE IF NOT EXISTS user_roles (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id uuid REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  role text NOT NULL CHECK (role IN ('doctor', 'receptionist')),
  created_at timestamptz DEFAULT now(),
  UNIQUE(user_id)
);

ALTER TABLE user_roles ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
    DROP POLICY IF EXISTS "Users can view own role" ON user_roles;
    CREATE POLICY "Users can view own role" ON user_roles FOR SELECT USING (auth.uid() = user_id);
END $$;

-- ============================================
-- 2. CLINICS TABLE
-- ============================================
CREATE TABLE IF NOT EXISTS clinics (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  doctor_id uuid REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  name text NOT NULL,
  address text,
  phone text,
  location text,
  active_days text[] DEFAULT '{}',
  created_at timestamptz DEFAULT now()
);

ALTER TABLE clinics ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='clinics' AND column_name='location') THEN
        ALTER TABLE clinics ADD COLUMN location text;
    END IF;

    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='clinics' AND column_name='active_days') THEN
        ALTER TABLE clinics ADD COLUMN active_days text[] DEFAULT '{}';
    END IF;
END $$;

DO $$
BEGIN
    DROP POLICY IF EXISTS "Doctors can view own clinics" ON clinics;
    CREATE POLICY "Doctors can view own clinics" ON clinics FOR SELECT USING (auth.uid() = doctor_id);

    DROP POLICY IF EXISTS "Doctors can insert own clinics" ON clinics;
    CREATE POLICY "Doctors can insert own clinics" ON clinics FOR INSERT WITH CHECK (auth.uid() = doctor_id);

    DROP POLICY IF EXISTS "Doctors can update own clinics" ON clinics;
    CREATE POLICY "Doctors can update own clinics" ON clinics FOR UPDATE USING (auth.uid() = doctor_id);
END $$;

-- ============================================
-- 3. CLINIC STAFF TABLE
-- ============================================
CREATE TABLE IF NOT EXISTS clinic_staff (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  clinic_id uuid REFERENCES clinics(id) ON DELETE CASCADE NOT NULL,
  user_id uuid REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  role text NOT NULL DEFAULT 'receptionist' CHECK (role IN ('receptionist')),
  created_at timestamptz DEFAULT now(),
  UNIQUE(clinic_id, user_id)
);

ALTER TABLE clinic_staff ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
    DROP POLICY IF EXISTS "Staff can view own assignments" ON clinic_staff;
    CREATE POLICY "Staff can view own assignments" ON clinic_staff FOR SELECT USING (auth.uid() = user_id);

    DROP POLICY IF EXISTS "Doctors can view clinic staff" ON clinic_staff;
    CREATE POLICY "Doctors can view clinic staff" ON clinic_staff FOR SELECT USING (
      EXISTS (
        SELECT 1 FROM clinics c
        WHERE c.id = clinic_staff.clinic_id
        AND c.doctor_id = auth.uid()
      )
    );

    DROP POLICY IF EXISTS "Doctors can insert clinic staff" ON clinic_staff;
    CREATE POLICY "Doctors can insert clinic staff" ON clinic_staff FOR INSERT WITH CHECK (
      EXISTS (
        SELECT 1 FROM clinics c
        WHERE c.id = clinic_staff.clinic_id
        AND c.doctor_id = auth.uid()
      )
    );

    DROP POLICY IF EXISTS "Doctors can delete clinic staff" ON clinic_staff;
    CREATE POLICY "Doctors can delete clinic staff" ON clinic_staff FOR DELETE USING (
      EXISTS (
        SELECT 1 FROM clinics c
        WHERE c.id = clinic_staff.clinic_id
        AND c.doctor_id = auth.uid()
      )
    );
END $$;

-- ============================================
-- 4. ALTER EXISTING TABLES: Add clinic_id
-- ============================================

-- Add clinic_id to appointments
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='appointments' AND column_name='clinic_id') THEN
        ALTER TABLE appointments ADD COLUMN clinic_id uuid REFERENCES clinics(id);
    END IF;
END $$;

-- Add clinic_id to patient_encounters
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='patient_encounters' AND column_name='clinic_id') THEN
        ALTER TABLE patient_encounters ADD COLUMN clinic_id uuid REFERENCES clinics(id);
    END IF;
END $$;

-- ============================================
-- 5. RPC: Get User Role (Called on Login)
-- ============================================
CREATE OR REPLACE FUNCTION get_user_role()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_role text;
  v_clinics jsonb;
BEGIN
  -- Get the user's role
  SELECT role INTO v_role
  FROM user_roles
  WHERE user_id = auth.uid();

  IF v_role IS NULL THEN
    RETURN jsonb_build_object('found', false);
  END IF;

  IF v_role = 'doctor' THEN
    -- Get all clinics owned by doctor
    SELECT coalesce(jsonb_agg(
      jsonb_build_object(
        'id', c.id,
        'name', c.name,
        'address', c.address,
        'phone', c.phone,
        'location', c.location,
        'active_days', c.active_days
      )
    ), '[]'::jsonb)
    INTO v_clinics
    FROM clinics c
    WHERE c.doctor_id = auth.uid();
  ELSE
    -- Receptionist: get clinics they are assigned to
    SELECT coalesce(jsonb_agg(
      jsonb_build_object(
        'id', c.id,
        'name', c.name,
        'address', c.address,
        'phone', c.phone,
        'location', c.location,
        'active_days', c.active_days,
        'doctorId', c.doctor_id
      )
    ), '[]'::jsonb)
    INTO v_clinics
    FROM clinic_staff cs
    JOIN clinics c ON c.id = cs.clinic_id
    WHERE cs.user_id = auth.uid();
  END IF;

  RETURN jsonb_build_object(
    'found', true,
    'role', v_role,
    'clinics', v_clinics
  );
END;
$$;

-- ============================================
-- 6. RPC: Create Clinic (Doctor only)
-- ============================================
CREATE OR REPLACE FUNCTION create_clinic(
  p_name text,
  p_address text DEFAULT NULL,
  p_phone text DEFAULT NULL,
  p_location text DEFAULT NULL,
  p_active_days text[] DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_role text;
  v_clinic_id uuid;
BEGIN
  -- Verify user is a doctor
  SELECT role INTO v_role FROM user_roles WHERE user_id = auth.uid();
  IF v_role != 'doctor' THEN
    RETURN jsonb_build_object('success', false, 'message', 'Only doctors can create clinics');
  END IF;

  INSERT INTO clinics (doctor_id, name, address, phone, location, active_days)
  VALUES (auth.uid(), p_name, p_address, p_phone, p_location, coalesce(p_active_days, '{}'))
  RETURNING id INTO v_clinic_id;

  RETURN jsonb_build_object('success', true, 'clinic_id', v_clinic_id, 'message', 'Clinic created');
END;
$$;

-- ============================================
-- 7. RPC: Get Doctor Clinics
-- ============================================
CREATE OR REPLACE FUNCTION get_doctor_clinics()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  RETURN (
    SELECT coalesce(jsonb_agg(
      jsonb_build_object(
        'id', c.id,
        'name', c.name,
        'address', c.address,
        'phone', c.phone,
        'location', c.location,
        'active_days', c.active_days,
        'created_at', c.created_at
      )
    ), '[]'::jsonb)
    FROM clinics c
    WHERE c.doctor_id = auth.uid()
  );
END;
$$;

-- ============================================
-- 8. RPC: Assign Receptionist to Clinic
-- ============================================
CREATE OR REPLACE FUNCTION assign_receptionist(
  p_clinic_id uuid,
  p_receptionist_email text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_doctor_role text;
  v_receptionist_id uuid;
  v_receptionist_role text;
BEGIN
  -- 1. Verify caller is a doctor
  SELECT role INTO v_doctor_role FROM user_roles WHERE user_id = auth.uid();
  IF v_doctor_role != 'doctor' THEN
    RETURN jsonb_build_object('success', false, 'message', 'Only doctors can assign receptionists');
  END IF;

  -- 2. Verify clinic belongs to this doctor
  IF NOT EXISTS (SELECT 1 FROM clinics WHERE id = p_clinic_id AND doctor_id = auth.uid()) THEN
    RETURN jsonb_build_object('success', false, 'message', 'Clinic not found or not owned by you');
  END IF;

  -- 3. Find the receptionist user by email
  SELECT id INTO v_receptionist_id FROM auth.users WHERE email = p_receptionist_email;
  IF v_receptionist_id IS NULL THEN
    RETURN jsonb_build_object('success', false, 'message', 'User with this email not found. They must sign up first.');
  END IF;

  -- 4. Verify/Set their role as receptionist
  SELECT role INTO v_receptionist_role FROM user_roles WHERE user_id = v_receptionist_id;
  IF v_receptionist_role IS NULL THEN
    INSERT INTO user_roles (user_id, role) VALUES (v_receptionist_id, 'receptionist');
  ELSIF v_receptionist_role != 'receptionist' THEN
    RETURN jsonb_build_object('success', false, 'message', 'This user is registered as a doctor, not a receptionist');
  END IF;

  -- 5. Assign to clinic
  INSERT INTO clinic_staff (clinic_id, user_id, role)
  VALUES (p_clinic_id, v_receptionist_id, 'receptionist')
  ON CONFLICT (clinic_id, user_id) DO NOTHING;

  RETURN jsonb_build_object('success', true, 'message', 'Receptionist assigned to clinic');
END;
$$;
