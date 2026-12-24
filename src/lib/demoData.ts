import type { AppDatabaseState, Teacher } from '../types';

export const DEMO_STORAGE_KEY = 'exam_office_demo_db_v1';

export interface DemoTeacherCredential {
  teacher_code: string;
  password: string;
}

export const DEMO_TEACHER_PASSWORDS: Record<string, string> = {
  'T-101': 'pass123',
  'T-102': 'pass123',
  'T-103': 'pass123',
  'T-104': 'pass123',
};

export const DEMO_ADMIN_CREDENTIAL = {
  username: 'admin',
  password: 'admin123',
  full_name: 'Controller of Examinations',
};

export function createInitialDemoState(): AppDatabaseState {
  const now = new Date().toISOString();
  const twoHoursAgo = new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString();

  const teachers: Teacher[] = [
    {
      id: 't-101',
      teacher_code: 'T-101',
      full_name: 'Prof. Tariq Mahmood',
      assigned_class: 'Grade 10-A',
      assigned_subject: 'Mathematics',
      max_marks: 100,
      passing_marks: 33,
      is_active: true,
      created_at: now,
    },
    {
      id: 't-102',
      teacher_code: 'T-102',
      full_name: 'Ms. Ayesha Siddiqui',
      assigned_class: 'Grade 10-A',
      assigned_subject: 'Physics',
      max_marks: 75,
      passing_marks: 25,
      is_active: true,
      created_at: now,
    },
    {
      id: 't-103',
      teacher_code: 'T-103',
      full_name: 'Mr. Bilal Ahmed',
      assigned_class: 'Grade 10-A',
      assigned_subject: 'English',
      max_marks: 100,
      passing_marks: 33,
      is_active: true,
      created_at: now,
    },
    {
      id: 't-104',
      teacher_code: 'T-104',
      full_name: 'Mrs. Sana Farooq',
      assigned_class: 'Grade 9-B',
      assigned_subject: 'Chemistry',
      max_marks: 75,
      passing_marks: 25,
      is_active: true,
      created_at: now,
    },
  ];

  const students = [
    { id: 's-10a-01', roll_number: '10A-01', full_name: 'Hamza Ali Khan', father_name: 'Imran Khan', class_name: 'Grade 10-A' },
    { id: 's-10a-02', roll_number: '10A-02', full_name: 'Zainab Fatima', father_name: 'Nadeem Akhtar', class_name: 'Grade 10-A' },
    { id: 's-10a-03', roll_number: '10A-03', full_name: 'Usman Farooq', father_name: 'Farooq Ahmad', class_name: 'Grade 10-A' },
    { id: 's-10a-04', roll_number: '10A-04', full_name: 'Hira Mansoor', father_name: 'Mansoor ul Haq', class_name: 'Grade 10-A' },
    { id: 's-10a-05', roll_number: '10A-05', full_name: 'Saad Abdullah', father_name: 'Abdullah Qureshi', class_name: 'Grade 10-A' },
    { id: 's-10a-06', roll_number: '10A-06', full_name: 'Mariam Tariq', father_name: 'Tariq Javed', class_name: 'Grade 10-A' },
    { id: 's-10a-07', roll_number: '10A-07', full_name: 'Daniyal Raza', father_name: 'Raza Hussain', class_name: 'Grade 10-A' },
    { id: 's-10a-08', roll_number: '10A-08', full_name: 'Areeba Shah', father_name: 'Kamran Shah', class_name: 'Grade 10-A' },
    { id: 's-10a-09', roll_number: '10A-09', full_name: 'Fawad Hassan', father_name: 'Hassan Mujtaba', class_name: 'Grade 10-A' },
    { id: 's-10a-10', roll_number: '10A-10', full_name: 'Eman Zahra', father_name: 'Salman Zaidi', class_name: 'Grade 10-A' },
    { id: 's-9b-01', roll_number: '9B-01', full_name: 'Huzaifa Siddiqui', father_name: 'Asim Siddiqui', class_name: 'Grade 9-B' },
    { id: 's-9b-02', roll_number: '9B-02', full_name: 'Laiba Nadeem', father_name: 'Nadeem Iqbal', class_name: 'Grade 9-B' },
    { id: 's-9b-03', roll_number: '9B-03', full_name: 'Ahmed Mujtaba', father_name: 'Zahid Mahmood', class_name: 'Grade 9-B' },
    { id: 's-9b-04', roll_number: '9B-04', full_name: 'Sadia Bibi', father_name: 'Akram Khan', class_name: 'Grade 9-B' },
    { id: 's-9b-05', roll_number: '9B-05', full_name: 'Talha Zubair', father_name: 'Zubair Anwar', class_name: 'Grade 9-B' },
    { id: 's-9b-06', roll_number: '9B-06', full_name: 'Nimra Aslam', father_name: 'Muhammad Aslam', class_name: 'Grade 9-B' },
  ];

  const submissions = [
    {
      id: 'sub-102',
      teacher_id: 't-102',
      class_name: 'Grade 10-A',
      subject_name: 'Physics',
      max_marks: 75,
      status: 'submitted' as const,
      submitted_at: twoHoursAgo,
      unlocked_at: null,
      unlocked_by: null,
      admin_note: '',
      updated_at: twoHoursAgo,
    },
    {
      id: 'sub-101',
      teacher_id: 't-101',
      class_name: 'Grade 10-A',
      subject_name: 'Mathematics',
      max_marks: 100,
      status: 'draft' as const,
      submitted_at: null,
      unlocked_at: null,
      unlocked_by: null,
      admin_note: '',
      updated_at: now,
    },
  ];

  const marks = [
    { id: 'm-1', submission_id: 'sub-102', student_id: 's-10a-01', teacher_id: 't-102', class_name: 'Grade 10-A', subject_name: 'Physics', obtained_marks: 68, max_marks: 75, is_absent: false, remarks: '', updated_at: twoHoursAgo },
    { id: 'm-2', submission_id: 'sub-102', student_id: 's-10a-02', teacher_id: 't-102', class_name: 'Grade 10-A', subject_name: 'Physics', obtained_marks: 72, max_marks: 75, is_absent: false, remarks: '', updated_at: twoHoursAgo },
    { id: 'm-3', submission_id: 'sub-102', student_id: 's-10a-03', teacher_id: 't-102', class_name: 'Grade 10-A', subject_name: 'Physics', obtained_marks: 54, max_marks: 75, is_absent: false, remarks: '', updated_at: twoHoursAgo },
    { id: 'm-4', submission_id: 'sub-102', student_id: 's-10a-04', teacher_id: 't-102', class_name: 'Grade 10-A', subject_name: 'Physics', obtained_marks: 61, max_marks: 75, is_absent: false, remarks: '', updated_at: twoHoursAgo },
    { id: 'm-5', submission_id: 'sub-102', student_id: 's-10a-05', teacher_id: 't-102', class_name: 'Grade 10-A', subject_name: 'Physics', obtained_marks: null, max_marks: 75, is_absent: true, remarks: 'Medical leave', updated_at: twoHoursAgo },
    { id: 'm-6', submission_id: 'sub-102', student_id: 's-10a-06', teacher_id: 't-102', class_name: 'Grade 10-A', subject_name: 'Physics', obtained_marks: 70, max_marks: 75, is_absent: false, remarks: '', updated_at: twoHoursAgo },
    { id: 'm-7', submission_id: 'sub-102', student_id: 's-10a-07', teacher_id: 't-102', class_name: 'Grade 10-A', subject_name: 'Physics', obtained_marks: 49, max_marks: 75, is_absent: false, remarks: '', updated_at: twoHoursAgo },
    { id: 'm-8', submission_id: 'sub-102', student_id: 's-10a-08', teacher_id: 't-102', class_name: 'Grade 10-A', subject_name: 'Physics', obtained_marks: 66, max_marks: 75, is_absent: false, remarks: '', updated_at: twoHoursAgo },
    { id: 'm-9', submission_id: 'sub-102', student_id: 's-10a-09', teacher_id: 't-102', class_name: 'Grade 10-A', subject_name: 'Physics', obtained_marks: 22, max_marks: 75, is_absent: false, remarks: 'Below passing', updated_at: twoHoursAgo },
    { id: 'm-10', submission_id: 'sub-102', student_id: 's-10a-10', teacher_id: 't-102', class_name: 'Grade 10-A', subject_name: 'Physics', obtained_marks: 74, max_marks: 75, is_absent: false, remarks: 'Top scorer', updated_at: twoHoursAgo },

    { id: 'm-11', submission_id: 'sub-101', student_id: 's-10a-01', teacher_id: 't-101', class_name: 'Grade 10-A', subject_name: 'Mathematics', obtained_marks: 88, max_marks: 100, is_absent: false, remarks: '', updated_at: now },
    { id: 'm-12', submission_id: 'sub-101', student_id: 's-10a-02', teacher_id: 't-101', class_name: 'Grade 10-A', subject_name: 'Mathematics', obtained_marks: 94, max_marks: 100, is_absent: false, remarks: '', updated_at: now },
    { id: 'm-13', submission_id: 'sub-101', student_id: 's-10a-03', teacher_id: 't-101', class_name: 'Grade 10-A', subject_name: 'Mathematics', obtained_marks: 71, max_marks: 100, is_absent: false, remarks: '', updated_at: now },
    { id: 'm-14', submission_id: 'sub-101', student_id: 's-10a-04', teacher_id: 't-101', class_name: 'Grade 10-A', subject_name: 'Mathematics', obtained_marks: 83, max_marks: 100, is_absent: false, remarks: '', updated_at: now },
    { id: 'm-15', submission_id: 'sub-101', student_id: 's-10a-05', teacher_id: 't-101', class_name: 'Grade 10-A', subject_name: 'Mathematics', obtained_marks: null, max_marks: 100, is_absent: true, remarks: '', updated_at: now },
  ];

  return {
    settings: {
      id: 1,
      institution_name: 'Horizon Model High School',
      exam_title: 'Annual Term Examination 2026',
      academic_year: '2026–2027',
      default_max_marks: 100,
      default_passing_marks: 33,
      updated_at: now,
    },
    teachers,
    students,
    submissions,
    marks,
  };
}

export function loadDemoState(): AppDatabaseState {
  try {
    const raw = localStorage.getItem(DEMO_STORAGE_KEY);
    if (raw) {
      return JSON.parse(raw) as AppDatabaseState;
    }
  } catch {
    // ignore storage errors
  }
  const initial = createInitialDemoState();
  saveDemoState(initial);
  return initial;
}

export function saveDemoState(state: AppDatabaseState): void {
  try {
    localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // ignore quota errors
  }
}

export function resetDemoState(): AppDatabaseState {
  const fresh = createInitialDemoState();
  saveDemoState(fresh);
  return fresh;
}
