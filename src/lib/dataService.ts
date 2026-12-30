import { supabase } from './supabase';
import {
  DEMO_ADMIN_CREDENTIAL,
  DEMO_TEACHER_PASSWORDS,
  loadDemoState,
  resetDemoState,
  saveDemoState,
} from './demoData';
import { DEFAULT_EXAM_TERM, formatClassName, getTodayISO, parseClassName } from './college';
import type {
  AdminUser,
  AppDatabaseState,
  DataSourceMode,
  ExamSettings,
  MarkRecord,
  Student,
  Submission,
  Teacher,
  TeacherTestSelection,
} from '../types';

function makeId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export async function detectDataSource(): Promise<{
  mode: DataSourceMode;
  reason?: string;
}> {
  try {
    const { error } = await supabase
      .from('teachers_public')
      .select('id', { count: 'exact', head: true });

    if (!error) {
      return { mode: 'supabase' };
    }
    return {
      mode: 'demo',
      reason:
        error.code === 'PGRST205' || error.message.includes('schema cache')
          ? 'Supabase project connected, but exam tables are not created yet. Run the Setup SQL in Supabase SQL Editor to go live.'
          : error.message,
    };
  } catch (err) {
    return {
      mode: 'demo',
      reason: err instanceof Error ? err.message : 'Unable to reach Supabase.',
    };
  }
}

export async function fetchAllData(mode: DataSourceMode): Promise<AppDatabaseState> {
  if (mode !== 'supabase') {
    return loadDemoState();
  }

  const [settingsRes, teachersRes, studentsRes, submissionsRes, marksRes] =
    await Promise.all([
      supabase.from('exam_settings').select('*').eq('id', 1).maybeSingle(),
      supabase
        .from('teachers_public')
        .select('*')
        .order('assigned_class', { ascending: true })
        .order('assigned_subject', { ascending: true }),
      supabase
        .from('students')
        .select('*')
        .order('class_name', { ascending: true })
        .order('roll_number', { ascending: true }),
      supabase.from('submissions').select('*'),
      supabase.from('marks').select('*'),
    ]);

  if (teachersRes.error) throw teachersRes.error;
  if (studentsRes.error) throw studentsRes.error;
  if (submissionsRes.error) throw submissionsRes.error;
  if (marksRes.error) throw marksRes.error;

  const settings: ExamSettings = settingsRes.data || {
    id: 1,
    institution_name: 'Aspire College',
    exam_title: 'College Test & Exam Portal',
    academic_year: '2026–2027',
    default_max_marks: 50,
    default_passing_marks: 17,
  };

  const rawSubs = (submissionsRes.data || []) as Record<string, unknown>[];
  const rawStudents = (studentsRes.data || []) as Record<string, unknown>[];
  const supportsCollegeFields =
    rawSubs.length === 0
      ? rawStudents.length === 0
        ? true
        : 'part' in rawStudents[0]
      : 'test_date' in rawSubs[0];

  const students: Student[] = rawStudents.map((s) => {
    const className = String(s.class_name || '');
    const parsed = parseClassName(className);
    return {
      id: String(s.id),
      roll_number: String(s.roll_number),
      full_name: String(s.full_name),
      father_name: String(s.father_name || ''),
      guardian_phone: String(s.guardian_phone || ''),
      class_name: className,
      part: String(s.part || parsed.part || ''),
      program: String(s.program || parsed.program || ''),
      section: String(s.section || parsed.section || ''),
      created_at: s.created_at ? String(s.created_at) : undefined,
    };
  });

  const submissions: Submission[] = rawSubs.map((sub) => ({
    id: String(sub.id),
    teacher_id: String(sub.teacher_id),
    class_name: String(sub.class_name),
    subject_name: String(sub.subject_name),
    term_name: sub.term_name ? String(sub.term_name) : DEFAULT_EXAM_TERM,
    test_date: sub.test_date ? String(sub.test_date) : getTodayISO(),
    max_marks: Number(sub.max_marks || 100),
    passing_marks:
      sub.passing_marks !== undefined && sub.passing_marks !== null
        ? Number(sub.passing_marks)
        : Math.ceil(Number(sub.max_marks || 100) * 0.33),
    status: (sub.status as Submission['status']) || 'draft',
    submitted_at: sub.submitted_at ? String(sub.submitted_at) : null,
    unlocked_at: sub.unlocked_at ? String(sub.unlocked_at) : null,
    unlocked_by: sub.unlocked_by ? String(sub.unlocked_by) : null,
    admin_note: sub.admin_note ? String(sub.admin_note) : '',
    updated_at: sub.updated_at ? String(sub.updated_at) : undefined,
  }));

  const marks: MarkRecord[] = ((marksRes.data || []) as Record<string, unknown>[]).map((m) => ({
    id: String(m.id),
    submission_id: m.submission_id ? String(m.submission_id) : null,
    student_id: String(m.student_id),
    teacher_id: String(m.teacher_id),
    class_name: String(m.class_name),
    subject_name: String(m.subject_name),
    term_name: m.term_name ? String(m.term_name) : DEFAULT_EXAM_TERM,
    test_date: m.test_date ? String(m.test_date) : getTodayISO(),
    obtained_marks:
      m.obtained_marks === null || m.obtained_marks === undefined
        ? null
        : Number(m.obtained_marks),
    max_marks: Number(m.max_marks || 100),
    is_absent: Boolean(m.is_absent),
    remarks: m.remarks ? String(m.remarks) : '',
    updated_at: m.updated_at ? String(m.updated_at) : undefined,
  }));

  return {
    settings,
    teachers: (teachersRes.data || []) as Teacher[],
    students,
    submissions,
    marks,
    supportsCollegeFields,
  };
}

export function subscribeToRealtimeChanges(
  mode: DataSourceMode,
  onChange: () => void
): () => void {
  if (mode !== 'supabase') {
    const handler = (e: StorageEvent) => {
      if (e.key === 'exam_office_demo_db_v2') onChange();
    };
    window.addEventListener('storage', handler);
    return () => window.removeEventListener('storage', handler);
  }

  const channel = supabase
    .channel('exam-office-live')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'submissions' }, onChange)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'marks' }, onChange)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'students' }, onChange)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'exam_settings' }, onChange)
    .subscribe();

  return () => {
    supabase.removeChannel(channel);
  };
}

export async function loginTeacher(
  mode: DataSourceMode,
  teacherCode: string,
  password: string
): Promise<Teacher> {
  const cleanCode = teacherCode.trim().toUpperCase();
  if (!cleanCode || !password) {
    throw new Error('Please enter both Teacher ID and Password.');
  }

  if (mode === 'supabase') {
    const { data, error } = await supabase.rpc('verify_teacher_login', {
      p_teacher_code: cleanCode,
      p_password: password,
    });
    if (error) throw new Error(error.message);
    if (!data) throw new Error('Invalid Teacher ID or Password.');
    return data as Teacher;
  }

  const db = loadDemoState();
  const teacher = db.teachers.find(
    (t) => t.teacher_code.toUpperCase() === cleanCode && t.is_active
  );
  const expected = DEMO_TEACHER_PASSWORDS[cleanCode] || 'pass123';
  if (!teacher || password !== expected) {
    throw new Error('Invalid Teacher ID or Password.');
  }
  return teacher;
}

export async function loginAdmin(
  mode: DataSourceMode,
  username: string,
  password: string
): Promise<AdminUser> {
  const cleanUser = username.trim().toLowerCase();
  if (!cleanUser || !password) {
    throw new Error('Please enter both Admin Username and Password.');
  }

  if (mode === 'supabase') {
    const { data, error } = await supabase.rpc('verify_admin_login', {
      p_username: cleanUser,
      p_password: password,
    });
    if (error) throw new Error(error.message);
    if (!data) throw new Error('Invalid Admin credentials.');
    return data as AdminUser;
  }

  if (
    cleanUser !== DEMO_ADMIN_CREDENTIAL.username ||
    password !== DEMO_ADMIN_CREDENTIAL.password
  ) {
    throw new Error('Invalid Admin credentials.');
  }

  return {
    id: 'admin-demo-1',
    username: DEMO_ADMIN_CREDENTIAL.username,
    full_name: DEMO_ADMIN_CREDENTIAL.full_name,
  };
}

export interface MarkEntryPayload {
  student_id: string;
  obtained_marks: number | null;
  is_absent: boolean;
  remarks?: string;
}

export async function saveTeacherSubmission(
  mode: DataSourceMode,
  teacher: Teacher,
  selection: TeacherTestSelection,
  entries: MarkEntryPayload[],
  targetStatus: 'draft' | 'submitted'
): Promise<AppDatabaseState> {
  const now = new Date().toISOString();

  if (mode === 'supabase') {
    const termName = selection.term_name || DEFAULT_EXAM_TERM;
    const subPayload: Record<string, unknown> = {
      teacher_id: teacher.id,
      class_name: selection.class_name,
      subject_name: selection.subject_name,
      term_name: termName,
      test_date: selection.test_date,
      max_marks: selection.total_marks,
      passing_marks: selection.passing_marks,
      status: targetStatus,
      submitted_at: targetStatus === 'submitted' ? now : null,
      updated_at: now,
    };

    const { data: subRow, error: subErr } = await supabase
      .from('submissions')
      .upsert(subPayload, {
        onConflict: 'teacher_id,class_name,subject_name,term_name,test_date',
      })
      .select()
      .single();

    if (
      subErr &&
      (subErr.message.includes('term_name') ||
        subErr.message.includes('test_date') ||
        subErr.message.includes('no unique or exclusion constraint'))
    ) {
      throw new Error(
        'Database upgrade needed: please run supabase/migration_terms.sql in Supabase SQL Editor once to enable Term/Exam saving.'
      );
    }

    if (subErr) throw new Error(subErr.message);

    if (entries.length > 0) {
      const marksRows = entries.map((e) => ({
        submission_id: subRow.id,
        student_id: e.student_id,
        teacher_id: teacher.id,
        class_name: selection.class_name,
        subject_name: selection.subject_name,
        term_name: termName,
        test_date: selection.test_date,
        obtained_marks: e.is_absent ? null : e.obtained_marks,
        max_marks: selection.total_marks,
        is_absent: e.is_absent,
        remarks: e.remarks || '',
        updated_at: now,
      }));

      const { error: marksErr } = await supabase.from('marks').upsert(marksRows, {
        onConflict: 'student_id,class_name,subject_name,term_name,test_date',
      });

      if (marksErr) throw new Error(marksErr.message);
    }

    return fetchAllData(mode);
  }

  // Demo mode
  const termName = selection.term_name || DEFAULT_EXAM_TERM;
  const db = loadDemoState();
  let sub = db.submissions.find(
    (s) =>
      s.teacher_id === teacher.id &&
      s.class_name === selection.class_name &&
      s.subject_name === selection.subject_name &&
      (s.term_name || DEFAULT_EXAM_TERM) === termName &&
      (s.test_date || getTodayISO()) === selection.test_date
  );

  if (!sub) {
    sub = {
      id: makeId('sub'),
      teacher_id: teacher.id,
      class_name: selection.class_name,
      subject_name: selection.subject_name,
      term_name: termName,
      test_date: selection.test_date,
      max_marks: selection.total_marks,
      passing_marks: selection.passing_marks,
      status: targetStatus,
      submitted_at: targetStatus === 'submitted' ? now : null,
      unlocked_at: null,
      unlocked_by: null,
      admin_note: '',
      updated_at: now,
    };
    db.submissions.push(sub);
  } else {
    sub.status = targetStatus;
    sub.max_marks = selection.total_marks;
    sub.passing_marks = selection.passing_marks;
    sub.updated_at = now;
    if (targetStatus === 'submitted') sub.submitted_at = now;
  }

  for (const entry of entries) {
    const existing = db.marks.find(
      (m) =>
        m.student_id === entry.student_id &&
        m.class_name === selection.class_name &&
        m.subject_name === selection.subject_name &&
        (m.term_name || DEFAULT_EXAM_TERM) === termName &&
        (m.test_date || getTodayISO()) === selection.test_date
    );
    if (existing) {
      existing.submission_id = sub.id;
      existing.obtained_marks = entry.is_absent ? null : entry.obtained_marks;
      existing.is_absent = entry.is_absent;
      existing.max_marks = selection.total_marks;
      existing.remarks = entry.remarks || '';
      existing.updated_at = now;
    } else {
      db.marks.push({
        id: makeId('m'),
        submission_id: sub.id,
        student_id: entry.student_id,
        teacher_id: teacher.id,
        class_name: selection.class_name,
        subject_name: selection.subject_name,
        term_name: termName,
        test_date: selection.test_date,
        obtained_marks: entry.is_absent ? null : entry.obtained_marks,
        max_marks: selection.total_marks,
        is_absent: entry.is_absent,
        remarks: entry.remarks || '',
        updated_at: now,
      });
    }
  }

  saveDemoState(db);
  return db;
}

export async function toggleSubmissionLock(
  mode: DataSourceMode,
  submissionTarget: {
    teacher_id: string;
    class_name: string;
    subject_name: string;
    term_name?: string;
    test_date: string;
    max_marks: number;
    passing_marks?: number;
  },
  unlock: boolean,
  adminName: string,
  note?: string
): Promise<AppDatabaseState> {
  const now = new Date().toISOString();
  const nextStatus = unlock ? 'unlocked' : 'submitted';
  const termName = submissionTarget.term_name || DEFAULT_EXAM_TERM;

  if (mode === 'supabase') {
    const { error } = await supabase.from('submissions').upsert(
      {
        teacher_id: submissionTarget.teacher_id,
        class_name: submissionTarget.class_name,
        subject_name: submissionTarget.subject_name,
        term_name: termName,
        test_date: submissionTarget.test_date,
        max_marks: submissionTarget.max_marks,
        passing_marks:
          submissionTarget.passing_marks ??
          Math.ceil(submissionTarget.max_marks * 0.33),
        status: nextStatus,
        submitted_at: unlock ? null : now,
        unlocked_at: unlock ? now : null,
        unlocked_by: unlock ? adminName : null,
        admin_note: note ?? '',
        updated_at: now,
      },
      { onConflict: 'teacher_id,class_name,subject_name,term_name,test_date' }
    );
    if (error) throw new Error(error.message);
    return fetchAllData(mode);
  }

  const db = loadDemoState();
  let sub = db.submissions.find(
    (s) =>
      s.teacher_id === submissionTarget.teacher_id &&
      s.class_name === submissionTarget.class_name &&
      s.subject_name === submissionTarget.subject_name &&
      (s.term_name || DEFAULT_EXAM_TERM) === termName &&
      (s.test_date || getTodayISO()) === submissionTarget.test_date
  );

  if (!sub) {
    sub = {
      id: makeId('sub'),
      teacher_id: submissionTarget.teacher_id,
      class_name: submissionTarget.class_name,
      subject_name: submissionTarget.subject_name,
      term_name: termName,
      test_date: submissionTarget.test_date,
      max_marks: submissionTarget.max_marks,
      passing_marks:
        submissionTarget.passing_marks ??
        Math.ceil(submissionTarget.max_marks * 0.33),
      status: nextStatus,
      submitted_at: unlock ? null : now,
      unlocked_at: unlock ? now : null,
      unlocked_by: unlock ? adminName : null,
      admin_note: note ?? '',
      updated_at: now,
    };
    db.submissions.push(sub);
  } else {
    sub.status = nextStatus;
    if (unlock) {
      sub.unlocked_at = now;
      sub.unlocked_by = adminName;
    } else {
      sub.submitted_at = now;
    }
    if (note !== undefined) sub.admin_note = note;
    sub.updated_at = now;
  }

  saveDemoState(db);
  return db;
}

export async function adminUpdateMark(
  mode: DataSourceMode,
  target: {
    teacher_id: string;
    class_name: string;
    subject_name: string;
    term_name?: string;
    test_date: string;
    max_marks: number;
    passing_marks?: number;
  },
  studentId: string,
  obtainedMarks: number | null,
  isAbsent: boolean,
  remarks: string
): Promise<AppDatabaseState> {
  const now = new Date().toISOString();
  const termName = target.term_name || DEFAULT_EXAM_TERM;

  if (mode === 'supabase') {
    const { data: existingSub } = await supabase
      .from('submissions')
      .select('id')
      .eq('teacher_id', target.teacher_id)
      .eq('class_name', target.class_name)
      .eq('subject_name', target.subject_name)
      .eq('term_name', termName)
      .eq('test_date', target.test_date)
      .maybeSingle();

    let subId = existingSub?.id as string | undefined;
    if (!subId) {
      const { data: newSub, error: subErr } = await supabase
        .from('submissions')
        .insert({
          teacher_id: target.teacher_id,
          class_name: target.class_name,
          subject_name: target.subject_name,
          term_name: termName,
          test_date: target.test_date,
          max_marks: target.max_marks,
          passing_marks: target.passing_marks ?? Math.ceil(target.max_marks * 0.33),
          status: 'draft',
          updated_at: now,
        })
        .select()
        .single();
      if (subErr) throw new Error(subErr.message);
      subId = newSub.id;
    }

    const { error } = await supabase.from('marks').upsert(
      {
        submission_id: subId,
        student_id: studentId,
        teacher_id: target.teacher_id,
        class_name: target.class_name,
        subject_name: target.subject_name,
        term_name: termName,
        test_date: target.test_date,
        obtained_marks: isAbsent ? null : obtainedMarks,
        max_marks: target.max_marks,
        is_absent: isAbsent,
        remarks,
        updated_at: now,
      },
      { onConflict: 'student_id,class_name,subject_name,term_name,test_date' }
    );
    if (error) throw new Error(error.message);
    return fetchAllData(mode);
  }

  const db = loadDemoState();
  let sub = db.submissions.find(
    (s) =>
      s.teacher_id === target.teacher_id &&
      s.class_name === target.class_name &&
      s.subject_name === target.subject_name &&
      (s.term_name || DEFAULT_EXAM_TERM) === termName &&
      (s.test_date || getTodayISO()) === target.test_date
  );
  if (!sub) {
    sub = {
      id: makeId('sub'),
      teacher_id: target.teacher_id,
      class_name: target.class_name,
      subject_name: target.subject_name,
      term_name: termName,
      test_date: target.test_date,
      max_marks: target.max_marks,
      passing_marks: target.passing_marks ?? Math.ceil(target.max_marks * 0.33),
      status: 'draft',
      submitted_at: null,
      unlocked_at: null,
      unlocked_by: null,
      admin_note: '',
      updated_at: now,
    };
    db.submissions.push(sub);
  }

  const existing = db.marks.find(
    (m) =>
      m.student_id === studentId &&
      m.class_name === target.class_name &&
      m.subject_name === target.subject_name &&
      (m.term_name || DEFAULT_EXAM_TERM) === termName &&
      (m.test_date || getTodayISO()) === target.test_date
  );

  if (existing) {
    existing.obtained_marks = isAbsent ? null : obtainedMarks;
    existing.is_absent = isAbsent;
    existing.max_marks = target.max_marks;
    existing.remarks = remarks;
    existing.updated_at = now;
  } else {
    db.marks.push({
      id: makeId('m'),
      submission_id: sub.id,
      student_id: studentId,
      teacher_id: target.teacher_id,
      class_name: target.class_name,
      subject_name: target.subject_name,
      term_name: termName,
      test_date: target.test_date,
      obtained_marks: isAbsent ? null : obtainedMarks,
      max_marks: target.max_marks,
      is_absent: isAbsent,
      remarks,
      updated_at: now,
    });
  }

  saveDemoState(db);
  return db;
}

export interface StudentImportInput {
  roll_number: string;
  full_name: string;
  father_name?: string;
  guardian_phone?: string;
  part: string;
  program: string;
  section: string;
  class_name?: string;
}

export async function importStudentsBulk(
  mode: DataSourceMode,
  rows: StudentImportInput[]
): Promise<{ insertedOrUpdated: number; state: AppDatabaseState }> {
  const cleanRows = rows
    .map((r) => {
      const part = r.part.trim();
      const program = r.program.trim();
      const section = r.section.trim();
      const class_name =
        part && program && section
          ? formatClassName(part, program, section)
          : (r.class_name || '').trim();
      return {
        roll_number: r.roll_number.trim(),
        full_name: r.full_name.trim(),
        father_name: (r.father_name || '').trim(),
        guardian_phone: (r.guardian_phone || '').trim(),
        part,
        program,
        section,
        class_name,
      };
    })
    .filter((r) => r.roll_number && r.full_name && r.class_name);

  if (cleanRows.length === 0) {
    throw new Error(
      'No valid student rows found. Include Roll Number, Student Name, Part, Class, and Section.'
    );
  }

  const dedupMap = new Map<string, (typeof cleanRows)[number]>();
  for (const r of cleanRows) {
    dedupMap.set(r.roll_number.toUpperCase(), r);
  }
  const uniqueRows = Array.from(dedupMap.values());

  if (mode === 'supabase') {
    let { error } = await supabase
      .from('students')
      .upsert(uniqueRows, { onConflict: 'roll_number' });

    if (error && error.message.includes('guardian_phone')) {
      const withoutPhone = uniqueRows.map(({ guardian_phone: _p, ...rest }) => rest);
      const retry = await supabase
        .from('students')
        .upsert(withoutPhone, { onConflict: 'roll_number' });
      error = retry.error;
    }

    if (error && (error.message.includes('part') || error.message.includes('program') || error.message.includes('section'))) {
      const fallbackRows = uniqueRows.map(({ roll_number, full_name, father_name, class_name }) => ({
        roll_number,
        full_name,
        father_name,
        class_name,
      }));
      const retry = await supabase
        .from('students')
        .upsert(fallbackRows, { onConflict: 'roll_number' });
      error = retry.error;
    }

    if (error) throw new Error(error.message);
    const state = await fetchAllData(mode);
    return { insertedOrUpdated: uniqueRows.length, state };
  }

  const db = loadDemoState();
  for (const row of uniqueRows) {
    const existing = db.students.find(
      (s) => s.roll_number.toUpperCase() === row.roll_number.toUpperCase()
    );
    if (existing) {
      existing.full_name = row.full_name;
      existing.father_name = row.father_name;
      if (row.guardian_phone) existing.guardian_phone = row.guardian_phone;
      existing.class_name = row.class_name;
      existing.part = row.part;
      existing.program = row.program;
      existing.section = row.section;
    } else {
      db.students.push({
        id: makeId('stu'),
        ...row,
      });
    }
  }
  db.students.sort(
    (a, b) =>
      a.class_name.localeCompare(b.class_name) ||
      a.roll_number.localeCompare(b.roll_number)
  );
  saveDemoState(db);
  return { insertedOrUpdated: uniqueRows.length, state: db };
}

export async function addTeacher(
  mode: DataSourceMode,
  payload: {
    teacher_code: string;
    full_name: string;
    password: string;
    assigned_class: string;
    assigned_subject: string;
    max_marks: number;
    passing_marks: number;
  }
): Promise<AppDatabaseState> {
  if (mode === 'supabase') {
    const { error } = await supabase.rpc('create_teacher_account', {
      p_teacher_code: payload.teacher_code,
      p_full_name: payload.full_name,
      p_password: payload.password,
      p_assigned_class: payload.assigned_class,
      p_assigned_subject: payload.assigned_subject,
      p_max_marks: payload.max_marks,
      p_passing_marks: payload.passing_marks,
    });
    if (error) throw new Error(error.message);
    return fetchAllData(mode);
  }

  const db = loadDemoState();
  const code = payload.teacher_code.trim().toUpperCase();
  if (db.teachers.some((t) => t.teacher_code.toUpperCase() === code)) {
    throw new Error(`Teacher ID ${code} already exists.`);
  }
  db.teachers.push({
    id: makeId('t'),
    teacher_code: code,
    full_name: payload.full_name.trim(),
    assigned_class: payload.assigned_class.trim(),
    assigned_subject: payload.assigned_subject.trim(),
    max_marks: payload.max_marks,
    passing_marks: payload.passing_marks,
    is_active: true,
    created_at: new Date().toISOString(),
  });
  DEMO_TEACHER_PASSWORDS[code] = payload.password;
  saveDemoState(db);
  return db;
}

export async function deleteTeacherAccount(
  mode: DataSourceMode,
  teacherId: string
): Promise<AppDatabaseState> {
  if (mode === 'supabase') {
    const { error } = await supabase.rpc('delete_teacher_account', {
      p_teacher_id: teacherId,
    });
    if (error) {
      if (error.message.includes('Could not find the function')) {
        throw new Error(
          'Please run supabase/migration_teachers_bulk.sql in Supabase SQL Editor once to enable deleting teachers.'
        );
      }
      throw new Error(error.message);
    }
    return fetchAllData(mode);
  }

  const db = loadDemoState();
  const target = db.teachers.find((t) => t.id === teacherId);
  if (target) {
    delete DEMO_TEACHER_PASSWORDS[target.teacher_code.toUpperCase()];
  }
  db.teachers = db.teachers.filter((t) => t.id !== teacherId);
  db.submissions = db.submissions.filter((s) => s.teacher_id !== teacherId);
  db.marks = db.marks.filter((m) => m.teacher_id !== teacherId);
  saveDemoState(db);
  return db;
}

export async function resetTeacherPassword(
  mode: DataSourceMode,
  teacherId: string,
  teacherCode: string,
  newPassword: string
): Promise<void> {
  if (!newPassword.trim()) {
    throw new Error('Password cannot be empty.');
  }
  if (mode === 'supabase') {
    const { error } = await supabase.rpc('reset_teacher_password', {
      p_teacher_id: teacherId,
      p_new_password: newPassword,
    });
    if (error) {
      if (error.message.includes('Could not find the function')) {
        throw new Error(
          'Please run supabase/migration_teachers_bulk.sql in Supabase SQL Editor once to enable password resets.'
        );
      }
      throw new Error(error.message);
    }
    return;
  }

  DEMO_TEACHER_PASSWORDS[teacherCode.toUpperCase()] = newPassword;
}

export interface BulkTeacherInput {
  teacher_code: string;
  full_name: string;
  password: string;
  assigned_subject: string;
  assigned_class: string;
  max_marks: number;
  passing_marks: number;
}

export async function bulkImportTeachers(
  mode: DataSourceMode,
  rows: BulkTeacherInput[]
): Promise<{
  inserted: number;
  updated: number;
  total: number;
  state: AppDatabaseState;
}> {
  if (rows.length === 0) {
    throw new Error('No teachers to import.');
  }

  if (mode === 'supabase') {
    const { data, error } = await supabase.rpc('bulk_upsert_teachers', {
      p_teachers: rows,
    });
    if (error) {
      if (error.message.includes('Could not find the function')) {
        throw new Error(
          'Please run supabase/migration_teachers_bulk.sql in Supabase SQL Editor once to enable bulk Excel teacher upload.'
        );
      }
      throw new Error(error.message);
    }
    const state = await fetchAllData(mode);
    const summary = (data || {}) as {
      inserted?: number;
      updated?: number;
      total?: number;
    };
    return {
      inserted: summary.inserted ?? rows.length,
      updated: summary.updated ?? 0,
      total: summary.total ?? rows.length,
      state,
    };
  }

  const db = loadDemoState();
  let inserted = 0;
  let updated = 0;
  for (const r of rows) {
    const code = r.teacher_code.trim().toUpperCase();
    const existing = db.teachers.find(
      (t) => t.teacher_code.toUpperCase() === code
    );
    if (existing) {
      existing.full_name = r.full_name.trim();
      existing.assigned_subject = r.assigned_subject.trim();
      existing.assigned_class = r.assigned_class.trim();
      existing.max_marks = r.max_marks;
      existing.passing_marks = r.passing_marks;
      updated++;
    } else {
      db.teachers.push({
        id: makeId('t'),
        teacher_code: code,
        full_name: r.full_name.trim(),
        assigned_class: r.assigned_class.trim(),
        assigned_subject: r.assigned_subject.trim(),
        max_marks: r.max_marks,
        passing_marks: r.passing_marks,
        is_active: true,
        created_at: new Date().toISOString(),
      });
      inserted++;
    }
    DEMO_TEACHER_PASSWORDS[code] = r.password;
  }
  saveDemoState(db);
  return { inserted, updated, total: inserted + updated, state: db };
}

export async function deleteStudent(
  mode: DataSourceMode,
  studentId: string
): Promise<AppDatabaseState> {
  if (mode === 'supabase') {
    const { error } = await supabase.from('students').delete().eq('id', studentId);
    if (error) throw new Error(error.message);
    return fetchAllData(mode);
  }

  const db = loadDemoState();
  db.students = db.students.filter((s) => s.id !== studentId);
  db.marks = db.marks.filter((m) => m.student_id !== studentId);
  saveDemoState(db);
  return db;
}

export async function updateExamSettings(
  mode: DataSourceMode,
  settings: Partial<ExamSettings>
): Promise<AppDatabaseState> {
  const now = new Date().toISOString();
  if (mode === 'supabase') {
    const { error } = await supabase
      .from('exam_settings')
      .upsert({ id: 1, ...settings, updated_at: now });
    if (error) throw new Error(error.message);
    return fetchAllData(mode);
  }
  const db = loadDemoState();
  db.settings = { ...db.settings, ...settings, updated_at: now };
  saveDemoState(db);
  return db;
}

export function resetDemoDatabase(): AppDatabaseState {
  return resetDemoState();
}

export interface BulkMarkImportRow {
  student_id: string;
  class_name: string;
  subject_name: string;
  term_name: string;
  test_date: string;
  max_marks: number;
  obtained_marks: number | null;
  is_absent: boolean;
  remarks?: string;
}

export async function bulkImportMarks(
  mode: DataSourceMode,
  teacherId: string,
  rows: BulkMarkImportRow[],
  targetStatus: 'draft' | 'submitted'
): Promise<{
  submissionsCount: number;
  marksCount: number;
  state: AppDatabaseState;
}> {
  if (rows.length === 0) {
    throw new Error('No matched student marks to import.');
  }

  const now = new Date().toISOString();

  // Group by (class_name, subject_name, term_name, test_date)
  const groups = new Map<string, BulkMarkImportRow[]>();
  for (const r of rows) {
    const key = `${r.class_name}__${r.subject_name}__${r.term_name}__${r.test_date}`;
    const arr = groups.get(key) || [];
    arr.push(r);
    groups.set(key, arr);
  }

  if (mode === 'supabase') {
    for (const groupRows of groups.values()) {
      const sample = groupRows[0];
      const maxMarks = Math.max(...groupRows.map((x) => x.max_marks));
      const passingMarks = Math.ceil(maxMarks * 0.33);

      const { data: subRow, error: subErr } = await supabase
        .from('submissions')
        .upsert(
          {
            teacher_id: teacherId,
            class_name: sample.class_name,
            subject_name: sample.subject_name,
            term_name: sample.term_name,
            test_date: sample.test_date,
            max_marks: maxMarks,
            passing_marks: passingMarks,
            status: targetStatus,
            submitted_at: targetStatus === 'submitted' ? now : null,
            updated_at: now,
          },
          {
            onConflict: 'teacher_id,class_name,subject_name,term_name,test_date',
          }
        )
        .select()
        .single();

      if (subErr) throw new Error(subErr.message);

      const marksPayload = groupRows.map((r) => ({
        submission_id: subRow.id,
        student_id: r.student_id,
        teacher_id: teacherId,
        class_name: r.class_name,
        subject_name: r.subject_name,
        term_name: r.term_name,
        test_date: r.test_date,
        obtained_marks: r.is_absent ? null : r.obtained_marks,
        max_marks: r.max_marks,
        is_absent: r.is_absent,
        remarks: r.remarks || '',
        updated_at: now,
      }));

      const { error: marksErr } = await supabase.from('marks').upsert(marksPayload, {
        onConflict: 'student_id,class_name,subject_name,term_name,test_date',
      });
      if (marksErr) throw new Error(marksErr.message);
    }

    const state = await fetchAllData(mode);
    return {
      submissionsCount: groups.size,
      marksCount: rows.length,
      state,
    };
  }

  // Demo mode
  const db = loadDemoState();
  for (const groupRows of groups.values()) {
    const sample = groupRows[0];
    const maxMarks = Math.max(...groupRows.map((x) => x.max_marks));
    const passingMarks = Math.ceil(maxMarks * 0.33);

    let sub = db.submissions.find(
      (s) =>
        s.teacher_id === teacherId &&
        s.class_name === sample.class_name &&
        s.subject_name === sample.subject_name &&
        (s.term_name || DEFAULT_EXAM_TERM) === sample.term_name &&
        (s.test_date || getTodayISO()) === sample.test_date
    );

    if (!sub) {
      sub = {
        id: makeId('sub'),
        teacher_id: teacherId,
        class_name: sample.class_name,
        subject_name: sample.subject_name,
        term_name: sample.term_name,
        test_date: sample.test_date,
        max_marks: maxMarks,
        passing_marks: passingMarks,
        status: targetStatus,
        submitted_at: targetStatus === 'submitted' ? now : null,
        unlocked_at: null,
        unlocked_by: null,
        admin_note: '',
        updated_at: now,
      };
      db.submissions.push(sub);
    } else {
      sub.status = targetStatus;
      sub.max_marks = maxMarks;
      sub.passing_marks = passingMarks;
      sub.updated_at = now;
      if (targetStatus === 'submitted') sub.submitted_at = now;
    }

    for (const r of groupRows) {
      const existing = db.marks.find(
        (m) =>
          m.student_id === r.student_id &&
          m.class_name === r.class_name &&
          m.subject_name === r.subject_name &&
          (m.term_name || DEFAULT_EXAM_TERM) === r.term_name &&
          (m.test_date || getTodayISO()) === r.test_date
      );
      if (existing) {
        existing.submission_id = sub.id;
        existing.obtained_marks = r.is_absent ? null : r.obtained_marks;
        existing.is_absent = r.is_absent;
        existing.max_marks = r.max_marks;
        existing.remarks = r.remarks || '';
        existing.updated_at = now;
      } else {
        db.marks.push({
          id: makeId('m'),
          submission_id: sub.id,
          student_id: r.student_id,
          teacher_id: teacherId,
          class_name: r.class_name,
          subject_name: r.subject_name,
          term_name: r.term_name,
          test_date: r.test_date,
          obtained_marks: r.is_absent ? null : r.obtained_marks,
          max_marks: r.max_marks,
          is_absent: r.is_absent,
          remarks: r.remarks || '',
          updated_at: now,
        });
      }
    }
  }

  saveDemoState(db);
  return {
    submissionsCount: groups.size,
    marksCount: rows.length,
    state: db,
  };
}

export async function bulkUpdateStudentContacts(
  mode: DataSourceMode,
  updates: Array<{ student_id: string; guardian_phone: string }>
): Promise<{ updatedCount: number; state: AppDatabaseState }> {
  if (updates.length === 0) {
    throw new Error('No matched student contacts to update.');
  }

  if (mode === 'supabase') {
    for (const u of updates) {
      const { error } = await supabase
        .from('students')
        .update({ guardian_phone: u.guardian_phone })
        .eq('id', u.student_id);
      if (error) {
        if (error.message.includes('guardian_phone')) {
          throw new Error(
            'Please run supabase/migration_contacts.sql in Supabase SQL Editor once to enable saving Contact Numbers.'
          );
        }
        throw new Error(error.message);
      }
    }
    const state = await fetchAllData(mode);
    return { updatedCount: updates.length, state };
  }

  const db = loadDemoState();
  for (const u of updates) {
    const stu = db.students.find((s) => s.id === u.student_id);
    if (stu) stu.guardian_phone = u.guardian_phone;
  }
  saveDemoState(db);
  return { updatedCount: updates.length, state: db };
}
