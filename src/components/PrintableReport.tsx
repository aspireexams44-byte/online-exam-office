import type { AppDatabaseState } from '../types';
import { buildMasterResults, type MasterFilterOptions } from '../lib/spreadsheet';
import { formatDisplayDate } from '../lib/college';

interface PrintableReportProps {
  db: AppDatabaseState;
  filters: MasterFilterOptions;
  active?: boolean;
}

export function PrintableReport({ db, filters, active = true }: PrintableReportProps) {
  if (!active) return null;
  const { rows, columns } = buildMasterResults(db, filters);

  const passedCount = rows.filter((r) => r.result_status === 'Pass').length;
  const failedCount = rows.filter((r) => r.result_status === 'Fail').length;
  const absentCount = rows.filter((r) => r.result_status === 'Absent').length;
  const incompleteCount = rows.filter((r) => r.result_status === 'Incomplete').length;
  const avgPct =
    rows.length > 0
      ? (rows.reduce((sum, r) => sum + r.percentage, 0) / rows.length).toFixed(1)
      : '0.0';

  const filterSummary = [
    filters.partFilter && filters.partFilter !== 'ALL' ? filters.partFilter : 'All Parts',
    filters.programFilter && filters.programFilter !== 'ALL' ? filters.programFilter : 'All Classes',
    filters.sectionFilter && filters.sectionFilter !== 'ALL' ? filters.sectionFilter : 'Boys & Girls',
    filters.subjectFilter && filters.subjectFilter !== 'ALL' ? filters.subjectFilter : 'All Subjects',
    filters.termFilter && filters.termFilter !== 'ALL' ? filters.termFilter : 'All Terms',
    filters.dateFilter && filters.dateFilter !== 'ALL'
      ? formatDisplayDate(filters.dateFilter)
      : 'All Dates',
  ].join(' · ');

  return (
    <div className="print-only print-card">
      <div className="border-b-2 border-slate-900 pb-4 mb-5 flex items-end justify-between gap-4">
        <div className="flex items-center gap-4">
          <img
            src="/logo.png"
            alt="College Logo"
            className="h-16 w-16 object-contain shrink-0"
          />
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
        </div>
        <div className="text-right text-xs text-slate-700 space-y-0.5">
          <p>
            <strong>Filter:</strong> {filterSummary}
          </p>
          <p>
            <strong>Generated:</strong> {new Date().toLocaleString()}
          </p>
          <p>
            <strong>Total Candidates:</strong> {rows.length}
          </p>
        </div>
      </div>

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
          <div className="uppercase text-slate-600">Avg %</div>
        </div>
      </div>

      <table className="print-table">
        <thead>
          <tr>
            <th className="text-left">Roll No</th>
            <th className="text-left">Student Name</th>
            <th className="text-left">Part / Class / Section</th>
            {columns.map((col) => (
              <th key={col.key} className="text-center">
                {col.label}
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
              <td>
                {r.part} · {r.program} ({r.section})
              </td>
              {columns.map((col) => {
                const c = r.cells[col.key];
                return (
                  <td key={col.key} className="text-center tabular-nums">
                    {!c
                      ? '—'
                      : c.is_absent
                      ? 'ABS'
                      : c.obtained_marks === null
                      ? '—'
                      : `${c.obtained_marks}/${c.max_marks}`}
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
