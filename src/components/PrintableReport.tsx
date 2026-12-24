import type { AppDatabaseState } from '../types';
import { buildMasterResults } from '../lib/spreadsheet';

interface PrintableReportProps {
  db: AppDatabaseState;
  classFilter: string;
}

export function PrintableReport({ db, classFilter }: PrintableReportProps) {
  const { rows } = buildMasterResults(db, classFilter);
  const subjectNames = Array.from(
    new Set(rows.flatMap((r) => r.subjects.map((s) => s.subject_name)))
  );

  const passedCount = rows.filter((r) => r.result_status === 'Pass').length;
  const failedCount = rows.filter((r) => r.result_status === 'Fail').length;
  const absentCount = rows.filter((r) => r.result_status === 'Absent').length;
  const incompleteCount = rows.filter((r) => r.result_status === 'Incomplete').length;
  const avgPct =
    rows.length > 0
      ? (rows.reduce((sum, r) => sum + r.percentage, 0) / rows.length).toFixed(1)
      : '0.0';

  return (
    <div className="print-only print-card">
      {/* Official Gazette Header */}
      <div className="border-b-2 border-slate-900 pb-4 mb-5 flex items-end justify-between">
        <div>
          <p className="text-xs uppercase tracking-widest text-slate-600 font-semibold">
            Office of the Controller of Examinations
          </p>
          <h1 className="text-2xl font-bold text-slate-900 mt-0.5">
            {db.settings.institution_name}
          </h1>
          <p className="text-sm font-semibold text-slate-700 mt-0.5">
            {db.settings.exam_title} · Academic Year {db.settings.academic_year}
          </p>
        </div>
        <div className="text-right text-xs text-slate-700 space-y-0.5">
          <p>
            <strong>Class Filter:</strong>{' '}
            {classFilter === 'ALL' ? 'All Classes' : classFilter}
          </p>
          <p>
            <strong>Generated:</strong> {new Date().toLocaleString()}
          </p>
          <p>
            <strong>Total Candidates:</strong> {rows.length}
          </p>
        </div>
      </div>

      {/* Summary Bar */}
      <div className="grid grid-cols-5 gap-3 mb-5 text-center text-xs">
        <div className="border border-slate-400 rounded p-2">
          <div className="text-base font-bold">{rows.length}</div>
          <div className="uppercase text-slate-600">Total</div>
        </div>
        <div className="border border-slate-400 rounded p-2">
          <div className="text-base font-bold">{passedCount}</div>
          <div className="uppercase text-slate-600">Pass</div>
        </div>
        <div className="border border-slate-400 rounded p-2">
          <div className="text-base font-bold">{failedCount}</div>
          <div className="uppercase text-slate-600">Fail</div>
        </div>
        <div className="border border-slate-400 rounded p-2">
          <div className="text-base font-bold">{absentCount + incompleteCount}</div>
          <div className="uppercase text-slate-600">Abs / Inc</div>
        </div>
        <div className="border border-slate-400 rounded p-2">
          <div className="text-base font-bold">{avgPct}%</div>
          <div className="uppercase text-slate-600">Class Avg</div>
        </div>
      </div>

      {/* Master Gazette Table */}
      <table className="print-table">
        <thead>
          <tr>
            <th className="text-left">Roll No</th>
            <th className="text-left">Student Name</th>
            <th className="text-left">Class</th>
            {subjectNames.map((name) => (
              <th key={name} className="text-center">
                {name}
              </th>
            ))}
            <th className="text-center">Total</th>
            <th className="text-center">%</th>
            <th className="text-center">Grade</th>
            <th className="text-center">Status</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.student_id} className="print-break-inside-avoid">
              <td className="font-mono font-semibold">{r.roll_number}</td>
              <td>
                <div className="font-semibold">{r.full_name}</div>
                {r.father_name && (
                  <div className="text-[10px] text-slate-600">{r.father_name}</div>
                )}
              </td>
              <td>{r.class_name}</td>
              {subjectNames.map((name) => {
                const sub = r.subjects.find((s) => s.subject_name === name);
                return (
                  <td key={name} className="text-center tabular-nums">
                    {!sub
                      ? '—'
                      : sub.is_absent
                      ? 'ABS'
                      : sub.obtained_marks === null
                      ? '—'
                      : `${sub.obtained_marks}/${sub.max_marks}`}
                  </td>
                );
              })}
              <td className="text-center font-semibold tabular-nums">
                {r.total_obtained}/{r.total_max}
              </td>
              <td className="text-center tabular-nums">{r.percentage.toFixed(1)}%</td>
              <td className="text-center font-bold">{r.grade}</td>
              <td className="text-center font-semibold">{r.result_status}</td>
            </tr>
          ))}
        </tbody>
      </table>

      {/* Official Signature Footer */}
      <div className="mt-12 grid grid-cols-3 gap-12 text-center text-xs print-break-inside-avoid">
        <div>
          <div className="border-t border-slate-800 pt-1.5 font-semibold">
            Prepared By (Exam Clerk)
          </div>
        </div>
        <div>
          <div className="border-t border-slate-800 pt-1.5 font-semibold">
            Verified By (Head of Department)
          </div>
        </div>
        <div>
          <div className="border-t border-slate-800 pt-1.5 font-semibold">
            Controller of Examinations
          </div>
        </div>
      </div>
    </div>
  );
}
