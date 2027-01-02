import { useMemo, useRef, useState } from 'react';
import {
  LayoutDashboard,
  Table2,
  Users,
  Settings,
  LogOut,
  Lock,
  Unlock,
  Edit3,
  Upload,
  Download,
  FileSpreadsheet,
  FileText,
  Printer,
  RefreshCw,
  Database,
  Search,
  CheckCircle2,
  Clock,
  Plus,
  Trash2,
  X,
  RotateCcw,
  Save,
  Calendar,
  UserPlus,
  AlertTriangle,
  GraduationCap,
  Award,
  MessageSquare,
} from 'lucide-react';
import { TeachersManagerTab } from './TeachersManagerTab';
import { IndividualStudentReportModal } from './IndividualStudentReportModal';
import { BulkMarksImportTab } from './BulkMarksImportTab';
import { SmsAlertsTab } from './SmsAlertsTab';
import type {
  AdminUser,
  AppDatabaseState,
  DataSourceMode,
  Student,
  Submission,
  SubmissionStatus,
  Teacher,
} from '../types';
import {
  BS_PROGRAMS,
  BS_SEMESTERS,
  COLLEGE_PARTS,
  COLLEGE_PROGRAMS,
  COLLEGE_SECTIONS,
  DEFAULT_EXAM_TERM,
  EXAM_TERM_GROUPS,
  formatClassName,
  formatDisplayDate,
  getSubjectsForProgram,
  getTodayISO,
  parseClassName,
} from '../lib/college';
import {
  addTeacher,
  adminUpdateMark,
  deleteStudent,
  importStudentsBulk,
  resetDemoDatabase,
  toggleSubmissionLock,
  updateExamSettings,
} from '../lib/dataService';
import {
  buildMasterResults,
  downloadStudentTemplate,
  exportResultsToCSV,
  exportResultsToExcel,
  parseStudentSpreadsheet,
  type MasterFilterOptions,
  type ParsedStudentRow,
} from '../lib/spreadsheet';
import { ResultStatusBadge, SubmissionStatusBadge } from './StatusBadge';
import { PrintableReport } from './PrintableReport';

type AdminTab =
  | 'dashboard'
  | 'master'
  | 'bulk-marks'
  | 'sms'
  | 'students'
  | 'teachers'
  | 'settings';

interface AdminPanelProps {
  mode: DataSourceMode;
  admin: AdminUser;
  db: AppDatabaseState;
  onDataUpdated: (next: AppDatabaseState) => void;
  onRefresh: () => Promise<void>;
  onLogout: () => void;
  onOpenSetup: () => void;
  onNotify: (msg: string, tone?: 'success' | 'error' | 'info') => void;
}

export function AdminPanel({
  mode,
  admin,
  db,
  onDataUpdated,
  onRefresh,
  onLogout,
  onOpenSetup,
  onNotify,
}: AdminPanelProps) {
  const [tab, setTab] = useState<AdminTab>('dashboard');
  const [refreshing, setRefreshing] = useState(false);

  // College Filters
  const [partFilter, setPartFilter] = useState<string>('ALL');
  const [programFilter, setProgramFilter] = useState<string>('ALL');
  const [sectionFilter, setSectionFilter] = useState<string>('ALL');
  const [subjectFilter, setSubjectFilter] = useState<string>('ALL');
  const [termFilter, setTermFilter] = useState<string>('ALL');
  const [dateFilter, setDateFilter] = useState<string>('ALL');
  const [masterSearch, setMasterSearch] = useState('');
  const [studentSearch, setStudentSearch] = useState('');

  // Individual Student Report Card Modal
  const [reportStudent, setReportStudent] = useState<Student | null>(null);

  // Modals
  const [unlockTarget, setUnlockTarget] = useState<Submission | null>(null);
  const [unlockNote, setUnlockNote] = useState('');
  const [lockBusy, setLockBusy] = useState(false);
  const [editingSub, setEditingSub] = useState<Submission | null>(null);
  const [editSavingId, setEditSavingId] = useState<string | null>(null);

  const [addTeacherOpen, setAddTeacherOpen] = useState(false);
  const [newTeacher, setNewTeacher] = useState({
    teacher_code: '',
    full_name: '',
    password: '',
    part: 'Part 1',
    program: COLLEGE_PROGRAMS[0] as string,
    section: 'Boys',
    assigned_subject: '',
    max_marks: '50',
    passing_marks: '17',
  });
  const [creatingTeacher, setCreatingTeacher] = useState(false);

  const [addStudentOpen, setAddStudentOpen] = useState(false);
  const [newStudent, setNewStudent] = useState({
    roll_number: '',
    full_name: '',
    father_name: '',
    part: 'Part 1',
    program: COLLEGE_PROGRAMS[0] as string,
    section: 'Boys',
  });
  const [creatingStudent, setCreatingStudent] = useState(false);

  // CSV/Excel upload state
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [uploadPreview, setUploadPreview] = useState<ParsedStudentRow[] | null>(
    null
  );
  const [uploadFileName, setUploadFileName] = useState('');
  const [importing, setImporting] = useState(false);

  // Settings form
  const [settingsForm, setSettingsForm] = useState({
    institution_name: db.settings.institution_name,
    exam_title: db.settings.exam_title,
    academic_year: db.settings.academic_year,
    default_max_marks: String(db.settings.default_max_marks),
    default_passing_marks: String(db.settings.default_passing_marks),
  });
  const [savingSettings, setSavingSettings] = useState(false);

  const filterOptions: MasterFilterOptions = useMemo(
    () => ({
      partFilter,
      programFilter,
      sectionFilter,
      subjectFilter,
      termFilter,
      dateFilter,
    }),
    [partFilter, programFilter, sectionFilter, subjectFilter, termFilter, dateFilter]
  );

  const availableSubjects = useMemo(() => {
    const base = getSubjectsForProgram(
      programFilter === 'ALL' ? undefined : programFilter
    );
    const set = new Set<string>(base);
    db.submissions.forEach((s) => {
      if (programFilter === 'ALL' || parseClassName(s.class_name).program === programFilter) {
        if (s.subject_name) set.add(s.subject_name);
      }
    });
    return Array.from(set);
  }, [programFilter, db.submissions]);

  const availableDates = useMemo(() => {
    const s = new Set<string>();
    db.submissions.forEach((sub) => {
      if (sub.test_date) s.add(sub.test_date);
    });
    return Array.from(s).sort((a, b) => b.localeCompare(a));
  }, [db.submissions]);

  // Enriched & filtered submissions list
  const submissionCards = useMemo(() => {
    return db.submissions
      .map((sub) => {
        const teacher = db.teachers.find((t) => t.id === sub.teacher_id);
        const info = parseClassName(sub.class_name);
        const tDate = sub.test_date || getTodayISO();
        const tTerm = sub.term_name || DEFAULT_EXAM_TERM;
        const totalStudents = db.students.filter(
          (s) => s.class_name === sub.class_name
        ).length;
        const enteredCount = db.marks.filter(
          (m) =>
            m.class_name === sub.class_name &&
            m.subject_name === sub.subject_name &&
            (m.term_name || DEFAULT_EXAM_TERM) === tTerm &&
            (m.test_date || getTodayISO()) === tDate &&
            (m.is_absent || m.obtained_marks !== null)
        ).length;
        return {
          sub,
          teacher,
          info,
          tDate,
          tTerm,
          totalStudents,
          enteredCount,
          pct:
            totalStudents > 0
              ? Math.round((enteredCount / totalStudents) * 100)
              : 0,
        };
      })
      .filter((item) => {
        if (partFilter !== 'ALL' && item.info.part !== partFilter) return false;
        if (programFilter !== 'ALL' && item.info.program !== programFilter)
          return false;
        if (sectionFilter !== 'ALL' && item.info.section !== sectionFilter)
          return false;
        if (subjectFilter !== 'ALL' && item.sub.subject_name !== subjectFilter)
          return false;
        if (termFilter !== 'ALL' && item.tTerm !== termFilter) return false;
        if (dateFilter !== 'ALL' && item.tDate !== dateFilter) return false;
        return true;
      })
      .sort((a, b) => b.tDate.localeCompare(a.tDate));
  }, [db, partFilter, programFilter, sectionFilter, subjectFilter, termFilter, dateFilter]);

  const kpis = useMemo(() => {
    const totalSheets = submissionCards.length;
    const submitted = submissionCards.filter(
      (r) => r.sub.status === 'submitted'
    ).length;
    const drafts = submissionCards.filter(
      (r) => r.sub.status === 'draft' || r.sub.status === 'unlocked'
    ).length;
    const pct =
      totalSheets > 0 ? Math.round((submitted / totalSheets) * 100) : 0;
    return { totalSheets, submitted, drafts, pct };
  }, [submissionCards]);

  const masterData = useMemo(
    () => buildMasterResults(db, filterOptions),
    [db, filterOptions]
  );

  const filteredMasterRows = useMemo(() => {
    const q = masterSearch.trim().toLowerCase();
    if (!q) return masterData.rows;
    return masterData.rows.filter(
      (r) =>
        r.roll_number.toLowerCase().includes(q) ||
        r.full_name.toLowerCase().includes(q) ||
        r.class_name.toLowerCase().includes(q)
    );
  }, [masterData.rows, masterSearch]);

  const filteredStudents = useMemo(() => {
    const q = studentSearch.trim().toLowerCase();
    return db.students.filter((s) => {
      const info = parseClassName(s.class_name);
      const part = s.part || info.part;
      const program = s.program || info.program;
      const section = s.section || info.section;
      if (partFilter !== 'ALL' && part !== partFilter) return false;
      if (programFilter !== 'ALL' && program !== programFilter) return false;
      if (sectionFilter !== 'ALL' && section !== sectionFilter) return false;
      if (!q) return true;
      return (
        s.roll_number.toLowerCase().includes(q) ||
        s.full_name.toLowerCase().includes(q) ||
        (s.father_name || '').toLowerCase().includes(q)
      );
    });
  }, [db.students, partFilter, programFilter, sectionFilter, studentSearch]);

  async function handleRefresh() {
    setRefreshing(true);
    try {
      await onRefresh();
      onNotify('Live data refreshed.', 'info');
    } finally {
      setRefreshing(false);
    }
  }

  async function confirmUnlock(unlock: boolean, sub: Submission, note = '') {
    setLockBusy(true);
    try {
      const updated = await toggleSubmissionLock(
        mode,
        {
          teacher_id: sub.teacher_id,
          class_name: sub.class_name,
          subject_name: sub.subject_name,
          test_date: sub.test_date || getTodayISO(),
          max_marks: sub.max_marks,
          passing_marks: sub.passing_marks,
        },
        unlock,
        admin.full_name,
        note
      );
      onDataUpdated(updated);
      setUnlockTarget(null);
      setUnlockNote('');
      onNotify(
        unlock
          ? `Unlocked ${sub.class_name} — ${sub.subject_name}`
          : `Locked ${sub.class_name} — ${sub.subject_name}`,
        'success'
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Action failed.', 'error');
    } finally {
      setLockBusy(false);
    }
  }

  async function handleFileSelected(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const parsed = await parseStudentSpreadsheet(file);
      setUploadPreview(parsed);
      setUploadFileName(file.name);
      onNotify(`Parsed ${parsed.length} students from ${file.name}. Review & confirm.`, 'info');
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : 'Could not parse file.',
        'error'
      );
    } finally {
      e.target.value = '';
    }
  }

  async function confirmStudentImport() {
    if (!uploadPreview) return;
    setImporting(true);
    try {
      const res = await importStudentsBulk(mode, uploadPreview);
      onDataUpdated(res.state);
      setUploadPreview(null);
      setUploadFileName('');
      onNotify(`Imported/updated ${res.insertedOrUpdated} students!`, 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Import failed.', 'error');
    } finally {
      setImporting(false);
    }
  }

  async function handleCreateStudent(e: React.FormEvent) {
    e.preventDefault();
    setCreatingStudent(true);
    try {
      const res = await importStudentsBulk(mode, [
        {
          roll_number: newStudent.roll_number,
          full_name: newStudent.full_name,
          father_name: newStudent.father_name,
          part: newStudent.part,
          program: newStudent.program,
          section: newStudent.section,
        },
      ]);
      onDataUpdated(res.state);
      setAddStudentOpen(false);
      setNewStudent((p) => ({
        ...p,
        roll_number: '',
        full_name: '',
        father_name: '',
      }));
      onNotify('Student added successfully!', 'success');
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : 'Could not add student.',
        'error'
      );
    } finally {
      setCreatingStudent(false);
    }
  }

  async function handleCreateTeacher(e: React.FormEvent) {
    e.preventDefault();
    setCreatingTeacher(true);
    try {
      const assignedClass = formatClassName(
        newTeacher.part,
        newTeacher.program,
        newTeacher.section
      );
      const next = await addTeacher(mode, {
        teacher_code: newTeacher.teacher_code,
        full_name: newTeacher.full_name,
        password: newTeacher.password,
        assigned_class: assignedClass,
        assigned_subject: newTeacher.assigned_subject,
        max_marks: Number(newTeacher.max_marks) || 50,
        passing_marks: Number(newTeacher.passing_marks) || 17,
      });
      onDataUpdated(next);
      setAddTeacherOpen(false);
      setNewTeacher({
        teacher_code: '',
        full_name: '',
        password: '',
        part: 'Part 1',
        program: COLLEGE_PROGRAMS[0],
        section: 'Boys',
        assigned_subject: '',
        max_marks: '50',
        passing_marks: '17',
      });
      onNotify('New teacher account created.', 'success');
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : 'Could not create teacher.',
        'error'
      );
    } finally {
      setCreatingTeacher(false);
    }
  }

  async function handleSaveSettings(e: React.FormEvent) {
    e.preventDefault();
    setSavingSettings(true);
    try {
      const next = await updateExamSettings(mode, {
        institution_name: settingsForm.institution_name.trim(),
        exam_title: settingsForm.exam_title.trim(),
        academic_year: settingsForm.academic_year.trim(),
        default_max_marks: Number(settingsForm.default_max_marks) || 50,
        default_passing_marks: Number(settingsForm.default_passing_marks) || 17,
      });
      onDataUpdated(next);
      onNotify('Settings saved.', 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Save failed.', 'error');
    } finally {
      setSavingSettings(false);
    }
  }

  async function handleDeleteStudent(id: string, name: string) {
    if (!window.confirm(`Remove student "${name}" and all their marks?`)) return;
    try {
      const next = await deleteStudent(mode, id);
      onDataUpdated(next);
      onNotify(`Removed ${name}.`, 'info');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Delete failed.', 'error');
    }
  }

  const tabs: Array<{ id: AdminTab; label: string; icon: React.ReactNode }> = [
    { id: 'dashboard', label: 'Submissions', icon: <LayoutDashboard className="h-4 w-4" /> },
    { id: 'master', label: 'Master Marks', icon: <Table2 className="h-4 w-4" /> },
    { id: 'bulk-marks', label: 'Marks Excel', icon: <FileSpreadsheet className="h-4 w-4" /> },
    { id: 'sms', label: 'SMS / Contacts', icon: <MessageSquare className="h-4 w-4" /> },
    { id: 'students', label: 'Students & CSV', icon: <Users className="h-4 w-4" /> },
    { id: 'teachers', label: 'Teachers & Excel', icon: <GraduationCap className="h-4 w-4" /> },
    { id: 'settings', label: 'Settings', icon: <Settings className="h-4 w-4" /> },
  ];

  function renderCollegeFilterBar(showTestFilters = true) {
    return (
      <div className="grid grid-cols-2 lg:grid-cols-3 gap-2.5">
        <select
          value={partFilter}
          onChange={(e) => setPartFilter(e.target.value)}
          className="min-h-[46px] rounded-xl border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-800"
        >
          <option value="ALL">All Parts &amp; Semesters</option>
          <optgroup label="Inter">
            {COLLEGE_PARTS.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </optgroup>
          <optgroup label="BS Semesters">
            {BS_SEMESTERS.map((sem) => (
              <option key={sem} value={sem}>
                {sem}
              </option>
            ))}
          </optgroup>
        </select>

        <select
          value={programFilter}
          onChange={(e) => {
            setProgramFilter(e.target.value);
            setSubjectFilter('ALL');
          }}
          className="min-h-[46px] rounded-xl border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-800"
        >
          <option value="ALL">All Programmes / Classes</option>
          <optgroup label="Inter">
            {COLLEGE_PROGRAMS.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </optgroup>
          <optgroup label="BS">
            {BS_PROGRAMS.map((p) => (
              <option key={p} value={p}>
                BS {p}
              </option>
            ))}
          </optgroup>
        </select>

        <select
          value={sectionFilter}
          onChange={(e) => setSectionFilter(e.target.value)}
          className="min-h-[46px] rounded-xl border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-800"
        >
          <option value="ALL">Boys &amp; Girls (All)</option>
          {COLLEGE_SECTIONS.map((s) => (
            <option key={s} value={s}>
              {s} Section
            </option>
          ))}
        </select>

        {showTestFilters && (
          <>
            <select
              value={subjectFilter}
              onChange={(e) => setSubjectFilter(e.target.value)}
              className="min-h-[46px] rounded-xl border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-800"
            >
              <option value="ALL">All Subjects</option>
              {availableSubjects.map((sub) => (
                <option key={sub} value={sub}>
                  {sub}
                </option>
              ))}
            </select>

            <select
              value={termFilter}
              onChange={(e) => setTermFilter(e.target.value)}
              className="min-h-[46px] rounded-xl border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-800"
            >
              <option value="ALL">All Exams / Terms</option>
              {EXAM_TERM_GROUPS.map((g) => (
                <optgroup key={g.label} label={g.label}>
                  {g.options.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>

            <select
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value)}
              className="min-h-[46px] rounded-xl border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-800"
            >
              <option value="ALL">All Test Dates</option>
              {availableDates.map((d) => (
                <option key={d} value={d}>
                  {formatDisplayDate(d)}
                </option>
              ))}
            </select>
          </>
        )}
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50">
      <PrintableReport db={db} filters={filterOptions} active={!reportStudent} />

      <div className="no-print flex flex-col min-h-screen">
        <header className="sticky top-0 z-30 bg-slate-900 text-white border-b border-slate-800 shadow-xs">
          <div className="mx-auto max-w-7xl px-4 py-3 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white p-1 shadow-xs">
                <img src="/logo.png" alt="College Logo" className="h-full w-full object-contain" />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-medium text-emerald-300 truncate">
                  Admin Control Panel · {admin.full_name}
                </p>
                <h1 className="text-base sm:text-lg font-bold truncate leading-tight">
                  {db.settings.institution_name}
                </h1>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                onClick={handleRefresh}
                disabled={refreshing}
                className="min-h-[42px] min-w-[42px] inline-flex items-center justify-center rounded-xl bg-white/10 px-3 text-xs font-semibold text-white hover:bg-white/20 transition cursor-pointer"
                aria-label="Refresh live data"
              >
                <RefreshCw className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`} />
                <span className="hidden md:inline ml-1.5">Sync</span>
              </button>

              <button
                onClick={onOpenSetup}
                className={`min-h-[42px] inline-flex items-center gap-1.5 rounded-xl px-3 text-xs font-semibold cursor-pointer ${
                  mode === 'supabase'
                    ? 'bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-400/30'
                    : 'bg-amber-500/15 text-amber-200 ring-1 ring-amber-400/30'
                }`}
              >
                <Database className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">
                  {mode === 'supabase' ? 'Supabase Live' : 'Demo · SQL'}
                </span>
              </button>

              <button
                onClick={onLogout}
                id="btn-admin-logout"
                className="min-h-[42px] inline-flex items-center gap-1.5 rounded-xl bg-white/10 px-3.5 text-sm font-semibold text-white hover:bg-white/20 transition cursor-pointer"
              >
                <LogOut className="h-4 w-4" />
                <span className="hidden sm:inline">Exit</span>
              </button>
            </div>
          </div>

          <div className="mx-auto max-w-7xl px-4 pb-2.5 overflow-x-auto clean-scroll">
            <nav className="flex gap-1.5 min-w-max" aria-label="Admin sections">
              {tabs.map((t) => (
                <button
                  key={t.id}
                  id={`admin-tab-${t.id}`}
                  onClick={() => setTab(t.id)}
                  className={`min-h-[44px] inline-flex items-center gap-2 rounded-xl px-4 text-sm font-semibold whitespace-nowrap transition cursor-pointer ${
                    tab === t.id
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-300 hover:bg-white/10 hover:text-white'
                  }`}
                >
                  {t.icon}
                  {t.label}
                </button>
              ))}
            </nav>
          </div>
        </header>

        <main className="mx-auto w-full max-w-7xl px-4 py-5 space-y-5 flex-1">
          {mode === 'supabase' && db.supportsCollegeFields === false && (
            <div className="rounded-2xl border border-amber-300 bg-amber-50 p-4 flex items-start gap-3 text-sm text-amber-950">
              <AlertTriangle className="h-5 w-5 text-amber-600 shrink-0 mt-0.5" />
              <div>
                <p className="font-bold">Database Migration Required for Part 1/2 &amp; Test Date</p>
                <p className="text-xs text-amber-900 mt-0.5">
                  Run <code className="font-mono bg-white px-1.5 py-0.5 rounded border border-amber-200">supabase/migration_college.sql</code> once in your Supabase SQL Editor so Part, Class, Boys/Girls Section, and Test Date save properly.
                </p>
              </div>
            </div>
          )}

          {(tab === 'dashboard' || tab === 'master') && (
            <section className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="rounded-2xl bg-white border border-slate-200 p-4 shadow-xs">
                <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
                  <span>Submitted &amp; Locked</span>
                  <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                </div>
                <p className="mt-2 text-2xl sm:text-3xl font-extrabold text-emerald-700 tabular-nums">
                  {kpis.submitted}
                  <span className="text-base font-semibold text-slate-400">
                    {' '}
                    / {kpis.totalSheets}
                  </span>
                </p>
              </div>

              <div className="rounded-2xl bg-white border border-slate-200 p-4 shadow-xs">
                <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
                  <span>Draft / Unlocked</span>
                  <Clock className="h-4 w-4 text-amber-600" />
                </div>
                <p className="mt-2 text-2xl sm:text-3xl font-extrabold text-amber-700 tabular-nums">
                  {kpis.drafts}
                </p>
              </div>

              <div className="rounded-2xl bg-white border border-slate-200 p-4 shadow-xs">
                <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
                  <span>Students Listed</span>
                  <Users className="h-4 w-4 text-blue-600" />
                </div>
                <p className="mt-2 text-2xl sm:text-3xl font-extrabold text-slate-900 tabular-nums">
                  {filteredStudents.length}
                </p>
                <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                  Total DB: {db.students.length}
                </p>
              </div>

              <div className="rounded-2xl bg-white border border-slate-200 p-4 shadow-xs">
                <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
                  <span>Active Teachers</span>
                  <LayoutDashboard className="h-4 w-4 text-slate-500" />
                </div>
                <p className="mt-2 text-2xl sm:text-3xl font-extrabold text-slate-900 tabular-nums">
                  {db.teachers.length}
                </p>
                <p className="text-xs text-slate-500 mt-0.5">
                  Completion: {kpis.pct}%
                </p>
              </div>
            </section>
          )}

          {/* ================= TAB 1: SUBMISSIONS ================= */}
          {tab === 'dashboard' && (
            <section className="space-y-4 animate-fade-up">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="text-lg sm:text-xl font-bold text-slate-900">
                    Test Submissions (Part 1 &amp; Part 2)
                  </h2>
                  <p className="text-sm text-slate-500">
                    Filter by Part, Class, Boys/Girls Section, or Test Date. Unlock or edit any sheet directly.
                  </p>
                </div>
                <button
                  onClick={() => setAddTeacherOpen(true)}
                  className="min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl bg-blue-700 px-5 text-sm font-bold text-white hover:bg-blue-800 transition cursor-pointer shrink-0"
                >
                  <Plus className="h-4 w-4" />
                  Add Teacher
                </button>
              </div>

              <div className="rounded-2xl bg-white border border-slate-200 p-4 shadow-xs">
                {renderCollegeFilterBar(true)}
              </div>

              {submissionCards.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-slate-500 text-sm">
                  No test submissions match the selected filters yet.
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                  {submissionCards.map(
                    ({ sub, teacher, info, tDate, tTerm, totalStudents, enteredCount, pct }) => (
                      <article
                        key={sub.id}
                        className="rounded-2xl bg-white border border-slate-200 p-4 sm:p-5 shadow-xs flex flex-col gap-3.5"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0 space-y-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              {info.part && (
                                <span className="rounded-md bg-blue-100 px-2 py-0.5 text-xs font-bold text-blue-800">
                                  {info.part}
                                </span>
                              )}
                              <span className="rounded-md bg-slate-900 px-2 py-0.5 text-xs font-bold text-white">
                                {info.program}
                              </span>
                              {info.section && (
                                <span
                                  className={`rounded-md px-2 py-0.5 text-xs font-bold ${
                                    info.section === 'Girls'
                                      ? 'bg-rose-100 text-rose-800'
                                      : 'bg-sky-100 text-sky-800'
                                  }`}
                                >
                                  {info.section}
                                </span>
                              )}
                              <span className="rounded-md bg-amber-100 px-2 py-0.5 text-xs font-bold text-amber-900">
                                {tTerm}
                              </span>
                            </div>
                            <h3 className="text-base font-bold text-slate-900">
                              {sub.subject_name}
                            </h3>
                            <p className="text-xs text-slate-600 flex items-center gap-1.5 flex-wrap">
                              <span>
                                {teacher?.full_name || 'Teacher'} (
                                {teacher?.teacher_code || '—'})
                              </span>
                              <span>·</span>
                              <span className="inline-flex items-center gap-1 font-semibold text-slate-800">
                                <Calendar className="h-3.5 w-3.5" />
                                {formatDisplayDate(tDate)}
                              </span>
                            </p>
                          </div>
                          <SubmissionStatusBadge status={sub.status as SubmissionStatus} />
                        </div>

                        <div className="space-y-1.5">
                          <div className="flex justify-between text-xs font-semibold tabular-nums">
                            <span className="text-slate-700">
                              {enteredCount} / {totalStudents} students ({pct}%)
                            </span>
                            <span className="text-slate-500">
                              Total Marks: {sub.max_marks}
                            </span>
                          </div>
                          <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden">
                            <div
                              className={`h-full rounded-full ${
                                sub.status === 'submitted'
                                  ? 'bg-emerald-600'
                                  : sub.status === 'unlocked'
                                  ? 'bg-blue-600'
                                  : 'bg-amber-500'
                              }`}
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>

                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            onClick={() => setEditingSub(sub)}
                            className="flex-1 min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 text-sm font-bold text-slate-800 hover:bg-slate-50 cursor-pointer"
                          >
                            <Edit3 className="h-4 w-4" />
                            Edit Marks
                          </button>
                          {sub.status === 'submitted' ? (
                            <button
                              type="button"
                              onClick={() => {
                                setUnlockTarget(sub);
                                setUnlockNote('');
                              }}
                              className="flex-1 min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl bg-amber-600 px-4 text-sm font-bold text-white hover:bg-amber-700 cursor-pointer"
                            >
                              <Unlock className="h-4 w-4" />
                              Unlock
                            </button>
                          ) : (
                            <button
                              type="button"
                              disabled={lockBusy}
                              onClick={() => confirmUnlock(false, sub)}
                              className="flex-1 min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 text-sm font-bold text-white hover:bg-slate-800 cursor-pointer"
                            >
                              <Lock className="h-4 w-4" />
                              Lock Now
                            </button>
                          )}
                        </div>
                      </article>
                    )
                  )}
                </div>
              )}

              {/* Registered Teachers Directory */}
              <div className="pt-2 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                    Registered Teacher Accounts ({db.teachers.length})
                  </h3>
                  <button
                    type="button"
                    onClick={() => setTab('teachers')}
                    className="text-xs font-bold text-blue-700 hover:underline cursor-pointer"
                  >
                    Manage / Remove / Excel Upload →
                  </button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                  {db.teachers.map((t: Teacher) => (
                    <div
                      key={t.id}
                      className="rounded-xl bg-white border border-slate-200 p-3.5 text-sm"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-xs font-bold text-blue-700">
                          {t.teacher_code}
                        </span>
                        <span className="text-xs font-semibold text-slate-500 truncate">
                          {t.assigned_subject}
                        </span>
                      </div>
                      <p className="font-bold text-slate-900 mt-1 truncate">
                        {t.full_name}
                      </p>
                      <p className="text-xs text-slate-500 truncate mt-0.5">
                        Default: {t.assigned_class}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            </section>
          )}

          {/* ================= TAB 2: MASTER MARKS LIST ================= */}
          {tab === 'master' && (
            <section className="space-y-4 animate-fade-up">
              <div className="rounded-2xl bg-white border border-slate-200 p-4 shadow-xs space-y-3">
                {renderCollegeFilterBar(true)}

                <div className="flex flex-col lg:flex-row gap-2.5">
                  <div className="relative flex-1">
                    <Search className="h-5 w-5 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={masterSearch}
                      onChange={(e) => setMasterSearch(e.target.value)}
                      placeholder="Search Roll Number or Student Name…"
                      className="w-full min-h-[48px] rounded-xl border border-slate-300 bg-white pl-11 pr-4 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                    />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        exportResultsToExcel(db, filterOptions, db.settings);
                        onNotify('Excel workbook (.xlsx) exported!', 'success');
                      }}
                      className="min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-700 px-4 text-sm font-bold text-white hover:bg-emerald-800 cursor-pointer whitespace-nowrap"
                    >
                      <FileSpreadsheet className="h-4 w-4" />
                      Excel (.xlsx)
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        exportResultsToCSV(db, filterOptions, db.settings);
                        onNotify('CSV results exported!', 'success');
                      }}
                      className="min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 text-sm font-bold text-slate-800 hover:bg-slate-50 cursor-pointer whitespace-nowrap"
                    >
                      <FileText className="h-4 w-4" />
                      Export CSV
                    </button>
                    <button
                      type="button"
                      onClick={() => window.print()}
                      className="min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 text-sm font-bold text-white hover:bg-slate-800 cursor-pointer whitespace-nowrap"
                    >
                      <Printer className="h-4 w-4" />
                      Print / PDF
                    </button>
                  </div>
                </div>
              </div>

              <div className="rounded-2xl bg-white border border-slate-200 shadow-xs overflow-hidden">
                <div className="overflow-x-auto clean-scroll">
                  <table className="w-full text-sm text-left border-collapse">
                    <thead className="bg-slate-100 text-xs uppercase tracking-wider text-slate-600 border-b border-slate-200">
                      <tr>
                        <th className="py-3.5 px-4 font-bold sticky left-0 bg-slate-100 z-10">
                          Roll No
                        </th>
                        <th className="py-3.5 px-4 font-bold min-w-[170px]">
                          Student Name
                        </th>
                        <th className="py-3.5 px-3 font-bold whitespace-nowrap">
                          Part / Class / Sec
                        </th>
                        {masterData.columns.map((col) => (
                          <th
                            key={col.key}
                            className="py-3.5 px-3 font-bold text-center whitespace-nowrap"
                          >
                            {col.label}
                          </th>
                        ))}
                        <th className="py-3.5 px-3 font-bold text-center whitespace-nowrap">
                          Total
                        </th>
                        <th className="py-3.5 px-3 font-bold text-center">%</th>
                        <th className="py-3.5 px-3 font-bold text-center">
                          Grade
                        </th>
                        <th className="py-3.5 px-4 font-bold text-center">
                          Result
                        </th>
                        <th className="py-3.5 px-4 font-bold text-center">
                          Report Card
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredMasterRows.length === 0 ? (
                        <tr>
                          <td
                            colSpan={8 + masterData.columns.length}
                            className="py-12 text-center text-slate-500"
                          >
                            No students match your current filter.
                          </td>
                        </tr>
                      ) : (
                        filteredMasterRows.map((r) => {
                          const studentObj = db.students.find(
                            (s) => s.id === r.student_id
                          );
                          return (
                          <tr key={r.student_id} className="hover:bg-slate-50/80">
                            <td className="py-3 px-4 font-mono font-bold text-slate-900 sticky left-0 bg-white whitespace-nowrap border-r border-slate-100">
                              {r.roll_number}
                            </td>
                            <td className="py-3 px-4">
                              <p className="font-semibold text-slate-900">
                                {r.full_name}
                              </p>
                              {r.father_name && (
                                <p className="text-xs text-slate-500">
                                  {r.father_name}
                                </p>
                              )}
                            </td>
                            <td className="py-3 px-3 text-xs font-semibold text-slate-700 whitespace-nowrap">
                              {r.part} · {r.program}{' '}
                              <span
                                className={`ml-1 rounded px-1.5 py-0.5 text-[11px] font-bold ${
                                  r.section === 'Girls'
                                    ? 'bg-rose-100 text-rose-800'
                                    : 'bg-sky-100 text-sky-800'
                                }`}
                              >
                                {r.section}
                              </span>
                            </td>
                            {masterData.columns.map((col) => {
                              const c = r.cells[col.key];
                              if (!c) {
                                return (
                                  <td
                                    key={col.key}
                                    className="py-3 px-3 text-center text-xs text-slate-300"
                                  >
                                    —
                                  </td>
                                );
                              }
                              const matchedSub = db.submissions.find(
                                (s) =>
                                  s.class_name === r.class_name &&
                                  s.subject_name === c.subject_name &&
                                  (s.term_name || DEFAULT_EXAM_TERM) === c.term_name &&
                                  (s.test_date || getTodayISO()) === c.test_date
                              );
                              return (
                                <td
                                  key={col.key}
                                  className="py-3 px-3 text-center tabular-nums whitespace-nowrap"
                                >
                                  <button
                                    type="button"
                                    onClick={() =>
                                      matchedSub && setEditingSub(matchedSub)
                                    }
                                    className={`inline-flex items-center justify-center rounded-lg px-2.5 py-1 text-xs font-bold cursor-pointer ${
                                      c.is_absent
                                        ? 'bg-rose-50 text-rose-700'
                                        : c.obtained_marks === null
                                        ? 'bg-slate-100 text-slate-400'
                                        : c.obtained_marks < c.passing_marks
                                        ? 'bg-amber-50 text-amber-800'
                                        : 'bg-emerald-50 text-emerald-800'
                                    }`}
                                  >
                                    {c.is_absent
                                      ? 'ABS'
                                      : c.obtained_marks === null
                                      ? '—'
                                      : `${c.obtained_marks}/${c.max_marks}`}
                                  </button>
                                </td>
                              );
                            })}
                            <td className="py-3 px-3 text-center font-bold text-slate-900 tabular-nums whitespace-nowrap">
                              {r.total_obtained}/{r.total_max}
                            </td>
                            <td className="py-3 px-3 text-center font-semibold text-slate-700 tabular-nums">
                              {r.percentage.toFixed(1)}%
                            </td>
                            <td className="py-3 px-3 text-center font-extrabold text-slate-900">
                              {r.grade}
                            </td>
                            <td className="py-3 px-4 text-center">
                              <ResultStatusBadge status={r.result_status} />
                            </td>
                            <td className="py-3 px-4 text-center whitespace-nowrap">
                              <button
                                type="button"
                                onClick={() => studentObj && setReportStudent(studentObj)}
                                className="min-h-[36px] inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 text-xs font-bold text-white hover:bg-slate-800 cursor-pointer"
                              >
                                <Award className="h-3.5 w-3.5" />
                                Result Card
                              </button>
                            </td>
                          </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </section>
          )}

          {/* ================= TAB 3: STUDENTS & CSV/EXCEL ================= */}
          {tab === 'students' && (
            <section className="space-y-4 animate-fade-up">
              <div className="rounded-2xl bg-white border border-slate-200 p-5 shadow-xs space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h2 className="text-lg font-bold text-slate-900">
                      College Student List (CSV / Excel)
                    </h2>
                    <p className="text-sm text-slate-500">
                      Columns: <strong>Roll Number</strong>, <strong>Student Name</strong>, <strong>Father Name</strong>, <strong>Part</strong> (Part 1 / Part 2), <strong>Class</strong> (FSC Pre Engg, ICS Jinnah, etc.), <strong>Section</strong> (Boys / Girls).
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => setAddStudentOpen(true)}
                      className="min-h-[46px] inline-flex items-center justify-center gap-2 rounded-xl bg-blue-700 px-4 text-sm font-bold text-white hover:bg-blue-800 cursor-pointer"
                    >
                      <UserPlus className="h-4 w-4" />
                      Add Student
                    </button>
                    <button
                      type="button"
                      onClick={downloadStudentTemplate}
                      className="min-h-[46px] inline-flex items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 text-sm font-bold text-slate-800 hover:bg-slate-50 cursor-pointer"
                    >
                      <Download className="h-4 w-4" />
                      Template (.xlsx)
                    </button>
                  </div>
                </div>

                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".csv,.xlsx,.xls"
                  onChange={handleFileSelected}
                  className="hidden"
                />

                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="w-full min-h-[112px] rounded-2xl border-2 border-dashed border-slate-300 bg-slate-50 hover:bg-blue-50 hover:border-blue-400 transition flex flex-col items-center justify-center gap-2 p-5 cursor-pointer"
                >
                  <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-blue-100 text-blue-700">
                    <Upload className="h-5 w-5" />
                  </div>
                  <p className="text-base font-bold text-slate-900">
                    Tap to Upload CSV or Excel File
                  </p>
                  <p className="text-xs text-slate-500">
                    Supports .xlsx, .xls, and .csv
                  </p>
                </button>

                {uploadPreview && (
                  <div className="rounded-xl border border-blue-200 bg-blue-50/50 p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-sm font-bold text-blue-950">
                        Ready to import {uploadPreview.length} students from{' '}
                        <span className="font-mono">{uploadFileName}</span>
                      </p>
                      <button
                        type="button"
                        onClick={() => setUploadPreview(null)}
                        className="text-xs font-semibold text-slate-600 cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                    <div className="overflow-x-auto rounded-lg border border-blue-200 bg-white">
                      <table className="w-full text-xs text-left">
                        <thead className="bg-slate-50 border-b border-slate-200">
                          <tr>
                            <th className="py-2 px-3">Roll No</th>
                            <th className="py-2 px-3">Name</th>
                            <th className="py-2 px-3">Part</th>
                            <th className="py-2 px-3">Class</th>
                            <th className="py-2 px-3">Section</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {uploadPreview.slice(0, 6).map((r, i) => (
                            <tr key={`${r.roll_number}-${i}`}>
                              <td className="py-2 px-3 font-mono font-bold">
                                {r.roll_number}
                              </td>
                              <td className="py-2 px-3 font-semibold">
                                {r.full_name}
                              </td>
                              <td className="py-2 px-3">{r.part}</td>
                              <td className="py-2 px-3">{r.program}</td>
                              <td className="py-2 px-3">{r.section}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                    <button
                      type="button"
                      disabled={importing}
                      onClick={confirmStudentImport}
                      className="min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl bg-blue-700 px-6 text-sm font-bold text-white hover:bg-blue-800 disabled:opacity-60 cursor-pointer"
                    >
                      <CheckCircle2 className="h-4 w-4" />
                      {importing
                        ? 'Importing…'
                        : `Confirm Import (${uploadPreview.length})`}
                    </button>
                  </div>
                )}
              </div>

              <div className="rounded-2xl bg-white border border-slate-200 shadow-xs overflow-hidden">
                <div className="p-4 border-b border-slate-200 space-y-2.5">
                  {renderCollegeFilterBar(false)}
                  <div className="relative">
                    <Search className="h-5 w-5 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={studentSearch}
                      onChange={(e) => setStudentSearch(e.target.value)}
                      placeholder="Filter roster by Roll Number or Student Name…"
                      className="w-full min-h-[46px] rounded-xl border border-slate-300 pl-11 pr-4 text-sm focus:border-blue-600 focus:outline-none"
                    />
                  </div>
                </div>

                <div className="overflow-x-auto clean-scroll">
                  <table className="w-full text-sm text-left">
                    <thead className="bg-slate-50 text-xs uppercase text-slate-600 border-b border-slate-200">
                      <tr>
                        <th className="py-3 px-4">Roll No</th>
                        <th className="py-3 px-4">Student Name</th>
                        <th className="py-3 px-4">Part</th>
                        <th className="py-3 px-4">Class</th>
                        <th className="py-3 px-4">Section</th>
                        <th className="py-3 px-4 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredStudents.map((stu) => {
                        const info = parseClassName(stu.class_name);
                        const part = stu.part || info.part;
                        const program = stu.program || info.program;
                        const section = stu.section || info.section;
                        return (
                          <tr key={stu.id} className="hover:bg-slate-50">
                            <td className="py-3 px-4 font-mono font-bold text-slate-900">
                              {stu.roll_number}
                            </td>
                            <td className="py-3 px-4">
                              <div className="font-semibold text-slate-900">
                                {stu.full_name}
                              </div>
                              {stu.father_name && (
                                <div className="text-xs text-slate-500">
                                  {stu.father_name}
                                </div>
                              )}
                            </td>
                            <td className="py-3 px-4 text-xs font-bold text-blue-700">
                              {part}
                            </td>
                            <td className="py-3 px-4 text-xs font-semibold text-slate-800">
                              {program}
                            </td>
                            <td className="py-3 px-4">
                              <span
                                className={`inline-flex rounded-md px-2 py-0.5 text-xs font-bold ${
                                  section === 'Girls'
                                    ? 'bg-rose-100 text-rose-800'
                                    : 'bg-sky-100 text-sky-800'
                                }`}
                              >
                                {section}
                              </span>
                            </td>
                            <td className="py-3 px-4 text-right whitespace-nowrap">
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => setReportStudent(stu)}
                                  className="min-h-[36px] inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-bold text-slate-800 hover:bg-slate-100 cursor-pointer"
                                >
                                  <Award className="h-3.5 w-3.5 text-blue-700" />
                                  Report
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleDeleteStudent(stu.id, stu.full_name)
                                  }
                                  className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                                  aria-label={`Remove ${stu.full_name}`}
                                >
                                  <Trash2 className="h-4 w-4" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </section>
          )}

          {/* ================= TAB: BULK MARKS EXCEL ================= */}
          {tab === 'bulk-marks' && (
            <BulkMarksImportTab
              mode={mode}
              db={db}
              onDataUpdated={onDataUpdated}
              onNotify={onNotify}
            />
          )}

          {/* ================= TAB: SMS & CONTACTS ================= */}
          {tab === 'sms' && (
            <SmsAlertsTab
              mode={mode}
              db={db}
              onDataUpdated={onDataUpdated}
              onNotify={onNotify}
            />
          )}

          {/* ================= TAB 4: TEACHERS & BULK EXCEL ================= */}
          {tab === 'teachers' && (
            <TeachersManagerTab
              mode={mode}
              db={db}
              onDataUpdated={onDataUpdated}
              onOpenAddTeacher={() => setAddTeacherOpen(true)}
              onNotify={onNotify}
            />
          )}

          {/* ================= TAB 5: SETTINGS ================= */}
          {tab === 'settings' && (
            <section className="max-w-2xl space-y-4 animate-fade-up">
              <form
                onSubmit={handleSaveSettings}
                className="rounded-2xl bg-white border border-slate-200 p-5 sm:p-6 shadow-xs space-y-4"
              >
                <h2 className="text-lg font-bold text-slate-900">
                  College Header &amp; Defaults
                </h2>
                <div className="space-y-1.5">
                  <label className="text-sm font-semibold text-slate-800">
                    College / Institution Name
                  </label>
                  <input
                    type="text"
                    required
                    value={settingsForm.institution_name}
                    onChange={(e) =>
                      setSettingsForm((p) => ({
                        ...p,
                        institution_name: e.target.value,
                      }))
                    }
                    className="w-full min-h-[48px] rounded-xl border border-slate-300 px-4 text-sm"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <label className="text-sm font-semibold text-slate-800">
                      Portal / Exam Title
                    </label>
                    <input
                      type="text"
                      required
                      value={settingsForm.exam_title}
                      onChange={(e) =>
                        setSettingsForm((p) => ({
                          ...p,
                          exam_title: e.target.value,
                        }))
                      }
                      className="w-full min-h-[48px] rounded-xl border border-slate-300 px-4 text-sm"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-sm font-semibold text-slate-800">
                      Academic Session
                    </label>
                    <input
                      type="text"
                      required
                      value={settingsForm.academic_year}
                      onChange={(e) =>
                        setSettingsForm((p) => ({
                          ...p,
                          academic_year: e.target.value,
                        }))
                      }
                      className="w-full min-h-[48px] rounded-xl border border-slate-300 px-4 text-sm"
                    />
                  </div>
                </div>
                <button
                  type="submit"
                  disabled={savingSettings}
                  className="min-h-[50px] inline-flex items-center justify-center gap-2 rounded-xl bg-blue-700 px-6 text-sm font-bold text-white hover:bg-blue-800 cursor-pointer"
                >
                  <Save className="h-4 w-4" />
                  {savingSettings ? 'Saving…' : 'Save Settings'}
                </button>
              </form>

              <div className="rounded-2xl bg-white border border-slate-200 p-5 shadow-xs space-y-3">
                <h3 className="text-base font-bold text-slate-900">
                  Supabase Database Connection
                </h3>
                <div className="flex flex-wrap gap-2.5">
                  <button
                    type="button"
                    onClick={onOpenSetup}
                    className="min-h-[48px] inline-flex items-center gap-2 rounded-xl bg-slate-900 px-5 text-sm font-bold text-white cursor-pointer"
                  >
                    <Database className="h-4 w-4" />
                    Setup SQL &amp; Reconnect
                  </button>
                  {mode === 'demo' && (
                    <button
                      type="button"
                      onClick={() => {
                        const fresh = resetDemoDatabase();
                        onDataUpdated(fresh);
                        onNotify('Demo data reset.', 'info');
                      }}
                      className="min-h-[48px] inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-5 text-sm font-bold text-slate-700 cursor-pointer"
                    >
                      <RotateCcw className="h-4 w-4" />
                      Reset Demo Data
                    </button>
                  )}
                </div>
              </div>
            </section>
          )}
        </main>
      </div>

      {/* Modal: Unlock Submission */}
      {unlockTarget && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/60 p-0 sm:p-4 no-print"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-t-2xl sm:rounded-2xl bg-white p-6 shadow-2xl space-y-4 animate-fade-up">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  Unlock Test Sheet?
                </h2>
                <p className="text-xs text-slate-600 mt-0.5">
                  {unlockTarget.class_name} · {unlockTarget.subject_name} ·{' '}
                  {formatDisplayDate(unlockTarget.test_date)}
                </p>
              </div>
              <button
                onClick={() => setUnlockTarget(null)}
                className="h-9 w-9 inline-flex items-center justify-center rounded-lg hover:bg-slate-100 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <textarea
              rows={3}
              value={unlockNote}
              onChange={(e) => setUnlockNote(e.target.value)}
              placeholder="Optional note to teacher…"
              className="w-full rounded-xl border border-slate-300 p-3 text-sm"
            />
            <div className="flex gap-2.5">
              <button
                onClick={() => setUnlockTarget(null)}
                className="flex-1 min-h-[48px] rounded-xl border border-slate-300 font-bold text-sm cursor-pointer"
              >
                Cancel
              </button>
              <button
                disabled={lockBusy}
                onClick={() => confirmUnlock(true, unlockTarget, unlockNote.trim())}
                className="flex-1 min-h-[48px] rounded-xl bg-amber-600 font-bold text-sm text-white hover:bg-amber-700 cursor-pointer"
              >
                {lockBusy ? 'Unlocking…' : 'Unlock Sheet'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Admin Direct Edit Marks */}
      {editingSub && (
        <AdminEditMarksModal
          mode={mode}
          submission={editingSub}
          db={db}
          savingId={editSavingId}
          setSavingId={setEditSavingId}
          onClose={() => setEditingSub(null)}
          onDataUpdated={onDataUpdated}
          onNotify={onNotify}
        />
      )}

      {/* Modal: Add Teacher */}
      {addTeacherOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/60 p-0 sm:p-4 no-print"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleCreateTeacher}
            className="w-full max-w-md rounded-t-2xl sm:rounded-2xl bg-white p-6 shadow-2xl space-y-3.5 max-h-[92vh] overflow-y-auto animate-fade-up"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-900">
                Add New Teacher
              </h2>
              <button
                type="button"
                onClick={() => setAddTeacherOpen(false)}
                className="h-9 w-9 inline-flex items-center justify-center rounded-lg hover:bg-slate-100 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <input
                required
                placeholder="Teacher ID (e.g. T-105)"
                value={newTeacher.teacher_code}
                onChange={(e) =>
                  setNewTeacher((p) => ({ ...p, teacher_code: e.target.value }))
                }
                className="min-h-[46px] rounded-xl border border-slate-300 px-3 text-sm"
              />
              <input
                required
                placeholder="Password"
                value={newTeacher.password}
                onChange={(e) =>
                  setNewTeacher((p) => ({ ...p, password: e.target.value }))
                }
                className="min-h-[46px] rounded-xl border border-slate-300 px-3 text-sm"
              />
            </div>

            <input
              required
              placeholder="Full Name"
              value={newTeacher.full_name}
              onChange={(e) =>
                setNewTeacher((p) => ({ ...p, full_name: e.target.value }))
              }
              className="w-full min-h-[46px] rounded-xl border border-slate-300 px-3 text-sm"
            />

            <input
              required
              placeholder="Subject (e.g. Physics, Math, Urdu)"
              value={newTeacher.assigned_subject}
              onChange={(e) =>
                setNewTeacher((p) => ({
                  ...p,
                  assigned_subject: e.target.value,
                }))
              }
              className="w-full min-h-[46px] rounded-xl border border-slate-300 px-3 text-sm"
            />

            <p className="text-xs font-bold uppercase text-slate-500 pt-1">
              Default Class (Teacher can pick any Part/Class/Section when entering test marks)
            </p>
            <div className="grid grid-cols-3 gap-2">
              <select
                value={newTeacher.part}
                onChange={(e) =>
                  setNewTeacher((p) => ({ ...p, part: e.target.value }))
                }
                className="min-h-[44px] rounded-xl border border-slate-300 bg-white px-2 text-xs font-semibold"
              >
                {COLLEGE_PARTS.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
              <select
                value={newTeacher.program}
                onChange={(e) =>
                  setNewTeacher((p) => ({ ...p, program: e.target.value }))
                }
                className="min-h-[44px] rounded-xl border border-slate-300 bg-white px-2 text-xs font-semibold"
              >
                {COLLEGE_PROGRAMS.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
              <select
                value={newTeacher.section}
                onChange={(e) =>
                  setNewTeacher((p) => ({ ...p, section: e.target.value }))
                }
                className="min-h-[44px] rounded-xl border border-slate-300 bg-white px-2 text-xs font-semibold"
              >
                {COLLEGE_SECTIONS.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="submit"
              disabled={creatingTeacher}
              className="w-full min-h-[52px] rounded-xl bg-blue-700 text-sm font-bold text-white hover:bg-blue-800 cursor-pointer"
            >
              {creatingTeacher ? 'Creating…' : 'Create Teacher Account'}
            </button>
          </form>
        </div>
      )}

      {/* Modal: Add Single Student */}
      {addStudentOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/60 p-0 sm:p-4 no-print"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleCreateStudent}
            className="w-full max-w-md rounded-t-2xl sm:rounded-2xl bg-white p-6 shadow-2xl space-y-3.5 animate-fade-up"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-900">Add Student</h2>
              <button
                type="button"
                onClick={() => setAddStudentOpen(false)}
                className="h-9 w-9 inline-flex items-center justify-center rounded-lg hover:bg-slate-100 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <select
                value={newStudent.part}
                onChange={(e) =>
                  setNewStudent((p) => ({ ...p, part: e.target.value }))
                }
                className="min-h-[46px] rounded-xl border border-slate-300 bg-white px-2 text-xs font-bold"
              >
                <optgroup label="Inter">
                  {COLLEGE_PARTS.map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </optgroup>
                <optgroup label="BS Semesters">
                  {BS_SEMESTERS.map((sem) => (
                    <option key={sem} value={sem}>
                      {sem}
                    </option>
                  ))}
                </optgroup>
              </select>
              <select
                value={newStudent.program}
                onChange={(e) =>
                  setNewStudent((p) => ({ ...p, program: e.target.value }))
                }
                className="min-h-[46px] rounded-xl border border-slate-300 bg-white px-2 text-xs font-bold"
              >
                <optgroup label="Inter">
                  {COLLEGE_PROGRAMS.map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </optgroup>
                <optgroup label="BS">
                  {BS_PROGRAMS.map((p) => (
                    <option key={p} value={p}>
                      BS {p}
                    </option>
                  ))}
                </optgroup>
              </select>
              <select
                value={newStudent.section}
                onChange={(e) =>
                  setNewStudent((p) => ({ ...p, section: e.target.value }))
                }
                className="min-h-[46px] rounded-xl border border-slate-300 bg-white px-2 text-xs font-bold"
              >
                <option value="">No Section (BS)</option>
                {COLLEGE_SECTIONS.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>

            <input
              required
              placeholder="Roll Number (e.g. P1-PE-B-105)"
              value={newStudent.roll_number}
              onChange={(e) =>
                setNewStudent((p) => ({ ...p, roll_number: e.target.value }))
              }
              className="w-full min-h-[48px] rounded-xl border border-slate-300 px-3.5 text-sm"
            />
            <input
              required
              placeholder="Student Name"
              value={newStudent.full_name}
              onChange={(e) =>
                setNewStudent((p) => ({ ...p, full_name: e.target.value }))
              }
              className="w-full min-h-[48px] rounded-xl border border-slate-300 px-3.5 text-sm"
            />
            <input
              placeholder="Father Name (Optional)"
              value={newStudent.father_name}
              onChange={(e) =>
                setNewStudent((p) => ({ ...p, father_name: e.target.value }))
              }
              className="w-full min-h-[48px] rounded-xl border border-slate-300 px-3.5 text-sm"
            />

            <button
              type="submit"
              disabled={creatingStudent}
              className="w-full min-h-[52px] rounded-xl bg-blue-700 text-sm font-bold text-white hover:bg-blue-800 cursor-pointer"
            >
              {creatingStudent ? 'Saving…' : 'Save Student'}
            </button>
          </form>
        </div>
      )}
      {reportStudent && (
        <IndividualStudentReportModal
          student={reportStudent}
          db={db}
          onClose={() => setReportStudent(null)}
        />
      )}
    </div>
  );
}

interface AdminEditMarksModalProps {
  mode: DataSourceMode;
  submission: Submission;
  db: AppDatabaseState;
  savingId: string | null;
  setSavingId: (id: string | null) => void;
  onClose: () => void;
  onDataUpdated: (next: AppDatabaseState) => void;
  onNotify: (msg: string, tone?: 'success' | 'error' | 'info') => void;
}

function AdminEditMarksModal({
  mode,
  submission,
  db,
  savingId,
  setSavingId,
  onClose,
  onDataUpdated,
  onNotify,
}: AdminEditMarksModalProps) {
  const tDate = submission.test_date || getTodayISO();
  const students = useMemo(
    () =>
      db.students
        .filter((s) => s.class_name === submission.class_name)
        .sort((a, b) => a.roll_number.localeCompare(b.roll_number)),
    [db.students, submission.class_name]
  );

  const [drafts, setDrafts] = useState<
    Record<string, { marks: string; is_absent: boolean; remarks: string }>
  >(() => {
    const map: Record<
      string,
      { marks: string; is_absent: boolean; remarks: string }
    > = {};
    for (const s of students) {
      const m = db.marks.find(
        (x) =>
          x.student_id === s.id &&
          x.class_name === submission.class_name &&
          x.subject_name === submission.subject_name &&
          (x.test_date || getTodayISO()) === tDate
      );
      map[s.id] = {
        marks:
          m && !m.is_absent && m.obtained_marks !== null
            ? String(m.obtained_marks)
            : '',
        is_absent: Boolean(m?.is_absent),
        remarks: m?.remarks || '',
      };
    }
    return map;
  });

  async function saveRow(studentId: string, rollNumber: string) {
    const row = drafts[studentId];
    if (!row) return;
    if (!row.is_absent && row.marks.trim() !== '') {
      const num = Number(row.marks);
      if (Number.isNaN(num) || num < 0 || num > submission.max_marks) {
        onNotify(
          `Enter valid marks (0–${submission.max_marks}) for ${rollNumber}.`,
          'error'
        );
        return;
      }
    }
    setSavingId(studentId);
    try {
      const next = await adminUpdateMark(
        mode,
        {
          teacher_id: submission.teacher_id,
          class_name: submission.class_name,
          subject_name: submission.subject_name,
          test_date: tDate,
          max_marks: submission.max_marks,
          passing_marks: submission.passing_marks,
        },
        studentId,
        row.is_absent || row.marks.trim() === '' ? null : Number(row.marks),
        row.is_absent,
        row.remarks
      );
      onDataUpdated(next);
      onNotify(`Updated marks for ${rollNumber}.`, 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Update failed.', 'error');
    } finally {
      setSavingId(null);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/60 p-0 sm:p-4 no-print"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-2xl rounded-t-2xl sm:rounded-2xl bg-white shadow-2xl max-h-[90vh] flex flex-col animate-fade-up">
        <div className="flex items-start justify-between gap-3 p-5 border-b border-slate-200">
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              Admin Override — {submission.subject_name}
            </h2>
            <p className="text-xs text-slate-500">
              {submission.class_name} · {formatDisplayDate(tDate)} · Total{' '}
              {submission.max_marks}
            </p>
          </div>
          <button
            onClick={onClose}
            className="h-10 w-10 inline-flex items-center justify-center rounded-xl hover:bg-slate-100 cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="overflow-y-auto clean-scroll p-4 space-y-2.5 flex-1">
          {students.map((s) => {
            const d = drafts[s.id] || {
              marks: '',
              is_absent: false,
              remarks: '',
            };
            return (
              <div
                key={s.id}
                className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 flex flex-col sm:flex-row sm:items-center gap-2.5"
              >
                <div className="flex-1 min-w-0">
                  <span className="font-mono text-xs font-bold text-slate-900 mr-2">
                    {s.roll_number}
                  </span>
                  <span className="text-sm font-semibold text-slate-900">
                    {s.full_name}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    inputMode="decimal"
                    min={0}
                    max={submission.max_marks}
                    disabled={d.is_absent}
                    value={d.is_absent ? '' : d.marks}
                    placeholder={
                      d.is_absent ? 'ABS' : `0–${submission.max_marks}`
                    }
                    onChange={(e) =>
                      setDrafts((prev) => ({
                        ...prev,
                        [s.id]: { ...d, marks: e.target.value },
                      }))
                    }
                    className="w-24 min-h-[44px] rounded-xl border border-slate-300 bg-white px-2 text-center font-bold tabular-nums disabled:bg-rose-50"
                  />
                  <label className="min-h-[44px] px-3 inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white text-xs font-bold cursor-pointer">
                    <input
                      type="checkbox"
                      checked={d.is_absent}
                      onChange={(e) =>
                        setDrafts((prev) => ({
                          ...prev,
                          [s.id]: {
                            ...d,
                            is_absent: e.target.checked,
                            marks: e.target.checked ? '' : d.marks,
                          },
                        }))
                      }
                    />
                    ABS
                  </label>
                  <button
                    type="button"
                    disabled={savingId === s.id}
                    onClick={() => saveRow(s.id, s.roll_number)}
                    className="min-h-[44px] px-3.5 rounded-xl bg-blue-700 text-xs font-bold text-white hover:bg-blue-800 disabled:opacity-60 cursor-pointer"
                  >
                    {savingId === s.id ? '…' : 'Save'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        <div className="p-4 border-t border-slate-200 bg-slate-50 rounded-b-2xl flex justify-end">
          <button
            onClick={onClose}
            className="min-h-[48px] px-6 rounded-xl bg-slate-900 text-sm font-bold text-white hover:bg-slate-800 cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
