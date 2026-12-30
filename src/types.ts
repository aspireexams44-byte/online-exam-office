export type Role = 'teacher' | 'admin';

export type SubmissionStatus = 'pending' | 'draft' | 'submitted' | 'unlocked';

export interface ExamSettings {
  id: number;
  institution_name: string;
  exam_title: string;
  academic_year: string;
  default_max_marks: number;
  default_passing_marks: number;
  updated_at?: string;
}

export interface Teacher {
  id: string;
  teacher_code: string;
  full_name: string;
  assigned_class: string;
  assigned_subject: string;
  max_marks: number;
  passing_marks: number;
  is_active: boolean;
  created_at?: string;
}

export interface AdminUser {
  id: string;
  username: string;
  full_name: string;
}

export interface Student {
  id: string;
  roll_number: string;
  full_name: string;
  father_name?: string;
  guardian_phone?: string;
  class_name: string;
  part?: string;
  program?: string;
  section?: string;
  created_at?: string;
}

export interface Submission {
  id: string;
  teacher_id: string;
  class_name: string;
  subject_name: string;
  term_name?: string;
  test_date?: string;
  max_marks: number;
  passing_marks?: number;
  status: 'draft' | 'submitted' | 'unlocked';
  submitted_at?: string | null;
  unlocked_at?: string | null;
  unlocked_by?: string | null;
  admin_note?: string;
  updated_at?: string;
}

export interface MarkRecord {
  id: string;
  submission_id?: string | null;
  student_id: string;
  teacher_id: string;
  class_name: string;
  subject_name: string;
  term_name?: string;
  test_date?: string;
  obtained_marks: number | null;
  max_marks: number;
  is_absent: boolean;
  remarks?: string;
  updated_at?: string;
}

export interface TeacherTestSelection {
  part: string;
  program: string;
  section: string;
  class_name: string;
  subject_name: string;
  term_name: string;
  test_date: string;
  total_marks: number;
  passing_marks: number;
}

export interface TeacherMarkDraftRow {
  student_id: string;
  roll_number: string;
  full_name: string;
  father_name?: string;
  obtained_marks: string;
  is_absent: boolean;
  remarks: string;
}

export interface SessionUser {
  role: Role;
  teacher?: Teacher;
  admin?: AdminUser;
}

export type DataSourceMode = 'checking' | 'supabase' | 'demo';

export interface AppDatabaseState {
  settings: ExamSettings;
  teachers: Teacher[];
  students: Student[];
  submissions: Submission[];
  marks: MarkRecord[];
  supportsCollegeFields?: boolean;
}
