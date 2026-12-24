import { CheckCircle2, Clock, FileEdit, Lock, Unlock, AlertTriangle, XCircle } from 'lucide-react';
import type { SubmissionStatus } from '../types';

export function SubmissionStatusBadge({ status }: { status: SubmissionStatus }) {
  switch (status) {
    case 'submitted':
      return (
        <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700 ring-1 ring-inset ring-emerald-600/20 whitespace-nowrap">
          <Lock className="h-3.5 w-3.5" />
          Submitted &amp; Locked
        </span>
      );
    case 'unlocked':
      return (
        <span className="inline-flex items-center gap-1.5 rounded-full bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-700 ring-1 ring-inset ring-blue-600/20 whitespace-nowrap">
          <Unlock className="h-3.5 w-3.5" />
          Unlocked for Edit
        </span>
      );
    case 'draft':
      return (
        <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-800 ring-1 ring-inset ring-amber-600/25 whitespace-nowrap">
          <FileEdit className="h-3.5 w-3.5" />
          Draft Saved
        </span>
      );
    default:
      return (
        <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-600 ring-1 ring-inset ring-slate-500/20 whitespace-nowrap">
          <Clock className="h-3.5 w-3.5" />
          Pending
        </span>
      );
  }
}

export function ResultStatusBadge({
  status,
}: {
  status: 'Pass' | 'Fail' | 'Incomplete' | 'Absent';
}) {
  if (status === 'Pass') {
    return (
      <span className="inline-flex items-center gap-1 rounded-md bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700 ring-1 ring-inset ring-emerald-600/20">
        <CheckCircle2 className="h-3.5 w-3.5" />
        Pass
      </span>
    );
  }
  if (status === 'Fail') {
    return (
      <span className="inline-flex items-center gap-1 rounded-md bg-rose-50 px-2.5 py-1 text-xs font-semibold text-rose-700 ring-1 ring-inset ring-rose-600/20">
        <XCircle className="h-3.5 w-3.5" />
        Fail
      </span>
    );
  }
  if (status === 'Absent') {
    return (
      <span className="inline-flex items-center gap-1 rounded-md bg-rose-50 px-2.5 py-1 text-xs font-semibold text-rose-700 ring-1 ring-inset ring-rose-600/20">
        Absent
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-md bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-800 ring-1 ring-inset ring-amber-600/20">
      <AlertTriangle className="h-3.5 w-3.5" />
      Incomplete
    </span>
  );
}
