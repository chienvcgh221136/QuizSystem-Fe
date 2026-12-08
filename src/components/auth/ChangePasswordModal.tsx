import React, { useId, useState } from 'react';
import axios from 'axios';
import { AlertCircle, Check, Eye, EyeOff, KeyRound, Loader2, Lock } from 'lucide-react';
import { authApi } from '../../api/services';
import { Modal } from '../ui';

const MIN_PASSWORD_LENGTH = 6;
const MAX_PASSWORD_UTF8_BYTES = 72;

export interface ChangePasswordModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

const getUtf8ByteLength = (value: string): number => new TextEncoder().encode(value).length;

const isSafeDisplayMessage = (msg: string): boolean => {
  const trimmed = msg.trim();
  if (!trimmed || trimmed.length > 300) return false;
  if (trimmed.includes('\n   at ') || trimmed.includes('Exception:')) return false;
  return true;
};

const extractChangePasswordError = (err: unknown): string => {
  if (!axios.isAxiosError(err)) {
    return 'Đã xảy ra lỗi không mong muốn. Vui lòng thử lại.';
  }

  if (!err.response) {
    return 'Không thể kết nối tới máy chủ. Vui lòng kiểm tra mạng và thử lại.';
  }

  const { status, data } = err.response;

  if (status === 401) {
    return 'Phiên đăng nhập không hợp lệ hoặc tài khoản không còn hoạt động.';
  }

  if (status === 429) {
    const serverMsg = (data as { message?: unknown } | undefined)?.message;
    if (typeof serverMsg === 'string' && isSafeDisplayMessage(serverMsg)) {
      return serverMsg.trim();
    }
    return 'Bạn đã thực hiện quá nhiều lần thử. Vui lòng thử lại sau.';
  }

  if (status >= 500) {
    return 'Hệ thống đang gặp sự cố. Vui lòng thử lại sau.';
  }

  if (status === 400) {
    if (typeof data === 'string' && isSafeDisplayMessage(data)) {
      return data.trim();
    }
    if (data && typeof data === 'object') {
      const record = data as { message?: unknown; errors?: Record<string, unknown> };
      if (typeof record.message === 'string' && isSafeDisplayMessage(record.message)) {
        return record.message.trim();
      }
      if (record.errors && typeof record.errors === 'object') {
        for (const messages of Object.values(record.errors)) {
          if (Array.isArray(messages)) {
            const firstMsg = messages.find((m) => typeof m === 'string' && isSafeDisplayMessage(m));
            if (typeof firstMsg === 'string') {
              return firstMsg.trim();
            }
          }
        }
      }
    }
    return 'Dữ liệu không hợp lệ hoặc mật khẩu hiện tại không đúng.';
  }

  return 'Không thể đổi mật khẩu. Vui lòng thử lại.';
};

const ChangePasswordModal: React.FC<ChangePasswordModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
}) => {
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState<{
    currentPassword?: string;
    newPassword?: string;
    confirmPassword?: string;
  }>({});

  const currentId = useId();
  const newId = useId();
  const confirmId = useId();

  const resetFormState = () => {
    setCurrentPassword('');
    setNewPassword('');
    setConfirmPassword('');
    setShowCurrent(false);
    setShowNew(false);
    setShowConfirm(false);
    setError('');
    setFieldErrors({});
  };

  const handleSafeClose = () => {
    if (loading) return;
    resetFormState();
    onClose();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading) return;

    const nextFieldErrors: {
      currentPassword?: string;
      newPassword?: string;
      confirmPassword?: string;
    } = {};

    if (!currentPassword) {
      nextFieldErrors.currentPassword = 'Vui lòng nhập mật khẩu hiện tại.';
    }

    if (!newPassword) {
      nextFieldErrors.newPassword = 'Vui lòng nhập mật khẩu mới.';
    } else if (!newPassword.trim()) {
      nextFieldErrors.newPassword = 'Mật khẩu mới không được chỉ chứa khoảng trắng.';
    } else if (newPassword.length < MIN_PASSWORD_LENGTH) {
      nextFieldErrors.newPassword = `Mật khẩu mới phải có ít nhất ${MIN_PASSWORD_LENGTH} ký tự.`;
    } else if (getUtf8ByteLength(newPassword) > MAX_PASSWORD_UTF8_BYTES) {
      nextFieldErrors.newPassword = `Mật khẩu mới không được vượt quá ${MAX_PASSWORD_UTF8_BYTES} byte UTF-8.`;
    } else if (currentPassword && newPassword === currentPassword) {
      nextFieldErrors.newPassword = 'Mật khẩu mới phải khác mật khẩu hiện tại.';
    }

    if (!confirmPassword) {
      nextFieldErrors.confirmPassword = 'Vui lòng xác nhận mật khẩu mới.';
    } else if (newPassword !== confirmPassword) {
      nextFieldErrors.confirmPassword = 'Mật khẩu xác nhận không khớp.';
    }

    if (
      nextFieldErrors.currentPassword ||
      nextFieldErrors.newPassword ||
      nextFieldErrors.confirmPassword
    ) {
      setFieldErrors(nextFieldErrors);
      setError('Vui lòng kiểm tra lại thông tin đã nhập.');
      return;
    }

    setFieldErrors({});
    setError('');
    setLoading(true);
    try {
      await authApi.changePassword({
        currentPassword,
        newPassword,
        confirmPassword,
      });
      resetFormState();
      onSuccess();
      onClose();
    } catch (err) {
      setError(extractChangePasswordError(err));
    } finally {
      setLoading(false);
    }
  };

  const newPasswordBytes = getUtf8ByteLength(newPassword);

  return (
    <Modal
      isOpen={isOpen}
      onClose={handleSafeClose}
      title="Đổi mật khẩu"
      subtitle="Nên đổi sang mật khẩu riêng để bảo vệ tài khoản của bạn"
      size="md"
      headerIcon={<KeyRound size={20} aria-hidden="true" />}
      closeOnBackdrop={!loading}
      closeOnEsc={!loading}
      showCloseButton={!loading}
    >
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        {error && (
          <div
            role="alert"
            aria-live="assertive"
            className="flex items-start gap-2.5 p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-800 text-xs font-semibold"
          >
            <AlertCircle size={16} className="shrink-0 mt-0.5 text-red-600" aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}

        {/* Mật khẩu hiện tại */}
        <div className="space-y-1.5">
          <label
            htmlFor={currentId}
            className="block text-xs font-bold text-slate-700 uppercase tracking-wider"
          >
            Mật khẩu hiện tại
          </label>
          <div className="relative">
            <Lock
              size={15}
              aria-hidden="true"
              className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
            />
            <input
              id={currentId}
              type={showCurrent ? 'text' : 'password'}
              autoComplete="current-password"
              disabled={loading}
              aria-invalid={Boolean(fieldErrors.currentPassword)}
              value={currentPassword}
              onChange={(e) => {
                setCurrentPassword(e.target.value);
                if (fieldErrors.currentPassword) {
                  setFieldErrors((prev) => ({ ...prev, currentPassword: undefined }));
                }
                if (error) setError('');
              }}
              placeholder="Nhập mật khẩu hiện tại..."
              className={`w-full pl-10 pr-11 py-2.5 bg-surface-bg border rounded-xl text-sm text-slate-900 placeholder:text-slate-400 focus:bg-surface-card focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/20 disabled:opacity-60 ${
                fieldErrors.currentPassword
                  ? 'border-red-400 focus:border-red-500'
                  : 'border-surface-border focus:border-primary'
              }`}
            />
            <button
              type="button"
              disabled={loading}
              onClick={() => setShowCurrent((prev) => !prev)}
              aria-label={showCurrent ? 'Ẩn mật khẩu hiện tại' : 'Hiện mật khẩu hiện tại'}
              className="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-lg flex items-center justify-center text-slate-500 hover:text-slate-800 hover:bg-surface-muted transition-colors disabled:opacity-50"
            >
              {showCurrent ? <EyeOff size={15} aria-hidden="true" /> : <Eye size={15} aria-hidden="true" />}
            </button>
          </div>
          {fieldErrors.currentPassword && (
            <p className="text-xs font-semibold text-red-600">{fieldErrors.currentPassword}</p>
          )}
        </div>

        {/* Mật khẩu mới */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <label
              htmlFor={newId}
              className="block text-xs font-bold text-slate-700 uppercase tracking-wider"
            >
              Mật khẩu mới
            </label>
            <span
              className={`text-[11px] font-medium ${
                newPasswordBytes > MAX_PASSWORD_UTF8_BYTES ? 'text-red-600 font-bold' : 'text-slate-500'
              }`}
            >
              {newPasswordBytes}/{MAX_PASSWORD_UTF8_BYTES} byte
            </span>
          </div>
          <div className="relative">
            <Lock
              size={15}
              aria-hidden="true"
              className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
            />
            <input
              id={newId}
              type={showNew ? 'text' : 'password'}
              autoComplete="new-password"
              disabled={loading}
              aria-invalid={Boolean(fieldErrors.newPassword)}
              value={newPassword}
              onChange={(e) => {
                setNewPassword(e.target.value);
                if (fieldErrors.newPassword) {
                  setFieldErrors((prev) => ({ ...prev, newPassword: undefined }));
                }
                if (error) setError('');
              }}
              placeholder="Tối thiểu 6 ký tự..."
              className={`w-full pl-10 pr-11 py-2.5 bg-surface-bg border rounded-xl text-sm text-slate-900 placeholder:text-slate-400 focus:bg-surface-card focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/20 disabled:opacity-60 ${
                fieldErrors.newPassword
                  ? 'border-red-400 focus:border-red-500'
                  : 'border-surface-border focus:border-primary'
              }`}
            />
            <button
              type="button"
              disabled={loading}
              onClick={() => setShowNew((prev) => !prev)}
              aria-label={showNew ? 'Ẩn mật khẩu mới' : 'Hiện mật khẩu mới'}
              className="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-lg flex items-center justify-center text-slate-500 hover:text-slate-800 hover:bg-surface-muted transition-colors disabled:opacity-50"
            >
              {showNew ? <EyeOff size={15} aria-hidden="true" /> : <Eye size={15} aria-hidden="true" />}
            </button>
          </div>
          {fieldErrors.newPassword && (
            <p className="text-xs font-semibold text-red-600">{fieldErrors.newPassword}</p>
          )}
        </div>

        {/* Xác nhận mật khẩu mới */}
        <div className="space-y-1.5">
          <label
            htmlFor={confirmId}
            className="block text-xs font-bold text-slate-700 uppercase tracking-wider"
          >
            Xác nhận mật khẩu mới
          </label>
          <div className="relative">
            <Lock
              size={15}
              aria-hidden="true"
              className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
            />
            <input
              id={confirmId}
              type={showConfirm ? 'text' : 'password'}
              autoComplete="new-password"
              disabled={loading}
              aria-invalid={Boolean(fieldErrors.confirmPassword)}
              value={confirmPassword}
              onChange={(e) => {
                setConfirmPassword(e.target.value);
                if (fieldErrors.confirmPassword) {
                  setFieldErrors((prev) => ({ ...prev, confirmPassword: undefined }));
                }
                if (error) setError('');
              }}
              placeholder="Nhập lại mật khẩu mới..."
              className={`w-full pl-10 pr-11 py-2.5 bg-surface-bg border rounded-xl text-sm text-slate-900 placeholder:text-slate-400 focus:bg-surface-card focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/20 disabled:opacity-60 ${
                fieldErrors.confirmPassword
                  ? 'border-red-400 focus:border-red-500'
                  : 'border-surface-border focus:border-primary'
              }`}
            />
            <button
              type="button"
              disabled={loading}
              onClick={() => setShowConfirm((prev) => !prev)}
              aria-label={showConfirm ? 'Ẩn mật khẩu xác nhận' : 'Hiện mật khẩu xác nhận'}
              className="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-lg flex items-center justify-center text-slate-500 hover:text-slate-800 hover:bg-surface-muted transition-colors disabled:opacity-50"
            >
              {showConfirm ? <EyeOff size={15} aria-hidden="true" /> : <Eye size={15} aria-hidden="true" />}
            </button>
          </div>
          {fieldErrors.confirmPassword && (
            <p className="text-xs font-semibold text-red-600">{fieldErrors.confirmPassword}</p>
          )}
        </div>

        <div className="pt-2 flex flex-col-reverse sm:flex-row gap-2.5">
          <button
            type="button"
            disabled={loading}
            onClick={handleSafeClose}
            className="flex-1 px-4 py-2.5 border border-surface-border text-slate-700 font-bold rounded-xl hover:bg-surface-muted transition-colors text-sm disabled:opacity-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
          >
            Hủy
          </button>
          <button
            type="submit"
            disabled={loading}
            className="flex-1 bg-primary text-white px-4 py-2.5 rounded-xl font-bold hover:bg-primary-dark transition-colors text-sm disabled:opacity-50 flex items-center justify-center gap-2 shadow-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
          >
            {loading ? (
              <>
                <Loader2 size={16} className="animate-spin" aria-hidden="true" />
                <span>Đang lưu...</span>
              </>
            ) : (
              <>
                <Check size={16} aria-hidden="true" />
                <span>Lưu mật khẩu mới</span>
              </>
            )}
          </button>
        </div>
      </form>
    </Modal>
  );
};

export default ChangePasswordModal;
