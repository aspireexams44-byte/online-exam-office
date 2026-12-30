import { useRef, useState } from 'react';
import {
  Download,
  CheckCircle2,
  AlertTriangle,
  Save,
  Lock,
  FileSpreadsheet,
} from 'lucide-react';
import type { AppDatabaseState, DataSourceMode } from '../types';
import {
  DEFAULT_EXAM_TERM,
  EXAM_TERM_GROUPS,
  formatDisplayDate,
  getTodayISO,
} from '../lib/college';
import { bulkImportMarks } from '../lib/dataService';
import {
  downloadBulkMarksTemplate,
  parseBulkMarksSpreadsheet,
  type ParsedBulkMarkRow,
} from '../lib/spreadsheet';

interface BulkMarksImportTabProps {
  mode: DataSourceMode;
  db: AppDatabaseState;
  onDataUpdated: (next: AppDatabaseState) => void;
  onNotify: (msg: string, tone?: 'success' | 'error' | 'info') => void;
}

export function BulkMarksImportTab({
  mode,
  db,
  onDataUpdated,
  onNotify,
}: BulkMarksImportTabProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [defaultTeacherId, setDefaultTeacherId] = useState<string>(
    db.teachers[0]?.id || ''
  );
  const [defaultTerm, setDefaultTerm] = useState<string>(DEFAULT_EXAM_TERM);
  const [defaultDate, setDefaultDate] = useState<string>(getTodayISO());
  const [defaultMaxMarks, setDefaultMaxMarks] = useState<string>('50');
  const [defaultSubject, setDefaultSubject] = useState<string>('');

  const [previewRows, setPreviewRows] = useState<ParsedBulkMarkRow[] | null>(
    null
  );
  const [fileName, setFileName] = useState('');
  const [savingStatus, setSavingStatus] = useState<'draft' | 'submitted' | null>(
    null
  );

  async function handleFileSelected(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const parsed = await parseBulkMarksSpreadsheet(file, db.students, {
        term_name: defaultTerm,
        test_date: defaultDate || getTodayISO(),
        max_marks: Number(defaultMaxMarks) || 50,
        subject_name: defaultSubject.trim() || undefined,
      });
      setPreviewRows(parsed);
      setFileName(file.name);
      const matched = parsed.filter((r) => r.matched).length;
      onNotify(
        `Parsed ${parsed.length} rows (${matched} matched to students). Review & import below.`,
        'info'
      );
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : 'Could not parse marks Excel.',
        'error'
      );
    } finally {
      e.target.value = '';
    }
  }

  async function handleImport(targetStatus: 'draft' | 'submitted') {
    if (!previewRows) return;
    const teacherId = defaultTeacherId || db.teachers[0]?.id;
    if (!teacherId) {
      onNotify(
        'Please add at least one Teacher in "Teachers & Excel" tab first.',
        'error'
      );
      return;
    }

    const matchedRows = previewRows.filter((r) => r.matched && r.student_id);
    if (matchedRows.length === 0) {
      onNotify(
        'No Roll Numbers matched the student roster. Upload students first.',
        'error'
      );
      return;
    }

    setSavingStatus(targetStatus);
    try {
      const res = await bulkImportMarks(
        mode,
        teacherId,
        matchedRows.map((r) => ({
          student_id: r.student_id!,
          class_name: r.class_name,
          subject_name: r.subject_name,
          term_name: r.term_name,
          test_date: r.test_date,
          max_marks: r.max_marks,
          obtained_marks: r.obtained_marks,
          is_absent: r.is_absent,
          remarks: r.remarks,
        })),
        targetStatus
      );
      onDataUpdated(res.state);
      setPreviewRows(null);
      setFileName('');
      onNotify(
        `Imported ${res.marksCount} marks across ${res.submissionsCount} subject sheet(s) as ${targetStatus.toUpperCase()}!`,
        'success'
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Import failed.', 'error');
    } finally {
      setSavingStatus(null);
    }
  }

  const matchedCount = previewRows
    ? previewRows.filter((r) => r.matched).length
    : 0;
  const unmatchedCount = previewRows ? previewRows.length - matchedCount : 0;

  return (
    <section className="space-y-4 animate-fade-up">
      <div className="rounded-2xl bg-white border border-slate-200 p-5 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              Bulk Upload Marks from Excel / CSV
            </h2>
            <p className="text-sm text-slate-500">
              Upload an Excel sheet with <strong>Roll Number</strong>, <strong>Subject</strong>, <strong>Obtained Marks</strong> (or <code>ABS</code>), and optional <strong>Exam / Term</strong>, <strong>Test Date</strong>, <strong>Total Marks</strong>. The portal automatically enters them into Master Marks &amp; Submissions!
            </p>
          </div>
          <button
            type="button"
            onClick={downloadBulkMarksTemplate}
            className="min-h-[46px] inline-flex items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 text-sm font-bold text-slate-800 hover:bg-slate-50 cursor-pointer shrink-0"
          >
            <Download className="h-4 w-4" />
            Template (.xlsx)
          </button>
        </div>

        {/* Default Values when Excel columns are omitted */}
        <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 space-y-3">
          <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
            Default Settings (used if missing in Excel rows)
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
            <select
              value={defaultTeacherId}
              onChange={(e) => setDefaultTeacherId(e.target.value)}
              className="min-h-[46px] rounded-xl border border-slate-300 bg-white px-3 text-sm font-semibold"
            >
              {db.teachers.length === 0 ? (
                <option value="">No teachers added</option>
              ) : (
                db.teachers.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.full_name} ({t.teacher_code})
                  </option>
                ))
              )}
            </select>

            <select
              value={defaultTerm}
              onChange={(e) => setDefaultTerm(e.target.value)}
              className="min-h-[46px] rounded-xl border border-slate-300 bg-white px-3 text-sm font-semibold"
            >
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

            <input
              type="date"
              value={defaultDate}
              onChange={(e) => setDefaultDate(e.target.value)}
              className="min-h-[46px] rounded-xl border border-slate-300 bg-white px-3 text-sm font-semibold"
            />

            <input
              type="number"
              min={1}
              value={defaultMaxMarks}
              onChange={(e) => setDefaultMaxMarks(e.target.value)}
              placeholder="Total Marks (e.g. 50)"
              className="min-h-[46px] rounded-xl border border-slate-300 bg-white px-3 text-sm font-semibold tabular-nums"
            />

            <input
              type="text"
              value={defaultSubject}
              onChange={(e) => setDefaultSubject(e.target.value)}
              placeholder="Default Subject (optional)"
              className="min-h-[46px] rounded-xl border border-slate-300 bg-white px-3 text-sm"
            />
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
          className="w-full min-h-[116px] rounded-2xl border-2 border-dashed border-slate-300 bg-slate-50 hover:bg-blue-50 hover:border-blue-400 transition flex flex-col items-center justify-center gap-2 p-5 cursor-pointer"
        >
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-700">
            <FileSpreadsheet className="h-5 w-5" />
          </div>
          <p className="text-base font-bold text-slate-900">
            Tap to Upload Marks Excel / CSV File
          </p>
          <p className="text-xs text-slate-500">
            Automatically groups by Class, Subject, Term &amp; Date
          </p>
        </button>

        {previewRows && (
          <div className="rounded-xl border border-blue-200 bg-blue-50/40 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="space-y-0.5">
                <p className="text-sm font-bold text-blue-950">
                  Preview: {previewRows.length} rows from{' '}
                  <span className="font-mono">{fileName}</span>
                </p>
                <p className="text-xs text-blue-800">
                  <strong className="text-emerald-700">{matchedCount} matched</strong>
                  {unmatchedCount > 0 && (
                    <span className="text-rose-700 ml-2">
                      · {unmatchedCount} Roll Number(s) not found in roster (will be skipped)
                    </span>
                  )}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewRows(null)}
                className="text-xs font-semibold text-slate-600 hover:text-slate-900 cursor-pointer"
              >
                Cancel
              </button>
            </div>

            <div className="overflow-x-auto max-h-72 rounded-lg border border-blue-200 bg-white clean-scroll">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase sticky top-0">
                  <tr>
                    <th className="py-2 px-3">Roll No</th>
                    <th className="py-2 px-3">Student</th>
                    <th className="py-2 px-3">Subject</th>
                    <th className="py-2 px-3">Term</th>
                    <th className="py-2 px-3">Date</th>
                    <th className="py-2 px-3 text-center">Marks</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {previewRows.map((r, i) => (
                    <tr
                      key={`${r.roll_number}-${r.subject_name}-${i}`}
                      className={!r.matched ? 'bg-rose-50/70' : ''}
                    >
                      <td className="py-2 px-3 font-mono font-bold whitespace-nowrap">
                        {r.roll_number}
                      </td>
                      <td className="py-2 px-3 whitespace-nowrap">
                        {r.matched ? (
                          <span className="inline-flex items-center gap-1 font-semibold text-slate-900">
                            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                            {r.student_name}
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 font-semibold text-rose-700">
                            <AlertTriangle className="h-3.5 w-3.5" />
                            Not in roster
                          </span>
                        )}
                      </td>
                      <td className="py-2 px-3 font-semibold">{r.subject_name}</td>
                      <td className="py-2 px-3 text-blue-700 font-semibold">{r.term_name}</td>
                      <td className="py-2 px-3 whitespace-nowrap">
                        {formatDisplayDate(r.test_date)}
                      </td>
                      <td className="py-2 px-3 text-center font-bold tabular-nums">
                        {r.is_absent
                          ? 'ABS'
                          : r.obtained_marks === null
                          ? '—'
                          : `${r.obtained_marks}/${r.max_marks}`}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="flex flex-col sm:flex-row gap-2.5">
              <button
                type="button"
                disabled={savingStatus !== null || matchedCount === 0}
                onClick={() => handleImport('draft')}
                className="flex-1 min-h-[50px] inline-flex items-center justify-center gap-2 rounded-xl border-2 border-slate-300 bg-white px-5 text-sm font-bold text-slate-900 hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
              >
                <Save className="h-4 w-4" />
                {savingStatus === 'draft' ? 'Importing…' : `Import as Draft (${matchedCount})`}
              </button>
              <button
                type="button"
                disabled={savingStatus !== null || matchedCount === 0}
                onClick={() => handleImport('submitted')}
                className="flex-1 min-h-[50px] inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-700 px-5 text-sm font-bold text-white hover:bg-emerald-800 disabled:opacity-50 cursor-pointer"
              >
                <Lock className="h-4 w-4" />
                {savingStatus === 'submitted'
                  ? 'Submitting…'
                  : `Import & Lock All (${matchedCount})`}
              </button>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
