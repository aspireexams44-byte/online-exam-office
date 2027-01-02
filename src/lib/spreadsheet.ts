import * as XLSX from 'xlsx';
import type { AppDatabaseState, ExamSettings } from '../types';
import {
  DEFAULT_EXAM_TERM,
  formatClassName,
  formatDisplayDate,
  getTodayISO,
  normalizePart,
  normalizeProgram,
  normalizeSection,
  calculatePassingMarks,
  getPassingPercentage,
  parseClassName,
} from './college';

export interface ParsedStudentRow {
  roll_number: string;
  full_name: string;
  father_name: string;
  guardian_phone: string;
  part: string;
  program: string;
  section: string;
  class_name: string;
}

export interface MasterFilterOptions {
  partFilter?: string;
  programFilter?: string;
  sectionFilter?: string;
  subjectFilter?: string;
  termFilter?: string;
  dateFilter?: string;
}

function normalizeHeader(h: string): string {
  return h
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '');
}

/**
 * Parses a CSV, XLS, or XLSX file into structured college student rows.
 * Accepts either:
 *  - Separate columns: Roll Number, Student Name, Father Name, Part, Class/Program, Section (Boys/Girls), Contact
 *  - OR combined Class column like "Part 1 - FSC Pre Engg (Boys)"
 */
export async function parseStudentSpreadsheet(
  file: File
): Promise<ParsedStudentRow[]> {
  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: 'array' });
  const firstSheetName = workbook.SheetNames[0];
  if (!firstSheetName) {
    throw new Error('The uploaded file contains no sheets.');
  }
  const sheet = workbook.Sheets[firstSheetName];
  const jsonRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, {
    defval: '',
  });

  if (jsonRows.length === 0) {
    throw new Error('No data rows found in the uploaded file.');
  }

  const parsed: ParsedStudentRow[] = [];

  for (const rawRow of jsonRows) {
    const n: Record<string, string> = {};
    for (const [k, v] of Object.entries(rawRow)) {
      n[normalizeHeader(k)] = String(v ?? '').trim();
    }

    const roll =
      n.roll_number ||
      n.roll_no ||
      n.roll ||
      n.rollnumber ||
      n.reg_no ||
      n.student_id ||
      '';
    const name =
      n.full_name || n.student_name || n.name || n.fullname || '';
    const father =
      n.father_name ||
      n.father ||
      n.guardian_name ||
      n.guardian ||
      n.parent_name ||
      '';
    const phone =
      n.guardian_phone ||
      n.contact_number ||
      n.contact ||
      n.phone ||
      n.mobile ||
      n.whatsapp ||
      n.cell ||
      '';

    const rawClass = n.class_name || n.class || n.program || n.group || '';
    const parsedCombined = parseClassName(rawClass);

    const part =
      normalizePart(n.part || n.year || parsedCombined.part) || '';
    const program =
      normalizeProgram(n.program || n.group || n.class || parsedCombined.program) ||
      parsedCombined.program ||
      rawClass;
    const section =
      normalizeSection(n.section || n.wing || n.gender || parsedCombined.section) ||
      '';

    const className =
      part && program && section
        ? formatClassName(part, program, section)
        : rawClass;

    if (roll && name && className) {
      parsed.push({
        roll_number: roll,
        full_name: name,
        father_name: father,
        guardian_phone: phone,
        part: part || 'Part 1',
        program: program || className,
        section: section || 'Boys',
        class_name: className,
      });
    }
  }

  if (parsed.length === 0) {
    throw new Error(
      'Could not find matching columns. Include: Roll Number, Student Name, Part (Part 1/2), Class (FSC Pre Engg, ICS Jinnah, etc.), Section (Boys/Girls).'
    );
  }

  return parsed;
}

export function downloadStudentTemplate(): void {
  const rows = [
    {
      'Roll Number': 'P1-PE-B-101',
      'Student Name': 'Ali Hamza',
      'Father Name': 'Imran Ahmed',
      Part: 'Part 1',
      Class: 'FSC Pre Engg',
      Section: 'Boys',
    },
    {
      'Roll Number': 'P1-PM-G-101',
      'Student Name': 'Ayesha Noor',
      'Father Name': 'Tariq Mahmood',
      Part: 'Part 1',
      Class: 'FSC Pre Medical',
      Section: 'Girls',
    },
    {
      'Roll Number': 'P2-IJ-B-201',
      'Student Name': 'Hassan Raza',
      'Father Name': 'Ali Raza',
      Part: 'Part 2',
      Class: 'ICS Jinnah',
      Section: 'Boys',
    },
    {
      'Roll Number': 'P2-IQ-G-201',
      'Student Name': 'Zoya Malik',
      'Father Name': 'Sajid Malik',
      Part: 'Part 2',
      Class: 'ICS Iqbal',
      Section: 'Girls',
    },
    {
      'Roll Number': 'P1-FA-G-101',
      'Student Name': 'Sana Bibi',
      'Father Name': 'Akram Khan',
      Part: 'Part 1',
      Class: 'FA IT',
      Section: 'Girls',
    },
    {
      'Roll Number': 'P2-IC-B-201',
      'Student Name': 'Bilal Qureshi',
      'Father Name': 'Rashid Qureshi',
      Part: 'Part 2',
      Class: 'ICOM',
      Section: 'Boys',
    },
  ];
  const ws = XLSX.utils.json_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Students');
  XLSX.writeFile(wb, 'college_student_upload_template.xlsx');
}

export function calculateGrade(
  percentage: number,
  passingPercentage = 33
): {
  grade: string;
  label: string;
  isPass: boolean;
} {
  if (percentage < passingPercentage) {
    return { grade: 'F', label: 'Fail', isPass: false };
  }
  if (percentage >= 90) return { grade: 'A+', label: 'Outstanding', isPass: true };
  if (percentage >= 80) return { grade: 'A', label: 'Excellent', isPass: true };
  if (percentage >= 70) return { grade: 'B', label: 'Very Good', isPass: true };
  if (percentage >= 60) return { grade: 'C', label: 'Good', isPass: true };
  if (percentage >= 50) return { grade: 'D', label: 'Satisfactory', isPass: true };
  return { grade: 'E', label: 'Pass', isPass: true };
}

export interface MasterSubjectColumn {
  key: string; // `${subject_name}__${term_name}__${test_date}`
  subject_name: string;
  term_name: string;
  test_date: string;
  max_marks: number;
  class_name: string;
  teacher_id: string;
  label: string;
}

export interface MasterStudentRow {
  student_id: string;
  roll_number: string;
  full_name: string;
  father_name: string;
  class_name: string;
  part: string;
  program: string;
  section: string;
  cells: Record<
    string,
    {
      subject_name: string;
      term_name: string;
      test_date: string;
      teacher_id: string;
      max_marks: number;
      passing_marks: number;
      obtained_marks: number | null;
      is_absent: boolean;
      submission_status: 'pending' | 'draft' | 'submitted' | 'unlocked';
    }
  >;
  total_obtained: number;
  total_max: number;
  percentage: number;
  grade: string;
  result_status: 'Pass' | 'Fail' | 'Incomplete' | 'Absent';
}

function makeColumnLabel(
  subjectName: string,
  termName: string,
  testDate: string,
  termFilter: string,
  dateFilter: string
): string {
  const parts = [subjectName];
  if (termFilter === 'ALL') parts.push(termName);
  if (dateFilter === 'ALL') parts.push(formatDisplayDate(testDate));
  return parts.length === 1 ? parts[0] : `${parts[0]} (${parts.slice(1).join(' · ')})`;
}

export function buildMasterResults(
  db: AppDatabaseState,
  filters: MasterFilterOptions = {}
): {
  rows: MasterStudentRow[];
  columns: MasterSubjectColumn[];
} {
  const {
    partFilter = 'ALL',
    programFilter = 'ALL',
    sectionFilter = 'ALL',
    subjectFilter = 'ALL',
    termFilter = 'ALL',
    dateFilter = 'ALL',
  } = filters;

  const filteredStudents = db.students.filter((s) => {
    const info = parseClassName(s.class_name);
    const part = s.part || info.part;
    const program = s.program || info.program;
    const section = s.section || info.section;
    if (partFilter !== 'ALL' && part !== partFilter) return false;
    if (programFilter !== 'ALL' && program !== programFilter) return false;
    if (sectionFilter !== 'ALL' && section !== sectionFilter) return false;
    return true;
  });

  const studentClassSet = new Set(filteredStudents.map((s) => s.class_name));
  const colMap = new Map<string, MasterSubjectColumn>();

  for (const sub of db.submissions) {
    if (!studentClassSet.has(sub.class_name)) continue;
    const term = sub.term_name || DEFAULT_EXAM_TERM;
    const tDate = sub.test_date || getTodayISO();
    if (subjectFilter !== 'ALL' && sub.subject_name !== subjectFilter) continue;
    if (termFilter !== 'ALL' && term !== termFilter) continue;
    if (dateFilter !== 'ALL' && tDate !== dateFilter) continue;
    const key = `${sub.subject_name}__${term}__${tDate}`;
    if (!colMap.has(key)) {
      colMap.set(key, {
        key,
        subject_name: sub.subject_name,
        term_name: term,
        test_date: tDate,
        max_marks: sub.max_marks,
        class_name: sub.class_name,
        teacher_id: sub.teacher_id,
        label: makeColumnLabel(sub.subject_name, term, tDate, termFilter, dateFilter),
      });
    }
  }

  for (const m of db.marks) {
    if (!studentClassSet.has(m.class_name)) continue;
    const term = m.term_name || DEFAULT_EXAM_TERM;
    const tDate = m.test_date || getTodayISO();
    if (subjectFilter !== 'ALL' && m.subject_name !== subjectFilter) continue;
    if (termFilter !== 'ALL' && term !== termFilter) continue;
    if (dateFilter !== 'ALL' && tDate !== dateFilter) continue;
    const key = `${m.subject_name}__${term}__${tDate}`;
    if (!colMap.has(key)) {
      colMap.set(key, {
        key,
        subject_name: m.subject_name,
        term_name: term,
        test_date: tDate,
        max_marks: m.max_marks,
        class_name: m.class_name,
        teacher_id: m.teacher_id,
        label: makeColumnLabel(m.subject_name, term, tDate, termFilter, dateFilter),
      });
    }
  }

  const columns = Array.from(colMap.values()).sort(
    (a, b) =>
      a.test_date.localeCompare(b.test_date) ||
      a.term_name.localeCompare(b.term_name) ||
      a.subject_name.localeCompare(b.subject_name)
  );

  const rows: MasterStudentRow[] = filteredStudents.map((stu) => {
    const info = parseClassName(stu.class_name);
    const part = stu.part || info.part;
    const program = stu.program || info.program;
    const section = stu.section || info.section;

    let totalObt = 0;
    let totalMax = 0;
    let anyEntered = false;
    let anyMissing = false;
    let anyFailed = false;
    let allAbsent = false;
    let relevantCols = 0;

    const cells: MasterStudentRow['cells'] = {};

    for (const col of columns) {
      const sub = db.submissions.find(
        (s) =>
          s.class_name === stu.class_name &&
          s.subject_name === col.subject_name &&
          (s.term_name || DEFAULT_EXAM_TERM) === col.term_name &&
          (s.test_date || getTodayISO()) === col.test_date
      );
      const m = db.marks.find(
        (x) =>
          x.student_id === stu.id &&
          x.class_name === stu.class_name &&
          x.subject_name === col.subject_name &&
          (x.term_name || DEFAULT_EXAM_TERM) === col.term_name &&
          (x.test_date || getTodayISO()) === col.test_date
      );

      if (!sub && !m) continue;
      relevantCols++;

      const maxMarks = m?.max_marks || sub?.max_marks || col.max_marks;
      const passingMarks =
        calculatePassingMarks(maxMarks, stu.class_name, part);
      const isAbsent = Boolean(m?.is_absent);
      const obtained = m && !m.is_absent ? m.obtained_marks : null;

      totalMax += maxMarks;

      if (isAbsent) {
        anyEntered = true;
        anyFailed = true;
      } else if (obtained !== null && obtained !== undefined) {
        anyEntered = true;
        totalObt += obtained;
        if (obtained < passingMarks) anyFailed = true;
      } else {
        anyMissing = true;
      }

      cells[col.key] = {
        subject_name: col.subject_name,
        term_name: col.term_name,
        test_date: col.test_date,
        teacher_id: sub?.teacher_id || m?.teacher_id || col.teacher_id,
        max_marks: maxMarks,
        passing_marks: passingMarks,
        obtained_marks: obtained ?? null,
        is_absent: isAbsent,
        submission_status: (sub ? sub.status : 'draft') as
          | 'pending'
          | 'draft'
          | 'submitted'
          | 'unlocked',
      };
    }

    const absentCount = Object.values(cells).filter((c) => c.is_absent).length;
    allAbsent = relevantCols > 0 && absentCount === relevantCols;

    const percentage =
      totalMax > 0 ? Math.round((totalObt / totalMax) * 1000) / 10 : 0;
    const gradeInfo = calculateGrade(percentage, getPassingPercentage(stu.class_name, part));

    let result_status: MasterStudentRow['result_status'] = 'Incomplete';
    if (relevantCols === 0 || !anyEntered) result_status = 'Incomplete';
    else if (allAbsent) result_status = 'Absent';
    else if (anyMissing) result_status = 'Incomplete';
    else if (anyFailed || !gradeInfo.isPass) result_status = 'Fail';
    else result_status = 'Pass';

    return {
      student_id: stu.id,
      roll_number: stu.roll_number,
      full_name: stu.full_name,
      father_name: stu.father_name || '',
      class_name: stu.class_name,
      part,
      program,
      section,
      cells,
      total_obtained: Math.round(totalObt * 100) / 100,
      total_max: totalMax,
      percentage,
      grade: !anyEntered ? '—' : allAbsent ? 'AB' : gradeInfo.grade,
      result_status,
    };
  });

  return { rows, columns };
}

function makeFlatExportRows(db: AppDatabaseState, filters: MasterFilterOptions) {
  const { rows, columns } = buildMasterResults(db, filters);
  return rows.map((r) => {
    const out: Record<string, string | number> = {
      'Roll Number': r.roll_number,
      'Student Name': r.full_name,
      'Father Name': r.father_name,
      Part: r.part,
      Class: r.program,
      Section: r.section,
    };
    for (const col of columns) {
      const c = r.cells[col.key];
      if (!c) {
        out[col.label] = 'N/A';
      } else if (c.is_absent) {
        out[col.label] = 'ABS';
      } else if (c.obtained_marks === null) {
        out[col.label] = '';
      } else {
        out[col.label] = `${c.obtained_marks} / ${c.max_marks}`;
      }
    }
    out['Total Obtained'] = r.total_obtained;
    out['Total Max'] = r.total_max;
    out['Percentage (%)'] = r.percentage;
    out['Grade'] = r.grade;
    out['Result'] = r.result_status;
    return out;
  });
}

function makeFileTag(filters: MasterFilterOptions, settings?: ExamSettings) {
  const parts = [
    settings?.exam_title || 'college_results',
    filters.termFilter && filters.termFilter !== 'ALL' ? filters.termFilter : '',
    filters.partFilter && filters.partFilter !== 'ALL' ? filters.partFilter : '',
    filters.programFilter && filters.programFilter !== 'ALL' ? filters.programFilter : '',
    filters.sectionFilter && filters.sectionFilter !== 'ALL' ? filters.sectionFilter : '',
    filters.subjectFilter && filters.subjectFilter !== 'ALL' ? filters.subjectFilter : '',
    filters.dateFilter && filters.dateFilter !== 'ALL' ? filters.dateFilter : '',
  ]
    .filter(Boolean)
    .join('_');
  return parts.toLowerCase().replace(/[^a-z0-9]+/g, '_').slice(0, 70);
}

export function exportResultsToCSV(
  db: AppDatabaseState,
  filters: MasterFilterOptions,
  settings?: ExamSettings
): void {
  const flatRows = makeFlatExportRows(db, filters);
  const ws = XLSX.utils.json_to_sheet(flatRows);
  const csv = XLSX.utils.sheet_to_csv(ws);
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${makeFileTag(filters, settings)}.csv`;
  link.click();
  URL.revokeObjectURL(url);
}

export function exportResultsToExcel(
  db: AppDatabaseState,
  filters: MasterFilterOptions,
  settings?: ExamSettings
): void {
  const flatRows = makeFlatExportRows(db, filters);
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.json_to_sheet(flatRows);
  XLSX.utils.book_append_sheet(wb, ws, 'Master Results');

  const subSummary = db.submissions.map((sub) => {
    const teacher = db.teachers.find((t) => t.id === sub.teacher_id);
    const info = parseClassName(sub.class_name);
    const term = sub.term_name || DEFAULT_EXAM_TERM;
    const totalStudents = db.students.filter(
      (s) => s.class_name === sub.class_name
    ).length;
    const markedCount = db.marks.filter(
      (m) =>
        m.class_name === sub.class_name &&
        m.subject_name === sub.subject_name &&
        (m.term_name || DEFAULT_EXAM_TERM) === term &&
        (m.test_date || getTodayISO()) === (sub.test_date || getTodayISO()) &&
        (m.is_absent || m.obtained_marks !== null)
    ).length;
    return {
      'Teacher ID': teacher?.teacher_code || '—',
      'Teacher Name': teacher?.full_name || '—',
      Term: term,
      Part: info.part,
      Class: info.program,
      Section: info.section,
      Subject: sub.subject_name,
      'Test Date': sub.test_date || '—',
      'Total Marks': sub.max_marks,
      'Students Marked': `${markedCount} / ${totalStudents}`,
      Status: sub.status.toUpperCase(),
      'Submitted At': sub.submitted_at
        ? new Date(sub.submitted_at).toLocaleString()
        : '—',
    };
  });
  const ws2 = XLSX.utils.json_to_sheet(subSummary);
  XLSX.utils.book_append_sheet(wb, ws2, 'Test Submissions');

  XLSX.writeFile(wb, `${makeFileTag(filters, settings)}.xlsx`);
}

// =====================================================================
// Teacher Bulk Upload (Excel / CSV) + Auto Username & Password Generator
// =====================================================================

export interface ParsedTeacherRow {
  teacher_code: string;
  full_name: string;
  password: string;
  assigned_subject: string;
  assigned_class: string;
  max_marks: number;
  passing_marks: number;
  auto_generated_code: boolean;
  auto_generated_password: boolean;
}

const READABLE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789';

export function generateReadablePassword(length = 8): string {
  const bytes = new Uint8Array(length);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < length; i++) bytes[i] = Math.floor(Math.random() * 256);
  }
  let out = '';
  for (let i = 0; i < length; i++) {
    out += READABLE_CHARS[bytes[i] % READABLE_CHARS.length];
  }
  return out;
}

export function generateTeacherCode(
  fullName: string,
  usedCodes: Set<string>,
  seqStart = 101
): string {
  // Clean prefix from name (e.g. "Prof. Ali Khan" -> "ALI")
  const cleaned = fullName
    .replace(/^(prof|dr|mr|mrs|ms|miss|sir|madam)\.?\s+/i, '')
    .replace(/[^a-zA-Z]/g, '')
    .toUpperCase();
  const prefix = (cleaned.slice(0, 3) || 'TCH').padEnd(3, 'X');

  let num = seqStart;
  while (usedCodes.has(`${prefix}-${num}`)) {
    num++;
  }
  const code = `${prefix}-${num}`;
  usedCodes.add(code);
  return code;
}

export async function parseTeacherSpreadsheet(
  file: File,
  existingTeacherCodes: string[]
): Promise<ParsedTeacherRow[]> {
  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: 'array' });
  const firstSheetName = workbook.SheetNames[0];
  if (!firstSheetName) {
    throw new Error('The uploaded file contains no sheets.');
  }
  const sheet = workbook.Sheets[firstSheetName];
  const jsonRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, {
    defval: '',
  });

  if (jsonRows.length === 0) {
    throw new Error('No teacher rows found in the uploaded file.');
  }

  const usedCodes = new Set(
    existingTeacherCodes.map((c) => c.trim().toUpperCase())
  );
  const parsed: ParsedTeacherRow[] = [];
  let seq = 101;

  for (const rawRow of jsonRows) {
    const n: Record<string, string> = {};
    for (const [k, v] of Object.entries(rawRow)) {
      n[normalizeHeader(k)] = String(v ?? '').trim();
    }

    const fullName =
      n.teacher_name ||
      n.full_name ||
      n.name ||
      n.faculty_name ||
      n.faculty ||
      '';
    if (!fullName) continue;

    const subject =
      n.subject ||
      n.subject_name ||
      n.assigned_subject ||
      n.course ||
      'General';

    const rawClass = n.assigned_class || n.class_name || n.class || n.program || '';
    const combined = parseClassName(rawClass);
    const part = normalizePart(n.part || n.year || combined.part) || 'Part 1';
    const program =
      normalizeProgram(n.program || n.group || n.class || combined.program) ||
      'FSC Pre Engg';
    const section =
      normalizeSection(n.section || n.wing || n.gender || combined.section) ||
      'Boys';
    const assignedClass = formatClassName(part, program, section);

    const rawCode = (
      n.username ||
      n.teacher_id ||
      n.teacher_code ||
      n.user_id ||
      n.login_id ||
      n.id ||
      n.code ||
      ''
    )
      .toUpperCase()
      .replace(/\s+/g, '');

    let code = rawCode;
    let autoCode = false;
    if (!code || usedCodes.has(code)) {
      code = generateTeacherCode(fullName, usedCodes, seq);
      seq++;
      autoCode = true;
    } else {
      usedCodes.add(code);
    }

    const rawPass = n.password || n.pass || n.pwd || n.pin || '';
    const password = rawPass || generateReadablePassword(8);
    const autoPass = !rawPass;

    const maxMarksNum = Number(n.max_marks || n.total_marks || 50);
    const maxMarks =
      Number.isFinite(maxMarksNum) && maxMarksNum > 0 ? Math.round(maxMarksNum) : 50;
    const passingMarks = Math.ceil(maxMarks * 0.33);

    parsed.push({
      teacher_code: code,
      full_name: fullName,
      password,
      assigned_subject: subject,
      assigned_class: assignedClass,
      max_marks: maxMarks,
      passing_marks: passingMarks,
      auto_generated_code: autoCode,
      auto_generated_password: autoPass,
    });
  }

  if (parsed.length === 0) {
    throw new Error(
      'Could not find Teacher Name column. Please include header: Teacher Name (and optional Subject, Part, Class, Section, Username, Password).'
    );
  }

  return parsed;
}

export function downloadTeacherTemplate(): void {
  const rows = [
    {
      'Teacher Name': 'Prof. Kamran Ali',
      Subject: 'Physics',
      Part: 'Part 1',
      Class: 'FSC Pre Engg',
      Section: 'Boys',
      'Max Marks': 50,
      Username: '',
      Password: '',
    },
    {
      'Teacher Name': 'Ms. Nadia Saleem',
      Subject: 'Biology',
      Part: 'Part 1',
      Class: 'FSC Pre Medical',
      Section: 'Girls',
      'Max Marks': 50,
      Username: '',
      Password: '',
    },
    {
      'Teacher Name': 'Mr. Usman Tariq',
      Subject: 'Computer Science',
      Part: 'Part 2',
      Class: 'ICS Jinnah',
      Section: 'Boys',
      'Max Marks': 75,
      Username: '',
      Password: '',
    },
  ];
  const ws = XLSX.utils.json_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Teachers');
  XLSX.writeFile(wb, 'teachers_upload_template.xlsx');
}

export function exportTeacherCredentialsExcel(
  teachers: ParsedTeacherRow[],
  institutionName?: string
): void {
  const rows = teachers.map((t) => ({
    'Teacher Name': t.full_name,
    Subject: t.assigned_subject,
    'Default Class': t.assigned_class,
    'Login Username (Teacher ID)': t.teacher_code,
    Password: t.password,
    'Default Total Marks': t.max_marks,
  }));
  const ws = XLSX.utils.json_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Teacher Logins');
  const tag = (institutionName || 'college')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .slice(0, 30);
  XLSX.writeFile(wb, `${tag}_teacher_credentials.xlsx`);
}

// =====================================================================
// Bulk Marks Upload (Excel / CSV) -> Auto-populate Subject & Date Marks
// =====================================================================

export interface ParsedBulkMarkRow {
  roll_number: string;
  student_id: string | null;
  student_name: string;
  class_name: string;
  subject_name: string;
  term_name: string;
  test_date: string;
  max_marks: number;
  obtained_marks: number | null;
  is_absent: boolean;
  remarks: string;
  matched: boolean;
}

function parseExcelDateValue(raw: unknown, fallbackISO: string): string {
  if (raw === null || raw === undefined || raw === '') return fallbackISO;
  if (typeof raw === 'number' && raw > 25000 && raw < 80000) {
    // Excel serial date
    const utcDays = Math.floor(raw - 25569);
    const d = new Date(utcDays * 86400 * 1000);
    if (!Number.isNaN(d.getTime())) {
      return d.toISOString().slice(0, 10);
    }
  }
  const s = String(raw).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  // DD/MM/YYYY or DD-MM-YYYY
  const dmy = s.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
  if (dmy) {
    const [, dd, mm, yyyy] = dmy;
    return `${yyyy}-${mm.padStart(2, '0')}-${dd.padStart(2, '0')}`;
  }
  const parsed = new Date(s);
  if (!Number.isNaN(parsed.getTime())) {
    return parsed.toISOString().slice(0, 10);
  }
  return fallbackISO;
}

export async function parseBulkMarksSpreadsheet(
  file: File,
  students: AppDatabaseState['students'],
  defaults: {
    term_name: string;
    test_date: string;
    max_marks: number;
    subject_name?: string;
  }
): Promise<ParsedBulkMarkRow[]> {
  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: 'array' });
  const firstSheetName = workbook.SheetNames[0];
  if (!firstSheetName) {
    throw new Error('The uploaded file contains no sheets.');
  }
  const sheet = workbook.Sheets[firstSheetName];
  const jsonRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, {
    defval: '',
  });

  if (jsonRows.length === 0) {
    throw new Error('No data rows found in the uploaded file.');
  }

  const studentByRoll = new Map(
    students.map((s) => [s.roll_number.trim().toUpperCase(), s])
  );

  const parsed: ParsedBulkMarkRow[] = [];

  for (const rawRow of jsonRows) {
    const n: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(rawRow)) {
      n[normalizeHeader(k)] = v;
    }

    const roll = String(
      n.roll_number ||
        n.roll_no ||
        n.roll ||
        n.rollnumber ||
        n.reg_no ||
        n.student_id ||
        ''
    ).trim();
    if (!roll) continue;

    const stu = studentByRoll.get(roll.toUpperCase());
    const subject = String(
      n.subject || n.subject_name || n.course || defaults.subject_name || ''
    ).trim();
    if (!subject) continue;

    const term =
      String(n.term || n.term_name || n.exam || n.exam_term || '').trim() ||
      defaults.term_name;
    const testDate = parseExcelDateValue(
      n.test_date || n.date || n.exam_date,
      defaults.test_date
    );

    const rawMax = Number(n.total_marks || n.max_marks || n.total || 0);
    const maxMarks =
      Number.isFinite(rawMax) && rawMax > 0 ? rawMax : defaults.max_marks;

    const rawObtStr = String(
      n.obtained_marks ?? n.obtained ?? n.marks ?? n.score ?? ''
    )
      .trim()
      .toUpperCase();
    const rawAbsStr = String(n.absent ?? n.is_absent ?? n.status ?? '')
      .trim()
      .toUpperCase();

    const isAbsent =
      rawObtStr === 'ABS' ||
      rawObtStr === 'A' ||
      rawObtStr === 'ABSENT' ||
      rawAbsStr === 'YES' ||
      rawAbsStr === 'TRUE' ||
      rawAbsStr === '1' ||
      rawAbsStr === 'ABS' ||
      rawAbsStr === 'ABSENT';

    let obtainedMarks: number | null = null;
    if (!isAbsent && rawObtStr !== '') {
      const num = Number(rawObtStr);
      if (!Number.isNaN(num) && num >= 0) {
        obtainedMarks = Math.min(Math.round(num * 100) / 100, maxMarks);
      }
    }

    const remarks = String(n.remarks || n.note || '').trim();

    parsed.push({
      roll_number: stu?.roll_number || roll,
      student_id: stu?.id || null,
      student_name: stu?.full_name || 'Not found in student roster',
      class_name: stu?.class_name || '',
      subject_name: subject,
      term_name: term,
      test_date: testDate,
      max_marks: maxMarks,
      obtained_marks: obtainedMarks,
      is_absent: isAbsent,
      remarks,
      matched: Boolean(stu),
    });
  }

  if (parsed.length === 0) {
    throw new Error(
      'Could not find Roll Number & Subject/Marks columns. Include: Roll Number, Subject, Obtained Marks (and optional Term, Test Date, Total Marks, Absent).'
    );
  }

  return parsed;
}

export function downloadBulkMarksTemplate(): void {
  const today = getTodayISO();
  const rows = [
    {
      'Roll Number': 'P1-PE-B-01',
      Subject: 'Physics',
      'Exam / Term': 'Periodic Test 1',
      'Test Date': today,
      'Total Marks': 50,
      'Obtained Marks': 44,
      Absent: 'No',
      Remarks: '',
    },
    {
      'Roll Number': 'P1-PE-B-02',
      Subject: 'Physics',
      'Exam / Term': 'Periodic Test 1',
      'Test Date': today,
      'Total Marks': 50,
      'Obtained Marks': 'ABS',
      Absent: 'Yes',
      Remarks: 'Medical leave',
    },
    {
      'Roll Number': 'P1-PE-B-01',
      Subject: 'Mathematics',
      'Exam / Term': 'Periodic Test 1',
      'Test Date': today,
      'Total Marks': 50,
      'Obtained Marks': 47,
      Absent: 'No',
      Remarks: '',
    },
  ];
  const ws = XLSX.utils.json_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Bulk Marks');
  XLSX.writeFile(wb, 'bulk_marks_upload_template.xlsx');
}

// =====================================================================
// Contact Numbers Upload (Excel / CSV) + Phone Normalizers for SMS/WA
// =====================================================================

export interface ParsedContactRow {
  roll_number: string;
  student_id: string | null;
  student_name: string;
  class_name: string;
  guardian_phone: string;
  matched: boolean;
}

export function normalizePhoneForWhatsApp(raw: string): string {
  const digits = (raw || '').replace(/[^0-9]/g, '');
  if (!digits) return '';
  if (digits.startsWith('00')) return digits.slice(2);
  if (digits.startsWith('0') && digits.length === 11) {
    return `92${digits.slice(1)}`;
  }
  if (digits.length === 10 && digits.startsWith('3')) {
    return `92${digits}`;
  }
  return digits;
}

export function normalizePhoneForSMS(raw: string): string {
  const wa = normalizePhoneForWhatsApp(raw);
  if (!wa) return '';
  return `+${wa}`;
}

export async function parseContactsSpreadsheet(
  file: File,
  students: AppDatabaseState['students']
): Promise<ParsedContactRow[]> {
  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: 'array' });
  const firstSheetName = workbook.SheetNames[0];
  if (!firstSheetName) {
    throw new Error('The uploaded file contains no sheets.');
  }
  const sheet = workbook.Sheets[firstSheetName];
  const jsonRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, {
    defval: '',
  });

  if (jsonRows.length === 0) {
    throw new Error('No rows found in the uploaded file.');
  }

  const studentByRoll = new Map(
    students.map((s) => [s.roll_number.trim().toUpperCase(), s])
  );

  const parsed: ParsedContactRow[] = [];

  for (const rawRow of jsonRows) {
    const n: Record<string, string> = {};
    for (const [k, v] of Object.entries(rawRow)) {
      n[normalizeHeader(k)] = String(v ?? '').trim();
    }

    const roll =
      n.roll_number ||
      n.roll_no ||
      n.roll ||
      n.rollnumber ||
      n.reg_no ||
      n.student_id ||
      '';
    const phone =
      n.guardian_phone ||
      n.contact_number ||
      n.contact ||
      n.phone ||
      n.mobile ||
      n.whatsapp ||
      n.cell ||
      n.number ||
      '';

    if (!roll || !phone) continue;
    const stu = studentByRoll.get(roll.toUpperCase());

    parsed.push({
      roll_number: stu?.roll_number || roll,
      student_id: stu?.id || null,
      student_name: stu?.full_name || n.student_name || n.name || 'Not found',
      class_name: stu?.class_name || '',
      guardian_phone: phone,
      matched: Boolean(stu),
    });
  }

  if (parsed.length === 0) {
    throw new Error(
      'Could not find Roll Number & Contact Number columns. Include: Roll Number and Contact Number (or Phone / Mobile / Guardian Phone).'
    );
  }

  return parsed;
}

export function downloadContactsTemplate(): void {
  const rows = [
    {
      'Roll Number': 'P1-PE-B-01',
      'Student Name': 'Hamza Ali Khan',
      'Contact Number': '03001234567',
    },
    {
      'Roll Number': 'P1-PE-B-02',
      'Student Name': 'Usman Farooq',
      'Contact Number': '03219876543',
    },
  ];
  const ws = XLSX.utils.json_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Contacts');
  XLSX.writeFile(wb, 'student_contacts_template.xlsx');
}

