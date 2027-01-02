import { useMemo, useState } from 'react';
import { X, Printer, FileSpreadsheet, Award } from 'lucide-react';
import * as XLSX from 'xlsx';
import type { AppDatabaseState, Student } from '../types';
import {
  DEFAULT_EXAM_TERM,
  formatDisplayDate,
  getTodayISO,
  calculatePassingMarks,
  getPassingPercentage,
  parseClassName,
} from '../lib/college';
import { calculateGrade } from '../lib/spreadsheet';
import { ResultStatusBadge } from './StatusBadge';

interface IndividualStudentReportModalProps {
  student: Student;
  db: AppDatabaseState;
  onClose: () => void;
}

interface StudentTestEntry {
  key: string;
  term_name: string;
  test_date: string;
  subject_name: string;
  obtained_marks: number | null;
  max_marks: number;
  passing_marks: number;
  is_absent: boolean;
  remarks: string;
  status: 'Pass' | 'Fail' | 'Absent' | 'Pending';
}

export function IndividualStudentReportModal({
  student,
  db,
  onClose,
}: IndividualStudentReportModalProps) {
  const info = parseClassName(student.class_name);
  const part = student.part || info.part;
  const program = student.program || info.program;
  const section = student.section || info.section;

  // Gather all test records for this student (or class submissions where student has a mark)
  const allEntries = useMemo<StudentTestEntry[]>(() => {
    const classSubs = db.submissions.filter(
      (s) => s.class_name === student.class_name
    );
    const studentMarks = db.marks.filter(
      (m) => m.student_id === student.id && m.class_name === student.class_name
    );

    const map = new Map<string, StudentTestEntry>();

    for (const sub of classSubs) {
      const term = sub.term_name || DEFAULT_EXAM_TERM;
      const tDate = sub.test_date || getTodayISO();
      const key = `${sub.subject_name}__${term}__${tDate}`;
      const m = studentMarks.find(
        (x) =>
          x.subject_name === sub.subject_name &&
          (x.term_name || DEFAULT_EXAM_TERM) === term &&
          (x.test_date || getTodayISO()) === tDate
      );
      const maxMarks = m?.max_marks || sub.max_marks || 100;
      const passingMarks = calculatePassingMarks(maxMarks, student.class_name, part);
      const isAbsent = Boolean(m?.is_absent);
      const obt = m && !m.is_absent ? m.obtained_marks : null;

      let status: StudentTestEntry['status'] = 'Pending';
      if (isAbsent) status = 'Absent';
      else if (obt !== null && obt !== undefined) {
        status = obt >= passingMarks ? 'Pass' : 'Fail';
      }

      map.set(key, {
        key,
        term_name: term,
        test_date: tDate,
        subject_name: sub.subject_name,
        obtained_marks: obt,
        max_marks: maxMarks,
        passing_marks: passingMarks,
        is_absent: isAbsent,
        remarks: m?.remarks || '',
        status,
      });
    }

    for (const m of studentMarks) {
      const term = m.term_name || DEFAULT_EXAM_TERM;
      const tDate = m.test_date || getTodayISO();
      const key = `${m.subject_name}__${term}__${tDate}`;
      if (map.has(key)) continue;
      const maxMarks = m.max_marks || 100;
      const passingMarks = calculatePassingMarks(maxMarks, student.class_name, part);
      const isAbsent = Boolean(m.is_absent);
      const obt = !isAbsent ? m.obtained_marks : null;

      let status: StudentTestEntry['status'] = 'Pending';
      if (isAbsent) status = 'Absent';
      else if (obt !== null && obt !== undefined) {
        status = obt >= passingMarks ? 'Pass' : 'Fail';
      }

      map.set(key, {
        key,
        term_name: term,
        test_date: tDate,
        subject_name: m.subject_name,
        obtained_marks: obt,
        max_marks: maxMarks,
        passing_marks: passingMarks,
        is_absent: isAbsent,
        remarks: m.remarks || '',
        status,
      });
    }

    return Array.from(map.values()).sort(
      (a, b) =>
        b.test_date.localeCompare(a.test_date) ||
        a.term_name.localeCompare(b.term_name) ||
        a.subject_name.localeCompare(b.subject_name)
    );
  }, [db.submissions, db.marks, student.id, student.class_name]);

  // Unique Term + Date combinations for specific test selection
  const specificTestOptions = useMemo(() => {
    const map = new Map<
      string,
      { key: string; term_name: string; test_date: string; label: string }
    >();
    for (const e of allEntries) {
      const key = `${e.term_name}__${e.test_date}`;
      if (!map.has(key)) {
        map.set(key, {
          key,
          term_name: e.term_name,
          test_date: e.test_date,
          label: `${e.term_name} (${formatDisplayDate(e.test_date)})`,
        });
      }
    }
    return Array.from(map.values());
  }, [allEntries]);

  const [reportScope, setReportScope] = useState<'all' | 'specific'>('all');
  const [selectedTestKey, setSelectedTestKey] = useState<string>(
    () => specificTestOptions[0]?.key || ''
  );

  const visibleEntries = useMemo(() => {
    if (reportScope === 'all') return allEntries;
    const key = selectedTestKey || specificTestOptions[0]?.key || '';
    if (!key) return [];
    return allEntries.filter((e) => `${e.term_name}__${e.test_date}` === key);
  }, [allEntries, reportScope, selectedTestKey, specificTestOptions]);

  const summary = useMemo(() => {
    let totalObt = 0;
    let totalMax = 0;
    let anyEntered = false;
    let anyMissing = false;
    let anyFailed = false;
    let absentCount = 0;

    for (const e of visibleEntries) {
      totalMax += e.max_marks;
      if (e.is_absent) {
        anyEntered = true;
        anyFailed = true;
        absentCount++;
      } else if (e.obtained_marks !== null) {
        anyEntered = true;
        totalObt += e.obtained_marks;
        if (e.obtained_marks < e.passing_marks) anyFailed = true;
      } else {
        anyMissing = true;
      }
    }

    const pct = totalMax > 0 ? Math.round((totalObt / totalMax) * 1000) / 10 : 0;
    const gradeInfo = calculateGrade(pct, getPassingPercentage(student.class_name, part));
    const allAbsent =
      visibleEntries.length > 0 && absentCount === visibleEntries.length;

    let result: 'Pass' | 'Fail' | 'Incomplete' | 'Absent' = 'Incomplete';
    if (visibleEntries.length === 0 || !anyEntered) result = 'Incomplete';
    else if (allAbsent) result = 'Absent';
    else if (anyMissing) result = 'Incomplete';
    else if (anyFailed || !gradeInfo.isPass) result = 'Fail';
    else result = 'Pass';

    return {
      totalObt: Math.round(totalObt * 100) / 100,
      totalMax,
      pct,
      grade: !anyEntered ? '—' : allAbsent ? 'AB' : gradeInfo.grade,
      result,
    };
  }, [visibleEntries]);

  const activeScopeLabel =
    reportScope === 'all'
      ? 'Complete Academic Record (All Tests)'
      : specificTestOptions.find(
          (o) => o.key === (selectedTestKey || specificTestOptions[0]?.key)
        )?.label || 'Single Test Report';

  function handleDownloadExcel() {
    const rows = visibleEntries.map((e) => ({
      'Roll Number': student.roll_number,
      'Student Name': student.full_name,
      'Father Name': student.father_name || '',
      Part: part,
      Programme: program,
      Section: section,
      'Exam / Term': e.term_name,
      'Test Date': formatDisplayDate(e.test_date),
      Subject: e.subject_name,
      'Total Marks': e.max_marks,
      'Obtained Marks': e.is_absent
        ? 'ABS'
        : e.obtained_marks === null
        ? '—'
        : e.obtained_marks,
      Status: e.status,
      Remarks: e.remarks || '',
    }));

    const summaryRows = [
      {
        Metric: 'Student Name',
        Value: `${student.full_name} (${student.roll_number})`,
      },
      { Metric: 'Class', Value: `${part} - ${program} (${section})` },
      { Metric: 'Report Scope', Value: activeScopeLabel },
      {
        Metric: 'Total Obtained / Max',
        Value: `${summary.totalObt} / ${summary.totalMax}`,
      },
      { Metric: 'Percentage', Value: `${summary.pct}%` },
      { Metric: 'Grade', Value: summary.grade },
      { Metric: 'Result Status', Value: summary.result },
    ];

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows), 'Marks');
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet(summaryRows),
      'Summary'
    );
    const cleanRoll = student.roll_number.toLowerCase().replace(/[^a-z0-9]+/g, '_');
    const scopeTag = reportScope === 'all' ? 'all_academic_record' : 'single_test';
    XLSX.writeFile(wb, `${cleanRoll}_${scopeTag}.xlsx`);
  }

  return (
    <>
      {/* Printable Individual Result Card (only visible during window.print()) */}
      <div className="print-only print-card p-6">
        <div className="border-2 border-slate-900 rounded-xl p-6 space-y-5">
          <div className="flex items-center justify-between gap-4 border-b-2 border-slate-900 pb-4">
            <div className="flex items-center gap-4">
              <img
                src="/logo.png"
                alt="College Logo"
                className="h-20 w-20 object-contain shrink-0"
              />
              <div>
                <p className="text-xs uppercase tracking-widest text-slate-600 font-bold">
                  Office of the Controller of Examinations
                </p>
                <h1 className="text-2xl font-extrabold text-slate-900">
                  {db.settings.institution_name}
                </h1>
                <p className="text-sm font-semibold text-slate-700">
                  {db.settings.exam_title} · Session {db.settings.academic_year}
                </p>
              </div>
            </div>
            <div className="text-right text-xs text-slate-700 space-y-0.5">
              <p className="font-bold text-sm text-slate-900">
                OFFICIAL RESULT CARD
              </p>
              <p>{activeScopeLabel}</p>
              <p>Issued: {new Date().toLocaleDateString()}</p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 text-xs bg-slate-50 border border-slate-300 rounded-lg p-3">
            <div>
              <strong>Roll Number:</strong> {student.roll_number}
            </div>
            <div>
              <strong>Part / Programme:</strong> {part} — {program}
            </div>
            <div>
              <strong>Student Name:</strong> {student.full_name}
            </div>
            <div>
              <strong>Section / Gender:</strong> {section}
            </div>
            <div>
              <strong>Father Name:</strong> {student.father_name || '—'}
            </div>
            <div>
              <strong>Report Scope:</strong> {activeScopeLabel}
            </div>
          </div>

          <table className="print-table">
            <thead>
              <tr>
                <th className="text-left">Exam / Term</th>
                <th className="text-left">Test Date</th>
                <th className="text-left">Subject</th>
                <th className="text-center">Max Marks</th>
                <th className="text-center">Obtained</th>
                <th className="text-center">Status</th>
              </tr>
            </thead>
            <tbody>
              {visibleEntries.map((e) => (
                <tr key={e.key}>
                  <td>{e.term_name}</td>
                  <td>{formatDisplayDate(e.test_date)}</td>
                  <td className="font-semibold">{e.subject_name}</td>
                  <td className="text-center tabular-nums">{e.max_marks}</td>
                  <td className="text-center font-bold tabular-nums">
                    {e.is_absent
                      ? 'ABS'
                      : e.obtained_marks === null
                      ? '—'
                      : e.obtained_marks}
                  </td>
                  <td className="text-center font-semibold">{e.status}</td>
                </tr>
              ))}
            </tbody>
          </table>

          <div className="grid grid-cols-4 gap-3 text-center text-xs">
            <div className="border border-slate-400 rounded p-2">
              <div className="text-base font-bold tabular-nums">
                {summary.totalObt} / {summary.totalMax}
              </div>
              <div className="uppercase text-slate-600">Total Marks</div>
            </div>
            <div className="border border-slate-400 rounded p-2">
              <div className="text-base font-bold tabular-nums">
                {summary.pct}%
              </div>
              <div className="uppercase text-slate-600">Percentage</div>
            </div>
            <div className="border border-slate-400 rounded p-2">
              <div className="text-base font-bold">{summary.grade}</div>
              <div className="uppercase text-slate-600">Grade</div>
            </div>
            <div className="border border-slate-400 rounded p-2">
              <div className="text-base font-bold">{summary.result}</div>
              <div className="uppercase text-slate-600">Final Status</div>
            </div>
          </div>

          <div className="pt-10 grid grid-cols-3 gap-10 text-center text-xs">
            <div className="border-t border-slate-800 pt-1.5 font-semibold">
              Class Teacher / Incharge
            </div>
            <div className="border-t border-slate-800 pt-1.5 font-semibold">
              Controller of Examinations
            </div>
            <div className="border-t border-slate-800 pt-1.5 font-semibold">
              Principal Signature &amp; Stamp
            </div>
          </div>
        </div>
      </div>

      {/* Interactive Modal */}
      <div
        className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/65 backdrop-blur-xs p-0 sm:p-4 no-print"
        role="dialog"
        aria-modal="true"
      >
        <div className="w-full max-w-3xl rounded-t-2xl sm:rounded-2xl bg-white shadow-2xl border border-slate-200 max-h-[92vh] flex flex-col animate-fade-up">
          {/* Header with College Logo */}
          <div className="p-4 sm:p-5 border-b border-slate-200 flex items-start justify-between gap-3 bg-slate-900 text-white rounded-t-2xl">
            <div className="flex items-center gap-3 min-w-0">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-white p-1">
                <img
                  src="/logo.png"
                  alt="College Logo"
                  className="h-full w-full object-contain"
                />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-semibold text-blue-300 uppercase tracking-wider">
                  Individual Student Result Card
                </p>
                <h2 className="text-base sm:text-lg font-bold truncate">
                  {student.full_name} ({student.roll_number})
                </h2>
                <p className="text-xs text-slate-300 truncate">
                  {part} · {program} · {section}
                </p>
              </div>
            </div>
            <button
              onClick={onClose}
              className="h-10 w-10 shrink-0 inline-flex items-center justify-center rounded-xl bg-white/10 text-white hover:bg-white/20 cursor-pointer"
              aria-label="Close result card"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          {/* Scope Switcher: All Academic Record vs Specific Test */}
          <div className="p-4 border-b border-slate-200 bg-slate-50 space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setReportScope('all')}
                className={`min-h-[46px] rounded-xl border-2 px-4 text-sm font-bold transition cursor-pointer ${
                  reportScope === 'all'
                    ? 'border-blue-700 bg-blue-700 text-white'
                    : 'border-slate-200 bg-white text-slate-700 hover:border-slate-400'
                }`}
              >
                All Academic Record (All Tests)
              </button>
              <button
                type="button"
                disabled={specificTestOptions.length === 0}
                onClick={() => setReportScope('specific')}
                className={`min-h-[46px] rounded-xl border-2 px-4 text-sm font-bold transition cursor-pointer disabled:opacity-50 ${
                  reportScope === 'specific'
                    ? 'border-slate-900 bg-slate-900 text-white'
                    : 'border-slate-200 bg-white text-slate-700 hover:border-slate-400'
                }`}
              >
                Specific Single Test / Exam
              </button>
            </div>

            {reportScope === 'specific' && specificTestOptions.length > 0 && (
              <select
                value={selectedTestKey || specificTestOptions[0]?.key}
                onChange={(e) => setSelectedTestKey(e.target.value)}
                className="w-full min-h-[46px] rounded-xl border border-slate-300 bg-white px-3.5 text-sm font-bold text-slate-900"
              >
                {specificTestOptions.map((opt) => (
                  <option key={opt.key} value={opt.key}>
                    {opt.label}
                  </option>
                ))}
              </select>
            )}
          </div>

          {/* Result Card Preview Body */}
          <div className="overflow-y-auto clean-scroll p-4 sm:p-5 space-y-4 flex-1">
            {visibleEntries.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-300 p-10 text-center space-y-2 text-slate-500">
                <Award className="h-8 w-8 mx-auto text-slate-400" />
                <p className="font-semibold text-slate-800">
                  No test marks recorded yet for this student.
                </p>
              </div>
            ) : (
              <>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-center">
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                    <p className="text-lg font-extrabold text-slate-900 tabular-nums">
                      {summary.totalObt} / {summary.totalMax}
                    </p>
                    <p className="text-xs font-semibold text-slate-500">Total</p>
                  </div>
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                    <p className="text-lg font-extrabold text-blue-700 tabular-nums">
                      {summary.pct}%
                    </p>
                    <p className="text-xs font-semibold text-slate-500">
                      Percentage
                    </p>
                  </div>
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                    <p className="text-lg font-extrabold text-slate-900">
                      {summary.grade}
                    </p>
                    <p className="text-xs font-semibold text-slate-500">Grade</p>
                  </div>
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 flex flex-col items-center justify-center">
                    <ResultStatusBadge status={summary.result} />
                    <p className="text-xs font-semibold text-slate-500 mt-1">
                      Result
                    </p>
                  </div>
                </div>

                <div className="overflow-x-auto rounded-xl border border-slate-200">
                  <table className="w-full text-sm text-left">
                    <thead className="bg-slate-100 text-xs uppercase text-slate-600 border-b border-slate-200">
                      <tr>
                        <th className="py-2.5 px-3">Exam / Term</th>
                        <th className="py-2.5 px-3">Date</th>
                        <th className="py-2.5 px-3">Subject</th>
                        <th className="py-2.5 px-3 text-center">Marks</th>
                        <th className="py-2.5 px-3 text-center">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {visibleEntries.map((e) => (
                        <tr key={e.key} className="hover:bg-slate-50">
                          <td className="py-2.5 px-3 text-xs font-bold text-blue-800 whitespace-nowrap">
                            {e.term_name}
                          </td>
                          <td className="py-2.5 px-3 text-xs text-slate-600 whitespace-nowrap">
                            {formatDisplayDate(e.test_date)}
                          </td>
                          <td className="py-2.5 px-3 font-semibold text-slate-900">
                            {e.subject_name}
                          </td>
                          <td className="py-2.5 px-3 text-center font-bold tabular-nums whitespace-nowrap">
                            {e.is_absent
                              ? 'ABS'
                              : e.obtained_marks === null
                              ? '—'
                              : `${e.obtained_marks} / ${e.max_marks}`}
                          </td>
                          <td className="py-2.5 px-3 text-center">
                            <span
                              className={`inline-flex rounded-md px-2 py-0.5 text-xs font-bold ${
                                e.status === 'Pass'
                                  ? 'bg-emerald-50 text-emerald-700'
                                  : e.status === 'Fail' || e.status === 'Absent'
                                  ? 'bg-rose-50 text-rose-700'
                                  : 'bg-slate-100 text-slate-500'
                              }`}
                            >
                              {e.status}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </div>

          {/* Actions */}
          <div className="p-4 border-t border-slate-200 bg-slate-50 rounded-b-2xl flex flex-col sm:flex-row gap-2.5">
            <button
              type="button"
              disabled={visibleEntries.length === 0}
              onClick={handleDownloadExcel}
              className="flex-1 min-h-[50px] inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-700 px-5 text-sm font-bold text-white hover:bg-emerald-800 disabled:opacity-50 cursor-pointer"
            >
              <FileSpreadsheet className="h-4 w-4" />
              Download Excel (.xlsx)
            </button>
            <button
              type="button"
              disabled={visibleEntries.length === 0}
              onClick={() => window.print()}
              className="flex-1 min-h-[50px] inline-flex items-center justify-center gap-2 rounded-xl bg-slate-900 px-5 text-sm font-bold text-white hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
            >
              <Printer className="h-4 w-4" />
              Print / Save PDF Result Card
            </button>
          </div>
        </div>
      </div>
    </>
  );
}
