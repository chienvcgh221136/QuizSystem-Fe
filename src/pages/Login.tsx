import React, { useId, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import { useAuth } from '../context/auth-context';
import { BookOpen, Lock, User, AlertCircle, Eye, EyeOff } from 'lucide-react';

const getLoginErrorMessage = (err: unknown): string => {
  if (axios.isAxiosError(err)) {
    if (!err.response) {
      return 'Không thể kết nối tới máy chủ. Vui lòng kiểm tra mạng và thử lại.';
    }
    const status = err.response.status;
    const serverMsg = (err.response.data as { message?: string } | undefined)?.message;
    if (status === 429) {
      return serverMsg || 'Bạn đã thử đăng nhập quá nhiều lần. Vui lòng thử lại sau ít phút.';
    }
    if (status >= 500) {
      return 'Hệ thống đang gặp sự cố. Vui lòng thử lại sau.';
    }
    if (status === 400 || status === 401) {
      return serverMsg || 'Sai tài khoản hoặc mật khẩu. Vui lòng thử lại.';
    }
  }
  return 'Sai tài khoản hoặc mật khẩu. Vui lòng thử lại.';
};

const LoginPage: React.FC = () => {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState<{ username?: string; password?: string }>({});
  const [loading, setLoading] = useState(false);
  const { login } = useAuth();
  const navigate = useNavigate();

  const usernameId = useId();
  const passwordId = useId();
  const usernameErrorId = useId();
  const passwordErrorId = useId();
  const errorAlertId = useId();

  const usernameRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const nextFieldErrors: { username?: string; password?: string } = {};
    if (!username.trim()) {
      nextFieldErrors.username = 'Vui lòng nhập tên đăng nhập.';
    }
    if (!password) {
      nextFieldErrors.password = 'Vui lòng nhập mật khẩu.';
    }

    if (nextFieldErrors.username || nextFieldErrors.password) {
      setFieldErrors(nextFieldErrors);
      setError('Vui lòng nhập đầy đủ thông tin.');
      if (nextFieldErrors.username) {
        usernameRef.current?.focus();
      } else {
        passwordRef.current?.focus();
      }
      return;
    }

    setFieldErrors({});
    setError('');
    setLoading(true);
    try {
      const loggedInUser = await login(username.trim(), password);
      navigate(loggedInUser.role === 'Admin' ? '/admin/dashboard' : '/user/dashboard', { replace: true });
    } catch (err) {
      setError(getLoginErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="min-h-screen bg-gradient-to-br from-sidebar via-primary to-primary-mid flex items-center justify-center p-4 sm:p-6 relative overflow-hidden">
      {/* Background decorations */}
      <div aria-hidden="true" className="absolute w-[500px] h-[500px] rounded-full bg-white/5 -top-48 -right-24 blur-3xl pointer-events-none" />
      <div aria-hidden="true" className="absolute w-[400px] h-[400px] rounded-full bg-white/5 -bottom-24 -left-12 blur-3xl pointer-events-none" />

      <div className="w-full max-w-[420px] bg-surface-card rounded-3xl sm:rounded-[2rem] shadow-2xl overflow-hidden relative z-10 p-6 sm:p-10">
        <div className="flex flex-col items-center mb-8">
          <div className="w-16 h-16 rounded-2xl bg-primary-light flex items-center justify-center text-primary mb-5 shadow-sm border border-primary/15">
            <BookOpen size={32} aria-hidden="true" />
          </div>
          <h1 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">Đăng nhập</h1>
          <p className="text-sm font-semibold text-slate-600 mt-2">Chào mừng bạn trở lại QuizChat</p>
        </div>

        {error && (
          <div
            id={errorAlertId}
            role="alert"
            aria-live="assertive"
            className="flex items-center gap-3 bg-red-50 border border-red-200 text-red-700 text-[13px] font-bold px-4 py-3.5 rounded-xl mb-6 animate-shake"
          >
            <AlertCircle size={16} className="flex-shrink-0" aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-5">
          <div className="flex flex-col gap-1.5">
            <label
              htmlFor={usernameId}
              className="text-xs font-bold text-slate-700 uppercase tracking-wider ml-1"
            >
              Tên đăng nhập
            </label>
            <div className="relative group">
              <User
                size={16}
                aria-hidden="true"
                className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-500 group-focus-within:text-primary transition-colors pointer-events-none"
              />
              <input
                ref={usernameRef}
                id={usernameId}
                type="text"
                name="username"
                autoComplete="username"
                required
                disabled={loading}
                aria-invalid={Boolean(fieldErrors.username || error)}
                aria-describedby={
                  fieldErrors.username
                    ? usernameErrorId
                    : error
                      ? errorAlertId
                      : undefined
                }
                placeholder="Nhập tên đăng nhập..."
                value={username}
                onChange={e => {
                  setUsername(e.target.value);
                  if (fieldErrors.username) setFieldErrors(prev => ({ ...prev, username: undefined }));
                  if (error) setError('');
                }}
                className={`w-full pl-11 pr-4 py-3.5 border-2 rounded-2xl text-sm font-semibold text-slate-900 bg-surface-bg focus:bg-surface-card transition-all placeholder:text-slate-400 focus:outline-none focus-visible:ring-4 focus-visible:ring-primary/15 disabled:opacity-60 ${
                  fieldErrors.username
                    ? 'border-red-400 focus:border-red-500'
                    : 'border-surface-border focus:border-primary'
                }`}
              />
            </div>
            {fieldErrors.username && (
              <p id={usernameErrorId} className="text-xs font-semibold text-red-600 ml-1">
                {fieldErrors.username}
              </p>
            )}
          </div>

          <div className="flex flex-col gap-1.5">
            <label
              htmlFor={passwordId}
              className="text-xs font-bold text-slate-700 uppercase tracking-wider ml-1"
            >
              Mật khẩu
            </label>
            <div className="relative group">
              <Lock
                size={16}
                aria-hidden="true"
                className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-500 group-focus-within:text-primary transition-colors pointer-events-none"
              />
              <input
                ref={passwordRef}
                id={passwordId}
                type={showPassword ? 'text' : 'password'}
                name="password"
                autoComplete="current-password"
                required
                disabled={loading}
                aria-invalid={Boolean(fieldErrors.password || error)}
                aria-describedby={
                  fieldErrors.password
                    ? passwordErrorId
                    : error
                      ? errorAlertId
                      : undefined
                }
                placeholder="Nhập mật khẩu..."
                value={password}
                onChange={e => {
                  setPassword(e.target.value);
                  if (fieldErrors.password) setFieldErrors(prev => ({ ...prev, password: undefined }));
                  if (error) setError('');
                }}
                className={`w-full pl-11 pr-12 py-3.5 border-2 rounded-2xl text-sm font-semibold text-slate-900 bg-surface-bg focus:bg-surface-card transition-all placeholder:text-slate-400 focus:outline-none focus-visible:ring-4 focus-visible:ring-primary/15 disabled:opacity-60 ${
                  fieldErrors.password
                    ? 'border-red-400 focus:border-red-500'
                    : 'border-surface-border focus:border-primary'
                }`}
              />
              <button
                type="button"
                onClick={() => setShowPassword(prev => !prev)}
                disabled={loading}
                aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                aria-pressed={showPassword}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 w-9 h-9 rounded-xl flex items-center justify-center text-slate-500 hover:text-slate-800 hover:bg-surface-muted transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 disabled:opacity-50"
              >
                {showPassword ? <EyeOff size={16} aria-hidden="true" /> : <Eye size={16} aria-hidden="true" />}
              </button>
            </div>
            {fieldErrors.password && (
              <p id={passwordErrorId} className="text-xs font-semibold text-red-600 ml-1">
                {fieldErrors.password}
              </p>
            )}
          </div>

          <button
            type="submit"
            disabled={loading}
            aria-busy={loading}
            className="mt-4 w-full py-4 bg-gradient-to-r from-primary to-primary-mid hover:from-primary-dark hover:to-primary text-white font-black text-sm rounded-2xl transition-all shadow-xl shadow-primary/20 hover:shadow-2xl hover:-translate-y-0.5 active:scale-[0.98] disabled:opacity-60 disabled:cursor-not-allowed disabled:hover:translate-y-0 flex items-center justify-center gap-2 uppercase tracking-wide focus:outline-none focus-visible:ring-4 focus-visible:ring-primary/30"
          >
            {loading ? (
              <>
                <span
                  aria-hidden="true"
                  className="w-5 h-5 border-2 border-white/40 border-t-white rounded-full animate-spin"
                />
                <span>Đang đăng nhập...</span>
              </>
            ) : 'Bắt đầu ngay'}
          </button>
        </form>

        <div className="mt-10 text-center">
          <p className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
            QuizAI System &copy; {new Date().getFullYear()}
          </p>
        </div>
      </div>
    </main>
  );
};

export default LoginPage;
