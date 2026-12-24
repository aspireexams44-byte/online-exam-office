import { useState } from 'react';
import {
  BookOpen,
  ShieldCheck,
  Eye,
  EyeOff,
  LogIn,
  Database,
  AlertCircle,
  GraduationCap,
  ChevronRight,
} from 'lucide-react';
import type { AdminUser, DataSourceMode, ExamSettings, Role, Teacher } from '../types';
import { loginAdmin, loginTeacher } from '../lib/dataService';

interface LoginViewProps {
  mode: DataSourceMode;
  settings: ExamSettings;
  onTeacherLogin: (teacher: Teacher) => void;
  onAdminLogin: (admin: AdminUser) => void;
  onOpenSetup: () => void;
}

export function LoginView({
  mode,
  settings,
  onTeacherLogin,
  onAdminLogin,
  onOpenSetup,
}: LoginViewProps) {
  const [role, setRole] = useState<Role>('teacher');
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      if (role === 'teacher') {
        const teacher = await loginTeacher(mode, identifier, password);
        onTeacherLogin(teacher);
      } else {
        const admin = await loginAdmin(mode, identifier, password);
        onAdminLogin(admin);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Login failed. Please try again.');
    } finally {
      setLoading(false);
    }
  }

  function fillDemo(nextRole: Role, id: string, pass: string) {
    setRole(nextRole);
    setIdentifier(id);
    setPassword(pass);
    setError('');
  }

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      {/* Top Institution Bar */}
      <header className="w-full bg-slate-900 text-white border-b border-slate-800">
        <div className="mx-auto max-w-5xl px-4 py-3.5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-600 text-white shadow-sm">
              <GraduationCap className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-bold leading-tight truncate">
                {settings.institution_name}
              </p>
              <p className="text-xs text-slate-300 truncate">
                {settings.exam_title}
              </p>
            </div>
          </div>

          <button
            onClick={onOpenSetup}
            className={`shrink-0 inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
              mode === 'supabase'
                ? 'bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-400/30 hover:bg-emerald-500/25'
                : 'bg-amber-500/15 text-amber-200 ring-1 ring-amber-400/30 hover:bg-amber-500/25'
            }`}
          >
            <Database className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">
              {mode === 'supabase' ? 'Supabase Live' : 'Demo Mode · Setup SQL'}
            </span>
            <span className="sm:hidden">
              {mode === 'supabase' ? 'Live' : 'SQL'}
            </span>
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 flex items-center justify-center px-4 py-8 sm:py-12">
        <div className="w-full max-w-md space-y-6 animate-fade-up">
          <div className="text-center space-y-2">
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900">
              Online Exam Office
            </h1>
            <p className="text-sm text-slate-600">
              Sign in to enter subject marks or manage live examination results.
            </p>
          </div>

          {/* Login Card */}
          <div className="rounded-2xl bg-white border border-slate-200 shadow-sm overflow-hidden">
            {/* Role Switcher Tabs — large mobile buttons */}
            <div className="grid grid-cols-2 p-1.5 bg-slate-100 border-b border-slate-200 gap-1.5">
              <button
                type="button"
                id="tab-teacher-login"
                onClick={() => {
                  setRole('teacher');
                  setIdentifier('');
                  setPassword('');
                  setError('');
                }}
                className={`min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl text-sm font-semibold transition cursor-pointer ${
                  role === 'teacher'
                    ? 'bg-white text-slate-900 shadow-xs ring-1 ring-slate-200'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <BookOpen className="h-4 w-4 text-blue-700" />
                Teacher
              </button>
              <button
                type="button"
                id="tab-admin-login"
                onClick={() => {
                  setRole('admin');
                  setIdentifier('');
                  setPassword('');
                  setError('');
                }}
                className={`min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl text-sm font-semibold transition cursor-pointer ${
                  role === 'admin'
                    ? 'bg-white text-slate-900 shadow-xs ring-1 ring-slate-200'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <ShieldCheck className="h-4 w-4 text-emerald-700" />
                Admin
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-5 sm:p-6 space-y-4">
              {error && (
                <div
                  role="alert"
                  className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-sm text-rose-800"
                >
                  <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-rose-600" />
                  <span>{error}</span>
                </div>
              )}

              <div className="space-y-1.5">
                <label
                  htmlFor="login-identifier"
                  className="block text-sm font-semibold text-slate-800"
                >
                  {role === 'teacher' ? 'Teacher ID' : 'Admin Username'}
                </label>
                <input
                  id="login-identifier"
                  type="text"
                  autoComplete="username"
                  required
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder={role === 'teacher' ? 'e.g. T-101' : 'e.g. admin'}
                  className="w-full min-h-[52px] rounded-xl border border-slate-300 bg-white px-4 text-base text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20 transition"
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="login-password"
                  className="block text-sm font-semibold text-slate-800"
                >
                  Password
                </label>
                <div className="relative">
                  <input
                    id="login-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter password"
                    className="w-full min-h-[52px] rounded-xl border border-slate-300 bg-white pl-4 pr-12 text-base text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20 transition"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute right-2 top-1/2 -translate-y-1/2 flex h-10 w-10 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-800 cursor-pointer"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                  >
                    {showPassword ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                id="btn-login-submit"
                disabled={loading}
                className={`w-full min-h-[54px] inline-flex items-center justify-center gap-2 rounded-xl px-5 text-base font-bold text-white shadow-xs transition active:scale-[0.99] disabled:opacity-60 cursor-pointer ${
                  role === 'teacher'
                    ? 'bg-blue-700 hover:bg-blue-800'
                    : 'bg-slate-900 hover:bg-slate-800'
                }`}
              >
                <LogIn className="h-5 w-5" />
                {loading
                  ? 'Signing in…'
                  : role === 'teacher'
                  ? 'Sign In to Teacher Panel'
                  : 'Sign In to Admin Panel'}
              </button>
            </form>
          </div>

          {/* Quick-fill Test Credentials Panel */}
          <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3">
            <div className="flex items-center justify-between">
              <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Quick Access Accounts
              </p>
              {mode === 'demo' && (
                <button
                  onClick={onOpenSetup}
                  className="text-xs font-semibold text-blue-700 hover:underline cursor-pointer"
                >
                  Connect Supabase →
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 gap-2">
              <button
                type="button"
                onClick={() => fillDemo('teacher', 'T-101', 'pass123')}
                className="w-full min-h-[46px] flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-left hover:bg-blue-50 hover:border-blue-200 transition cursor-pointer"
              >
                <div>
                  <p className="text-sm font-semibold text-slate-900">
                    Teacher · T-101 <span className="font-normal text-slate-500">(Math Draft)</span>
                  </p>
                  <p className="text-xs text-slate-500">Grade 10-A · Mathematics · pass123</p>
                </div>
                <ChevronRight className="h-4 w-4 text-slate-400" />
              </button>

              <button
                type="button"
                onClick={() => fillDemo('teacher', 'T-102', 'pass123')}
                className="w-full min-h-[46px] flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-left hover:bg-blue-50 hover:border-blue-200 transition cursor-pointer"
              >
                <div>
                  <p className="text-sm font-semibold text-slate-900">
                    Teacher · T-102 <span className="font-normal text-slate-500">(Physics Locked)</span>
                  </p>
                  <p className="text-xs text-slate-500">Grade 10-A · Physics · pass123</p>
                </div>
                <ChevronRight className="h-4 w-4 text-slate-400" />
              </button>

              <button
                type="button"
                onClick={() => fillDemo('admin', 'admin', 'admin123')}
                className="w-full min-h-[46px] flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-left hover:bg-emerald-50 hover:border-emerald-200 transition cursor-pointer"
              >
                <div>
                  <p className="text-sm font-semibold text-slate-900">
                    Admin · admin
                  </p>
                  <p className="text-xs text-slate-500">Exam Controller Panel · admin123</p>
                </div>
                <ChevronRight className="h-4 w-4 text-slate-400" />
              </button>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
