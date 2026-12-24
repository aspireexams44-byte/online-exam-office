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
} from 'lucide-react';
import type {
  AppDatabaseState,
  DataSourceMode,
  SubmissionStatus,
  Teacher,
  TeacherMarkDraftRow,
} from '../types';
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
  const [search, setSearch] = useState('');
  const [saving, setSaving] = useState<'draft' | 'submitted' | null>(null);
  const [confirmLockOpen, setConfirmLockOpen] = useState(false);
  const [expandedRemarkId, setExpandedRemarkId] = useState<string | null>(null);
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);

  // Filter strictly to the teacher's assigned class
  const assignedStudents = useMemo(
    () =>
      db.students
        .filter((s) => s.class_name === teacher.assigned_class)
        .sort((a, b) => a.roll_number.localeCompare(b.roll_number)),
    [db.students, teacher.assigned_class]
  );

  const submission = useMemo(
    () =>
      db.submissions.find(
        (s) =>
          s.teacher_id === teacher.id &&
          s.class_name === teacher.assigned_class &&
          s.subject_name === teacher.assigned_subject
      ),
    [db.submissions, teacher]
  );

  const submissionStatus: SubmissionStatus = submission?.status || 'pending';
  const isLocked = submissionStatus === 'submitted';

  const [rows, setRows] = useState<TeacherMarkDraftRow[]>([]);

  // Hydrate rows from database whenever student list / marks change (unless teacher has unsaved local edits)
  useEffect(() => {
    if (hasUnsavedChanges) return;
    const nextRows: TeacherMarkDraftRow[] = assignedStudents.map((stu) => {
      const m = db.marks.find(
        (x) =>
          x.student_id === stu.id &&
          x.class_name === teacher.assigned_class &&
          x.subject_name === teacher.assigned_subject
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
  }, [assignedStudents, db.marks, teacher, hasUnsavedChanges]);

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
      return Number.isNaN(n) || n < 0 || n > teacher.max_marks;
    }).length;
    const pct = total > 0 ? Math.round((completed / total) * 100) : 0;
    return { total, absent, scored, completed, remaining, invalidCount, pct };
  }, [rows, teacher.max_marks]);

  function updateRow(
    studentId: string,
    patch: Partial<TeacherMarkDraftRow>
  ) {
    if (isLocked) return;
    setHasUnsavedChanges(true);
    setRows((prev) =>
      prev.map((r) => (r.student_id === studentId ? { ...r, ...patch } : r))
    );
  }

  function validateMarks(): string | null {
    for (const r of rows) {
      if (r.is_absent || r.obtained_marks.trim() === '') continue;
      const n = Number(r.obtained_marks);
      if (Number.isNaN(n) || n < 0 || n > teacher.max_marks) {
        return `Invalid marks for ${r.roll_number} (${r.full_name}). Enter a number between 0 and ${teacher.max_marks}.`;
      }
    }
    return null;
  }

  async function persist(targetStatus: 'draft' | 'submitted') {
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
      const updated = await saveTeacherSubmission(mode, teacher, payload, targetStatus);
      setHasUnsavedChanges(false);
      setConfirmLockOpen(false);
      onDataUpdated(updated);
      if (targetStatus === 'submitted') {
        onNotify('Marks submitted and locked successfully.', 'success');
      } else {
        onNotify('Draft saved. You can continue editing anytime.', 'success');
      }
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : 'Failed to save marks.',
        'error'
      );
    } finally {
      setSaving(null);
    }
  }

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col pb-32">
      {/* Top Sticky App Bar */}
      <header className="sticky top-0 z-30 bg-slate-900 text-white border-b border-slate-800 shadow-xs">
        <div className="mx-auto max-w-3xl px-4 py-3 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs font-medium text-blue-300 truncate">
              Teacher Portal · {teacher.teacher_code}
            </p>
            <h1 className="text-base sm:text-lg font-bold truncate leading-tight">
              {teacher.assigned_class} — {teacher.assigned_subject}
            </h1>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={onOpenSetup}
              className={`hidden sm:inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                mode === 'supabase'
                  ? 'bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-400/30'
                  : 'bg-amber-500/15 text-amber-200 ring-1 ring-amber-400/30'
              }`}
            >
              <Database className="h-3.5 w-3.5" />
              {mode === 'supabase' ? 'Live' : 'Demo'}
            </button>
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

      <main className="mx-auto w-full max-w-3xl px-4 pt-4 space-y-4">
        {/* Assignment Summary Card */}
        <section className="rounded-2xl bg-white border border-slate-200 p-4 sm:p-5 shadow-xs space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-1">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Assigned Class &amp; Subject Only
              </p>
              <div className="flex items-center gap-2 text-slate-900">
                <BookOpen className="h-4 w-4 text-blue-700 shrink-0" />
                <span className="text-base font-bold">{teacher.full_name}</span>
              </div>
              <p className="text-xs text-slate-600">
                Max Marks: <strong className="text-slate-900 tabular-nums">{teacher.max_marks}</strong>
                {' · '}
                Passing: <strong className="text-slate-900 tabular-nums">{teacher.passing_marks}</strong>
                {' · '}
                {db.settings.exam_title}
              </p>
            </div>
            <SubmissionStatusBadge status={submissionStatus} />
          </div>

          {/* Progress Bar */}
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
                  isLocked
                    ? 'bg-emerald-600'
                    : stats.pct === 100
                    ? 'bg-blue-600'
                    : 'bg-blue-500'
                }`}
                style={{ width: `${stats.pct}%` }}
              />
            </div>
          </div>

          {hasUnsavedChanges && !isLocked && (
            <div className="flex items-center gap-2 rounded-xl bg-amber-50 border border-amber-200 px-3.5 py-2 text-xs font-semibold text-amber-800">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              You have unsaved changes — tap Save Draft or Final Submit below.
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
                  . Contact the Exam Office Admin if you need it unlocked for changes.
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
                    : 'Please update the required marks and submit & lock again.'}
                </p>
              </div>
            </div>
          )}
        </section>

        {/* Search Bar */}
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

        {/* Student Marks List */}
        {assignedStudents.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center space-y-2">
            <Users className="h-8 w-8 text-slate-400 mx-auto" />
            <p className="font-semibold text-slate-800">
              No students found for {teacher.assigned_class}
            </p>
            <p className="text-sm text-slate-500">
              Ask the Exam Office Admin to upload the student list via CSV/Excel.
            </p>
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
                (Number.isNaN(numVal) || numVal < 0 || numVal > teacher.max_marks);
              const isFail =
                numVal !== null && !isInvalid && numVal < teacher.passing_marks;
              const isPass =
                numVal !== null && !isInvalid && numVal >= teacher.passing_marks;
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
                    {/* Student Info */}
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
                        title="Add/view remark"
                        aria-label={`Remark for ${row.full_name}`}
                      >
                        <MessageSquare className="h-4 w-4" />
                      </button>
                    </div>

                    {/* Controls: Marks Input + Large Absent Checkbox */}
                    <div className="flex items-stretch gap-2.5 sm:w-[270px] shrink-0">
                      <div className="flex-1 relative">
                        <input
                          type="number"
                          inputMode="decimal"
                          min={0}
                          max={teacher.max_marks}
                          step="0.5"
                          disabled={isLocked || row.is_absent}
                          value={row.is_absent ? '' : row.obtained_marks}
                          onChange={(e) =>
                            updateRow(row.student_id, {
                              obtained_marks: e.target.value,
                            })
                          }
                          placeholder={row.is_absent ? 'ABS' : `0–${teacher.max_marks}`}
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
                            Max {teacher.max_marks}
                          </p>
                        )}
                      </div>

                      <label
                        className={`min-h-[52px] min-w-[106px] px-3 inline-flex items-center justify-center gap-2 rounded-xl border text-sm font-bold select-none transition ${
                          isLocked ? 'opacity-70 cursor-not-allowed' : 'cursor-pointer active:scale-[0.98]'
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

                  {/* Optional Expandable Remark */}
                  {(remarkOpen || row.remarks) && (
                    <div className="mt-3 pt-3 border-t border-slate-100">
                      <input
                        type="text"
                        disabled={isLocked}
                        value={row.remarks}
                        onChange={(e) =>
                          updateRow(row.student_id, { remarks: e.target.value })
                        }
                        placeholder="Optional remark (e.g. Medical leave, Recheck)..."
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

      {/* Sticky Bottom Thumb-Zone Action Bar */}
      <footer className="fixed bottom-0 inset-x-0 z-30 bg-white/95 backdrop-blur-md border-t border-slate-200 shadow-[0_-4px_20px_rgba(15,23,42,0.06)]">
        <div className="mx-auto max-w-3xl px-4 py-3 flex flex-col sm:flex-row gap-2.5">
          {isLocked ? (
            <div className="w-full min-h-[52px] flex items-center justify-center gap-2 rounded-xl bg-emerald-50 border border-emerald-200 text-sm font-bold text-emerald-800">
              <CheckCircle2 className="h-5 w-5 text-emerald-600" />
              Finalized &amp; Locked — {stats.completed} / {stats.total} Students Recorded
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

      {/* Confirmation Modal Before Final Lock */}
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
                Once locked, you cannot edit marks for{' '}
                <strong>
                  {teacher.assigned_class} — {teacher.assigned_subject}
                </strong>{' '}
                unless the Exam Office Admin unlocks it.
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

            {stats.remaining > 0 && (
              <div className="flex items-start gap-2 rounded-xl bg-amber-50 border border-amber-200 p-3 text-xs font-medium text-amber-900">
                <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-amber-600" />
                <span>
                  {stats.remaining} student(s) still have blank marks. You can still submit now, or go back and enter marks / check Absent.
                </span>
              </div>
            )}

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
