import { useState } from 'react';
import { X, Copy, Check, Database, RefreshCw, ExternalLink } from 'lucide-react';
import schemaSql from '../../supabase/schema.sql?raw';
import { SUPABASE_URL } from '../lib/supabase';
import type { DataSourceMode } from '../types';

interface SetupSqlModalProps {
  isOpen: boolean;
  onClose: () => void;
  mode: DataSourceMode;
  reason?: string;
  onRetryConnection: () => Promise<void>;
}

export function SetupSqlModal({
  isOpen,
  onClose,
  mode,
  reason,
  onRetryConnection,
}: SetupSqlModalProps) {
  const [copied, setCopied] = useState(false);
  const [checking, setChecking] = useState(false);

  if (!isOpen) return null;

  const projectRef = SUPABASE_URL.replace(/^https?:\/\//, '').split('.')[0];
  const sqlEditorUrl = `https://supabase.com/dashboard/project/${projectRef}/sql/new`;

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(schemaSql);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = schemaSql;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    }
  }

  async function handleRetry() {
    setChecking(true);
    try {
      await onRetryConnection();
    } finally {
      setChecking(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/60 backdrop-blur-xs p-0 sm:p-4 no-print"
      role="dialog"
      aria-modal="true"
      aria-labelledby="setup-sql-title"
    >
      <div className="w-full max-w-2xl rounded-t-2xl sm:rounded-2xl bg-white shadow-2xl border border-slate-200 max-h-[90vh] flex flex-col animate-fade-up">
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 p-5">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-slate-900 text-white">
              <Database className="h-5 w-5" />
            </div>
            <div>
              <h2 id="setup-sql-title" className="text-lg font-bold text-slate-900">
                Supabase Database Setup
              </h2>
              <p className="text-xs text-slate-500 break-all">{SUPABASE_URL}</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="flex h-10 w-10 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 hover:text-slate-900 transition"
            aria-label="Close setup modal"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="overflow-y-auto clean-scroll p-5 space-y-4">
          <div
            className={`rounded-xl border p-4 text-sm ${
              mode === 'supabase'
                ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                : 'border-amber-200 bg-amber-50 text-amber-900'
            }`}
          >
            <p className="font-semibold">
              {mode === 'supabase'
                ? 'Connected to live Supabase database'
                : 'Currently running in Local Demo Mode'}
            </p>
            <p className="mt-1 text-xs opacity-90">
              {mode === 'supabase'
                ? 'All teacher logins, draft saves, final locked submissions, CSV/Excel imports, and admin unlocks are syncing directly with Supabase in real time.'
                : reason ||
                  'Run the SQL script below in your Supabase SQL Editor once to create the tables, secure login RPCs, and initial sample accounts.'}
            </p>
          </div>

          <div className="space-y-2 text-sm text-slate-700">
            <p className="font-semibold text-slate-900">3 quick steps to go live:</p>
            <ol className="list-decimal list-inside space-y-1 text-xs sm:text-sm text-slate-600">
              <li>Click <strong>Copy SQL Script</strong> below.</li>
              <li>
                Open your{' '}
                <a
                  href={sqlEditorUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 font-semibold text-blue-700 underline underline-offset-2"
                >
                  Supabase SQL Editor <ExternalLink className="h-3.5 w-3.5" />
                </a>
                , paste the script, and click <strong>Run</strong>.
              </li>
              <li>Return here and click <strong>Test &amp; Reconnect</strong>.</li>
            </ol>
          </div>

          <div className="relative rounded-xl border border-slate-200 bg-slate-950 overflow-hidden">
            <div className="flex items-center justify-between border-b border-slate-800 px-4 py-2.5 text-xs text-slate-300">
              <span className="font-mono">supabase/schema.sql</span>
              <button
                onClick={handleCopy}
                className="inline-flex items-center gap-1.5 rounded-lg bg-white/10 px-3 py-1.5 text-xs font-semibold text-white hover:bg-white/20 transition cursor-pointer"
              >
                {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
                {copied ? 'Copied!' : 'Copy SQL Script'}
              </button>
            </div>
            <pre className="max-h-60 overflow-auto clean-scroll p-4 text-[11px] leading-relaxed text-slate-200 font-mono">
              {schemaSql}
            </pre>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs text-slate-600 space-y-1">
            <p className="font-semibold text-slate-800">Default Seeded Accounts (included in SQL):</p>
            <p>
              <strong>Admin:</strong> username <code className="rounded bg-white px-1.5 py-0.5 border border-slate-200">admin</code> · password <code className="rounded bg-white px-1.5 py-0.5 border border-slate-200">admin123</code>
            </p>
            <p>
              <strong>Teachers:</strong> <code className="rounded bg-white px-1.5 py-0.5 border border-slate-200">T-101</code> (Math), <code className="rounded bg-white px-1.5 py-0.5 border border-slate-200">T-102</code> (Physics), <code className="rounded bg-white px-1.5 py-0.5 border border-slate-200">T-103</code> (English), <code className="rounded bg-white px-1.5 py-0.5 border border-slate-200">T-104</code> (Chemistry) · password <code className="rounded bg-white px-1.5 py-0.5 border border-slate-200">pass123</code>
            </p>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row gap-3 border-t border-slate-200 p-4 bg-slate-50 rounded-b-2xl">
          <button
            onClick={handleRetry}
            disabled={checking}
            className="flex-1 inline-flex items-center justify-center gap-2 min-h-[48px] rounded-xl bg-blue-700 px-5 text-sm font-semibold text-white hover:bg-blue-800 active:scale-[0.99] transition disabled:opacity-60 cursor-pointer"
          >
            <RefreshCw className={`h-4 w-4 ${checking ? 'animate-spin' : ''}`} />
            {checking ? 'Checking Supabase…' : 'Test & Reconnect'}
          </button>
          <button
            onClick={onClose}
            className="inline-flex items-center justify-center min-h-[48px] rounded-xl border border-slate-300 bg-white px-5 text-sm font-semibold text-slate-700 hover:bg-slate-100 transition cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
