-- ============================================================================
-- CUSTOM DRUG & INSTRUCTIONS LISTS (per Doctor)
-- ============================================================================
-- Run this in Supabase SQL Editor.
-- Creates two tables + RLS + RPCs for doctor-managed custom lists.
-- ============================================================================


-- ============================================================================
-- STEP 1: CREATE TABLES
-- ============================================================================

-- ─── 1A. DOCTOR CUSTOM DRUGS ───────────────────────────────────────────────
-- Each doctor can build a personal drug formulary for quick search & add.
-- ─────────────────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS doctor_custom_drugs (
  id          uuid        DEFAULT gen_random_uuid() PRIMARY KEY,
  doctor_id   uuid        REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  name        text        NOT NULL,
  created_at  timestamptz DEFAULT now(),
  UNIQUE(doctor_id, name)
);

ALTER TABLE doctor_custom_drugs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Doctors can view own custom drugs"
  ON doctor_custom_drugs FOR SELECT
  USING (auth.uid() = doctor_id);

CREATE POLICY "Doctors can insert own custom drugs"
  ON doctor_custom_drugs FOR INSERT
  WITH CHECK (auth.uid() = doctor_id);

CREATE POLICY "Doctors can delete own custom drugs"
  ON doctor_custom_drugs FOR DELETE
  USING (auth.uid() = doctor_id);


-- ─── 1B. DOCTOR CUSTOM INSTRUCTIONS ────────────────────────────────────────
-- Stores custom investigations / instructions per doctor, with optional
-- category label for grouping (e.g. "Lab", "Imaging", "General").
-- ─────────────────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS doctor_custom_instructions (
  id          uuid        DEFAULT gen_random_uuid() PRIMARY KEY,
  doctor_id   uuid        REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  content     text        NOT NULL,
  category    text        DEFAULT 'General',
  created_at  timestamptz DEFAULT now(),
  UNIQUE(doctor_id, content)
);

ALTER TABLE doctor_custom_instructions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Doctors can view own custom instructions"
  ON doctor_custom_instructions FOR SELECT
  USING (auth.uid() = doctor_id);

CREATE POLICY "Doctors can insert own custom instructions"
  ON doctor_custom_instructions FOR INSERT
  WITH CHECK (auth.uid() = doctor_id);

CREATE POLICY "Doctors can delete own custom instructions"
  ON doctor_custom_instructions FOR DELETE
  USING (auth.uid() = doctor_id);


-- ============================================================================
-- STEP 2: CREATE RPCs
-- ============================================================================

-- ─── 2A. GET DOCTOR CUSTOM DRUGS ───────────────────────────────────────────
DROP FUNCTION IF EXISTS get_doctor_custom_drugs();
CREATE OR REPLACE FUNCTION get_doctor_custom_drugs()
RETURNS TABLE (id uuid, name text, created_at timestamptz)
LANGUAGE plpgsql
SECURITY DEFINER
AS $fn$
BEGIN
  RETURN QUERY
  SELECT dcd.id, dcd.name, dcd.created_at
  FROM doctor_custom_drugs dcd
  WHERE dcd.doctor_id = auth.uid()
  ORDER BY dcd.name ASC;
END;
$fn$;


-- ─── 2B. ADD DOCTOR CUSTOM DRUG ───────────────────────────────────────────
DROP FUNCTION IF EXISTS add_doctor_custom_drug(text);
CREATE OR REPLACE FUNCTION add_doctor_custom_drug(p_name text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
AS $fn$
DECLARE
  v_id uuid;
BEGIN
  INSERT INTO doctor_custom_drugs (doctor_id, name)
  VALUES (auth.uid(), p_name)
  ON CONFLICT (doctor_id, name) DO NOTHING
  RETURNING id INTO v_id;

  IF v_id IS NULL THEN
    RETURN jsonb_build_object('success', false, 'message', 'Drug already exists');
  END IF;

  RETURN jsonb_build_object('success', true, 'id', v_id, 'message', 'Drug added');
END;
$fn$;


-- ─── 2C. DELETE DOCTOR CUSTOM DRUG ─────────────────────────────────────────
DROP FUNCTION IF EXISTS delete_doctor_custom_drug(uuid);
CREATE OR REPLACE FUNCTION delete_doctor_custom_drug(p_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
AS $fn$
BEGIN
  DELETE FROM doctor_custom_drugs
  WHERE id = p_id AND doctor_id = auth.uid();

  RETURN jsonb_build_object('success', true, 'message', 'Drug deleted');
END;
$fn$;


-- ─── 2D. GET DOCTOR CUSTOM INSTRUCTIONS ────────────────────────────────────
DROP FUNCTION IF EXISTS get_doctor_custom_instructions();
CREATE OR REPLACE FUNCTION get_doctor_custom_instructions()
RETURNS TABLE (id uuid, content text, category text, created_at timestamptz)
LANGUAGE plpgsql
SECURITY DEFINER
AS $fn$
BEGIN
  RETURN QUERY
  SELECT dci.id, dci.content, dci.category, dci.created_at
  FROM doctor_custom_instructions dci
  WHERE dci.doctor_id = auth.uid()
  ORDER BY dci.category ASC, dci.content ASC;
END;
$fn$;


-- ─── 2E. ADD DOCTOR CUSTOM INSTRUCTION ─────────────────────────────────────
DROP FUNCTION IF EXISTS add_doctor_custom_instruction(text, text);
CREATE OR REPLACE FUNCTION add_doctor_custom_instruction(
  p_content text,
  p_category text DEFAULT 'General'
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
AS $fn$
DECLARE
  v_id uuid;
BEGIN
  INSERT INTO doctor_custom_instructions (doctor_id, content, category)
  VALUES (auth.uid(), p_content, COALESCE(p_category, 'General'))
  ON CONFLICT (doctor_id, content) DO NOTHING
  RETURNING id INTO v_id;

  IF v_id IS NULL THEN
    RETURN jsonb_build_object('success', false, 'message', 'Instruction already exists');
  END IF;

  RETURN jsonb_build_object('success', true, 'id', v_id, 'message', 'Instruction added');
END;
$fn$;


-- ─── 2F. DELETE DOCTOR CUSTOM INSTRUCTION ──────────────────────────────────
DROP FUNCTION IF EXISTS delete_doctor_custom_instruction(uuid);
CREATE OR REPLACE FUNCTION delete_doctor_custom_instruction(p_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
AS $fn$
BEGIN
  DELETE FROM doctor_custom_instructions
  WHERE id = p_id AND doctor_id = auth.uid();

  RETURN jsonb_build_object('success', true, 'message', 'Instruction deleted');
END;
$fn$;
