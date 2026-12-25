-- =====================================================================
-- College Structure Migration (Part 1 & Part 2, 6 Programs, Boys/Girls)
-- Run this in Supabase Dashboard → SQL Editor → New Query → Run
-- Safe to re-run (idempotent).
-- =====================================================================

-- 1. Add Part, Program, Section columns to students
alter table public.students
  add column if not exists part text default '',
  add column if not exists program text default '',
  add column if not exists section text default '';

create index if not exists idx_students_college
  on public.students (part, program, section, roll_number);

-- 2. Add test_date and passing_marks to submissions
alter table public.submissions
  add column if not exists test_date date not null default current_date,
  add column if not exists passing_marks int not null default 33;

-- 3. Add test_date to marks
alter table public.marks
  add column if not exists test_date date not null default current_date;

-- 4. Update unique constraints so multiple tests on different dates are saved separately
alter table public.submissions
  drop constraint if exists submissions_teacher_id_class_name_subject_name_key;
do $$
begin
  alter table public.submissions
    add constraint submissions_teacher_class_subject_date_key
    unique (teacher_id, class_name, subject_name, test_date);
exception when duplicate_object then null;
end $$;

alter table public.marks
  drop constraint if exists marks_student_id_class_name_subject_name_key;
do $$
begin
  alter table public.marks
    add constraint marks_student_class_subject_date_key
    unique (student_id, class_name, subject_name, test_date);
exception when duplicate_object then null;
end $$;

create index if not exists idx_submissions_test_date
  on public.submissions (test_date desc, class_name);
create index if not exists idx_marks_test_date
  on public.marks (test_date desc, class_name, subject_name);

-- 5. Clean up old school demo rows (Grade 10-A / Grade 9-B) — safe, only removes sample grades
delete from public.marks where class_name in ('Grade 10-A', 'Grade 9-B');
delete from public.submissions where class_name in ('Grade 10-A', 'Grade 9-B');
delete from public.students where class_name in ('Grade 10-A', 'Grade 9-B');

-- 6. Update seeded teacher default classes to College Part 1 / Part 2
update public.teachers set assigned_class = 'Part 1 - FSC Pre Engg (Boys)' where teacher_code = 'T-101';
update public.teachers set assigned_class = 'Part 1 - FSC Pre Medical (Girls)' where teacher_code = 'T-102';
update public.teachers set assigned_class = 'Part 2 - ICS Jinnah (Boys)' where teacher_code = 'T-103';
update public.teachers set assigned_class = 'Part 2 - ICOM (Girls)' where teacher_code = 'T-104';

-- 7. Update institution default title (if still default)
update public.exam_settings
set institution_name = 'Aspire College',
    exam_title = 'College Test & Exam Portal'
where id = 1 and institution_name = 'Horizon Model High School';

-- 8. Seed sample college students across Part 1 & Part 2 (Boys & Girls)
insert into public.students (roll_number, full_name, father_name, class_name, part, program, section)
values
  -- Part 1 - FSC Pre Engg (Boys)
  ('P1-PE-B-01', 'Hamza Ali Khan',     'Imran Khan',        'Part 1 - FSC Pre Engg (Boys)',    'Part 1', 'FSC Pre Engg',    'Boys'),
  ('P1-PE-B-02', 'Usman Farooq',       'Farooq Ahmad',      'Part 1 - FSC Pre Engg (Boys)',    'Part 1', 'FSC Pre Engg',    'Boys'),
  ('P1-PE-B-03', 'Daniyal Raza',       'Raza Hussain',      'Part 1 - FSC Pre Engg (Boys)',    'Part 1', 'FSC Pre Engg',    'Boys'),
  ('P1-PE-B-04', 'Saad Abdullah',      'Abdullah Qureshi',  'Part 1 - FSC Pre Engg (Boys)',    'Part 1', 'FSC Pre Engg',    'Boys'),
  -- Part 1 - FSC Pre Engg (Girls)
  ('P1-PE-G-01', 'Zainab Fatima',      'Nadeem Akhtar',     'Part 1 - FSC Pre Engg (Girls)',   'Part 1', 'FSC Pre Engg',    'Girls'),
  ('P1-PE-G-02', 'Hira Mansoor',       'Mansoor ul Haq',    'Part 1 - FSC Pre Engg (Girls)',   'Part 1', 'FSC Pre Engg',    'Girls'),
  -- Part 1 - FSC Pre Medical (Boys)
  ('P1-PM-B-01', 'Fawad Hassan',       'Hassan Mujtaba',    'Part 1 - FSC Pre Medical (Boys)', 'Part 1', 'FSC Pre Medical', 'Boys'),
  ('P1-PM-B-02', 'Talha Zubair',       'Zubair Anwar',      'Part 1 - FSC Pre Medical (Boys)', 'Part 1', 'FSC Pre Medical', 'Boys'),
  -- Part 1 - FSC Pre Medical (Girls)
  ('P1-PM-G-01', 'Mariam Tariq',       'Tariq Javed',       'Part 1 - FSC Pre Medical (Girls)','Part 1', 'FSC Pre Medical', 'Girls'),
  ('P1-PM-G-02', 'Areeba Shah',        'Kamran Shah',       'Part 1 - FSC Pre Medical (Girls)','Part 1', 'FSC Pre Medical', 'Girls'),
  -- Part 1 - ICS Jinnah (Boys & Girls)
  ('P1-IJ-B-01', 'Huzaifa Siddiqui',   'Asim Siddiqui',     'Part 1 - ICS Jinnah (Boys)',      'Part 1', 'ICS Jinnah',      'Boys'),
  ('P1-IJ-B-02', 'Bilal Tariq',        'Tariq Mahmood',     'Part 1 - ICS Jinnah (Boys)',      'Part 1', 'ICS Jinnah',      'Boys'),
  ('P1-IJ-G-01', 'Eman Zahra',         'Salman Zaidi',      'Part 1 - ICS Jinnah (Girls)',     'Part 1', 'ICS Jinnah',      'Girls'),
  -- Part 1 - ICS Iqbal (Boys & Girls)
  ('P1-IQ-B-01', 'Ahmed Mujtaba',      'Zahid Mahmood',     'Part 1 - ICS Iqbal (Boys)',       'Part 1', 'ICS Iqbal',       'Boys'),
  ('P1-IQ-G-01', 'Laiba Nadeem',       'Nadeem Iqbal',      'Part 1 - ICS Iqbal (Girls)',      'Part 1', 'ICS Iqbal',       'Girls'),
  -- Part 1 - FA IT (Boys & Girls)
  ('P1-FA-B-01', 'Zeeshan Ali',        'Amjad Ali',         'Part 1 - FA IT (Boys)',           'Part 1', 'FA IT',           'Boys'),
  ('P1-FA-G-01', 'Sadia Bibi',         'Akram Khan',        'Part 1 - FA IT (Girls)',          'Part 1', 'FA IT',           'Girls'),
  -- Part 1 - ICOM (Boys & Girls)
  ('P1-IC-B-01', 'Salman Qureshi',     'Rashid Qureshi',    'Part 1 - ICOM (Boys)',            'Part 1', 'ICOM',            'Boys'),
  ('P1-IC-G-01', 'Nimra Aslam',        'Muhammad Aslam',    'Part 1 - ICOM (Girls)',           'Part 1', 'ICOM',            'Girls'),

  -- Part 2 samples
  ('P2-PE-B-01', 'Abdullah Naveed',    'Naveed Akhtar',     'Part 2 - FSC Pre Engg (Boys)',    'Part 2', 'FSC Pre Engg',    'Boys'),
  ('P2-PE-G-01', 'Ayesha Noor',        'Imran Noor',        'Part 2 - FSC Pre Engg (Girls)',   'Part 2', 'FSC Pre Engg',    'Girls'),
  ('P2-PM-G-01', 'Khadija Imran',      'Imran Majeed',      'Part 2 - FSC Pre Medical (Girls)','Part 2', 'FSC Pre Medical', 'Girls'),
  ('P2-IJ-B-01', 'Hassan Raza',        'Ali Raza',          'Part 2 - ICS Jinnah (Boys)',      'Part 2', 'ICS Jinnah',      'Boys'),
  ('P2-IJ-G-01', 'Zoya Malik',         'Tariq Malik',       'Part 2 - ICS Jinnah (Girls)',     'Part 2', 'ICS Jinnah',      'Girls'),
  ('P2-IQ-B-01', 'Umer Farooq',        'Farooq Siddiqui',   'Part 2 - ICS Iqbal (Boys)',       'Part 2', 'ICS Iqbal',       'Boys'),
  ('P2-FA-G-01', 'Fatima Zahid',       'Zahid Ali',         'Part 2 - FA IT (Girls)',          'Part 2', 'FA IT',           'Girls'),
  ('P2-IC-B-01', 'Kamran Yousaf',      'Yousaf Khan',       'Part 2 - ICOM (Boys)',            'Part 2', 'ICOM',            'Boys'),
  ('P2-IC-G-01', 'Iqra Bashir',        'Bashir Ahmed',      'Part 2 - ICOM (Girls)',           'Part 2', 'ICOM',            'Girls')
on conflict (roll_number) do nothing;
