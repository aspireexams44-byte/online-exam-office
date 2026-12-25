import { useMemo, useRef, useState } from 'react';
import {
  Upload,
  Download,
  Trash2,
  KeyRound,
  UserPlus,
  Search,
  Copy,
  Check,
  FileSpreadsheet,
  CheckCircle2,
  X,
  RefreshCw,
} from 'lucide-react';
import type { AppDatabaseState, DataSourceMode, Teacher } from '../types';
import {
  bulkImportTeachers,
  deleteTeacherAccount,
  resetTeacherPassword,
} from '../lib/dataService';
import {
  downloadTeacherTemplate,
  exportTeacherCredentialsExcel,
  generateReadablePassword,
  parseTeacherSpreadsheet,
  type ParsedTeacherRow,
} from '../lib/spreadsheet';

interface TeachersManagerTabProps {
  mode: DataSourceMode;
  db: AppDatabaseState;
  onDataUpdated: (next: AppDatabaseState) => void;
  onOpenAddTeacher: () => void;
  onNotify: (msg: string, tone?: 'success' | 'error' | 'info') => void;
}

export function TeachersManagerTab({
  mode,
  db,
  onDataUpdated,
  onOpenAddTeacher,
  onNotify,
}: TeachersManagerTabProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [search, setSearch] = useState('');
  const [uploadPreview, setUploadPreview] = useState<ParsedTeacherRow[] | null>(
    null
  );
  const [uploadFileName, setUploadFileName] = useState('');
  const [importing, setImporting] = useState(false);

  // Credentials modal after bulk import
  const [savedCredentials, setSavedCredentials] = useState<
    ParsedTeacherRow[] | null
  >(null);
  const [copiedAll, setCopiedAll] = useState(false);

  // Delete / Reset password states
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [resetTarget, setResetTarget] = useState<Teacher | null>(null);
  const [newPasswordInput, setNewPasswordInput] = useState('');
  const [resetting, setResetting] = useState(false);

  const filteredTeachers = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return db.teachers;
    return db.teachers.filter(
      (t) =>
        t.teacher_code.toLowerCase().includes(q) ||
        t.full_name.toLowerCase().includes(q) ||
        t.assigned_subject.toLowerCase().includes(q) ||
        t.assigned_class.toLowerCase().includes(q)
    );
  }, [db.teachers, search]);

  async function handleFileSelected(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const existingCodes = db.teachers.map((t) => t.teacher_code);
      const parsed = await parseTeacherSpreadsheet(file, existingCodes);
      setUploadPreview(parsed);
      setUploadFileName(file.name);
      onNotify(
        `Found ${parsed.length} teachers in ${file.name}. Usernames & passwords generated — review & confirm import.`,
        'info'
      );
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : 'Could not parse teacher file.',
        'error'
      );
    } finally {
      e.target.value = '';
    }
  }

  function updatePreviewRow(idx: number, patch: Partial<ParsedTeacherRow>) {
    setUploadPreview((prev) =>
      prev ? prev.map((r, i) => (i === idx ? { ...r, ...patch } : r)) : null
    );
  }

  async function handleConfirmBulkImport() {
    if (!uploadPreview || uploadPreview.length === 0) return;
    setImporting(true);
    try {
      const res = await bulkImportTeachers(
        mode,
        uploadPreview.map((r) => ({
          teacher_code: r.teacher_code,
          full_name: r.full_name,
          password: r.password,
          assigned_subject: r.assigned_subject,
          assigned_class: r.assigned_class,
          max_marks: r.max_marks,
          passing_marks: r.passing_marks,
        }))
      );
      onDataUpdated(res.state);
      setSavedCredentials(uploadPreview);
      setUploadPreview(null);
      setUploadFileName('');
      onNotify(
        `Imported ${res.inserted} new & updated ${res.updated} teachers! Download credentials below.`,
        'success'
      );
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : 'Bulk import failed.',
        'error'
      );
    } finally {
      setImporting(false);
    }
  }

  async function handleDeleteTeacher(t: Teacher) {
    const confirmed = window.confirm(
      `Remove teacher "${t.full_name}" (${t.teacher_code})?\n\nThis will also remove any test submissions and marks recorded under this teacher.`
    );
    if (!confirmed) return;
    setDeletingId(t.id);
    try {
      const next = await deleteTeacherAccount(mode, t.id);
      onDataUpdated(next);
      onNotify(`Removed ${t.full_name} (${t.teacher_code}).`, 'info');
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : 'Could not delete teacher.',
        'error'
      );
    } finally {
      setDeletingId(null);
    }
  }

  async function handleSaveResetPassword(e: React.FormEvent) {
    e.preventDefault();
    if (!resetTarget || !newPasswordInput.trim()) return;
    setResetting(true);
    try {
      await resetTeacherPassword(
        mode,
        resetTarget.id,
        resetTarget.teacher_code,
        newPasswordInput.trim()
      );
      onNotify(
        `Password updated for ${resetTarget.full_name} (${resetTarget.teacher_code}).`,
        'success'
      );
      setResetTarget(null);
      setNewPasswordInput('');
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : 'Could not reset password.',
        'error'
      );
    } finally {
      setResetting(false);
    }
  }

  async function copyCredentialsText(rows: ParsedTeacherRow[]) {
    const lines = [
      `*${db.settings.institution_name} — Teacher Login Credentials*`,
      '',
      ...rows.map(
        (r) =>
          `• ${r.full_name} (${r.assigned_subject})\n  ID: ${r.teacher_code}\n  Pass: ${r.password}`
      ),
    ];
    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      setCopiedAll(true);
      setTimeout(() => setCopiedAll(false), 2500);
      onNotify('Copied all login credentials!', 'success');
    } catch {
      onNotify('Could not copy automatically — use Excel download.', 'error');
    }
  }

  return (
    <section className="space-y-4 animate-fade-up">
      {/* Bulk Teacher Excel Upload Card */}
      <div className="rounded-2xl bg-white border border-slate-200 p-5 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              Bulk Upload Teachers (Excel / CSV)
            </h2>
            <p className="text-sm text-slate-500">
              Upload an Excel/CSV file with <strong>Teacher Name</strong> &amp; <strong>Subject</strong> (optional: Part, Class, Section, Max Marks). Blank <strong>Username</strong> &amp; <strong>Password</strong> are auto-generated for every teacher!
            </p>
          </div>
          <div className="flex flex-wrap gap-2 shrink-0">
            <button
              type="button"
              onClick={onOpenAddTeacher}
              className="min-h-[46px] inline-flex items-center justify-center gap-2 rounded-xl bg-blue-700 px-4 text-sm font-bold text-white hover:bg-blue-800 cursor-pointer"
            >
              <UserPlus className="h-4 w-4" />
              Add One
            </button>
            <button
              type="button"
              onClick={downloadTeacherTemplate}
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
            Tap to Upload Teachers Excel / CSV File
          </p>
          <p className="text-xs text-slate-500">
            Automatically assigns unique Login ID &amp; Password to every teacher
          </p>
        </button>

        {/* Editable Preview Before Import */}
        {uploadPreview && (
          <div className="rounded-xl border border-blue-200 bg-blue-50/50 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-sm font-bold text-blue-950">
                  Preview: {uploadPreview.length} Teachers from{' '}
                  <span className="font-mono">{uploadFileName}</span>
                </p>
                <p className="text-xs text-blue-800">
                  You can adjust any Username or Password below before importing.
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

            <div className="overflow-x-auto rounded-lg border border-blue-200 bg-white clean-scroll">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase">
                  <tr>
                    <th className="py-2.5 px-3">Teacher Name</th>
                    <th className="py-2.5 px-3">Subject</th>
                    <th className="py-2.5 px-3">Username (Login ID)</th>
                    <th className="py-2.5 px-3">Password</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {uploadPreview.map((r, idx) => (
                    <tr key={`${r.full_name}-${idx}`}>
                      <td className="py-2 px-3 font-semibold text-slate-900 whitespace-nowrap">
                        {r.full_name}
                      </td>
                      <td className="py-2 px-3 text-slate-600 whitespace-nowrap">
                        {r.assigned_subject}
                      </td>
                      <td className="py-2 px-3">
                        <input
                          type="text"
                          value={r.teacher_code}
                          onChange={(e) =>
                            updatePreviewRow(idx, {
                              teacher_code: e.target.value.toUpperCase(),
                              auto_generated_code: false,
                            })
                          }
                          className="w-28 rounded-lg border border-slate-300 px-2 py-1 font-mono font-bold text-blue-800 text-xs"
                        />
                      </td>
                      <td className="py-2 px-3">
                        <input
                          type="text"
                          value={r.password}
                          onChange={(e) =>
                            updatePreviewRow(idx, {
                              password: e.target.value,
                              auto_generated_password: false,
                            })
                          }
                          className="w-28 rounded-lg border border-slate-300 px-2 py-1 font-mono text-slate-900 text-xs"
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={importing}
                onClick={handleConfirmBulkImport}
                className="min-h-[50px] inline-flex items-center justify-center gap-2 rounded-xl bg-blue-700 px-6 text-sm font-bold text-white hover:bg-blue-800 disabled:opacity-60 cursor-pointer"
              >
                <CheckCircle2 className="h-4 w-4" />
                {importing
                  ? 'Adding Teachers…'
                  : `Add All ${uploadPreview.length} Teachers to Database`}
              </button>
              <button
                type="button"
                onClick={() => {
                  exportTeacherCredentialsExcel(
                    uploadPreview,
                    db.settings.institution_name
                  );
                }}
                className="min-h-[50px] inline-flex items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 text-sm font-bold text-slate-800 hover:bg-slate-50 cursor-pointer"
              >
                <FileSpreadsheet className="h-4 w-4 text-emerald-700" />
                Preview Excel
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Teachers Directory with Remove & Reset Password */}
      <div className="rounded-2xl bg-white border border-slate-200 shadow-xs overflow-hidden">
        <div className="p-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h3 className="text-base font-bold text-slate-900">
            Active Teachers ({db.teachers.length})
          </h3>
          <div className="relative sm:w-72">
            <Search className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, ID, or subject…"
              className="w-full min-h-[44px] rounded-xl border border-slate-300 pl-10 pr-3 text-sm"
            />
          </div>
        </div>

        {filteredTeachers.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500">
            {db.teachers.length === 0
              ? 'No teachers added yet. Upload an Excel file above or click "Add One".'
              : 'No teachers match your search.'}
          </div>
        ) : (
          <div className="overflow-x-auto clean-scroll">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 text-xs uppercase text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="py-3 px-4">Login ID</th>
                  <th className="py-3 px-4">Teacher Name</th>
                  <th className="py-3 px-4">Subject</th>
                  <th className="py-3 px-4">Default Class</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredTeachers.map((t) => (
                  <tr key={t.id} className="hover:bg-slate-50">
                    <td className="py-3 px-4 font-mono font-bold text-blue-700 whitespace-nowrap">
                      {t.teacher_code}
                    </td>
                    <td className="py-3 px-4 font-semibold text-slate-900 whitespace-nowrap">
                      {t.full_name}
                    </td>
                    <td className="py-3 px-4 text-slate-700 whitespace-nowrap">
                      {t.assigned_subject}
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-500 whitespace-nowrap">
                      {t.assigned_class}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setResetTarget(t);
                            setNewPasswordInput(generateReadablePassword(8));
                          }}
                          className="min-h-[38px] inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-bold text-slate-700 hover:bg-slate-100 cursor-pointer"
                        >
                          <KeyRound className="h-3.5 w-3.5" />
                          Reset Pass
                        </button>
                        <button
                          type="button"
                          disabled={deletingId === t.id}
                          onClick={() => handleDeleteTeacher(t)}
                          className="min-h-[38px] inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-3 text-xs font-bold text-rose-700 hover:bg-rose-100 disabled:opacity-50 cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          {deletingId === t.id ? '…' : 'Remove'}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Modal: Save Generated Credentials Right After Bulk Upload */}
      {savedCredentials && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/60 p-0 sm:p-4 no-print"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-2xl rounded-t-2xl sm:rounded-2xl bg-white shadow-2xl max-h-[90vh] flex flex-col animate-fade-up">
            <div className="p-5 border-b border-slate-200 flex items-start justify-between gap-2">
              <div>
                <h2 className="text-lg font-bold text-emerald-800 flex items-center gap-2">
                  <CheckCircle2 className="h-5 w-5 text-emerald-600" />
                  {savedCredentials.length} Teachers Added — Save Their Logins!
                </h2>
                <p className="text-xs text-slate-600 mt-1">
                  Passwords are encrypted in Supabase and cannot be viewed again. Download this Excel sheet or copy it now to share with teachers.
                </p>
              </div>
              <button
                onClick={() => setSavedCredentials(null)}
                className="h-9 w-9 inline-flex items-center justify-center rounded-lg hover:bg-slate-100 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="overflow-y-auto clean-scroll p-4 flex-1">
              <table className="w-full text-xs text-left border border-slate-200 rounded-lg overflow-hidden">
                <thead className="bg-slate-100 border-b border-slate-200 uppercase text-slate-600">
                  <tr>
                    <th className="py-2.5 px-3">Teacher</th>
                    <th className="py-2.5 px-3">Subject</th>
                    <th className="py-2.5 px-3">Login ID</th>
                    <th className="py-2.5 px-3">Password</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {savedCredentials.map((r) => (
                    <tr key={r.teacher_code}>
                      <td className="py-2.5 px-3 font-semibold">{r.full_name}</td>
                      <td className="py-2.5 px-3 text-slate-600">{r.assigned_subject}</td>
                      <td className="py-2.5 px-3 font-mono font-bold text-blue-700">
                        {r.teacher_code}
                      </td>
                      <td className="py-2.5 px-3 font-mono font-bold text-slate-900">
                        {r.password}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="p-4 border-t border-slate-200 bg-slate-50 rounded-b-2xl flex flex-col sm:flex-row gap-2.5">
              <button
                type="button"
                onClick={() =>
                  exportTeacherCredentialsExcel(
                    savedCredentials,
                    db.settings.institution_name
                  )
                }
                className="flex-1 min-h-[50px] inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-700 px-5 text-sm font-bold text-white hover:bg-emerald-800 cursor-pointer"
              >
                <FileSpreadsheet className="h-4 w-4" />
                Download Credentials (.xlsx)
              </button>
              <button
                type="button"
                onClick={() => copyCredentialsText(savedCredentials)}
                className="flex-1 min-h-[50px] inline-flex items-center justify-center gap-2 rounded-xl bg-slate-900 px-5 text-sm font-bold text-white hover:bg-slate-800 cursor-pointer"
              >
                {copiedAll ? (
                  <Check className="h-4 w-4 text-emerald-400" />
                ) : (
                  <Copy className="h-4 w-4" />
                )}
                {copiedAll ? 'Copied!' : 'Copy All for WhatsApp'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Reset Single Teacher Password */}
      {resetTarget && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/60 p-0 sm:p-4 no-print"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleSaveResetPassword}
            className="w-full max-w-md rounded-t-2xl sm:rounded-2xl bg-white p-6 shadow-2xl space-y-4 animate-fade-up"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  Reset Password
                </h2>
                <p className="text-xs text-slate-600">
                  {resetTarget.full_name} ({resetTarget.teacher_code})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setResetTarget(null)}
                className="h-9 w-9 inline-flex items-center justify-center rounded-lg hover:bg-slate-100 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex gap-2">
              <input
                type="text"
                required
                value={newPasswordInput}
                onChange={(e) => setNewPasswordInput(e.target.value)}
                className="flex-1 min-h-[48px] rounded-xl border border-slate-300 px-3.5 font-mono text-base font-bold"
              />
              <button
                type="button"
                onClick={() => setNewPasswordInput(generateReadablePassword(8))}
                className="min-h-[48px] px-3 rounded-xl border border-slate-300 bg-slate-50 hover:bg-slate-100 cursor-pointer"
                title="Generate new random password"
              >
                <RefreshCw className="h-4 w-4" />
              </button>
            </div>

            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setResetTarget(null)}
                className="flex-1 min-h-[48px] rounded-xl border border-slate-300 font-bold text-sm cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={resetting}
                className="flex-1 min-h-[48px] rounded-xl bg-blue-700 text-white font-bold text-sm hover:bg-blue-800 cursor-pointer"
              >
                {resetting ? 'Saving…' : 'Save New Password'}
              </button>
            </div>
          </form>
        </div>
      )}
    </section>
  );
}
