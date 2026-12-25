import * as XLSX from 'xlsx';
import type { AppDatabaseState, ExamSettings } from '../types';
import {
  formatClassName,
  formatDisplayDate,
  getTodayISO,
  normalizePart,
  normalizeProgram,
  normalizeSection,
  parseClassName,
} from './college';

export interface ParsedStudentRow {
  roll_number: string;
  full_name: string;
  father_name: string;
  part: string;
  program: string;
  section: string;
  class_name: string;
}

export interface MasterFilterOptions {
  partFilter?: string;
  programFilter?: string;
  sectionFilter?: string;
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
 *  - Separate columns: Roll Number, Student Name, Father Name, Part, Class/Program, Section (Boys/Girls)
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

export function calculateGrade(percentage: number): {
  grade: string;
  label: string;
  isPass: boolean;
} {
  if (percentage >= 90) return { grade: 'A+', label: 'Outstanding', isPass: true };
  if (percentage >= 80) return { grade: 'A', label: 'Excellent', isPass: true };
  if (percentage >= 70) return { grade: 'B', label: 'Very Good', isPass: true };
  if (percentage >= 60) return { grade: 'C', label: 'Good', isPass: true };
  if (percentage >= 50) return { grade: 'D', label: 'Satisfactory', isPass: true };
  if (percentage >= 33) return { grade: 'E', label: 'Pass', isPass: true };
  return { grade: 'F', label: 'Fail', isPass: false };
}

export interface MasterSubjectColumn {
  key: string; // `${subject_name}__${test_date}`
  subject_name: string;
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

  // Build unique (subject_name, test_date) columns from submissions & marks matching filtered classes
  const colMap = new Map<string, MasterSubjectColumn>();

  for (const sub of db.submissions) {
    if (!studentClassSet.has(sub.class_name)) continue;
    const tDate = sub.test_date || getTodayISO();
    if (dateFilter !== 'ALL' && tDate !== dateFilter) continue;
    const key = `${sub.subject_name}__${tDate}`;
    if (!colMap.has(key)) {
      colMap.set(key, {
        key,
        subject_name: sub.subject_name,
        test_date: tDate,
        max_marks: sub.max_marks,
        class_name: sub.class_name,
        teacher_id: sub.teacher_id,
        label:
          dateFilter !== 'ALL'
            ? sub.subject_name
            : `${sub.subject_name} (${formatDisplayDate(tDate)})`,
      });
    }
  }

  for (const m of db.marks) {
    if (!studentClassSet.has(m.class_name)) continue;
    const tDate = m.test_date || getTodayISO();
    if (dateFilter !== 'ALL' && tDate !== dateFilter) continue;
    const key = `${m.subject_name}__${tDate}`;
    if (!colMap.has(key)) {
      colMap.set(key, {
        key,
        subject_name: m.subject_name,
        test_date: tDate,
        max_marks: m.max_marks,
        class_name: m.class_name,
        teacher_id: m.teacher_id,
        label:
          dateFilter !== 'ALL'
            ? m.subject_name
            : `${m.subject_name} (${formatDisplayDate(tDate)})`,
      });
    }
  }

  const columns = Array.from(colMap.values()).sort(
    (a, b) =>
      a.test_date.localeCompare(b.test_date) ||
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
          (s.test_date || getTodayISO()) === col.test_date
      );
      const m = db.marks.find(
        (x) =>
          x.student_id === stu.id &&
          x.class_name === stu.class_name &&
          x.subject_name === col.subject_name &&
          (x.test_date || getTodayISO()) === col.test_date
      );

      if (!sub && !m) continue;
      relevantCols++;

      const maxMarks = m?.max_marks || sub?.max_marks || col.max_marks;
      const passingMarks =
        sub?.passing_marks ?? Math.ceil(maxMarks * 0.33);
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
    const gradeInfo = calculateGrade(percentage);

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
    filters.partFilter && filters.partFilter !== 'ALL' ? filters.partFilter : '',
    filters.programFilter && filters.programFilter !== 'ALL' ? filters.programFilter : '',
    filters.sectionFilter && filters.sectionFilter !== 'ALL' ? filters.sectionFilter : '',
    filters.dateFilter && filters.dateFilter !== 'ALL' ? filters.dateFilter : '',
  ]
    .filter(Boolean)
    .join('_');
  return parts.toLowerCase().replace(/[^a-z0-9]+/g, '_').slice(0, 60);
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
    const totalStudents = db.students.filter(
      (s) => s.class_name === sub.class_name
    ).length;
    const markedCount = db.marks.filter(
      (m) =>
        m.class_name === sub.class_name &&
        m.subject_name === sub.subject_name &&
        (m.test_date || getTodayISO()) === (sub.test_date || getTodayISO()) &&
        (m.is_absent || m.obtained_marks !== null)
    ).length;
    return {
      'Teacher ID': teacher?.teacher_code || '—',
      'Teacher Name': teacher?.full_name || '—',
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
