import * as XLSX from 'xlsx';
import type { AppDatabaseState, ExamSettings } from '../types';

export interface ParsedStudentRow {
  roll_number: string;
  full_name: string;
  father_name: string;
  class_name: string;
}

function normalizeHeader(h: string): string {
  return h
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '');
}

/**
 * Parses a CSV, XLS, or XLSX file into structured student rows.
 * Accepts flexible header names like:
 * - Roll Number, roll_no, roll, reg_no, id
 * - Name, Student Name, full_name
 * - Father Name, Guardian, parent_name
 * - Class, Grade, class_name, Section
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
    const normalized: Record<string, string> = {};
    for (const [k, v] of Object.entries(rawRow)) {
      normalized[normalizeHeader(k)] = String(v ?? '').trim();
    }

    const roll =
      normalized.roll_number ||
      normalized.roll_no ||
      normalized.roll ||
      normalized.rollnumber ||
      normalized.reg_no ||
      normalized.student_id ||
      '';
    const name =
      normalized.full_name ||
      normalized.student_name ||
      normalized.name ||
      normalized.fullname ||
      '';
    const father =
      normalized.father_name ||
      normalized.father ||
      normalized.guardian_name ||
      normalized.guardian ||
      normalized.parent_name ||
      '';
    const cls =
      normalized.class_name ||
      normalized.class ||
      normalized.grade ||
      normalized.class_section ||
      '';

    if (roll && name && cls) {
      parsed.push({
        roll_number: roll,
        full_name: name,
        father_name: father,
        class_name: cls,
      });
    }
  }

  if (parsed.length === 0) {
    throw new Error(
      'Could not find matching columns. Please include headers: Roll Number, Student Name, Class (and optional Father Name).'
    );
  }

  return parsed;
}

export function downloadStudentTemplate(): void {
  const rows = [
    {
      'Roll Number': '10A-11',
      'Student Name': 'Ayesha Noor',
      'Father Name': 'Imran Noor',
      Class: 'Grade 10-A',
    },
    {
      'Roll Number': '10A-12',
      'Student Name': 'Hassan Raza',
      'Father Name': 'Ali Raza',
      Class: 'Grade 10-A',
    },
    {
      'Roll Number': '9B-07',
      'Student Name': 'Zoya Malik',
      'Father Name': 'Tariq Malik',
      Class: 'Grade 9-B',
    },
  ];
  const ws = XLSX.utils.json_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Students');
  XLSX.writeFile(wb, 'student_upload_template.xlsx');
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

export interface MasterStudentRow {
  student_id: string;
  roll_number: string;
  full_name: string;
  father_name: string;
  class_name: string;
  subjects: Array<{
    subject_name: string;
    teacher_id: string;
    max_marks: number;
    obtained_marks: number | null;
    is_absent: boolean;
    passing_marks: number;
    submission_status: 'pending' | 'draft' | 'submitted' | 'unlocked';
  }>;
  total_obtained: number;
  total_max: number;
  percentage: number;
  grade: string;
  result_status: 'Pass' | 'Fail' | 'Incomplete' | 'Absent';
}

export function buildMasterResults(
  db: AppDatabaseState,
  classFilter?: string
): {
  rows: MasterStudentRow[];
  subjects: Array<{ class_name: string; subject_name: string; max_marks: number; passing_marks: number; teacher_id: string }>;
} {
  const students = classFilter && classFilter !== 'ALL'
    ? db.students.filter((s) => s.class_name === classFilter)
    : db.students;

  const teachers = classFilter && classFilter !== 'ALL'
    ? db.teachers.filter((t) => t.assigned_class === classFilter)
    : db.teachers;

  const subjectList = teachers.map((t) => ({
    class_name: t.assigned_class,
    subject_name: t.assigned_subject,
    max_marks: t.max_marks,
    passing_marks: t.passing_marks,
    teacher_id: t.id,
  }));

  const rows: MasterStudentRow[] = students.map((stu) => {
    const relevantTeachers = db.teachers.filter(
      (t) => t.assigned_class === stu.class_name
    );

    let totalObt = 0;
    let totalMax = 0;
    let anyEntered = false;
    let anyMissing = false;
    let anyFailed = false;
    let allAbsent = relevantTeachers.length > 0;

    const subjects = relevantTeachers.map((t) => {
      const mark = db.marks.find(
        (m) =>
          m.student_id === stu.id &&
          m.class_name === stu.class_name &&
          m.subject_name === t.assigned_subject
      );
      const sub = db.submissions.find(
        (s) =>
          s.teacher_id === t.id &&
          s.class_name === stu.class_name &&
          s.subject_name === t.assigned_subject
      );

      const isAbsent = Boolean(mark?.is_absent);
      const obtained = mark && !mark.is_absent ? mark.obtained_marks : null;

      totalMax += t.max_marks;

      if (isAbsent) {
        anyEntered = true;
        anyFailed = true;
      } else if (obtained !== null && obtained !== undefined) {
        anyEntered = true;
        allAbsent = false;
        totalObt += obtained;
        if (obtained < t.passing_marks) {
          anyFailed = true;
        }
      } else {
        allAbsent = false;
        anyMissing = true;
      }

      return {
        subject_name: t.assigned_subject,
        teacher_id: t.id,
        max_marks: t.max_marks,
        obtained_marks: obtained ?? null,
        is_absent: isAbsent,
        passing_marks: t.passing_marks,
        submission_status: (sub ? sub.status : 'pending') as
          | 'pending'
          | 'draft'
          | 'submitted'
          | 'unlocked',
      };
    });

    const percentage =
      totalMax > 0 ? Math.round((totalObt / totalMax) * 1000) / 10 : 0;
    const gradeInfo = calculateGrade(percentage);

    let result_status: MasterStudentRow['result_status'] = 'Incomplete';
    if (allAbsent && relevantTeachers.length > 0) result_status = 'Absent';
    else if (!anyEntered || anyMissing) result_status = 'Incomplete';
    else if (anyFailed || !gradeInfo.isPass) result_status = 'Fail';
    else result_status = 'Pass';

    return {
      student_id: stu.id,
      roll_number: stu.roll_number,
      full_name: stu.full_name,
      father_name: stu.father_name || '',
      class_name: stu.class_name,
      subjects,
      total_obtained: Math.round(totalObt * 100) / 100,
      total_max: totalMax,
      percentage,
      grade: !anyEntered ? '—' : allAbsent ? 'AB' : gradeInfo.grade,
      result_status,
    };
  });

  return { rows, subjects: subjectList };
}

function makeFlatExportRows(db: AppDatabaseState, classFilter?: string) {
  const { rows } = buildMasterResults(db, classFilter);
  const allSubjectNames = Array.from(
    new Set(rows.flatMap((r) => r.subjects.map((s) => s.subject_name)))
  );

  return rows.map((r) => {
    const out: Record<string, string | number> = {
      'Roll Number': r.roll_number,
      'Student Name': r.full_name,
      'Father Name': r.father_name,
      Class: r.class_name,
    };
    for (const subName of allSubjectNames) {
      const s = r.subjects.find((x) => x.subject_name === subName);
      if (!s) {
        out[subName] = 'N/A';
      } else if (s.is_absent) {
        out[subName] = 'ABS';
      } else if (s.obtained_marks === null) {
        out[subName] = '';
      } else {
        out[subName] = `${s.obtained_marks} / ${s.max_marks}`;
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

export function exportResultsToCSV(
  db: AppDatabaseState,
  classFilter?: string,
  settings?: ExamSettings
): void {
  const flatRows = makeFlatExportRows(db, classFilter);
  const ws = XLSX.utils.json_to_sheet(flatRows);
  const csv = XLSX.utils.sheet_to_csv(ws);
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  const tag = (classFilter && classFilter !== 'ALL' ? classFilter : 'all_classes')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_');
  const examTag = (settings?.exam_title || 'exam_results')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .slice(0, 28);
  link.href = url;
  link.download = `${examTag}_${tag}.csv`;
  link.click();
  URL.revokeObjectURL(url);
}

export function exportResultsToExcel(
  db: AppDatabaseState,
  classFilter?: string,
  settings?: ExamSettings
): void {
  const flatRows = makeFlatExportRows(db, classFilter);
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.json_to_sheet(flatRows);
  XLSX.utils.book_append_sheet(wb, ws, 'Master Results');

  // Also include a Teacher Submissions Summary sheet
  const teacherSummary = db.teachers.map((t) => {
    const sub = db.submissions.find(
      (s) =>
        s.teacher_id === t.id &&
        s.class_name === t.assigned_class &&
        s.subject_name === t.assigned_subject
    );
    const totalStudents = db.students.filter(
      (s) => s.class_name === t.assigned_class
    ).length;
    const markedCount = db.marks.filter(
      (m) =>
        m.teacher_id === t.id &&
        m.class_name === t.assigned_class &&
        m.subject_name === t.assigned_subject &&
        (m.is_absent || m.obtained_marks !== null)
    ).length;
    return {
      'Teacher ID': t.teacher_code,
      'Teacher Name': t.full_name,
      Class: t.assigned_class,
      Subject: t.assigned_subject,
      'Max Marks': t.max_marks,
      'Students Marked': `${markedCount} / ${totalStudents}`,
      Status: sub ? sub.status.toUpperCase() : 'PENDING',
      'Submitted At': sub?.submitted_at
        ? new Date(sub.submitted_at).toLocaleString()
        : '—',
    };
  });
  const ws2 = XLSX.utils.json_to_sheet(teacherSummary);
  XLSX.utils.book_append_sheet(wb, ws2, 'Submission Status');

  const tag = (classFilter && classFilter !== 'ALL' ? classFilter : 'all_classes')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_');
  const examTag = (settings?.exam_title || 'exam_results')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .slice(0, 28);
  XLSX.writeFile(wb, `${examTag}_${tag}.xlsx`);
}
