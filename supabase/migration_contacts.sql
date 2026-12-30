-- =====================================================================
-- Add guardian_phone column to students for SMS / WhatsApp Result Alerts
-- Run this in Supabase Dashboard → SQL Editor → New Query → Run
-- Safe to re-run (idempotent).
-- =====================================================================

alter table public.students
  add column if not exists guardian_phone text default '';
