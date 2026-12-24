import { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, AlertCircle, Info, X, Loader2 } from 'lucide-react';
import type {
  AdminUser,
  AppDatabaseState,
  DataSourceMode,
  SessionUser,
  Teacher,
} from './types';
import {
  detectDataSource,
  fetchAllData,
  subscribeToRealtimeChanges,
} from './lib/dataService';
import { createInitialDemoState } from './lib/demoData';
import { LoginView } from './components/LoginView';
import { TeacherPanel } from './components/TeacherPanel';
import { AdminPanel } from './components/AdminPanel';
import { SetupSqlModal } from './components/SetupSqlModal';

interface ToastState {
  id: number;
  message: string;
  tone: 'success' | 'error' | 'info';
}

const SESSION_KEY = 'exam_office_session_v1';

export default function App() {
  const [mode, setMode] = useState<DataSourceMode>('checking');
  const [modeReason, setModeReason] = useState<string | undefined>();
  const [db, setDb] = useState<AppDatabaseState>(createInitialDemoState);
  const [session, setSession] = useState<SessionUser | null>(() => {
    try {
      const raw = sessionStorage.getItem(SESSION_KEY);
      return raw ? (JSON.parse(raw) as SessionUser) : null;
    } catch {
      return null;
    }
  });
  const [setupOpen, setSetupOpen] = useState(false);
  const [toast, setToast] = useState<ToastState | null>(null);

  const notify = useCallback(
    (message: string, tone: 'success' | 'error' | 'info' = 'info') => {
      const id = Date.now();
      setToast({ id, message, tone });
      window.setTimeout(() => {
        setToast((cur) => (cur?.id === id ? null : cur));
      }, 3600);
    },
    []
  );

  const initializeConnection = useCallback(async () => {
    const result = await detectDataSource();
    setMode(result.mode);
    setModeReason(result.reason);
    const data = await fetchAllData(result.mode);
    setDb(data);
    if (result.mode === 'supabase') {
      notify('Connected to live Supabase database!', 'success');
    }
  }, [notify]);

  useEffect(() => {
    initializeConnection();
  }, [initializeConnection]);

  // Live Realtime updates (Supabase postgres_changes or localStorage sync across tabs)
  const refreshData = useCallback(async () => {
    if (mode === 'checking') return;
    try {
      const data = await fetchAllData(mode);
      setDb(data);
    } catch {
      // keep existing state on transient hiccup
    }
  }, [mode]);

  useEffect(() => {
    if (mode === 'checking') return;
    return subscribeToRealtimeChanges(mode, () => {
      refreshData();
    });
  }, [mode, refreshData]);

  function handleTeacherLogin(teacher: Teacher) {
    const next: SessionUser = { role: 'teacher', teacher };
    setSession(next);
    sessionStorage.setItem(SESSION_KEY, JSON.stringify(next));
    notify(`Welcome, ${teacher.full_name}`, 'success');
  }

  function handleAdminLogin(admin: AdminUser) {
    const next: SessionUser = { role: 'admin', admin };
    setSession(next);
    sessionStorage.setItem(SESSION_KEY, JSON.stringify(next));
    notify(`Signed in as ${admin.full_name}`, 'success');
  }

  function handleLogout() {
    setSession(null);
    sessionStorage.removeItem(SESSION_KEY);
  }

  if (mode === 'checking') {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center gap-3 p-6 text-slate-600">
        <Loader2 className="h-8 w-8 animate-spin text-blue-700" />
        <p className="text-sm font-semibold">Connecting to Online Exam Office…</p>
      </div>
    );
  }

  return (
    <>
      {!session ? (
        <LoginView
          mode={mode}
          settings={db.settings}
          onTeacherLogin={handleTeacherLogin}
          onAdminLogin={handleAdminLogin}
          onOpenSetup={() => setSetupOpen(true)}
        />
      ) : session.role === 'teacher' && session.teacher ? (
        <TeacherPanel
          mode={mode}
          teacher={
            db.teachers.find((t) => t.id === session.teacher?.id) ||
            session.teacher
          }
          db={db}
          onDataUpdated={setDb}
          onLogout={handleLogout}
          onOpenSetup={() => setSetupOpen(true)}
          onNotify={notify}
        />
      ) : session.role === 'admin' && session.admin ? (
        <AdminPanel
          mode={mode}
          admin={session.admin}
          db={db}
          onDataUpdated={setDb}
          onRefresh={refreshData}
          onLogout={handleLogout}
          onOpenSetup={() => setSetupOpen(true)}
          onNotify={notify}
        />
      ) : null}

      <SetupSqlModal
        isOpen={setupOpen}
        onClose={() => setSetupOpen(false)}
        mode={mode}
        reason={modeReason}
        onRetryConnection={initializeConnection}
      />

      {/* Toast Notification */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className={`fixed top-4 right-4 left-4 sm:left-auto sm:max-w-sm z-[60] no-print flex items-start gap-2.5 rounded-2xl border p-4 shadow-xl text-sm font-semibold animate-fade-up ${
            toast.tone === 'success'
              ? 'bg-emerald-900 text-white border-emerald-700'
              : toast.tone === 'error'
              ? 'bg-rose-900 text-white border-rose-700'
              : 'bg-slate-900 text-white border-slate-700'
          }`}
        >
          {toast.tone === 'success' ? (
            <CheckCircle2 className="h-5 w-5 text-emerald-400 shrink-0 mt-0.5" />
          ) : toast.tone === 'error' ? (
            <AlertCircle className="h-5 w-5 text-rose-300 shrink-0 mt-0.5" />
          ) : (
            <Info className="h-5 w-5 text-blue-300 shrink-0 mt-0.5" />
          )}
          <span className="flex-1">{toast.message}</span>
          <button
            onClick={() => setToast(null)}
            className="text-white/70 hover:text-white cursor-pointer"
            aria-label="Dismiss notification"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}
    </>
  );
}
