import { useEffect, useMemo, useState } from 'react';
import {
  LogOut,
  Save,
  Lock,
  Search,
  CheckCircle2,
  AlertTriangle,
  Database,
  Unlock,
  MessageSquare,
  Users,
  BookOpen,
  ArrowLeft,
  ArrowRight,
  Calendar,
  Hash,
  ClipboardList,
} from 'lucide-react';
import type {
  AppDatabaseState,
  DataSourceMode,
  SubmissionStatus,
  Teacher,
  TeacherMarkDraftRow,
  TeacherTestSelection,
} from '../types';
import {
  BS_PROGRAMS,
  BS_SEMESTERS,
  COLLEGE_PARTS,
  COLLEGE_PROGRAMS,
  COLLEGE_SECTIONS,
  DEFAULT_BS_TERM,
  DEFAULT_EXAM_TERM,
  EXAM_TERM_GROUPS,
  PROGRAM_LEVELS,
  QUICK_TOTAL_MARKS,
  calculatePassingMarks,
  formatClassName,
  formatDisplayDate,
  getPassingPercentage,
  getSubjectsForProgram,
  getTodayISO,
  parseClassName,
  type ProgramLevel,
} from '../lib/college';
import { saveTeacherSubmission } from '../lib/dataService';
import { SubmissionStatusBadge } from './StatusBadge';

interface TeacherPanelProps {
  mode: DataSourceMode;
  teacher: Teacher;
  db: AppDatabaseState;
  onDataUpdated: (next: AppDatabaseState) => void;
  onLogout: () => void;
  onOpenSetup: () => void;
  onNotify: (msg: string, tone?: 'success' | 'error' | 'info') => void;
}

export function TeacherPanel({
  mode,
  teacher,
  db,
  onDataUpdated,
  onLogout,
  onOpenSetup,
  onNotify,
}: TeacherPanelProps) {
  const defaultParsed = useMemo(
    () => parseClassName(teacher.assigned_class),
    [teacher.assigned_class]
  );

  // Step 1 selector state (Inter / BS)
  const [selectedLevel, setSelectedLevel] = useState<ProgramLevel>(
    defaultParsed.level === 'BS' ? 'BS' : 'Inter'
  );
  const [selectedPart, setSelectedPart] = useState<string>(
    defaultParsed.level === 'BS'
      ? defaultParsed.part || BS_SEMESTERS[0]
      : defaultParsed.part || 'Part 1'
  );
  const [selectedProgram, setSelectedProgram] = useState<string>(
    defaultParsed.level === 'BS'
      ? BS_PROGRAMS.includes(defaultParsed.program as (typeof BS_PROGRAMS)[number])
        ? defaultParsed.program
        : BS_PROGRAMS[0]
      : defaultParsed.program &&
        COLLEGE_PROGRAMS.includes(
          defaultParsed.program as (typeof COLLEGE_PROGRAMS)[number]
        )
      ? defaultParsed.program
      : COLLEGE_PROGRAMS[0]
  );
  const [selectedSection, setSelectedSection] = useState<string>(
    defaultParsed.level === 'BS' ? '' : defaultParsed.section || 'Boys'
  );
  const [selectedTerm, setSelectedTerm] = useState<string>(
    defaultParsed.level === 'BS' ? DEFAULT_BS_TERM : DEFAULT_EXAM_TERM
  );
  const [testDate, setTestDate] = useState<string>(getTodayISO());
  const [totalMarksInput, setTotalMarksInput] = useState<string>(
    String(teacher.max_marks || 50)
  );
  const initialProgramSubjects = getSubjectsForProgram(
    defaultParsed.program &&
      COLLEGE_PROGRAMS.includes(
        defaultParsed.program as (typeof COLLEGE_PROGRAMS)[number]
      )
      ? defaultParsed.program
      : COLLEGE_PROGRAMS[0]
  );
  const initialSubject =
    teacher.assigned_subject &&
    initialProgramSubjects.includes(teacher.assigned_subject)
      ? teacher.assigned_subject
      : initialProgramSubjects[0] || teacher.assigned_subject || '';

  const [subjectInput, setSubjectInput] = useState<string>(initialSubject);
  const [useCustomSubject, setUseCustomSubject] = useState<boolean>(
    Boolean(
      teacher.assigned_subject &&
        !initialProgramSubjects.includes(teacher.assigned_subject)
    )
  );

  const programSubjects = useMemo(
    () => getSubjectsForProgram(selectedProgram),
    [selectedProgram]
  );

  function handleSelectLevel(level: ProgramLevel) {
    setSelectedLevel(level);
    if (level === 'BS') {
      setSelectedProgram(BS_PROGRAMS[0]);
      setSelectedPart(BS_SEMESTERS[0]);
      setSelectedSection('');
      setSelectedTerm(DEFAULT_BS_TERM);
      setUseCustomSubject(true);
      setSubjectInput('');
    } else {
      const nextProg = COLLEGE_PROGRAMS[0];
      setSelectedProgram(nextProg);
      setSelectedPart('Part 1');
      setSelectedSection('Boys');
      setSelectedTerm(DEFAULT_EXAM_TERM);
      setUseCustomSubject(false);
      const nextSubs = getSubjectsForProgram(nextProg);
      setSubjectInput(nextSubs[0] || '');
    }
  }

  function handleSelectProgram(program: string) {
    setSelectedProgram(program);
    if (selectedLevel === 'BS') return;
    const nextSubs = getSubjectsForProgram(program);
    if (!useCustomSubject && !nextSubs.includes(subjectInput)) {
      if (
        teacher.assigned_subject &&
        nextSubs.includes(teacher.assigned_subject)
      ) {
        setSubjectInput(teacher.assigned_subject);
      } else if (nextSubs.length > 0) {
        setSubjectInput(nextSubs[0]);
      }
    }
  }

  // Active loaded class/test (Step 2)
  const [activeSelection, setActiveSelection] =
    useState<TeacherTestSelection | null>(null);

  // Marks entry state
  const [search, setSearch] = useState('');
  const [saving, setSaving] = useState<'draft' | 'submitted' | null>(null);
  const [confirmLockOpen, setConfirmLockOpen] = useState(false);
  const [expandedRemarkId, setExpandedRemarkId] = useState<string | null>(null);
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
  const [rows, setRows] = useState<TeacherMarkDraftRow[]>([]);

  const previewClassName = formatClassName(
    selectedPart,
    selectedProgram,
    selectedLevel === 'BS' ? '' : selectedSection
  );
  const previewPassingPct = getPassingPercentage(previewClassName, selectedPart);
  const previewPassingMarks = calculatePassingMarks(
    Number(totalMarksInput) > 0 ? Number(totalMarksInput) : 0,
    previewClassName,
    selectedPart
  );

  const previewStudentCount = useMemo(
    () => db.students.filter((s) => s.class_name === previewClassName).length,
    [db.students, previewClassName]
  );

  // Existing submission for preview selection (so teacher sees if term + date already has draft/locked marks)
  const previewExistingSub = useMemo(
    () =>
      db.submissions.find(
        (s) =>
          s.teacher_id === teacher.id &&
          s.class_name === previewClassName &&
          s.subject_name === subjectInput.trim() &&
          (s.term_name || DEFAULT_EXAM_TERM) === selectedTerm &&
          (s.test_date || getTodayISO()) === testDate
      ),
    [db.submissions, teacher.id, previewClassName, subjectInput, selectedTerm, testDate]
  );

  // Recent submissions by this teacher
  const recentSubmissions = useMemo(
    () =>
      db.submissions
        .filter((s) => s.teacher_id === teacher.id)
        .sort((a, b) =>
          (b.updated_at || b.test_date || '').localeCompare(
            a.updated_at || a.test_date || ''
          )
        )
        .slice(0, 8),
    [db.submissions, teacher.id]
  );

  function handleEnterClassData(e?: React.FormEvent) {
    if (e) e.preventDefault();
    const cleanSubject =
      selectedLevel === 'BS'
        ? subjectInput.trim()
        : subjectInput.trim() || teacher.assigned_subject;
    const totalMarks = Number(totalMarksInput);
    const effectiveTerm = selectedLevel === 'BS' ? DEFAULT_BS_TERM : selectedTerm;

    if (!cleanSubject) {
      onNotify('Please enter the Subject name.', 'error');
      return;
    }
    if (!testDate) {
      onNotify('Please select a Test Date.', 'error');
      return;
    }
    if (!Number.isFinite(totalMarks) || totalMarks <= 0) {
      onNotify('Please enter valid Total Marks (greater than 0).', 'error');
      return;
    }

    const existingSub = db.submissions.find(
      (s) =>
        s.teacher_id === teacher.id &&
        s.class_name === previewClassName &&
        s.subject_name === cleanSubject &&
        (s.term_name || DEFAULT_EXAM_TERM) === effectiveTerm &&
        (s.test_date || getTodayISO()) === testDate
    );

    const effectiveMax = existingSub?.max_marks || totalMarks;
    const effectivePass = calculatePassingMarks(
      effectiveMax,
      previewClassName,
      selectedPart
    );

    setHasUnsavedChanges(false);
    setSearch('');
    setActiveSelection({
      part: selectedPart,
      program: selectedProgram,
      section: selectedLevel === 'BS' ? '' : selectedSection,
      class_name: previewClassName,
      subject_name: cleanSubject,
      term_name: effectiveTerm,
      test_date: testDate,
      total_marks: effectiveMax,
      passing_marks: effectivePass,
    });
  }

  function openExistingSubmission(
    className: string,
    subjectName: string,
    termName: string,
    subDate: string,
    maxMarks: number,
    _passingMarks?: number
  ) {
    const info = parseClassName(className);
    const isBS = info.level === 'BS';
    setSelectedLevel(isBS ? 'BS' : 'Inter');
    setSelectedPart(info.part || (isBS ? BS_SEMESTERS[0] : 'Part 1'));
    setSelectedProgram(info.program || (isBS ? BS_PROGRAMS[0] : COLLEGE_PROGRAMS[0]));
    setSelectedSection(isBS ? '' : info.section || 'Boys');
    setSelectedTerm(isBS ? DEFAULT_BS_TERM : termName || DEFAULT_EXAM_TERM);
    setUseCustomSubject(isBS);
    setTestDate(subDate);
    setTotalMarksInput(String(maxMarks));
    setSubjectInput(subjectName);
    setHasUnsavedChanges(false);
    setSearch('');
    setActiveSelection({
      part: info.part || (isBS ? BS_SEMESTERS[0] : 'Part 1'),
      program: info.program || className,
      section: isBS ? '' : info.section || 'Boys',
      class_name: className,
      subject_name: subjectName,
      term_name: isBS ? DEFAULT_BS_TERM : termName || DEFAULT_EXAM_TERM,
      test_date: subDate,
      total_marks: maxMarks,
      passing_marks: calculatePassingMarks(maxMarks, className, info.part),
    });
  }

  // Filter strictly to the active Part + Class + Section
  const assignedStudents = useMemo(() => {
    if (!activeSelection) return [];
    return db.students
      .filter((s) => s.class_name === activeSelection.class_name)
      .sort((a, b) => a.roll_number.localeCompare(b.roll_number));
  }, [db.students, activeSelection]);

  const submission = useMemo(() => {
    if (!activeSelection) return undefined;
    return db.submissions.find(
      (s) =>
        s.teacher_id === teacher.id &&
        s.class_name === activeSelection.class_name &&
        s.subject_name === activeSelection.subject_name &&
        (s.term_name || DEFAULT_EXAM_TERM) === activeSelection.term_name &&
        (s.test_date || getTodayISO()) === activeSelection.test_date
    );
  }, [db.submissions, teacher.id, activeSelection]);

  const submissionStatus: SubmissionStatus = submission?.status || 'pending';
  const isLocked = submissionStatus === 'submitted';

  useEffect(() => {
    if (!activeSelection || hasUnsavedChanges) return;
    const nextRows: TeacherMarkDraftRow[] = assignedStudents.map((stu) => {
      const m = db.marks.find(
        (x) =>
          x.student_id === stu.id &&
          x.class_name === activeSelection.class_name &&
          x.subject_name === activeSelection.subject_name &&
          (x.term_name || DEFAULT_EXAM_TERM) === activeSelection.term_name &&
          (x.test_date || getTodayISO()) === activeSelection.test_date
      );
      return {
        student_id: stu.id,
        roll_number: stu.roll_number,
        full_name: stu.full_name,
        father_name: stu.father_name || '',
        obtained_marks:
          m && !m.is_absent && m.obtained_marks !== null
            ? String(m.obtained_marks)
            : '',
        is_absent: Boolean(m?.is_absent),
        remarks: m?.remarks || '',
      };
    });
    setRows(nextRows);
  }, [assignedStudents, db.marks, activeSelection, hasUnsavedChanges]);

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter(
      (r) =>
        r.roll_number.toLowerCase().includes(q) ||
        r.full_name.toLowerCase().includes(q)
    );
  }, [rows, search]);

  const stats = useMemo(() => {
    const max = activeSelection?.total_marks || 100;
    const total = rows.length;
    const absent = rows.filter((r) => r.is_absent).length;
    const scored = rows.filter(
      (r) => !r.is_absent && r.obtained_marks.trim() !== ''
    ).length;
    const completed = absent + scored;
    const remaining = total - completed;
    const invalidCount = rows.filter((r) => {
      if (r.is_absent || r.obtained_marks.trim() === '') return false;
      const n = Number(r.obtained_marks);
      return Number.isNaN(n) || n < 0 || n > max;
    }).length;
    const pct = total > 0 ? Math.round((completed / total) * 100) : 0;
    return { total, absent, scored, completed, remaining, invalidCount, pct };
  }, [rows, activeSelection]);

  function updateRow(studentId: string, patch: Partial<TeacherMarkDraftRow>) {
    if (isLocked) return;
    setHasUnsavedChanges(true);
    setRows((prev) =>
      prev.map((r) => (r.student_id === studentId ? { ...r, ...patch } : r))
    );
  }

  function validateMarks(): string | null {
    const max = activeSelection?.total_marks || 100;
    for (const r of rows) {
      if (r.is_absent || r.obtained_marks.trim() === '') continue;
      const n = Number(r.obtained_marks);
      if (Number.isNaN(n) || n < 0 || n > max) {
        return `Invalid marks for ${r.roll_number} (${r.full_name}). Enter 0 to ${max}.`;
      }
    }
    return null;
  }

  async function persist(targetStatus: 'draft' | 'submitted') {
    if (!activeSelection) return;
    const validationErr = validateMarks();
    if (validationErr) {
      onNotify(validationErr, 'error');
      return;
    }

    setSaving(targetStatus);
    try {
      const payload = rows.map((r) => ({
        student_id: r.student_id,
        obtained_marks:
          r.is_absent || r.obtained_marks.trim() === ''
            ? null
            : Math.round(Number(r.obtained_marks) * 100) / 100,
        is_absent: r.is_absent,
        remarks: r.remarks.trim(),
      }));
      const updated = await saveTeacherSubmission(
        mode,
        teacher,
        activeSelection,
        payload,
        targetStatus
      );
      setHasUnsavedChanges(false);
      setConfirmLockOpen(false);
      onDataUpdated(updated);
      onNotify(
        targetStatus === 'submitted'
          ? 'Marks submitted and locked successfully!'
          : 'Draft saved. You can continue editing anytime.',
        'success'
      );
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : 'Failed to save marks.',
        'error'
      );
    } finally {
      setSaving(null);
    }
  }

  function handleBackToSelector() {
    if (
      hasUnsavedChanges &&
      !window.confirm('You have unsaved marks. Go back without saving?')
    ) {
      return;
    }
    setHasUnsavedChanges(false);
    setActiveSelection(null);
  }

  // ==================== STEP 1: PART / CLASS / SECTION / DATE / TOTAL MARKS ====================
  if (!activeSelection) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col pb-10">
        <header className="sticky top-0 z-30 bg-slate-900 text-white border-b border-slate-800 shadow-xs">
          <div className="mx-auto max-w-3xl px-4 py-3 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white p-1 shadow-xs">
                <img src="/logo.png" alt="College Logo" className="h-full w-full object-contain" />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-medium text-blue-300 truncate">
                  Teacher Portal · {teacher.teacher_code}
                </p>
                <h1 className="text-base font-bold truncate leading-tight">
                  {teacher.full_name}
                </h1>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {mode === 'demo' && (
                <button
                  onClick={onOpenSetup}
                  className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold bg-amber-500/15 text-amber-200 ring-1 ring-amber-400/30 cursor-pointer"
                >
                  <Database className="h-3.5 w-3.5" />
                  SQL
                </button>
              )}
              <button
                onClick={onLogout}
                id="btn-teacher-logout"
                className="min-h-[42px] inline-flex items-center gap-1.5 rounded-xl bg-white/10 px-3.5 text-sm font-semibold text-white hover:bg-white/20 transition cursor-pointer"
              >
                <LogOut className="h-4 w-4" />
                <span>Exit</span>
              </button>
            </div>
          </div>
        </header>

        <main className="mx-auto w-full max-w-3xl px-4 pt-5 space-y-5 animate-fade-up">
          <div className="space-y-1">
            <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900">
              Select Class &amp; Test Details
            </h2>
            <p className="text-sm text-slate-600">
              Choose Part, Class, Boys/Girls Section, Test Date, and Total Marks to load students.
            </p>
          </div>

          <form
            onSubmit={handleEnterClassData}
            className="rounded-2xl bg-white border border-slate-200 shadow-xs p-4 sm:p-6 space-y-5"
          >
            {/* 0. Portal Level Selector (Inter / BS) */}
            <div className="space-y-2">
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-500">
                Select Program Level
              </label>
              <div className="grid grid-cols-2 gap-2.5 p-1.5 rounded-2xl bg-slate-100 border border-slate-200">
                {PROGRAM_LEVELS.map((level) => {
                  const active = selectedLevel === level;
                  return (
                    <button
                      key={level}
                      type="button"
                      id={`select-level-${level.toLowerCase()}`}
                      onClick={() => handleSelectLevel(level)}
                      className={`min-h-[52px] rounded-xl text-base font-extrabold transition cursor-pointer active:scale-[0.98] ${
                        active
                          ? level === 'BS'
                            ? 'bg-indigo-700 text-white shadow-sm'
                            : 'bg-slate-900 text-white shadow-sm'
                          : 'text-slate-700 hover:bg-white/70'
                      }`}
                    >
                      {level === 'Inter' ? 'Inter (Part 1 & 2)' : 'BS (Sem 1 – 8)'}
                    </button>
                  );
                })}
              </div>
            </div>

            {selectedLevel === 'BS' ? (
              <>
                {/* 1. BS Programme Selector */}
                <div className="space-y-2">
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-500">
                    1. Select BS Programme
                  </label>
                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-2">
                    {BS_PROGRAMS.map((program) => (
                      <button
                        key={program}
                        type="button"
                        onClick={() => setSelectedProgram(program)}
                        className={`min-h-[50px] rounded-xl border-2 px-2.5 py-2 text-xs sm:text-sm font-bold leading-tight transition cursor-pointer active:scale-[0.98] ${
                          selectedProgram === program
                            ? 'border-indigo-700 bg-indigo-700 text-white shadow-xs'
                            : 'border-slate-200 bg-white text-slate-800 hover:border-indigo-300'
                        }`}
                      >
                        {program}
                      </button>
                    ))}
                  </div>
                </div>

                {/* 2. BS Semester Selector (1–8) */}
                <div className="space-y-2">
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-500">
                    2. Select Semester (1 to 8)
                  </label>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {BS_SEMESTERS.map((sem) => (
                      <button
                        key={sem}
                        type="button"
                        onClick={() => setSelectedPart(sem)}
                        className={`min-h-[48px] rounded-xl border-2 px-3 text-sm font-extrabold transition cursor-pointer active:scale-[0.98] ${
                          selectedPart === sem
                            ? 'border-slate-900 bg-slate-900 text-white shadow-xs'
                            : 'border-slate-200 bg-slate-50 text-slate-800 hover:border-slate-400'
                        }`}
                      >
                        {sem}
                      </button>
                    ))}
                  </div>
                </div>

                {/* 3. BS Subject Text Input */}
                <div className="space-y-1.5">
                  <label
                    htmlFor="bs-subject-input"
                    className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-500"
                  >
                    <BookOpen className="h-3.5 w-3.5" />
                    3. Subject Name (Type manually)
                  </label>
                  <input
                    id="bs-subject-input"
                    type="text"
                    required
                    value={subjectInput}
                    onChange={(e) => setSubjectInput(e.target.value)}
                    placeholder="e.g. Data Structures, Linear Algebra, Literary Criticism…"
                    className="w-full min-h-[52px] rounded-xl border border-slate-300 bg-white px-4 text-base font-semibold text-slate-900 focus:border-indigo-600 focus:outline-none focus:ring-2 focus:ring-indigo-600/20"
                  />
                </div>
              </>
            ) : (
              <>
            {/* 1. Part Selector */}
            <div className="space-y-2">
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-500">
                1. Select Part
              </label>
              <div className="grid grid-cols-2 gap-2.5">
                {COLLEGE_PARTS.map((part) => (
                  <button
                    key={part}
                    type="button"
                    id={`select-part-${part.toLowerCase().replace(/\s+/g, '-')}`}
                    onClick={() => setSelectedPart(part)}
                    className={`min-h-[54px] rounded-xl border-2 text-base font-extrabold transition cursor-pointer active:scale-[0.98] ${
                      selectedPart === part
                        ? 'border-blue-700 bg-blue-700 text-white shadow-xs'
                        : 'border-slate-200 bg-slate-50 text-slate-800 hover:border-blue-300'
                    }`}
                  >
                    {part}
                  </button>
                ))}
              </div>
            </div>

            {/* 2. Class / Program Selector */}
            <div className="space-y-2">
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-500">
                2. Select Class
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                {COLLEGE_PROGRAMS.map((program) => (
                  <button
                    key={program}
                    type="button"
                    onClick={() => handleSelectProgram(program)}
                    className={`min-h-[56px] rounded-xl border-2 px-3 py-2 text-sm font-bold leading-tight transition cursor-pointer active:scale-[0.98] ${
                      selectedProgram === program
                        ? 'border-slate-900 bg-slate-900 text-white shadow-xs'
                        : 'border-slate-200 bg-white text-slate-800 hover:border-slate-400'
                    }`}
                  >
                    {program}
                  </button>
                ))}
              </div>
            </div>

            {/* 3. Subject Selector for Selected Programme */}
            <div className="space-y-2">
              <label className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-500">
                <BookOpen className="h-3.5 w-3.5" />
                3. Select Subject ({selectedProgram})
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {programSubjects.map((sub) => {
                  const active = !useCustomSubject && subjectInput === sub;
                  return (
                    <button
                      key={sub}
                      type="button"
                      onClick={() => {
                        setUseCustomSubject(false);
                        setSubjectInput(sub);
                      }}
                      className={`min-h-[48px] rounded-xl border-2 px-3 py-2 text-xs sm:text-sm font-bold leading-tight transition cursor-pointer active:scale-[0.98] ${
                        active
                          ? 'border-blue-700 bg-blue-50 text-blue-900 shadow-xs'
                          : 'border-slate-200 bg-white text-slate-700 hover:border-slate-400'
                      }`}
                    >
                      {sub}
                    </button>
                  );
                })}
                <button
                  type="button"
                  onClick={() => {
                    setUseCustomSubject(true);
                    if (programSubjects.includes(subjectInput)) {
                      setSubjectInput('');
                    }
                  }}
                  className={`min-h-[48px] rounded-xl border-2 px-3 py-2 text-xs sm:text-sm font-bold leading-tight transition cursor-pointer ${
                    useCustomSubject
                      ? 'border-blue-700 bg-blue-50 text-blue-900'
                      : 'border-dashed border-slate-300 bg-slate-50 text-slate-600 hover:border-slate-400'
                  }`}
                >
                  + Other Subject
                </button>
              </div>
              {useCustomSubject && (
                <input
                  id="test-subject"
                  type="text"
                  required
                  value={subjectInput}
                  onChange={(e) => setSubjectInput(e.target.value)}
                  placeholder="Enter custom subject name…"
                  className="w-full min-h-[48px] rounded-xl border border-slate-300 bg-white px-4 text-base font-semibold text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                />
              )}
            </div>

            {/* 4. Section Selector (Boys / Girls) */}
            <div className="space-y-2">
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-500">
                4. Select Section
              </label>
              <div className="grid grid-cols-2 gap-2.5">
                {COLLEGE_SECTIONS.map((section) => {
                  const active = selectedSection === section;
                  return (
                    <button
                      key={section}
                      type="button"
                      id={`select-section-${section.toLowerCase()}`}
                      onClick={() => setSelectedSection(section)}
                      className={`min-h-[54px] rounded-xl border-2 text-base font-extrabold transition cursor-pointer active:scale-[0.98] ${
                        active
                          ? section === 'Girls'
                            ? 'border-rose-600 bg-rose-600 text-white shadow-xs'
                            : 'border-blue-600 bg-blue-600 text-white shadow-xs'
                          : 'border-slate-200 bg-slate-50 text-slate-800 hover:border-slate-400'
                      }`}
                    >
                      {section}
                    </button>
                  );
                })}
              </div>
            </div>

              </>
            )}

            {/* Live Selection Preview Strip */}
            <div className="rounded-xl bg-slate-100 border border-slate-200 px-4 py-3 flex flex-wrap items-center justify-between gap-2">
              <div className="text-sm font-bold text-slate-900">
                {previewClassName} · <span className="text-blue-700">{subjectInput || 'Select Subject'}</span>
              </div>
              <div className="flex items-center gap-2">
                {previewExistingSub && (
                  <SubmissionStatusBadge status={previewExistingSub.status} />
                )}
                <span
                  className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-bold tabular-nums ${
                    previewStudentCount > 0
                      ? 'bg-emerald-100 text-emerald-800'
                      : 'bg-amber-100 text-amber-800'
                  }`}
                >
                  <Users className="h-3.5 w-3.5" />
                  {previewStudentCount} student{previewStudentCount === 1 ? '' : 's'}
                </span>
              </div>
            </div>

            {/* 5. Term / Exam, Calendar Test Date & Total Marks */}
            <div className="space-y-3 pt-1 border-t border-slate-100">
              <div className="space-y-1.5">
                <label
                  htmlFor="test-term"
                  className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-500"
                >
                  <ClipboardList className="h-3.5 w-3.5" />
                  Exam / Term
                </label>
                {selectedLevel === 'BS' ? (
                  <div className="w-full min-h-[52px] rounded-xl border border-indigo-200 bg-indigo-50 px-4 flex items-center justify-between">
                    <span className="text-base font-extrabold text-indigo-900">
                      {DEFAULT_BS_TERM}
                    </span>
                    <span className="rounded-full bg-indigo-700 px-2.5 py-0.5 text-xs font-bold text-white">
                      BS Passing: 50%
                    </span>
                  </div>
                ) : (
                  <select
                    id="test-term"
                    value={selectedTerm}
                    onChange={(e) => setSelectedTerm(e.target.value)}
                    className="w-full min-h-[52px] rounded-xl border border-slate-300 bg-white px-4 text-base font-bold text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                  >
                    {EXAM_TERM_GROUPS.filter((g) => g.label !== 'BS Exams').map((group) => (
                      <optgroup key={group.label} label={group.label}>
                        {group.options.map((opt) => (
                          <option key={opt} value={opt}>
                            {opt}
                          </option>
                        ))}
                      </optgroup>
                    ))}
                  </select>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label
                    htmlFor="test-date"
                    className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-500"
                  >
                    <Calendar className="h-3.5 w-3.5" />
                    Test Date
                  </label>
                  <input
                    id="test-date"
                    type="date"
                    required
                    value={testDate}
                    onChange={(e) => setTestDate(e.target.value)}
                    className="w-full min-h-[52px] rounded-xl border border-slate-300 bg-white px-4 text-base font-semibold text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                  />
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="test-total-marks"
                    className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-500"
                  >
                    <Hash className="h-3.5 w-3.5" />
                    Total Marks
                  </label>
                  <input
                    id="test-total-marks"
                    type="number"
                    inputMode="numeric"
                    min={1}
                    max={500}
                    required
                    value={totalMarksInput}
                    onChange={(e) => setTotalMarksInput(e.target.value)}
                    placeholder="e.g. 50"
                    className="w-full min-h-[52px] rounded-xl border border-slate-300 bg-white px-4 text-base font-bold text-slate-900 tabular-nums focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                  />
                </div>
              </div>

              {/* Quick Total Marks Presets */}
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-xs font-semibold text-slate-500 mr-1">
                  Quick Marks:
                </span>
                {QUICK_TOTAL_MARKS.map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setTotalMarksInput(String(m))}
                    className={`min-h-[34px] rounded-lg px-3 text-xs font-bold tabular-nums border transition cursor-pointer ${
                      totalMarksInput === String(m)
                        ? 'border-blue-700 bg-blue-50 text-blue-800'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {m}
                  </button>
                ))}
              </div>

              <div className="inline-flex items-center gap-2 rounded-lg bg-slate-100 border border-slate-200 px-3 py-1.5 text-xs font-bold text-slate-700">
                <span>Passing Criteria:</span>
                <span className="text-blue-700">{previewPassingPct}%</span>
                {Number(totalMarksInput) > 0 && (
                  <span className="text-slate-500">
                    ({previewPassingMarks} / {totalMarksInput} marks to pass)
                  </span>
                )}
              </div>
            </div>

            <button
              type="submit"
              id="btn-enter-class"
              className="w-full min-h-[58px] inline-flex items-center justify-center gap-2 rounded-xl bg-blue-700 px-6 text-base font-extrabold text-white shadow-sm hover:bg-blue-800 active:scale-[0.99] transition cursor-pointer"
            >
              <span>Enter Class Data</span>
              <ArrowRight className="h-5 w-5" />
            </button>
          </form>

          {/* Recent Tests by this Teacher */}
          {recentSubmissions.length > 0 && (
            <section className="space-y-2.5">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 px-1">
                Recent Test Sheets
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {recentSubmissions.map((sub) => (
                  <button
                    key={sub.id}
                    type="button"
                    onClick={() =>
                      openExistingSubmission(
                        sub.class_name,
                        sub.subject_name,
                        sub.term_name || DEFAULT_EXAM_TERM,
                        sub.test_date || getTodayISO(),
                        sub.max_marks,
                        sub.passing_marks
                      )
                    }
                    className="rounded-2xl bg-white border border-slate-200 p-4 text-left hover:border-blue-300 hover:bg-blue-50/40 transition cursor-pointer space-y-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-sm font-bold text-slate-900 leading-tight">
                        {sub.class_name}
                      </span>
                      <SubmissionStatusBadge status={sub.status} />
                    </div>
                    <p className="text-xs font-semibold text-blue-700">
                      {sub.term_name || DEFAULT_EXAM_TERM}
                    </p>
                    <p className="text-xs text-slate-600 tabular-nums">
                      <strong>{sub.subject_name}</strong> ·{' '}
                      {formatDisplayDate(sub.test_date)} · Total {sub.max_marks}
                    </p>
                  </button>
                ))}
              </div>
            </section>
          )}
        </main>
      </div>
    );
  }

  // ==================== STEP 2: CLASS MARKS ENTRY SCREEN ====================
  return (
    <div className="min-h-screen bg-slate-50 flex flex-col pb-32">
      <header className="sticky top-0 z-30 bg-slate-900 text-white border-b border-slate-800 shadow-xs">
        <div className="mx-auto max-w-3xl px-4 py-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={handleBackToSelector}
              className="min-h-[42px] min-w-[42px] shrink-0 inline-flex items-center justify-center rounded-xl bg-white/10 hover:bg-white/20 transition cursor-pointer"
              aria-label="Change class or test"
            >
              <ArrowLeft className="h-5 w-5" />
            </button>
            <div className="min-w-0">
              <p className="text-xs font-medium text-blue-300 truncate">
                {activeSelection.term_name} · {activeSelection.subject_name} · {formatDisplayDate(activeSelection.test_date)}
              </p>
              <h1 className="text-sm sm:text-base font-bold truncate leading-tight">
                {activeSelection.class_name}
              </h1>
            </div>
          </div>

          <button
            onClick={onLogout}
            id="btn-teacher-logout"
            className="min-h-[42px] shrink-0 inline-flex items-center gap-1.5 rounded-xl bg-white/10 px-3 text-sm font-semibold text-white hover:bg-white/20 transition cursor-pointer"
          >
            <LogOut className="h-4 w-4" />
            <span className="hidden sm:inline">Exit</span>
          </button>
        </div>
      </header>

      <main className="mx-auto w-full max-w-3xl px-4 pt-4 space-y-4">
        <section className="rounded-2xl bg-white border border-slate-200 p-4 sm:p-5 shadow-xs space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="rounded-md bg-blue-100 px-2 py-0.5 text-xs font-bold text-blue-800">
                  {activeSelection.part}
                </span>
                <span className="rounded-md bg-slate-900 px-2 py-0.5 text-xs font-bold text-white">
                  {activeSelection.program}
                </span>
                {activeSelection.section && (
                  <span
                    className={`rounded-md px-2 py-0.5 text-xs font-bold ${
                      activeSelection.section === 'Girls'
                        ? 'bg-rose-100 text-rose-800'
                        : 'bg-sky-100 text-sky-800'
                    }`}
                  >
                    {activeSelection.section}
                  </span>
                )}
                <span className="rounded-md bg-emerald-100 px-2 py-0.5 text-xs font-bold text-emerald-900">
                  Pass: {getPassingPercentage(activeSelection.class_name, activeSelection.part)}% ({activeSelection.passing_marks})
                </span>
                <span className="rounded-md bg-amber-100 px-2 py-0.5 text-xs font-bold text-amber-900">
                  {activeSelection.term_name}
                </span>
              </div>
              <p className="text-xs text-slate-600 pt-1">
                Subject: <strong className="text-slate-900">{activeSelection.subject_name}</strong>
                {' · '}
                Test Date: <strong className="text-slate-900">{formatDisplayDate(activeSelection.test_date)}</strong>
                {' · '}
                Total Marks: <strong className="text-slate-900 tabular-nums">{activeSelection.total_marks}</strong>
              </p>
            </div>
            <SubmissionStatusBadge status={submissionStatus} />
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs font-semibold">
              <span className="text-slate-700 tabular-nums">
                {stats.completed} / {stats.total} completed ({stats.pct}%)
              </span>
              <span className="text-slate-500 tabular-nums">
                {stats.absent} absent · {stats.remaining} remaining
              </span>
            </div>
            <div className="h-2.5 w-full rounded-full bg-slate-100 overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-300 ${
                  isLocked ? 'bg-emerald-600' : 'bg-blue-600'
                }`}
                style={{ width: `${stats.pct}%` }}
              />
            </div>
          </div>

          {hasUnsavedChanges && !isLocked && (
            <div className="flex items-center gap-2 rounded-xl bg-amber-50 border border-amber-200 px-3.5 py-2 text-xs font-semibold text-amber-800">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              Unsaved changes — tap Save Draft or Final Submit below.
            </div>
          )}

          {isLocked && (
            <div className="flex items-start gap-2.5 rounded-xl bg-emerald-50 border border-emerald-200 p-3.5 text-sm text-emerald-900">
              <Lock className="h-4 w-4 shrink-0 mt-0.5 text-emerald-700" />
              <div>
                <p className="font-semibold">Submission Locked</p>
                <p className="text-xs text-emerald-800 mt-0.5">
                  Finalized on{' '}
                  {submission?.submitted_at
                    ? new Date(submission.submitted_at).toLocaleString()
                    : 'record'}
                  . Contact Admin to unlock if changes are required.
                </p>
              </div>
            </div>
          )}

          {submissionStatus === 'unlocked' && (
            <div className="flex items-start gap-2.5 rounded-xl bg-blue-50 border border-blue-200 p-3.5 text-sm text-blue-900">
              <Unlock className="h-4 w-4 shrink-0 mt-0.5 text-blue-700" />
              <div>
                <p className="font-semibold">Unlocked by Admin for Editing</p>
                <p className="text-xs text-blue-800 mt-0.5">
                  {submission?.admin_note
                    ? `Note: ${submission.admin_note}`
                    : 'Please update marks and submit & lock again.'}
                </p>
              </div>
            </div>
          )}
        </section>

        <div className="relative">
          <Search className="h-5 w-5 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by Roll Number or Student Name…"
            className="w-full min-h-[50px] rounded-xl border border-slate-300 bg-white pl-11 pr-4 text-base text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20 shadow-xs"
          />
        </div>

        {assignedStudents.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center space-y-3">
            <Users className="h-8 w-8 text-slate-400 mx-auto" />
            <p className="font-semibold text-slate-800">
              No students found in {activeSelection.class_name}
            </p>
            <p className="text-sm text-slate-500">
              Ask the Admin to upload or add students for this Part, Class &amp; Section.
            </p>
            <button
              type="button"
              onClick={handleBackToSelector}
              className="min-h-[46px] inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-5 text-sm font-bold text-slate-800 hover:bg-slate-50 cursor-pointer"
            >
              <ArrowLeft className="h-4 w-4" />
              Select Another Class
            </button>
          </div>
        ) : (
          <div className="space-y-2.5">
            {filteredRows.map((row) => {
              const numVal =
                !row.is_absent && row.obtained_marks.trim() !== ''
                  ? Number(row.obtained_marks)
                  : null;
              const isInvalid =
                numVal !== null &&
                (Number.isNaN(numVal) ||
                  numVal < 0 ||
                  numVal > activeSelection.total_marks);
              const isFail =
                numVal !== null &&
                !isInvalid &&
                numVal < activeSelection.passing_marks;
              const isPass =
                numVal !== null &&
                !isInvalid &&
                numVal >= activeSelection.passing_marks;
              const remarkOpen = expandedRemarkId === row.student_id;

              return (
                <article
                  key={row.student_id}
                  className={`rounded-2xl border bg-white p-4 transition ${
                    row.is_absent
                      ? 'border-rose-200 bg-rose-50/40'
                      : isInvalid
                      ? 'border-rose-400 ring-2 ring-rose-500/20'
                      : 'border-slate-200 shadow-xs'
                  }`}
                >
                  <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                    <div className="flex-1 min-w-0 flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="inline-flex items-center rounded-lg bg-slate-900 px-2.5 py-0.5 text-xs font-bold text-white tabular-nums">
                            {row.roll_number}
                          </span>
                          <h2 className="text-base font-bold text-slate-900 truncate">
                            {row.full_name}
                          </h2>
                        </div>
                        {row.father_name && (
                          <p className="text-xs text-slate-500 mt-0.5 truncate">
                            S/D of {row.father_name}
                          </p>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() =>
                          setExpandedRemarkId(remarkOpen ? null : row.student_id)
                        }
                        className={`shrink-0 h-9 w-9 inline-flex items-center justify-center rounded-lg transition cursor-pointer ${
                          row.remarks
                            ? 'bg-blue-50 text-blue-700'
                            : 'text-slate-400 hover:bg-slate-100 hover:text-slate-700'
                        }`}
                        aria-label={`Remark for ${row.full_name}`}
                      >
                        <MessageSquare className="h-4 w-4" />
                      </button>
                    </div>

                    <div className="flex items-stretch gap-2.5 sm:w-[270px] shrink-0">
                      <div className="flex-1 relative">
                        <input
                          type="number"
                          inputMode="decimal"
                          min={0}
                          max={activeSelection.total_marks}
                          step="0.5"
                          disabled={isLocked || row.is_absent}
                          value={row.is_absent ? '' : row.obtained_marks}
                          onChange={(e) =>
                            updateRow(row.student_id, {
                              obtained_marks: e.target.value,
                            })
                          }
                          placeholder={
                            row.is_absent
                              ? 'ABS'
                              : `0–${activeSelection.total_marks}`
                          }
                          aria-label={`Marks for ${row.full_name}`}
                          className={`w-full min-h-[52px] rounded-xl border px-3 text-center text-lg font-bold tabular-nums focus:outline-none focus:ring-2 transition ${
                            row.is_absent
                              ? 'border-rose-200 bg-rose-100/60 text-rose-700 placeholder:text-rose-500 cursor-not-allowed'
                              : isLocked
                              ? 'border-slate-200 bg-slate-100 text-slate-700 cursor-not-allowed'
                              : isInvalid
                              ? 'border-rose-500 bg-white text-rose-700 focus:ring-rose-500/20'
                              : isPass
                              ? 'border-emerald-300 bg-emerald-50/40 text-slate-900 focus:border-blue-600 focus:ring-blue-600/20'
                              : isFail
                              ? 'border-amber-300 bg-amber-50/50 text-slate-900 focus:border-blue-600 focus:ring-blue-600/20'
                              : 'border-slate-300 bg-white text-slate-900 focus:border-blue-600 focus:ring-blue-600/20'
                          }`}
                        />
                        {!row.is_absent && isInvalid && (
                          <p className="text-[11px] font-semibold text-rose-600 mt-1 text-center">
                            Max {activeSelection.total_marks}
                          </p>
                        )}
                      </div>

                      <label
                        className={`min-h-[52px] min-w-[106px] px-3 inline-flex items-center justify-center gap-2 rounded-xl border text-sm font-bold select-none transition ${
                          isLocked
                            ? 'opacity-70 cursor-not-allowed'
                            : 'cursor-pointer active:scale-[0.98]'
                        } ${
                          row.is_absent
                            ? 'border-rose-500 bg-rose-600 text-white shadow-xs'
                            : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={row.is_absent}
                          disabled={isLocked}
                          onChange={(e) =>
                            updateRow(row.student_id, {
                              is_absent: e.target.checked,
                              obtained_marks: e.target.checked
                                ? ''
                                : row.obtained_marks,
                            })
                          }
                          className="h-4 w-4 rounded accent-white cursor-pointer"
                        />
                        Absent
                      </label>
                    </div>
                  </div>

                  {(remarkOpen || row.remarks) && (
                    <div className="mt-3 pt-3 border-t border-slate-100">
                      <input
                        type="text"
                        disabled={isLocked}
                        value={row.remarks}
                        onChange={(e) =>
                          updateRow(row.student_id, { remarks: e.target.value })
                        }
                        placeholder="Optional remark (e.g. Leave, Recheck)…"
                        className="w-full min-h-[42px] rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-800 placeholder:text-slate-400 focus:border-blue-600 focus:bg-white focus:outline-none disabled:opacity-70"
                      />
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </main>

      <footer className="fixed bottom-0 inset-x-0 z-30 bg-white/95 backdrop-blur-md border-t border-slate-200 shadow-[0_-4px_20px_rgba(15,23,42,0.06)]">
        <div className="mx-auto max-w-3xl px-4 py-3 flex flex-col sm:flex-row gap-2.5">
          {isLocked ? (
            <div className="w-full min-h-[52px] flex items-center justify-center gap-2 rounded-xl bg-emerald-50 border border-emerald-200 text-sm font-bold text-emerald-800">
              <CheckCircle2 className="h-5 w-5 text-emerald-600" />
              Finalized &amp; Locked — {stats.completed} / {stats.total} Recorded
            </div>
          ) : (
            <>
              <button
                type="button"
                id="btn-save-draft"
                disabled={saving !== null || stats.invalidCount > 0}
                onClick={() => persist('draft')}
                className="flex-1 min-h-[52px] inline-flex items-center justify-center gap-2 rounded-xl border-2 border-slate-300 bg-white px-5 text-base font-bold text-slate-900 hover:bg-slate-50 active:scale-[0.99] transition disabled:opacity-50 cursor-pointer"
              >
                <Save className="h-5 w-5 text-slate-700" />
                {saving === 'draft' ? 'Saving…' : 'Save Draft'}
              </button>
              <button
                type="button"
                id="btn-final-submit"
                disabled={
                  saving !== null ||
                  stats.invalidCount > 0 ||
                  assignedStudents.length === 0
                }
                onClick={() => setConfirmLockOpen(true)}
                className="flex-1 min-h-[52px] inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-700 px-5 text-base font-bold text-white shadow-xs hover:bg-emerald-800 active:scale-[0.99] transition disabled:opacity-50 cursor-pointer"
              >
                <Lock className="h-5 w-5" />
                Final Submit &amp; Lock
              </button>
            </>
          )}
        </div>
      </footer>

      {confirmLockOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/60 backdrop-blur-xs p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-t-2xl sm:rounded-2xl bg-white p-6 shadow-2xl border border-slate-200 space-y-5 animate-fade-up">
            <div className="space-y-2">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-700">
                <Lock className="h-6 w-6" />
              </div>
              <h2 className="text-xl font-bold text-slate-900">
                Lock Final Submission?
              </h2>
              <p className="text-sm text-slate-600">
                <strong>{activeSelection.class_name}</strong> ·{' '}
                <strong>{activeSelection.term_name}</strong> ·{' '}
                <strong>{activeSelection.subject_name}</strong> ·{' '}
                {formatDisplayDate(activeSelection.test_date)} (Total{' '}
                {activeSelection.total_marks})
              </p>
            </div>

            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="rounded-xl bg-blue-50 border border-blue-100 p-3">
                <p className="text-xl font-extrabold text-blue-800 tabular-nums">
                  {stats.scored}
                </p>
                <p className="text-xs font-semibold text-blue-700">Scored</p>
              </div>
              <div className="rounded-xl bg-rose-50 border border-rose-100 p-3">
                <p className="text-xl font-extrabold text-rose-800 tabular-nums">
                  {stats.absent}
                </p>
                <p className="text-xs font-semibold text-rose-700">Absent</p>
              </div>
              <div className="rounded-xl bg-amber-50 border border-amber-100 p-3">
                <p className="text-xl font-extrabold text-amber-800 tabular-nums">
                  {stats.remaining}
                </p>
                <p className="text-xs font-semibold text-amber-700">Blank</p>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-2.5">
              <button
                type="button"
                onClick={() => setConfirmLockOpen(false)}
                className="flex-1 min-h-[50px] rounded-xl border border-slate-300 bg-white px-4 text-sm font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Go Back
              </button>
              <button
                type="button"
                disabled={saving !== null}
                onClick={() => persist('submitted')}
                className="flex-1 min-h-[50px] inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-700 px-4 text-sm font-bold text-white hover:bg-emerald-800 disabled:opacity-60 cursor-pointer"
              >
                <Lock className="h-4 w-4" />
                {saving === 'submitted' ? 'Submitting…' : 'Confirm & Lock'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
