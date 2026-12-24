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
} from 'lucide-react';
import type {
  AdminUser,
  AppDatabaseState,
  DataSourceMode,
  SubmissionStatus,
  Teacher,
} from '../types';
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
  type ParsedStudentRow,
} from '../lib/spreadsheet';
import { ResultStatusBadge, SubmissionStatusBadge } from './StatusBadge';
import { PrintableReport } from './PrintableReport';

type AdminTab = 'dashboard' | 'master' | 'students' | 'settings';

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

  // Filters
  const [classFilter, setClassFilter] = useState<string>('ALL');
  const [masterSearch, setMasterSearch] = useState('');
  const [studentSearch, setStudentSearch] = useState('');

  // Unlock modal state
  const [unlockTarget, setUnlockTarget] = useState<Teacher | null>(null);
  const [unlockNote, setUnlockNote] = useState('');
  const [lockBusy, setLockBusy] = useState(false);

  // Admin Edit Submission Marks modal state
  const [editingTeacher, setEditingTeacher] = useState<Teacher | null>(null);
  const [editSavingId, setEditSavingId] = useState<string | null>(null);

  // Add teacher modal state
  const [addTeacherOpen, setAddTeacherOpen] = useState(false);
  const [newTeacher, setNewTeacher] = useState({
    teacher_code: '',
    full_name: '',
    password: '',
    assigned_class: '',
    assigned_subject: '',
    max_marks: '100',
    passing_marks: '33',
  });
  const [creatingTeacher, setCreatingTeacher] = useState(false);

  // CSV/Excel upload state
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [uploadPreview, setUploadPreview] = useState<ParsedStudentRow[] | null>(null);
  const [uploadFileName, setUploadFileName] = useState('');
  const [importing, setImporting] = useState(false);

  // Settings form state
  const [settingsForm, setSettingsForm] = useState({
    institution_name: db.settings.institution_name,
    exam_title: db.settings.exam_title,
    academic_year: db.settings.academic_year,
    default_max_marks: String(db.settings.default_max_marks),
    default_passing_marks: String(db.settings.default_passing_marks),
  });
  const [savingSettings, setSavingSettings] = useState(false);

  const classes = useMemo(() => {
    const set = new Set<string>();
    db.students.forEach((s) => set.add(s.class_name));
    db.teachers.forEach((t) => set.add(t.assigned_class));
    return Array.from(set).sort();
  }, [db.students, db.teachers]);

  // Teacher dashboard status rows
  const teacherRows = useMemo(() => {
    return db.teachers.map((t) => {
      const sub = db.submissions.find(
        (s) =>
          s.teacher_id === t.id &&
          s.class_name === t.assigned_class &&
          s.subject_name === t.assigned_subject
      );
      const classStudents = db.students.filter(
        (s) => s.class_name === t.assigned_class
      );
      const enteredMarks = db.marks.filter(
        (m) =>
          m.teacher_id === t.id &&
          m.class_name === t.assigned_class &&
          m.subject_name === t.assigned_subject &&
          (m.is_absent || m.obtained_marks !== null)
      );
      const status: SubmissionStatus = sub ? sub.status : 'pending';
      return {
        teacher: t,
        submission: sub,
        status,
        totalStudents: classStudents.length,
        enteredCount: enteredMarks.length,
        pct:
          classStudents.length > 0
            ? Math.round((enteredMarks.length / classStudents.length) * 100)
            : 0,
      };
    });
  }, [db]);

  const kpis = useMemo(() => {
    const totalTeachers = teacherRows.length;
    const submitted = teacherRows.filter((r) => r.status === 'submitted').length;
    const drafts = teacherRows.filter(
      (r) => r.status === 'draft' || r.status === 'unlocked'
    ).length;
    const pending = teacherRows.filter((r) => r.status === 'pending').length;
    const pct = totalTeachers > 0 ? Math.round((submitted / totalTeachers) * 100) : 0;
    return { totalTeachers, submitted, drafts, pending, pct };
  }, [teacherRows]);

  // Master marks rows
  const masterData = useMemo(
    () => buildMasterResults(db, classFilter),
    [db, classFilter]
  );

  const visibleMasterSubjects = useMemo(() => {
    const set = new Set<string>();
    masterData.rows.forEach((r) => r.subjects.forEach((s) => set.add(s.subject_name)));
    return Array.from(set);
  }, [masterData.rows]);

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
      if (classFilter !== 'ALL' && s.class_name !== classFilter) return false;
      if (!q) return true;
      return (
        s.roll_number.toLowerCase().includes(q) ||
        s.full_name.toLowerCase().includes(q) ||
        (s.father_name || '').toLowerCase().includes(q)
      );
    });
  }, [db.students, classFilter, studentSearch]);

  async function handleRefresh() {
    setRefreshing(true);
    try {
      await onRefresh();
      onNotify('Live data refreshed.', 'info');
    } finally {
      setRefreshing(false);
    }
  }

  async function confirmUnlock(unlock: boolean, teacher: Teacher, note = '') {
    setLockBusy(true);
    try {
      const updated = await toggleSubmissionLock(
        mode,
        teacher,
        unlock,
        admin.full_name,
        note
      );
      onDataUpdated(updated);
      setUnlockTarget(null);
      setUnlockNote('');
      onNotify(
        unlock
          ? `Unlocked ${teacher.assigned_class} — ${teacher.assigned_subject} for editing.`
          : `Re-locked ${teacher.assigned_class} — ${teacher.assigned_subject}.`,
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
      onNotify(`Parsed ${parsed.length} student rows from ${file.name}. Review & confirm import.`, 'info');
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
      onNotify(
        `Successfully imported/updated ${res.insertedOrUpdated} students!`,
        'success'
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Import failed.', 'error');
    } finally {
      setImporting(false);
    }
  }

  async function handleCreateTeacher(e: React.FormEvent) {
    e.preventDefault();
    setCreatingTeacher(true);
    try {
      const next = await addTeacher(mode, {
        teacher_code: newTeacher.teacher_code,
        full_name: newTeacher.full_name,
        password: newTeacher.password,
        assigned_class: newTeacher.assigned_class,
        assigned_subject: newTeacher.assigned_subject,
        max_marks: Number(newTeacher.max_marks) || 100,
        passing_marks: Number(newTeacher.passing_marks) || 33,
      });
      onDataUpdated(next);
      setAddTeacherOpen(false);
      setNewTeacher({
        teacher_code: '',
        full_name: '',
        password: '',
        assigned_class: '',
        assigned_subject: '',
        max_marks: '100',
        passing_marks: '33',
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
        default_max_marks: Number(settingsForm.default_max_marks) || 100,
        default_passing_marks: Number(settingsForm.default_passing_marks) || 33,
      });
      onDataUpdated(next);
      onNotify('Exam office settings saved.', 'success');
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
    { id: 'students', label: 'Students & CSV', icon: <Users className="h-4 w-4" /> },
    { id: 'settings', label: 'Settings', icon: <Settings className="h-4 w-4" /> },
  ];

  return (
    <div className="min-h-screen bg-slate-50">
      {/* Hidden on screen, visible on PDF/Print */}
      <PrintableReport db={db} classFilter={classFilter} />

      {/* On-screen App Shell */}
      <div className="no-print flex flex-col min-h-screen">
        {/* Top Bar */}
        <header className="sticky top-0 z-30 bg-slate-900 text-white border-b border-slate-800 shadow-xs">
          <div className="mx-auto max-w-7xl px-4 py-3 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs font-medium text-emerald-300 truncate">
                Admin Control Panel · {admin.full_name}
              </p>
              <h1 className="text-base sm:text-lg font-bold truncate leading-tight">
                {db.settings.institution_name}
              </h1>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                onClick={handleRefresh}
                disabled={refreshing}
                className="min-h-[42px] min-w-[42px] inline-flex items-center justify-center rounded-xl bg-white/10 px-3 text-xs font-semibold text-white hover:bg-white/20 transition cursor-pointer"
                title="Refresh live data"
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

          {/* Mobile-scrollable Navigation Tabs */}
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
          {/* KPI Strip (always visible on Dashboard & Master) */}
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
                    / {kpis.totalTeachers}
                  </span>
                </p>
                <div className="mt-2 h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                  <div
                    className="h-full bg-emerald-600 rounded-full transition-all"
                    style={{ width: `${kpis.pct}%` }}
                  />
                </div>
              </div>

              <div className="rounded-2xl bg-white border border-slate-200 p-4 shadow-xs">
                <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
                  <span>Pending / Draft</span>
                  <Clock className="h-4 w-4 text-amber-600" />
                </div>
                <p className="mt-2 text-2xl sm:text-3xl font-extrabold text-amber-700 tabular-nums">
                  {kpis.pending + kpis.drafts}
                </p>
                <p className="mt-1 text-xs text-slate-500 tabular-nums">
                  {kpis.drafts} draft · {kpis.pending} not started
                </p>
              </div>

              <div className="rounded-2xl bg-white border border-slate-200 p-4 shadow-xs">
                <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
                  <span>Total Students</span>
                  <Users className="h-4 w-4 text-blue-600" />
                </div>
                <p className="mt-2 text-2xl sm:text-3xl font-extrabold text-slate-900 tabular-nums">
                  {db.students.length}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Across {classes.length} class{classes.length === 1 ? '' : 'es'}
                </p>
              </div>

              <div className="rounded-2xl bg-white border border-slate-200 p-4 shadow-xs">
                <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
                  <span>Completion Rate</span>
                  <LayoutDashboard className="h-4 w-4 text-slate-500" />
                </div>
                <p className="mt-2 text-2xl sm:text-3xl font-extrabold text-slate-900 tabular-nums">
                  {kpis.pct}%
                </p>
                <p className="mt-1 text-xs text-slate-500 truncate">
                  {db.settings.exam_title}
                </p>
              </div>
            </section>
          )}

          {/* ================= TAB 1: LIVE SUBMISSIONS DASHBOARD ================= */}
          {tab === 'dashboard' && (
            <section className="space-y-4 animate-fade-up">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="text-lg sm:text-xl font-bold text-slate-900">
                    Teacher Submissions Status
                  </h2>
                  <p className="text-sm text-slate-500">
                    Live tracker of Submitted vs Pending marks sheets. Unlock or edit any submission directly.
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

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                {teacherRows.map(({ teacher, submission, status, totalStudents, enteredCount, pct }) => (
                  <article
                    key={teacher.id}
                    className="rounded-2xl bg-white border border-slate-200 p-4 sm:p-5 shadow-xs flex flex-col gap-4"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="inline-flex rounded-md bg-slate-100 px-2 py-0.5 text-xs font-bold text-slate-700 font-mono">
                            {teacher.teacher_code}
                          </span>
                          <span className="text-xs font-semibold text-blue-700">
                            {teacher.assigned_class}
                          </span>
                        </div>
                        <h3 className="text-base font-bold text-slate-900 mt-1">
                          {teacher.assigned_subject}
                        </h3>
                        <p className="text-sm text-slate-600 truncate">
                          {teacher.full_name}
                        </p>
                      </div>
                      <SubmissionStatusBadge status={status} />
                    </div>

                    <div className="space-y-1.5">
                      <div className="flex justify-between text-xs font-semibold">
                        <span className="text-slate-700 tabular-nums">
                          {enteredCount} / {totalStudents} students entered ({pct}%)
                        </span>
                        <span className="text-slate-500 tabular-nums">
                          Max {teacher.max_marks}
                        </span>
                      </div>
                      <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all ${
                            status === 'submitted'
                              ? 'bg-emerald-600'
                              : status === 'unlocked'
                              ? 'bg-blue-600'
                              : status === 'draft'
                              ? 'bg-amber-500'
                              : 'bg-slate-300'
                          }`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                      {submission?.submitted_at && (
                        <p className="text-xs text-slate-500">
                          Locked: {new Date(submission.submitted_at).toLocaleString()}
                        </p>
                      )}
                      {status === 'unlocked' && submission?.admin_note && (
                        <p className="text-xs text-blue-700 font-medium">
                          Admin Note: {submission.admin_note}
                        </p>
                      )}
                    </div>

                    <div className="flex flex-wrap gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => setEditingTeacher(teacher)}
                        className="flex-1 min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 text-sm font-bold text-slate-800 hover:bg-slate-50 transition cursor-pointer"
                      >
                        <Edit3 className="h-4 w-4" />
                        Edit Marks
                      </button>

                      {status === 'submitted' ? (
                        <button
                          type="button"
                          onClick={() => {
                            setUnlockTarget(teacher);
                            setUnlockNote('');
                          }}
                          className="flex-1 min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl bg-amber-600 px-4 text-sm font-bold text-white hover:bg-amber-700 transition cursor-pointer"
                        >
                          <Unlock className="h-4 w-4" />
                          Unlock
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={lockBusy}
                          onClick={() => confirmUnlock(false, teacher)}
                          className="flex-1 min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 text-sm font-bold text-white hover:bg-slate-800 transition cursor-pointer"
                        >
                          <Lock className="h-4 w-4" />
                          Lock Now
                        </button>
                      )}
                    </div>
                  </article>
                ))}
              </div>
            </section>
          )}

          {/* ================= TAB 2: MASTER MARKS LIST & EXPORTS ================= */}
          {tab === 'master' && (
            <section className="space-y-4 animate-fade-up">
              <div className="rounded-2xl bg-white border border-slate-200 p-4 shadow-xs space-y-3">
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                  <div className="flex flex-col sm:flex-row gap-2.5 flex-1">
                    <div className="relative flex-1">
                      <Search className="h-5 w-5 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="text"
                        value={masterSearch}
                        onChange={(e) => setMasterSearch(e.target.value)}
                        placeholder="Search Roll Number or Student…"
                        className="w-full min-h-[48px] rounded-xl border border-slate-300 bg-white pl-11 pr-4 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                      />
                    </div>
                    <select
                      value={classFilter}
                      onChange={(e) => setClassFilter(e.target.value)}
                      className="min-h-[48px] rounded-xl border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-800 focus:border-blue-600 focus:outline-none"
                    >
                      <option value="ALL">All Classes</option>
                      {classes.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Large Export Action Buttons */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        exportResultsToExcel(db, classFilter, db.settings);
                        onNotify('Excel workbook (.xlsx) exported!', 'success');
                      }}
                      className="min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-700 px-4 text-sm font-bold text-white hover:bg-emerald-800 transition cursor-pointer whitespace-nowrap"
                    >
                      <FileSpreadsheet className="h-4 w-4" />
                      Excel (.xlsx)
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        exportResultsToCSV(db, classFilter, db.settings);
                        onNotify('CSV results exported!', 'success');
                      }}
                      className="min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 text-sm font-bold text-slate-800 hover:bg-slate-50 transition cursor-pointer whitespace-nowrap"
                    >
                      <FileText className="h-4 w-4" />
                      Export CSV
                    </button>
                    <button
                      type="button"
                      onClick={() => window.print()}
                      className="min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 text-sm font-bold text-white hover:bg-slate-800 transition cursor-pointer whitespace-nowrap"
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
                        <th className="py-3.5 px-4 font-bold min-w-[180px]">
                          Student Name
                        </th>
                        <th className="py-3.5 px-3 font-bold whitespace-nowrap">
                          Class
                        </th>
                        {visibleMasterSubjects.map((sub) => (
                          <th
                            key={sub}
                            className="py-3.5 px-3 font-bold text-center whitespace-nowrap"
                          >
                            {sub}
                          </th>
                        ))}
                        <th className="py-3.5 px-3 font-bold text-center whitespace-nowrap">
                          Total
                        </th>
                        <th className="py-3.5 px-3 font-bold text-center">
                          %
                        </th>
                        <th className="py-3.5 px-3 font-bold text-center">
                          Grade
                        </th>
                        <th className="py-3.5 px-4 font-bold text-center">
                          Result
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredMasterRows.length === 0 ? (
                        <tr>
                          <td
                            colSpan={7 + visibleMasterSubjects.length}
                            className="py-12 text-center text-slate-500"
                          >
                            No student results match your current filter.
                          </td>
                        </tr>
                      ) : (
                        filteredMasterRows.map((r) => (
                          <tr
                            key={r.student_id}
                            className="hover:bg-slate-50/80 transition"
                          >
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
                            <td className="py-3 px-3 text-xs font-semibold text-slate-600 whitespace-nowrap">
                              {r.class_name}
                            </td>
                            {visibleMasterSubjects.map((subName) => {
                              const s = r.subjects.find(
                                (x) => x.subject_name === subName
                              );
                              if (!s) {
                                return (
                                  <td
                                    key={subName}
                                    className="py-3 px-3 text-center text-xs text-slate-300"
                                  >
                                    N/A
                                  </td>
                                );
                              }
                              const teacherObj = db.teachers.find(
                                (t) => t.id === s.teacher_id
                              );
                              return (
                                <td
                                  key={subName}
                                  className="py-3 px-3 text-center tabular-nums whitespace-nowrap"
                                >
                                  <button
                                    type="button"
                                    onClick={() =>
                                      teacherObj && setEditingTeacher(teacherObj)
                                    }
                                    title="Click to edit subject marks"
                                    className={`inline-flex items-center justify-center rounded-lg px-2.5 py-1 text-xs font-bold transition cursor-pointer ${
                                      s.is_absent
                                        ? 'bg-rose-50 text-rose-700 hover:bg-rose-100'
                                        : s.obtained_marks === null
                                        ? 'bg-slate-100 text-slate-400 hover:bg-slate-200'
                                        : s.obtained_marks < s.passing_marks
                                        ? 'bg-amber-50 text-amber-800 hover:bg-amber-100'
                                        : 'bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                                    }`}
                                  >
                                    {s.is_absent
                                      ? 'ABS'
                                      : s.obtained_marks === null
                                      ? '—'
                                      : `${s.obtained_marks}/${s.max_marks}`}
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
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </section>
          )}

          {/* ================= TAB 3: STUDENTS & CSV/EXCEL IMPORT ================= */}
          {tab === 'students' && (
            <section className="space-y-4 animate-fade-up">
              {/* Upload Zone */}
              <div className="rounded-2xl bg-white border border-slate-200 p-5 shadow-xs space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h2 className="text-lg font-bold text-slate-900">
                      Upload Student List (CSV / Excel)
                    </h2>
                    <p className="text-sm text-slate-500">
                      Import `.xlsx`, `.xls`, or `.csv` files with columns: <strong>Roll Number</strong>, <strong>Student Name</strong>, <strong>Class</strong>, and optional <strong>Father Name</strong>. Existing roll numbers are updated cleanly.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={downloadStudentTemplate}
                    className="min-h-[46px] inline-flex items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 text-sm font-bold text-slate-800 hover:bg-slate-50 transition cursor-pointer shrink-0"
                  >
                    <Download className="h-4 w-4" />
                    Sample Template
                  </button>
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
                  className="w-full min-h-[120px] rounded-2xl border-2 border-dashed border-slate-300 bg-slate-50 hover:bg-blue-50 hover:border-blue-400 transition flex flex-col items-center justify-center gap-2 p-5 cursor-pointer"
                >
                  <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-blue-100 text-blue-700">
                    <Upload className="h-6 w-6" />
                  </div>
                  <p className="text-base font-bold text-slate-900">
                    Tap to Choose CSV or Excel File
                  </p>
                  <p className="text-xs text-slate-500">
                    Supports .xlsx, .xls, and .csv formats
                  </p>
                </button>

                {/* Preview before import */}
                {uploadPreview && (
                  <div className="rounded-xl border border-blue-200 bg-blue-50/50 p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="text-sm font-bold text-blue-950">
                          Ready to import {uploadPreview.length} students from{' '}
                          <span className="font-mono">{uploadFileName}</span>
                        </p>
                        <p className="text-xs text-blue-800">
                          Previewing first {Math.min(5, uploadPreview.length)} rows
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setUploadPreview(null)}
                        className="text-xs font-semibold text-slate-600 hover:text-slate-900 cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>

                    <div className="overflow-x-auto rounded-lg border border-blue-200 bg-white">
                      <table className="w-full text-xs text-left">
                        <thead className="bg-slate-50 border-b border-slate-200">
                          <tr>
                            <th className="py-2 px-3">Roll No</th>
                            <th className="py-2 px-3">Student Name</th>
                            <th className="py-2 px-3">Father Name</th>
                            <th className="py-2 px-3">Class</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {uploadPreview.slice(0, 5).map((r, i) => (
                            <tr key={`${r.roll_number}-${i}`}>
                              <td className="py-2 px-3 font-mono font-bold">{r.roll_number}</td>
                              <td className="py-2 px-3 font-semibold">{r.full_name}</td>
                              <td className="py-2 px-3 text-slate-500">{r.father_name || '—'}</td>
                              <td className="py-2 px-3">{r.class_name}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>

                    <button
                      type="button"
                      disabled={importing}
                      onClick={confirmStudentImport}
                      className="w-full sm:w-auto min-h-[50px] inline-flex items-center justify-center gap-2 rounded-xl bg-blue-700 px-6 text-sm font-bold text-white hover:bg-blue-800 disabled:opacity-60 cursor-pointer"
                    >
                      <CheckCircle2 className="h-4 w-4" />
                      {importing
                        ? 'Importing Students…'
                        : `Confirm Import (${uploadPreview.length} Students)`}
                    </button>
                  </div>
                )}
              </div>

              {/* Roster List */}
              <div className="rounded-2xl bg-white border border-slate-200 shadow-xs overflow-hidden">
                <div className="p-4 border-b border-slate-200 flex flex-col sm:flex-row gap-2.5">
                  <div className="relative flex-1">
                    <Search className="h-5 w-5 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={studentSearch}
                      onChange={(e) => setStudentSearch(e.target.value)}
                      placeholder="Filter student roster…"
                      className="w-full min-h-[46px] rounded-xl border border-slate-300 pl-11 pr-4 text-sm focus:border-blue-600 focus:outline-none"
                    />
                  </div>
                  <select
                    value={classFilter}
                    onChange={(e) => setClassFilter(e.target.value)}
                    className="min-h-[46px] rounded-xl border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-800"
                  >
                    <option value="ALL">All Classes ({db.students.length})</option>
                    {classes.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="overflow-x-auto clean-scroll">
                  <table className="w-full text-sm text-left">
                    <thead className="bg-slate-50 text-xs uppercase text-slate-600 border-b border-slate-200">
                      <tr>
                        <th className="py-3 px-4">Roll No</th>
                        <th className="py-3 px-4">Student Name</th>
                        <th className="py-3 px-4">Father Name</th>
                        <th className="py-3 px-4">Class</th>
                        <th className="py-3 px-4 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredStudents.map((stu) => (
                        <tr key={stu.id} className="hover:bg-slate-50">
                          <td className="py-3 px-4 font-mono font-bold text-slate-900">
                            {stu.roll_number}
                          </td>
                          <td className="py-3 px-4 font-semibold text-slate-900">
                            {stu.full_name}
                          </td>
                          <td className="py-3 px-4 text-slate-600">
                            {stu.father_name || '—'}
                          </td>
                          <td className="py-3 px-4">
                            <span className="inline-flex rounded-md bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700">
                              {stu.class_name}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-right">
                            <button
                              type="button"
                              onClick={() =>
                                handleDeleteStudent(stu.id, stu.full_name)
                              }
                              className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600 transition cursor-pointer"
                              aria-label={`Remove ${stu.full_name}`}
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </section>
          )}

          {/* ================= TAB 4: SETTINGS ================= */}
          {tab === 'settings' && (
            <section className="max-w-2xl space-y-4 animate-fade-up">
              <form
                onSubmit={handleSaveSettings}
                className="rounded-2xl bg-white border border-slate-200 p-5 sm:p-6 shadow-xs space-y-4"
              >
                <h2 className="text-lg font-bold text-slate-900">
                  Examination Header &amp; Defaults
                </h2>
                <p className="text-sm text-slate-500">
                  Displayed across Teacher Panel, Excel exports, and Printable PDF Gazette Reports.
                </p>

                <div className="space-y-1.5">
                  <label className="text-sm font-semibold text-slate-800">
                    Institution / School Name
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
                    className="w-full min-h-[48px] rounded-xl border border-slate-300 px-4 text-sm focus:border-blue-600 focus:outline-none"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <label className="text-sm font-semibold text-slate-800">
                      Exam Title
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
                      className="w-full min-h-[48px] rounded-xl border border-slate-300 px-4 text-sm focus:border-blue-600 focus:outline-none"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-sm font-semibold text-slate-800">
                      Academic Year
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
                      className="w-full min-h-[48px] rounded-xl border border-slate-300 px-4 text-sm focus:border-blue-600 focus:outline-none"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={savingSettings}
                  className="min-h-[50px] inline-flex items-center justify-center gap-2 rounded-xl bg-blue-700 px-6 text-sm font-bold text-white hover:bg-blue-800 disabled:opacity-60 cursor-pointer"
                >
                  <Save className="h-4 w-4" />
                  {savingSettings ? 'Saving…' : 'Save Settings'}
                </button>
              </form>

              <div className="rounded-2xl bg-white border border-slate-200 p-5 shadow-xs space-y-3">
                <h3 className="text-base font-bold text-slate-900">
                  Supabase Database Connection
                </h3>
                <p className="text-sm text-slate-600">
                  Current mode:{' '}
                  <strong className={mode === 'supabase' ? 'text-emerald-700' : 'text-amber-700'}>
                    {mode === 'supabase' ? 'Connected to Live Supabase' : 'Local Demo Mode'}
                  </strong>
                </p>
                <div className="flex flex-wrap gap-2.5">
                  <button
                    type="button"
                    onClick={onOpenSetup}
                    className="min-h-[48px] inline-flex items-center gap-2 rounded-xl bg-slate-900 px-5 text-sm font-bold text-white hover:bg-slate-800 cursor-pointer"
                  >
                    <Database className="h-4 w-4" />
                    Open Setup SQL &amp; Reconnect
                  </button>
                  {mode === 'demo' && (
                    <button
                      type="button"
                      onClick={() => {
                        const fresh = resetDemoDatabase();
                        onDataUpdated(fresh);
                        onNotify('Demo data reset to initial sample state.', 'info');
                      }}
                      className="min-h-[48px] inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-5 text-sm font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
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

      {/* ================= MODAL: Unlock Submission ================= */}
      {unlockTarget && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/60 backdrop-blur-xs p-0 sm:p-4 no-print"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-t-2xl sm:rounded-2xl bg-white p-6 shadow-2xl border border-slate-200 space-y-4 animate-fade-up">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  Unlock Submission?
                </h2>
                <p className="text-sm text-slate-600">
                  {unlockTarget.assigned_class} — {unlockTarget.assigned_subject} ({unlockTarget.full_name})
                </p>
              </div>
              <button
                onClick={() => setUnlockTarget(null)}
                className="h-9 w-9 inline-flex items-center justify-center rounded-lg hover:bg-slate-100 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-1.5">
              <label className="text-sm font-semibold text-slate-800">
                Note to Teacher (Optional)
              </label>
              <textarea
                rows={3}
                value={unlockNote}
                onChange={(e) => setUnlockNote(e.target.value)}
                placeholder="e.g. Please recheck Roll No 10A-04 marks and resubmit."
                className="w-full rounded-xl border border-slate-300 p-3 text-sm focus:border-blue-600 focus:outline-none"
              />
            </div>

            <div className="flex gap-2.5">
              <button
                type="button"
                onClick={() => setUnlockTarget(null)}
                className="flex-1 min-h-[48px] rounded-xl border border-slate-300 font-bold text-sm text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={lockBusy}
                onClick={() => confirmUnlock(true, unlockTarget, unlockNote.trim())}
                className="flex-1 min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl bg-amber-600 font-bold text-sm text-white hover:bg-amber-700 disabled:opacity-60 cursor-pointer"
              >
                <Unlock className="h-4 w-4" />
                {lockBusy ? 'Unlocking…' : 'Unlock Sheet'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================= MODAL: Admin Direct Edit Marks ================= */}
      {editingTeacher && (
        <AdminEditMarksModal
          mode={mode}
          teacher={editingTeacher}
          db={db}
          savingId={editSavingId}
          setSavingId={setEditSavingId}
          onClose={() => setEditingTeacher(null)}
          onDataUpdated={onDataUpdated}
          onNotify={onNotify}
        />
      )}

      {/* ================= MODAL: Add Teacher ================= */}
      {addTeacherOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/60 backdrop-blur-xs p-0 sm:p-4 no-print"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleCreateTeacher}
            className="w-full max-w-md rounded-t-2xl sm:rounded-2xl bg-white p-6 shadow-2xl border border-slate-200 space-y-4 max-h-[90vh] overflow-y-auto animate-fade-up"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-900">
                Add New Teacher Assignment
              </h2>
              <button
                type="button"
                onClick={() => setAddTeacherOpen(false)}
                className="h-9 w-9 inline-flex items-center justify-center rounded-lg hover:bg-slate-100 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-700">Teacher ID</label>
                <input
                  required
                  placeholder="T-105"
                  value={newTeacher.teacher_code}
                  onChange={(e) =>
                    setNewTeacher((p) => ({ ...p, teacher_code: e.target.value }))
                  }
                  className="w-full min-h-[46px] rounded-xl border border-slate-300 px-3 text-sm"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-700">Password</label>
                <input
                  required
                  type="text"
                  placeholder="pass123"
                  value={newTeacher.password}
                  onChange={(e) =>
                    setNewTeacher((p) => ({ ...p, password: e.target.value }))
                  }
                  className="w-full min-h-[46px] rounded-xl border border-slate-300 px-3 text-sm"
                />
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-700">Full Name</label>
              <input
                required
                placeholder="Mr. Salman Qureshi"
                value={newTeacher.full_name}
                onChange={(e) =>
                  setNewTeacher((p) => ({ ...p, full_name: e.target.value }))
                }
                className="w-full min-h-[46px] rounded-xl border border-slate-300 px-3 text-sm"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-700">Assigned Class</label>
                <input
                  required
                  placeholder="Grade 10-A"
                  value={newTeacher.assigned_class}
                  onChange={(e) =>
                    setNewTeacher((p) => ({ ...p, assigned_class: e.target.value }))
                  }
                  className="w-full min-h-[46px] rounded-xl border border-slate-300 px-3 text-sm"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-700">Subject</label>
                <input
                  required
                  placeholder="Computer Science"
                  value={newTeacher.assigned_subject}
                  onChange={(e) =>
                    setNewTeacher((p) => ({ ...p, assigned_subject: e.target.value }))
                  }
                  className="w-full min-h-[46px] rounded-xl border border-slate-300 px-3 text-sm"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-700">Max Marks</label>
                <input
                  required
                  type="number"
                  min={1}
                  value={newTeacher.max_marks}
                  onChange={(e) =>
                    setNewTeacher((p) => ({ ...p, max_marks: e.target.value }))
                  }
                  className="w-full min-h-[46px] rounded-xl border border-slate-300 px-3 text-sm"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-700">Passing Marks</label>
                <input
                  required
                  type="number"
                  min={0}
                  value={newTeacher.passing_marks}
                  onChange={(e) =>
                    setNewTeacher((p) => ({ ...p, passing_marks: e.target.value }))
                  }
                  className="w-full min-h-[46px] rounded-xl border border-slate-300 px-3 text-sm"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={creatingTeacher}
              className="w-full min-h-[52px] rounded-xl bg-blue-700 text-sm font-bold text-white hover:bg-blue-800 disabled:opacity-60 cursor-pointer"
            >
              {creatingTeacher ? 'Creating…' : 'Create Teacher Account'}
            </button>
          </form>
        </div>
      )}
    </div>
  );
}

interface AdminEditMarksModalProps {
  mode: DataSourceMode;
  teacher: Teacher;
  db: AppDatabaseState;
  savingId: string | null;
  setSavingId: (id: string | null) => void;
  onClose: () => void;
  onDataUpdated: (next: AppDatabaseState) => void;
  onNotify: (msg: string, tone?: 'success' | 'error' | 'info') => void;
}

function AdminEditMarksModal({
  mode,
  teacher,
  db,
  savingId,
  setSavingId,
  onClose,
  onDataUpdated,
  onNotify,
}: AdminEditMarksModalProps) {
  const students = useMemo(
    () =>
      db.students
        .filter((s) => s.class_name === teacher.assigned_class)
        .sort((a, b) => a.roll_number.localeCompare(b.roll_number)),
    [db.students, teacher.assigned_class]
  );

  const [drafts, setDrafts] = useState<
    Record<string, { marks: string; is_absent: boolean; remarks: string }>
  >(() => {
    const map: Record<string, { marks: string; is_absent: boolean; remarks: string }> = {};
    for (const s of students) {
      const m = db.marks.find(
        (x) =>
          x.student_id === s.id &&
          x.class_name === teacher.assigned_class &&
          x.subject_name === teacher.assigned_subject
      );
      map[s.id] = {
        marks: m && !m.is_absent && m.obtained_marks !== null ? String(m.obtained_marks) : '',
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
      if (Number.isNaN(num) || num < 0 || num > teacher.max_marks) {
        onNotify(`Enter valid marks between 0 and ${teacher.max_marks} for ${rollNumber}.`, 'error');
        return;
      }
    }
    setSavingId(studentId);
    try {
      const next = await adminUpdateMark(
        mode,
        teacher,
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
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/60 backdrop-blur-xs p-0 sm:p-4 no-print"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-2xl rounded-t-2xl sm:rounded-2xl bg-white shadow-2xl border border-slate-200 max-h-[90vh] flex flex-col animate-fade-up">
        <div className="flex items-start justify-between gap-3 p-5 border-b border-slate-200">
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              Admin Override — {teacher.assigned_subject}
            </h2>
            <p className="text-xs text-slate-500">
              {teacher.assigned_class} · {teacher.full_name} ({teacher.teacher_code}) · Max {teacher.max_marks}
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
            const d = drafts[s.id] || { marks: '', is_absent: false, remarks: '' };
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
                    max={teacher.max_marks}
                    disabled={d.is_absent}
                    value={d.is_absent ? '' : d.marks}
                    placeholder={d.is_absent ? 'ABS' : `0–${teacher.max_marks}`}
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
