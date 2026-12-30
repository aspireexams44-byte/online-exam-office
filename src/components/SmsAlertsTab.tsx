import { useMemo, useRef, useState } from 'react';
import {
  Upload,
  Download,
  MessageSquare,
  Send,
  Copy,
  Check,
  Phone,
  Search,
  CheckCircle2,
  AlertTriangle,
  FileSpreadsheet,
  ExternalLink,
} from 'lucide-react';
import * as XLSX from 'xlsx';
import type { AppDatabaseState, DataSourceMode, Student } from '../types';
import {
  COLLEGE_PARTS,
  COLLEGE_PROGRAMS,
  COLLEGE_SECTIONS,
  DEFAULT_EXAM_TERM,
  EXAM_TERM_GROUPS,
  formatDisplayDate,
  getTodayISO,
  parseClassName,
} from '../lib/college';
import { bulkUpdateStudentContacts } from '../lib/dataService';
import {
  calculateGrade,
  downloadContactsTemplate,
  normalizePhoneForSMS,
  normalizePhoneForWhatsApp,
  parseContactsSpreadsheet,
  type ParsedContactRow,
} from '../lib/spreadsheet';

interface SmsAlertsTabProps {
  mode: DataSourceMode;
  db: AppDatabaseState;
  onDataUpdated: (next: AppDatabaseState) => void;
  onNotify: (msg: string, tone?: 'success' | 'error' | 'info') => void;
}

export function SmsAlertsTab({
  mode,
  db,
  onDataUpdated,
  onNotify,
}: SmsAlertsTabProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Contact upload preview
  const [contactPreview, setContactPreview] = useState<
    ParsedContactRow[] | null
  >(null);
  const [contactFileName, setContactFileName] = useState('');
  const [savingContacts, setSavingContacts] = useState(false);

  // Filter & Selection for SMS sending
  const [partFilter, setPartFilter] = useState('ALL');
  const [programFilter, setProgramFilter] = useState('ALL');
  const [sectionFilter, setSectionFilter] = useState('ALL');
  const [termScope, setTermScope] = useState<'all' | 'specific'>('all');
  const [specificTerm, setSpecificTerm] = useState<string>(DEFAULT_EXAM_TERM);
  const [search, setSearch] = useState('');
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Optional Free Gateway Webhook (e.g. Android SMS Gateway app / Textbelt)
  const [gatewayUrl, setGatewayUrl] = useState('');
  const [gatewayKey, setGatewayKey] = useState('');
  const [sendingGateway, setSendingGateway] = useState(false);

  const filteredStudents = useMemo(() => {
    const q = search.trim().toLowerCase();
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
        (s.guardian_phone || '').toLowerCase().includes(q)
      );
    });
  }, [db.students, partFilter, programFilter, sectionFilter, search]);

  function buildStudentResultText(stu: Student): {
    text: string;
    hasMarks: boolean;
  } {
    const info = parseClassName(stu.class_name);
    const part = stu.part || info.part;
    const program = stu.program || info.program;
    const section = stu.section || info.section;

    const studentMarks = db.marks.filter((m) => {
      if (m.student_id !== stu.id || m.class_name !== stu.class_name) return false;
      if (termScope === 'specific') {
        return (m.term_name || DEFAULT_EXAM_TERM) === specificTerm;
      }
      return true;
    });

    if (studentMarks.length === 0) {
      return {
        hasMarks: false,
        text: `${db.settings.institution_name}\nStudent: ${stu.full_name} (${stu.roll_number})\nClass: ${part} - ${program} (${section})\nNo marks recorded for ${
          termScope === 'all' ? 'any test' : specificTerm
        } yet.`,
      };
    }

    let totalObt = 0;
    let totalMax = 0;
    const lines: string[] = [];

    const sorted = [...studentMarks].sort((a, b) =>
      (a.test_date || '').localeCompare(b.test_date || '')
    );

    for (const m of sorted) {
      const tDate = formatDisplayDate(m.test_date || getTodayISO());
      const term = m.term_name || DEFAULT_EXAM_TERM;
      totalMax += m.max_marks;
      if (m.is_absent) {
        lines.push(`- ${m.subject_name} (${term}, ${tDate}): ABSENT/${m.max_marks}`);
      } else if (m.obtained_marks !== null) {
        totalObt += m.obtained_marks;
        lines.push(`- ${m.subject_name} (${term}, ${tDate}): ${m.obtained_marks}/${m.max_marks}`);
      }
    }

    const pct = totalMax > 0 ? Math.round((totalObt / totalMax) * 1000) / 10 : 0;
    const grade = calculateGrade(pct);

    const headerScope =
      termScope === 'all' ? 'All Academic Record' : specificTerm;

    const text = [
      `${db.settings.institution_name}`,
      `Result Report: ${headerScope}`,
      `Student: ${stu.full_name} | Roll: ${stu.roll_number}`,
      `Class: ${part} - ${program} (${section})`,
      ``,
      ...lines,
      ``,
      `Total: ${Math.round(totalObt * 100) / 100}/${totalMax} (${pct}%)`,
      `Grade: ${grade.grade} | Status: ${grade.isPass ? 'PASS' : 'FAIL'}`,
    ].join('\n');

    return { text, hasMarks: true };
  }

  async function handleContactFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const parsed = await parseContactsSpreadsheet(file, db.students);
      setContactPreview(parsed);
      setContactFileName(file.name);
      const matched = parsed.filter((r) => r.matched).length;
      onNotify(
        `Parsed ${parsed.length} contact rows (${matched} matched). Confirm below to save.`,
        'info'
      );
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : 'Could not parse contact Excel.',
        'error'
      );
    } finally {
      e.target.value = '';
    }
  }

  async function handleSaveContacts() {
    if (!contactPreview) return;
    const matched = contactPreview.filter((r) => r.matched && r.student_id);
    if (matched.length === 0) {
      onNotify('No Roll Numbers matched the student roster.', 'error');
      return;
    }
    setSavingContacts(true);
    try {
      const res = await bulkUpdateStudentContacts(
        mode,
        matched.map((r) => ({
          student_id: r.student_id!,
          guardian_phone: r.guardian_phone,
        }))
      );
      onDataUpdated(res.state);
      setContactPreview(null);
      setContactFileName('');
      onNotify(`Saved ${res.updatedCount} guardian contact numbers!`, 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Save failed.', 'error');
    } finally {
      setSavingContacts(false);
    }
  }

  function toggleSelect(id: string) {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function toggleSelectAll() {
    if (selectedIds.size === filteredStudents.length && filteredStudents.length > 0) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(filteredStudents.map((s) => s.id)));
    }
  }

  async function copyMessage(id: string, text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 2000);
      onNotify('Result SMS copied!', 'success');
    } catch {
      onNotify('Copy failed.', 'error');
    }
  }

  function handleExportSmsQueue() {
    const targets =
      selectedIds.size > 0
        ? filteredStudents.filter((s) => selectedIds.has(s.id))
        : filteredStudents;
    const rows = targets
      .filter((s) => s.guardian_phone)
      .map((s) => ({
        'Roll Number': s.roll_number,
        'Student Name': s.full_name,
        'Phone Number': normalizePhoneForSMS(s.guardian_phone || ''),
        'SMS Message': buildStudentResultText(s).text,
      }));
    if (rows.length === 0) {
      onNotify('No students with saved contact numbers in current selection.', 'error');
      return;
    }
    const ws = XLSX.utils.json_to_sheet(rows);
    const csv = XLSX.utils.sheet_to_csv(ws);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `sms_result_queue_${termScope}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    onNotify(`Exported ${rows.length} SMS messages to CSV!`, 'success');
  }

  async function handleSendViaGateway() {
    if (!gatewayUrl.trim()) {
      onNotify('Enter your SMS Gateway / Webhook URL first.', 'error');
      return;
    }
    const targets = (
      selectedIds.size > 0
        ? filteredStudents.filter((s) => selectedIds.has(s.id))
        : filteredStudents
    ).filter((s) => s.guardian_phone);

    if (targets.length === 0) {
      onNotify('Select at least one student with a phone number.', 'error');
      return;
    }

    setSendingGateway(true);
    let sent = 0;
    let failed = 0;
    for (const s of targets) {
      const phone = normalizePhoneForSMS(s.guardian_phone || '');
      const { text } = buildStudentResultText(s);
      try {
        const res = await fetch(gatewayUrl.trim(), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            phone,
            message: text,
            key: gatewayKey.trim() || undefined,
          }),
        });
        if (res.ok) sent++;
        else failed++;
      } catch {
        failed++;
      }
    }
    setSendingGateway(false);
    onNotify(
      `Gateway dispatch finished: ${sent} sent, ${failed} failed.`,
      sent > 0 ? 'success' : 'error'
    );
  }

  return (
    <section className="space-y-4 animate-fade-up">
      {/* 1. Upload Contact Numbers Excel */}
      <div className="rounded-2xl bg-white border border-slate-200 p-5 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              1. Upload Student / Guardian Contact Numbers (Excel)
            </h2>
            <p className="text-sm text-slate-500">
              Upload an Excel/CSV sheet with <strong>Roll Number</strong> &amp; <strong>Contact Number</strong> (e.g. <code>03001234567</code>). Saved numbers stay linked to each student for SMS &amp; WhatsApp result alerts.
            </p>
          </div>
          <button
            type="button"
            onClick={downloadContactsTemplate}
            className="min-h-[46px] inline-flex items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 text-sm font-bold text-slate-800 hover:bg-slate-50 cursor-pointer shrink-0"
          >
            <Download className="h-4 w-4" />
            Contacts Template (.xlsx)
          </button>
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept=".csv,.xlsx,.xls"
          onChange={handleContactFile}
          className="hidden"
        />

        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          className="w-full min-h-[104px] rounded-2xl border-2 border-dashed border-slate-300 bg-slate-50 hover:bg-blue-50 hover:border-blue-400 transition flex flex-col items-center justify-center gap-1.5 p-4 cursor-pointer"
        >
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-100 text-blue-700">
            <Upload className="h-5 w-5" />
          </div>
          <p className="text-sm sm:text-base font-bold text-slate-900">
            Tap to Upload Contact Numbers Excel / CSV
          </p>
        </button>

        {contactPreview && (
          <div className="rounded-xl border border-blue-200 bg-blue-50/40 p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <p className="text-sm font-bold text-blue-950">
                Preview: {contactPreview.length} rows from{' '}
                <span className="font-mono">{contactFileName}</span>
              </p>
              <button
                type="button"
                onClick={() => setContactPreview(null)}
                className="text-xs font-semibold text-slate-600 cursor-pointer"
              >
                Cancel
              </button>
            </div>
            <div className="overflow-x-auto max-h-56 rounded-lg border border-blue-200 bg-white">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 border-b border-slate-200 uppercase text-slate-600">
                  <tr>
                    <th className="py-2 px-3">Roll No</th>
                    <th className="py-2 px-3">Student</th>
                    <th className="py-2 px-3">Contact Number</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {contactPreview.map((r, idx) => (
                    <tr key={`${r.roll_number}-${idx}`} className={!r.matched ? 'bg-rose-50/60' : ''}>
                      <td className="py-2 px-3 font-mono font-bold">{r.roll_number}</td>
                      <td className="py-2 px-3">
                        {r.matched ? (
                          <span className="inline-flex items-center gap-1 font-semibold text-slate-900">
                            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                            {r.student_name}
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-rose-700 font-semibold">
                            <AlertTriangle className="h-3.5 w-3.5" />
                            Not in roster
                          </span>
                        )}
                      </td>
                      <td className="py-2 px-3 font-mono font-semibold text-blue-700">
                        {r.guardian_phone}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <button
              type="button"
              disabled={savingContacts}
              onClick={handleSaveContacts}
              className="min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl bg-blue-700 px-6 text-sm font-bold text-white hover:bg-blue-800 disabled:opacity-60 cursor-pointer"
            >
              <CheckCircle2 className="h-4 w-4" />
              {savingContacts ? 'Saving…' : 'Save Contact Numbers'}
            </button>
          </div>
        )}
      </div>

      {/* 2. Select Students & Term Scope -> Send Free SMS / WhatsApp */}
      <div className="rounded-2xl bg-white border border-slate-200 p-5 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              2. Send Result Report via Free SMS / WhatsApp
            </h2>
            <p className="text-sm text-slate-500">
              Select students and choose <strong>Specific Term</strong> or <strong>All Academic Record</strong>. Tap <strong>Send SMS</strong> (uses your phone SIM) or <strong>WhatsApp</strong> (100% free over internet).
            </p>
          </div>
          <button
            type="button"
            onClick={handleExportSmsQueue}
            className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 text-xs font-bold text-slate-800 hover:bg-slate-50 cursor-pointer shrink-0"
          >
            <FileSpreadsheet className="h-4 w-4 text-emerald-700" />
            Export SMS CSV Queue
          </button>
        </div>

        {/* Filters + Term Scope */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
          <select
            value={partFilter}
            onChange={(e) => setPartFilter(e.target.value)}
            className="min-h-[46px] rounded-xl border border-slate-300 bg-white px-3 text-sm font-semibold"
          >
            <option value="ALL">All Parts</option>
            {COLLEGE_PARTS.map((p) => (
              <option key={p} value={p}>{p}</option>
            ))}
          </select>
          <select
            value={programFilter}
            onChange={(e) => setProgramFilter(e.target.value)}
            className="min-h-[46px] rounded-xl border border-slate-300 bg-white px-3 text-sm font-semibold"
          >
            <option value="ALL">All Programmes</option>
            {COLLEGE_PROGRAMS.map((p) => (
              <option key={p} value={p}>{p}</option>
            ))}
          </select>
          <select
            value={sectionFilter}
            onChange={(e) => setSectionFilter(e.target.value)}
            className="min-h-[46px] rounded-xl border border-slate-300 bg-white px-3 text-sm font-semibold"
          >
            <option value="ALL">Boys &amp; Girls</option>
            {COLLEGE_SECTIONS.map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>
          <div className="relative">
            <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search student or phone…"
              className="w-full min-h-[46px] rounded-xl border border-slate-300 pl-9 pr-3 text-sm"
            />
          </div>
        </div>

        {/* Term Scope Toggle */}
        <div className="flex flex-col sm:flex-row gap-2.5 items-stretch sm:items-center bg-slate-50 border border-slate-200 rounded-xl p-3">
          <div className="grid grid-cols-2 gap-2 flex-1">
            <button
              type="button"
              onClick={() => setTermScope('all')}
              className={`min-h-[44px] rounded-xl border-2 text-xs sm:text-sm font-bold transition cursor-pointer ${
                termScope === 'all'
                  ? 'border-blue-700 bg-blue-700 text-white'
                  : 'border-slate-200 bg-white text-slate-700'
              }`}
            >
              All Academic Record
            </button>
            <button
              type="button"
              onClick={() => setTermScope('specific')}
              className={`min-h-[44px] rounded-xl border-2 text-xs sm:text-sm font-bold transition cursor-pointer ${
                termScope === 'specific'
                  ? 'border-slate-900 bg-slate-900 text-white'
                  : 'border-slate-200 bg-white text-slate-700'
              }`}
            >
              Specific Term / Exam
            </button>
          </div>
          {termScope === 'specific' && (
            <select
              value={specificTerm}
              onChange={(e) => setSpecificTerm(e.target.value)}
              className="min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 text-sm font-bold sm:w-64"
            >
              {EXAM_TERM_GROUPS.map((g) => (
                <optgroup key={g.label} label={g.label}>
                  {g.options.map((opt) => (
                    <option key={opt} value={opt}>{opt}</option>
                  ))}
                </optgroup>
              ))}
            </select>
          )}
        </div>

        {/* Select All Bar */}
        <div className="flex items-center justify-between text-xs font-semibold text-slate-600 px-1">
          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={
                filteredStudents.length > 0 &&
                selectedIds.size === filteredStudents.length
              }
              onChange={toggleSelectAll}
              className="h-4 w-4 rounded"
            />
            Select All ({filteredStudents.length} students)
          </label>
          <span>{selectedIds.size} selected</span>
        </div>

        {/* Student SMS Cards */}
        <div className="space-y-3">
          {filteredStudents.map((stu) => {
            const phone = stu.guardian_phone || '';
            const smsPhone = normalizePhoneForSMS(phone);
            const waPhone = normalizePhoneForWhatsApp(phone);
            const { text, hasMarks } = buildStudentResultText(stu);
            const encoded = encodeURIComponent(text);

            return (
              <article
                key={stu.id}
                className="rounded-2xl border border-slate-200 bg-slate-50/60 p-4 space-y-3"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <label className="flex items-start gap-2.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={selectedIds.has(stu.id)}
                      onChange={() => toggleSelect(stu.id)}
                      className="mt-1 h-4 w-4 rounded"
                    />
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="rounded-md bg-slate-900 px-2 py-0.5 text-xs font-mono font-bold text-white">
                          {stu.roll_number}
                        </span>
                        <span className="font-bold text-slate-900">
                          {stu.full_name}
                        </span>
                      </div>
                      <p className="text-xs text-slate-500 mt-0.5">
                        {stu.class_name}
                      </p>
                    </div>
                  </label>

                  <span
                    className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold ${
                      phone
                        ? 'bg-emerald-100 text-emerald-800'
                        : 'bg-amber-100 text-amber-800'
                    }`}
                  >
                    <Phone className="h-3.5 w-3.5" />
                    {phone || 'No contact saved'}
                  </span>
                </div>

                <pre className="rounded-xl border border-slate-200 bg-white p-3 text-xs font-mono text-slate-800 whitespace-pre-wrap leading-relaxed">
                  {text}
                </pre>

                <div className="flex flex-wrap gap-2">
                  {smsPhone ? (
                    <a
                      href={`sms:${smsPhone}?body=${encoded}`}
                      className="min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-blue-700 px-4 text-xs font-bold text-white hover:bg-blue-800"
                    >
                      <MessageSquare className="h-4 w-4" />
                      Send SMS (Mobile)
                    </a>
                  ) : (
                    <span className="min-h-[44px] inline-flex items-center px-3 rounded-xl border border-slate-200 bg-slate-100 text-xs font-semibold text-slate-400">
                      Add Phone to Send SMS
                    </span>
                  )}

                  {waPhone && (
                    <a
                      href={`https://wa.me/${waPhone}?text=${encoded}`}
                      target="_blank"
                      rel="noreferrer"
                      className="min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-700 px-4 text-xs font-bold text-white hover:bg-emerald-800"
                    >
                      <ExternalLink className="h-4 w-4" />
                      WhatsApp (Free)
                    </a>
                  )}

                  <button
                    type="button"
                    onClick={() => copyMessage(stu.id, text)}
                    className="min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 text-xs font-bold text-slate-800 hover:bg-slate-50 cursor-pointer"
                  >
                    {copiedId === stu.id ? (
                      <Check className="h-4 w-4 text-emerald-600" />
                    ) : (
                      <Copy className="h-4 w-4" />
                    )}
                    {copiedId === stu.id ? 'Copied!' : 'Copy Text'}
                  </button>

                  {!hasMarks && (
                    <span className="self-center text-xs font-semibold text-amber-700">
                      (No marks yet for selected scope)
                    </span>
                  )}
                </div>
              </article>
            );
          })}
        </div>

        {/* Optional Free Bulk Gateway Webhook */}
        <details className="rounded-xl border border-slate-200 bg-slate-50 p-4">
          <summary className="text-xs font-bold uppercase tracking-wider text-slate-700 cursor-pointer">
            Optional: Bulk Send via Free Android SMS Gateway / Textbelt Webhook
          </summary>
          <div className="mt-3 space-y-2.5">
            <p className="text-xs text-slate-600">
              If you run a free Android SMS Gateway app (e.g. <em>SMS-Gate / Traccar SMS Gateway</em>) or have a Textbelt key, paste the endpoint URL below to send all selected students in one click:
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <input
                type="url"
                value={gatewayUrl}
                onChange={(e) => setGatewayUrl(e.target.value)}
                placeholder="https://your-sms-gateway-url/send"
                className="sm:col-span-2 min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 text-xs"
              />
              <input
                type="text"
                value={gatewayKey}
                onChange={(e) => setGatewayKey(e.target.value)}
                placeholder="Optional API Key"
                className="min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 text-xs"
              />
            </div>
            <button
              type="button"
              disabled={sendingGateway}
              onClick={handleSendViaGateway}
              className="min-h-[44px] inline-flex items-center gap-2 rounded-xl bg-slate-900 px-4 text-xs font-bold text-white hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
            >
              <Send className="h-3.5 w-3.5" />
              {sendingGateway
                ? 'Sending via Gateway…'
                : 'Send Selected via Gateway'}
            </button>
          </div>
        </details>
      </div>
    </section>
  );
}
