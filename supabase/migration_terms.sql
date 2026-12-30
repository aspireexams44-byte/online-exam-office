-- =====================================================================
-- Add Term / Exam Column (Periodic Test 1–10, Send Up, Resend Up,
-- Test Series 1–10, Pre Board)
-- Run this in Supabase Dashboard → SQL Editor → New Query → Run
-- Safe to re-run (idempotent).
-- =====================================================================

-- 1. Add term_name column to submissions and marks
alter table public.submissions
  add column if not exists term_name text not null default 'Periodic Test 1';

alter table public.marks
  add column if not exists term_name text not null default 'Periodic Test 1';

-- 2. Update unique constraints to include term_name
alter table public.submissions
  drop constraint if exists submissions_teacher_class_subject_date_key;
alter table public.submissions
  drop constraint if exists submissions_teacher_id_class_name_subject_name_key;
do $$
begin
  alter table public.submissions
    add constraint submissions_teacher_class_subject_term_date_key
    unique (teacher_id, class_name, subject_name, term_name, test_date);
exception when duplicate_object then null;
end $$;

alter table public.marks
  drop constraint if exists marks_student_class_subject_date_key;
alter table public.marks
  drop constraint if exists marks_student_id_class_name_subject_name_key;
do $$
begin
  alter table public.marks
    add constraint marks_student_class_subject_term_date_key
    unique (student_id, class_name, subject_name, term_name, test_date);
exception when duplicate_object then null;
end $$;

create index if not exists idx_submissions_term
  on public.submissions (term_name, test_date desc);
create index if not exists idx_marks_term
  on public.marks (term_name, test_date desc);
