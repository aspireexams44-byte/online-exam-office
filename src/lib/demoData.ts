import type { AppDatabaseState, Teacher } from '../types';
import { getTodayISO } from './college';

export const DEMO_STORAGE_KEY = 'exam_office_demo_db_v2';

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
  const today = getTodayISO();

  const teachers: Teacher[] = [
    {
      id: 't-101',
      teacher_code: 'T-101',
      full_name: 'Prof. Tariq Mahmood',
      assigned_class: 'Part 1 - FSC Pre Engg (Boys)',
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
      assigned_class: 'Part 1 - FSC Pre Medical (Girls)',
      assigned_subject: 'Physics',
      max_marks: 50,
      passing_marks: 17,
      is_active: true,
      created_at: now,
    },
    {
      id: 't-103',
      teacher_code: 'T-103',
      full_name: 'Mr. Bilal Ahmed',
      assigned_class: 'Part 2 - ICS Jinnah (Boys)',
      assigned_subject: 'Computer Science',
      max_marks: 75,
      passing_marks: 25,
      is_active: true,
      created_at: now,
    },
    {
      id: 't-104',
      teacher_code: 'T-104',
      full_name: 'Mrs. Sana Farooq',
      assigned_class: 'Part 2 - ICOM (Girls)',
      assigned_subject: 'Accounting',
      max_marks: 100,
      passing_marks: 33,
      is_active: true,
      created_at: now,
    },
  ];

  const students = [
    { id: 's-1', roll_number: 'P1-PE-B-01', full_name: 'Hamza Ali Khan', father_name: 'Imran Khan', class_name: 'Part 1 - FSC Pre Engg (Boys)', part: 'Part 1', program: 'FSC Pre Engg', section: 'Boys' },
    { id: 's-2', roll_number: 'P1-PE-B-02', full_name: 'Usman Farooq', father_name: 'Farooq Ahmad', class_name: 'Part 1 - FSC Pre Engg (Boys)', part: 'Part 1', program: 'FSC Pre Engg', section: 'Boys' },
    { id: 's-3', roll_number: 'P1-PE-B-03', full_name: 'Daniyal Raza', father_name: 'Raza Hussain', class_name: 'Part 1 - FSC Pre Engg (Boys)', part: 'Part 1', program: 'FSC Pre Engg', section: 'Boys' },
    { id: 's-4', roll_number: 'P1-PE-B-04', full_name: 'Saad Abdullah', father_name: 'Abdullah Qureshi', class_name: 'Part 1 - FSC Pre Engg (Boys)', part: 'Part 1', program: 'FSC Pre Engg', section: 'Boys' },
    { id: 's-5', roll_number: 'P1-PE-G-01', full_name: 'Zainab Fatima', father_name: 'Nadeem Akhtar', class_name: 'Part 1 - FSC Pre Engg (Girls)', part: 'Part 1', program: 'FSC Pre Engg', section: 'Girls' },
    { id: 's-6', roll_number: 'P1-PE-G-02', full_name: 'Hira Mansoor', father_name: 'Mansoor ul Haq', class_name: 'Part 1 - FSC Pre Engg (Girls)', part: 'Part 1', program: 'FSC Pre Engg', section: 'Girls' },
    { id: 's-7', roll_number: 'P1-PM-B-01', full_name: 'Fawad Hassan', father_name: 'Hassan Mujtaba', class_name: 'Part 1 - FSC Pre Medical (Boys)', part: 'Part 1', program: 'FSC Pre Medical', section: 'Boys' },
    { id: 's-8', roll_number: 'P1-PM-G-01', full_name: 'Mariam Tariq', father_name: 'Tariq Javed', class_name: 'Part 1 - FSC Pre Medical (Girls)', part: 'Part 1', program: 'FSC Pre Medical', section: 'Girls' },
    { id: 's-9', roll_number: 'P1-PM-G-02', full_name: 'Areeba Shah', father_name: 'Kamran Shah', class_name: 'Part 1 - FSC Pre Medical (Girls)', part: 'Part 1', program: 'FSC Pre Medical', section: 'Girls' },
    { id: 's-10', roll_number: 'P1-IJ-B-01', full_name: 'Huzaifa Siddiqui', father_name: 'Asim Siddiqui', class_name: 'Part 1 - ICS Jinnah (Boys)', part: 'Part 1', program: 'ICS Jinnah', section: 'Boys' },
    { id: 's-11', roll_number: 'P1-IJ-G-01', full_name: 'Eman Zahra', father_name: 'Salman Zaidi', class_name: 'Part 1 - ICS Jinnah (Girls)', part: 'Part 1', program: 'ICS Jinnah', section: 'Girls' },
    { id: 's-12', roll_number: 'P1-IQ-B-01', full_name: 'Ahmed Mujtaba', father_name: 'Zahid Mahmood', class_name: 'Part 1 - ICS Iqbal (Boys)', part: 'Part 1', program: 'ICS Iqbal', section: 'Boys' },
    { id: 's-13', roll_number: 'P1-IQ-G-01', full_name: 'Laiba Nadeem', father_name: 'Nadeem Iqbal', class_name: 'Part 1 - ICS Iqbal (Girls)', part: 'Part 1', program: 'ICS Iqbal', section: 'Girls' },
    { id: 's-14', roll_number: 'P1-FA-B-01', full_name: 'Zeeshan Ali', father_name: 'Amjad Ali', class_name: 'Part 1 - FA IT (Boys)', part: 'Part 1', program: 'FA IT', section: 'Boys' },
    { id: 's-15', roll_number: 'P1-FA-G-01', full_name: 'Sadia Bibi', father_name: 'Akram Khan', class_name: 'Part 1 - FA IT (Girls)', part: 'Part 1', program: 'FA IT', section: 'Girls' },
    { id: 's-16', roll_number: 'P1-IC-B-01', full_name: 'Salman Qureshi', father_name: 'Rashid Qureshi', class_name: 'Part 1 - ICOM (Boys)', part: 'Part 1', program: 'ICOM', section: 'Boys' },
    { id: 's-17', roll_number: 'P1-IC-G-01', full_name: 'Nimra Aslam', father_name: 'Muhammad Aslam', class_name: 'Part 1 - ICOM (Girls)', part: 'Part 1', program: 'ICOM', section: 'Girls' },
    { id: 's-18', roll_number: 'P2-PE-B-01', full_name: 'Abdullah Naveed', father_name: 'Naveed Akhtar', class_name: 'Part 2 - FSC Pre Engg (Boys)', part: 'Part 2', program: 'FSC Pre Engg', section: 'Boys' },
    { id: 's-19', roll_number: 'P2-IJ-B-01', full_name: 'Hassan Raza', father_name: 'Ali Raza', class_name: 'Part 2 - ICS Jinnah (Boys)', part: 'Part 2', program: 'ICS Jinnah', section: 'Boys' },
    { id: 's-20', roll_number: 'P2-IC-G-01', full_name: 'Iqra Bashir', father_name: 'Bashir Ahmed', class_name: 'Part 2 - ICOM (Girls)', part: 'Part 2', program: 'ICOM', section: 'Girls' },
  ];

  const submissions = [
    {
      id: 'sub-1',
      teacher_id: 't-102',
      class_name: 'Part 1 - FSC Pre Medical (Girls)',
      subject_name: 'Physics',
      test_date: today,
      max_marks: 50,
      passing_marks: 17,
      status: 'submitted' as const,
      submitted_at: now,
      unlocked_at: null,
      unlocked_by: null,
      admin_note: '',
      updated_at: now,
    },
    {
      id: 'sub-2',
      teacher_id: 't-101',
      class_name: 'Part 1 - FSC Pre Engg (Boys)',
      subject_name: 'Mathematics',
      test_date: today,
      max_marks: 50,
      passing_marks: 17,
      status: 'draft' as const,
      submitted_at: null,
      unlocked_at: null,
      unlocked_by: null,
      admin_note: '',
      updated_at: now,
    },
  ];

  const marks = [
    { id: 'm-1', submission_id: 'sub-1', student_id: 's-8', teacher_id: 't-102', class_name: 'Part 1 - FSC Pre Medical (Girls)', subject_name: 'Physics', test_date: today, obtained_marks: 46, max_marks: 50, is_absent: false, remarks: '', updated_at: now },
    { id: 'm-2', submission_id: 'sub-1', student_id: 's-9', teacher_id: 't-102', class_name: 'Part 1 - FSC Pre Medical (Girls)', subject_name: 'Physics', test_date: today, obtained_marks: 41, max_marks: 50, is_absent: false, remarks: '', updated_at: now },
    { id: 'm-3', submission_id: 'sub-2', student_id: 's-1', teacher_id: 't-101', class_name: 'Part 1 - FSC Pre Engg (Boys)', subject_name: 'Mathematics', test_date: today, obtained_marks: 44, max_marks: 50, is_absent: false, remarks: '', updated_at: now },
    { id: 'm-4', submission_id: 'sub-2', student_id: 's-2', teacher_id: 't-101', class_name: 'Part 1 - FSC Pre Engg (Boys)', subject_name: 'Mathematics', test_date: today, obtained_marks: null, is_absent: true, max_marks: 50, remarks: 'Leave', updated_at: now },
  ];

  return {
    settings: {
      id: 1,
      institution_name: 'Aspire College',
      exam_title: 'College Test & Exam Portal',
      academic_year: '2026–2027',
      default_max_marks: 50,
      default_passing_marks: 17,
      updated_at: now,
    },
    teachers,
    students,
    submissions,
    marks,
    supportsCollegeFields: true,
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
