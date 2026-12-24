-- =====================================================================
-- Online Exam Office Web App — Supabase PostgreSQL Schema
-- Run this entire script in your Supabase Project → SQL Editor → Run
-- =====================================================================

-- Enable pgcrypto for secure password hashing
create extension if not exists pgcrypto;

-- 1. Exam Office Settings
create table if not exists public.exam_settings (
  id int primary key default 1 check (id = 1),
  institution_name text not null default 'Horizon Model High School',
  exam_title text not null default 'Annual Term Examination 2026',
  academic_year text not null default '2026–2027',
  default_max_marks int not null default 100,
  default_passing_marks int not null default 33,
  updated_at timestamptz not null default now()
);

-- 2. Teachers (assigned class & subject)
create table if not exists public.teachers (
  id uuid primary key default gen_random_uuid(),
  teacher_code text not null unique,
  full_name text not null,
  password_hash text not null,
  assigned_class text not null,
  assigned_subject text not null,
  max_marks int not null default 100 check (max_marks > 0),
  passing_marks int not null default 33 check (passing_marks >= 0),
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

-- Safe public view (never exposes password_hash)
create or replace view public.teachers_public
with (security_invoker = false) as
select
  id,
  teacher_code,
  full_name,
  assigned_class,
  assigned_subject,
  max_marks,
  passing_marks,
  is_active,
  created_at
from public.teachers;

-- 3. Admins
create table if not exists public.admins (
  id uuid primary key default gen_random_uuid(),
  username text not null unique,
  full_name text not null,
  password_hash text not null,
  created_at timestamptz not null default now()
);

-- 4. Students
create table if not exists public.students (
  id uuid primary key default gen_random_uuid(),
  roll_number text not null unique,
  full_name text not null,
  father_name text default '',
  class_name text not null,
  created_at timestamptz not null default now()
);

create index if not exists idx_students_class on public.students (class_name, roll_number);

-- 5. Submissions (tracks Draft / Submitted & Locked / Unlocked status per teacher assignment)
create table if not exists public.submissions (
  id uuid primary key default gen_random_uuid(),
  teacher_id uuid not null references public.teachers(id) on delete cascade,
  class_name text not null,
  subject_name text not null,
  max_marks int not null default 100,
  status text not null default 'draft' check (status in ('draft', 'submitted', 'unlocked')),
  submitted_at timestamptz,
  unlocked_at timestamptz,
  unlocked_by text,
  admin_note text default '',
  updated_at timestamptz not null default now(),
  unique (teacher_id, class_name, subject_name)
);

-- 6. Marks (per student, class, subject)
create table if not exists public.marks (
  id uuid primary key default gen_random_uuid(),
  submission_id uuid references public.submissions(id) on delete cascade,
  student_id uuid not null references public.students(id) on delete cascade,
  teacher_id uuid not null references public.teachers(id) on delete cascade,
  class_name text not null,
  subject_name text not null,
  obtained_marks numeric(6,2),
  max_marks int not null default 100,
  is_absent boolean not null default false,
  remarks text default '',
  updated_at timestamptz not null default now(),
  unique (student_id, class_name, subject_name)
);

create index if not exists idx_marks_teacher on public.marks (teacher_id);
create index if not exists idx_marks_class_subject on public.marks (class_name, subject_name);

-- 7. Secure Login & Account RPCs (SECURITY DEFINER so password hashes stay hidden)
create or replace function public.verify_teacher_login(
  p_teacher_code text,
  p_password text
)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  t record;
begin
  select * into t
  from public.teachers
  where lower(teacher_code) = lower(trim(p_teacher_code))
    and is_active = true;

  if not found or t.password_hash <> crypt(p_password, t.password_hash) then
    return null;
  end if;

  return jsonb_build_object(
    'id', t.id,
    'teacher_code', t.teacher_code,
    'full_name', t.full_name,
    'assigned_class', t.assigned_class,
    'assigned_subject', t.assigned_subject,
    'max_marks', t.max_marks,
    'passing_marks', t.passing_marks,
    'is_active', t.is_active,
    'created_at', t.created_at
  );
end;
$$;

create or replace function public.verify_admin_login(
  p_username text,
  p_password text
)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  a record;
begin
  select * into a
  from public.admins
  where lower(username) = lower(trim(p_username));

  if not found or a.password_hash <> crypt(p_password, a.password_hash) then
    return null;
  end if;

  return jsonb_build_object(
    'id', a.id,
    'username', a.username,
    'full_name', a.full_name,
    'created_at', a.created_at
  );
end;
$$;

create or replace function public.create_teacher_account(
  p_teacher_code text,
  p_full_name text,
  p_password text,
  p_assigned_class text,
  p_assigned_subject text,
  p_max_marks int default 100,
  p_passing_marks int default 33
)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  t record;
begin
  insert into public.teachers (
    teacher_code, full_name, password_hash,
    assigned_class, assigned_subject, max_marks, passing_marks
  )
  values (
    upper(trim(p_teacher_code)),
    trim(p_full_name),
    crypt(p_password, gen_salt('bf')),
    trim(p_assigned_class),
    trim(p_assigned_subject),
    p_max_marks,
    p_passing_marks
  )
  returning * into t;

  return jsonb_build_object(
    'id', t.id,
    'teacher_code', t.teacher_code,
    'full_name', t.full_name,
    'assigned_class', t.assigned_class,
    'assigned_subject', t.assigned_subject,
    'max_marks', t.max_marks,
    'passing_marks', t.passing_marks,
    'is_active', t.is_active,
    'created_at', t.created_at
  );
end;
$$;

-- 8. Row Level Security (RLS)
-- NOTE: For stricter production deployments, migrate login to Supabase Auth
-- and scope policies to auth.uid() / JWT claims.
alter table public.exam_settings enable row level security;
alter table public.teachers enable row level security;
alter table public.admins enable row level security;
alter table public.students enable row level security;
alter table public.submissions enable row level security;
alter table public.marks enable row level security;

-- Lock down raw teachers & admins tables (password_hash never exposed directly)
revoke all on table public.admins from anon, authenticated;
revoke all on table public.teachers from anon, authenticated;
grant select on public.teachers_public to anon, authenticated;
grant execute on function public.verify_teacher_login(text, text) to anon, authenticated;
grant execute on function public.verify_admin_login(text, text) to anon, authenticated;
grant execute on function public.create_teacher_account(text, text, text, text, text, int, int) to anon, authenticated;

-- App policies for exam_settings, students, submissions, marks
drop policy if exists "Public read exam_settings" on public.exam_settings;
create policy "Public read exam_settings" on public.exam_settings for select using (true);
drop policy if exists "Public update exam_settings" on public.exam_settings;
create policy "Public update exam_settings" on public.exam_settings for all using (true) with check (true);

drop policy if exists "App access students" on public.students;
create policy "App access students" on public.students for all using (true) with check (true);

drop policy if exists "App access submissions" on public.submissions;
create policy "App access submissions" on public.submissions for all using (true) with check (true);

drop policy if exists "App access marks" on public.marks;
create policy "App access marks" on public.marks for all using (true) with check (true);

grant select, insert, update, delete on public.exam_settings to anon, authenticated;
grant select, insert, update, delete on public.students to anon, authenticated;
grant select, insert, update, delete on public.submissions to anon, authenticated;
grant select, insert, update, delete on public.marks to anon, authenticated;

-- Enable Realtime on submissions & marks (safe to re-run)
do $$
begin
  alter publication supabase_realtime add table public.submissions;
exception when duplicate_object then null;
end $$;

do $$
begin
  alter publication supabase_realtime add table public.marks;
exception when duplicate_object then null;
end $$;

-- 9. Seed Demo Data (idempotent)
insert into public.exam_settings (id, institution_name, exam_title, academic_year, default_max_marks, default_passing_marks)
values (1, 'Horizon Model High School', 'Annual Term Examination 2026', '2026–2027', 100, 33)
on conflict (id) do nothing;

insert into public.admins (username, full_name, password_hash)
values ('admin', 'Controller of Examinations', crypt('admin123', gen_salt('bf')))
on conflict (username) do nothing;

insert into public.teachers (teacher_code, full_name, password_hash, assigned_class, assigned_subject, max_marks, passing_marks)
values
  ('T-101', 'Prof. Tariq Mahmood', crypt('pass123', gen_salt('bf')), 'Grade 10-A', 'Mathematics', 100, 33),
  ('T-102', 'Ms. Ayesha Siddiqui', crypt('pass123', gen_salt('bf')), 'Grade 10-A', 'Physics', 75, 25),
  ('T-103', 'Mr. Bilal Ahmed',     crypt('pass123', gen_salt('bf')), 'Grade 10-A', 'English', 100, 33),
  ('T-104', 'Mrs. Sana Farooq',    crypt('pass123', gen_salt('bf')), 'Grade 9-B',  'Chemistry', 75, 25)
on conflict (teacher_code) do nothing;

insert into public.students (roll_number, full_name, father_name, class_name)
values
  ('10A-01', 'Hamza Ali Khan',      'Imran Khan',       'Grade 10-A'),
  ('10A-02', 'Zainab Fatima',       'Nadeem Akhtar',    'Grade 10-A'),
  ('10A-03', 'Usman Farooq',        'Farooq Ahmad',     'Grade 10-A'),
  ('10A-04', 'Hira Mansoor',        'Mansoor ul Haq',   'Grade 10-A'),
  ('10A-05', 'Saad Abdullah',       'Abdullah Qureshi', 'Grade 10-A'),
  ('10A-06', 'Mariam Tariq',        'Tariq Javed',      'Grade 10-A'),
  ('10A-07', 'Daniyal Raza',        'Raza Hussain',     'Grade 10-A'),
  ('10A-08', 'Areeba Shah',         'Kamran Shah',      'Grade 10-A'),
  ('10A-09', 'Fawad Hassan',        'Hassan Mujtaba',   'Grade 10-A'),
  ('10A-10', 'Eman Zahra',          'Salman Zaidi',     'Grade 10-A'),
  ('9B-01',  'Huzaifa Siddiqui',    'Asim Siddiqui',    'Grade 9-B'),
  ('9B-02',  'Laiba Nadeem',        'Nadeem Iqbal',     'Grade 9-B'),
  ('9B-03',  'Ahmed Mujtaba',       'Zahid Mahmood',    'Grade 9-B'),
  ('9B-04',  'Sadia Bibi',          'Akram Khan',       'Grade 9-B'),
  ('9B-05',  'Talha Zubair',        'Zubair Anwar',     'Grade 9-B'),
  ('9B-06',  'Nimra Aslam',         'Muhammad Aslam',   'Grade 9-B')
on conflict (roll_number) do nothing;

-- Seed one locked submission (Physics T-102) and one draft (Mathematics T-101)
do $$
declare
  v_t102 uuid;
  v_t101 uuid;
  v_sub102 uuid;
  v_sub101 uuid;
begin
  select id into v_t102 from public.teachers where teacher_code = 'T-102';
  select id into v_t101 from public.teachers where teacher_code = 'T-101';

  if v_t102 is not null then
    insert into public.submissions (teacher_id, class_name, subject_name, max_marks, status, submitted_at)
    values (v_t102, 'Grade 10-A', 'Physics', 75, 'submitted', now() - interval '2 hours')
    on conflict (teacher_id, class_name, subject_name) do nothing
    returning id into v_sub102;

    if v_sub102 is not null then
      insert into public.marks (submission_id, student_id, teacher_id, class_name, subject_name, obtained_marks, max_marks, is_absent)
      select v_sub102, s.id, v_t102, 'Grade 10-A', 'Physics',
        case s.roll_number
          when '10A-01' then 68
          when '10A-02' then 72
          when '10A-03' then 54
          when '10A-04' then 61
          when '10A-05' then null
          when '10A-06' then 70
          when '10A-07' then 49
          when '10A-08' then 66
          when '10A-09' then 42
          when '10A-10' then 74
        end,
        75,
        s.roll_number = '10A-05'
      from public.students s
      where s.class_name = 'Grade 10-A'
      on conflict (student_id, class_name, subject_name) do nothing;
    end if;
  end if;

  if v_t101 is not null then
    insert into public.submissions (teacher_id, class_name, subject_name, max_marks, status)
    values (v_t101, 'Grade 10-A', 'Mathematics', 100, 'draft')
    on conflict (teacher_id, class_name, subject_name) do nothing
    returning id into v_sub101;

    if v_sub101 is not null then
      insert into public.marks (submission_id, student_id, teacher_id, class_name, subject_name, obtained_marks, max_marks, is_absent)
      select v_sub101, s.id, v_t101, 'Grade 10-A', 'Mathematics',
        case s.roll_number
          when '10A-01' then 88
          when '10A-02' then 94
          when '10A-03' then 71
          when '10A-04' then 83
          when '10A-05' then null
          else null
        end,
        100,
        s.roll_number = '10A-05'
      from public.students s
      where s.class_name = 'Grade 10-A' and s.roll_number in ('10A-01','10A-02','10A-03','10A-04','10A-05')
      on conflict (student_id, class_name, subject_name) do nothing;
    end if;
  end if;
end $$;
