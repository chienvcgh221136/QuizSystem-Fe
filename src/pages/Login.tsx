import React, { useEffect, useId, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import axios from 'axios';
import { AlertCircle, AlertTriangle } from 'lucide-react';
import { useAuth } from '../context/auth-context';
import './Login.css';

type FieldName = 'username' | 'password';
type SubmitState = 'idle' | 'busy' | 'ok';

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
  const [focusedField, setFocusedField] = useState<FieldName | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<FieldName, boolean>>>({});
  const [shakingFields, setShakingFields] = useState<Partial<Record<FieldName, boolean>>>({});
  const [error, setError] = useState('');
  const [submitState, setSubmitState] = useState<SubmitState>('idle');
  const [liveMessage, setLiveMessage] = useState('');

  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const exitedExamNotice = Boolean(
    (location.state as { exitedExamNotice?: boolean } | null)?.exitedExamNotice
  );

  const usernameId = useId();
  const passwordId = useId();
  const messageId = useId();

  const usernameRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);
  const shakeRafRef = useRef<number | null>(null);
  const navTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (shakeRafRef.current !== null) {
        window.cancelAnimationFrame(shakeRafRef.current);
      }
      if (navTimerRef.current !== null) {
        window.clearTimeout(navTimerRef.current);
      }
    };
  }, []);

  const triggerShake = (fields: FieldName[]) => {
    if (shakeRafRef.current !== null) {
      window.cancelAnimationFrame(shakeRafRef.current);
    }
    setShakingFields({});
    shakeRafRef.current = window.requestAnimationFrame(() => {
      const next: Partial<Record<FieldName, boolean>> = {};
      fields.forEach((f) => {
        next[f] = true;
      });
      setShakingFields(next);
      shakeRafRef.current = null;
    });
  };

  const clearFieldFeedback = (field: FieldName) => {
    if (fieldErrors.username || fieldErrors.password) {
      setFieldErrors((prev) => {
        // Khi lỗi từ server (cả 2 field đỏ), gõ lại một trong hai sẽ xóa trạng thái lỗi
        if (prev.username && prev.password) return {};
        return { ...prev, [field]: false };
      });
    }
    if (error) {
      setError('');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitState !== 'idle') return;

    const trimmedUsername = username.trim();
    const missingUsername = !trimmedUsername;
    const missingPassword = !password;

    if (missingUsername || missingPassword) {
      const nextErrors: Partial<Record<FieldName, boolean>> = {
        username: missingUsername,
        password: missingPassword,
      };
      const shakeTargets: FieldName[] = [];
      if (missingUsername) shakeTargets.push('username');
      if (missingPassword) shakeTargets.push('password');

      const msg =
        missingUsername && missingPassword
          ? 'Vui lòng nhập tên đăng nhập và mật khẩu.'
          : missingUsername
            ? 'Vui lòng nhập tên đăng nhập.'
            : 'Vui lòng nhập mật khẩu.';

      setFieldErrors(nextErrors);
      setError(msg);
      setLiveMessage('');
      triggerShake(shakeTargets);

      if (missingUsername) {
        usernameRef.current?.focus({ preventScroll: true });
      } else {
        passwordRef.current?.focus({ preventScroll: true });
      }
      return;
    }

    setFocusedField(null);
    setFieldErrors({});
    setShakingFields({});
    setError('');
    setSubmitState('busy');
    setLiveMessage('Đang kiểm tra thông tin đăng nhập...');

    try {
      const { user: loggedInUser, activeExamSession, commit } = await login(
        trimmedUsername,
        password,
        { deferCommit: true }
      );

      setSubmitState('ok');
      setLiveMessage('Đăng nhập thành công.');

      const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      const delayMs = prefersReducedMotion ? 240 : 680;

      navTimerRef.current = window.setTimeout(() => {
        commit();
        if (activeExamSession) {
          navigate(`/user/exam/${activeExamSession.resultId}/${activeExamSession.examId}`, {
            replace: true,
            state: {
              fromLoginRedirect: true,
              exitCount: activeExamSession.exitCount,
            },
          });
          return;
        }
        navigate(loggedInUser.role === 'Admin' ? '/admin/dashboard' : '/user/dashboard', {
          replace: true,
        });
      }, delayMs);
    } catch (err) {
      setSubmitState('idle');
      const errMsg = getLoginErrorMessage(err);
      setError(errMsg);
      setLiveMessage('');

      const isCredentialError =
        axios.isAxiosError(err) &&
        (err.response?.status === 400 || err.response?.status === 401);

      if (isCredentialError) {
        setFieldErrors({ username: true, password: true });
        triggerShake(['username', 'password']);
        passwordRef.current?.focus({ preventScroll: true });
      }
    }
  };

  const isSubmitting = submitState !== 'idle';
  const isUsernameUp = focusedField === 'username' || username.length > 0;
  const isPasswordUp = focusedField === 'password' || password.length > 0;

  return (
    <main className="min-h-screen bg-gradient-to-br from-sidebar via-primary to-primary-mid flex items-center justify-center p-4 sm:p-6 relative overflow-hidden">
      {/* Background decorations */}
      <div
        aria-hidden="true"
        className="absolute w-[500px] h-[500px] rounded-full bg-white/5 -top-48 -right-24 blur-3xl pointer-events-none"
      />
      <div
        aria-hidden="true"
        className="absolute w-[400px] h-[400px] rounded-full bg-white/5 -bottom-24 -left-12 blur-3xl pointer-events-none"
      />

      <div className="qc-u403 w-full max-w-[420px] bg-surface-card rounded-3xl sm:rounded-[2rem] shadow-2xl overflow-hidden relative z-10 p-6 sm:p-10">
        <div className="flex flex-col items-center mb-7">
          <div className="w-16 h-16 rounded-2xl bg-white flex items-center justify-center mb-5 shadow-sm border border-surface-border p-2.5">
            <img src="/logo.png" alt="QuizChat" className="w-full h-full object-contain" />
          </div>
          <h1 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">Đăng nhập</h1>
          <p className="text-sm font-semibold text-slate-600 mt-2">Chào mừng bạn trở lại QuizChat</p>
        </div>

        {exitedExamNotice && !error && (
          <div
            role="status"
            className="flex items-start gap-3 bg-amber-50 border border-amber-200 text-amber-900 text-[13px] font-semibold px-4 py-3.5 rounded-xl mb-5"
          >
            <AlertTriangle size={18} className="flex-shrink-0 mt-0.5 text-amber-600" aria-hidden="true" />
            <span>
              Bạn đã thoát bài thi 1 lần. Đăng nhập lại để tiếp tục bài thi đang làm dở (thoát lần thứ 2 sẽ bị cưỡng chế nộp bài).
            </span>
          </div>
        )}

        <form onSubmit={handleSubmit} noValidate className="qc-u403-form">
          <div
            className={[
              'qc-u403-f',
              isUsernameUp ? 'is-up' : '',
              focusedField === 'username' ? 'is-f' : '',
              fieldErrors.username ? 'is-err' : '',
              shakingFields.username ? 'is-shake' : '',
            ]
              .filter(Boolean)
              .join(' ')}
            onFocus={() => setFocusedField('username')}
            onBlur={(e) => {
              if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
                setFocusedField((prev) => (prev === 'username' ? null : prev));
              }
            }}
            onAnimationEnd={() => setShakingFields((prev) => ({ ...prev, username: false }))}
          >
            <label htmlFor={usernameId}>Tên đăng nhập</label>
            <input
              ref={usernameRef}
              id={usernameId}
              className="qc-u403-in"
              type="text"
              name="username"
              autoComplete="username"
              autoCorrect="off"
              autoCapitalize="none"
              spellCheck={false}
              enterKeyHint="next"
              required
              readOnly={isSubmitting}
              aria-invalid={Boolean(fieldErrors.username)}
              aria-describedby={fieldErrors.username && error ? messageId : undefined}
              value={username}
              onChange={(e) => {
                setUsername(e.target.value);
                clearFieldFeedback('username');
              }}
            />
          </div>

          <div
            className={[
              'qc-u403-f qc-u403-pw',
              isPasswordUp ? 'is-up' : '',
              focusedField === 'password' ? 'is-f' : '',
              fieldErrors.password ? 'is-err' : '',
              shakingFields.password ? 'is-shake' : '',
            ]
              .filter(Boolean)
              .join(' ')}
            onFocus={() => setFocusedField('password')}
            onBlur={(e) => {
              if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
                setFocusedField((prev) => (prev === 'password' ? null : prev));
              }
            }}
            onAnimationEnd={() => setShakingFields((prev) => ({ ...prev, password: false }))}
          >
            <label htmlFor={passwordId}>Mật khẩu</label>
            <input
              ref={passwordRef}
              id={passwordId}
              className="qc-u403-in"
              type={showPassword ? 'text' : 'password'}
              name="password"
              autoComplete="current-password"
              enterKeyHint="done"
              required
              readOnly={isSubmitting}
              aria-invalid={Boolean(fieldErrors.password)}
              aria-describedby={fieldErrors.password && error ? messageId : undefined}
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                clearFieldFeedback('password');
              }}
            />
            <button
              type="button"
              className="qc-u403-eye"
              disabled={isSubmitting}
              aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
              aria-pressed={showPassword}
              onClick={() => setShowPassword((prev) => !prev)}
            >
              <svg viewBox="0 0 20 20" aria-hidden="true">
                <g className="qc-u403-lid">
                  <path d="M2 10s3-5.2 8-5.2S18 10 18 10s-3 5.2-8 5.2S2 10 2 10z" />
                  <circle cx="10" cy="10" r="2.4" />
                </g>
                <g className="qc-u403-lash">
                  <path d="M3 10.4c2 2.4 4.4 3.4 7 3.4s5-1 7-3.4M6 13l-1 1.6M10 14v1.8M14 13l1 1.6" />
                </g>
              </svg>
            </button>
          </div>

          <p
            id={messageId}
            className={`qc-u403-msg ${error ? 'is-on' : ''}`}
            aria-live="polite"
          >
            {error ? (
              <>
                <AlertCircle size={15} className="mt-0.5 flex-shrink-0" aria-hidden="true" />
                <span>{error}</span>
              </>
            ) : null}
          </p>

          <button
            type="submit"
            aria-busy={submitState === 'busy'}
            className={[
              'qc-u403-go',
              submitState === 'busy' ? 'is-busy' : '',
              submitState === 'ok' ? 'is-ok' : '',
            ]
              .filter(Boolean)
              .join(' ')}
          >
            <span>Đăng nhập</span>
            <i aria-hidden="true" />
            <svg viewBox="0 0 22 22" aria-hidden="true">
              <path d="M5.5 11.5l4 4L17 7.5" />
            </svg>
          </button>
        </form>

        <p className="qc-u403-live" role="status" aria-live="polite">
          {liveMessage}
        </p>

        <div className="mt-9 text-center">
          <p className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
            QuizAI System &copy; {new Date().getFullYear()}
          </p>
        </div>
      </div>
    </main>
  );
};

export default LoginPage;
