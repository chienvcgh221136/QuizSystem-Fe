import React, { useEffect } from 'react';
import { CheckCircle2, AlertCircle, AlertTriangle, Info, X } from 'lucide-react';

export type ToastVariant = 'success' | 'error' | 'warning' | 'info';

export interface ToastData {
  id?: string | number;
  variant?: ToastVariant;
  title?: string;
  message: string;
  duration?: number;
}

export interface ToastProps {
  variant?: ToastVariant;
  title?: string;
  message: string;
  duration?: number;
  onClose?: () => void;
  className?: string;
}

const TOAST_STYLES: Record<
  ToastVariant,
  {
    container: string;
    icon: string;
    title: string;
    message: string;
    Icon: typeof Info;
  }
> = {
  success: {
    container: 'bg-emerald-50 border-emerald-200',
    icon: 'text-emerald-700',
    title: 'text-emerald-950',
    message: 'text-emerald-900',
    Icon: CheckCircle2,
  },
  error: {
    container: 'bg-red-50 border-red-200',
    icon: 'text-red-600',
    title: 'text-red-950',
    message: 'text-red-900',
    Icon: AlertCircle,
  },
  warning: {
    container: 'bg-amber-50 border-amber-200',
    icon: 'text-amber-700',
    title: 'text-amber-950',
    message: 'text-amber-900',
    Icon: AlertTriangle,
  },
  info: {
    container: 'bg-blue-50 border-blue-200',
    icon: 'text-blue-700',
    title: 'text-blue-950',
    message: 'text-blue-900',
    Icon: Info,
  },
};

export const Toast: React.FC<ToastProps> = ({
  variant = 'info',
  title,
  message,
  duration = 0,
  onClose,
  className = '',
}) => {
  const styles = TOAST_STYLES[variant];
  const { Icon } = styles;

  useEffect(() => {
    if (!duration || duration <= 0 || !onClose) return;
    const timer = window.setTimeout(onClose, duration);
    return () => window.clearTimeout(timer);
  }, [duration, onClose]);

  const isAssertive = variant === 'error' || variant === 'warning';

  return (
    <div
      role={isAssertive ? 'alert' : 'status'}
      aria-live={isAssertive ? 'assertive' : 'polite'}
      className={`pointer-events-auto flex items-start gap-3 px-4 py-3 rounded-xl border shadow-lg animate-in fade-in slide-in-from-bottom-5 ${styles.container} ${className}`}
    >
      <Icon size={18} className={`${styles.icon} shrink-0 mt-0.5`} aria-hidden="true" />
      <div className="min-w-0 flex-1">
        {title && <p className={`text-xs font-bold ${styles.title} mb-0.5`}>{title}</p>}
        <p className={`text-xs sm:text-[13px] font-medium leading-relaxed break-words ${styles.message}`}>
          {message}
        </p>
      </div>
      {onClose && (
        <button
          type="button"
          onClick={onClose}
          aria-label="Đóng thông báo"
          className="w-7 h-7 rounded-lg flex items-center justify-center text-slate-500 hover:text-slate-800 hover:bg-black/5 transition-colors shrink-0 -mr-1 -mt-0.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
        >
          <X size={14} aria-hidden="true" />
        </button>
      )}
    </div>
  );
};

export interface ToastContainerProps {
  toasts: ToastData[];
  onDismiss: (id: string | number) => void;
  className?: string;
}

export const ToastContainer: React.FC<ToastContainerProps> = ({
  toasts,
  onDismiss,
  className = '',
}) => {
  if (toasts.length === 0) return null;

  return (
    <div
      aria-label="Thông báo hệ thống"
      className={`fixed top-4 right-4 z-50 w-[calc(100vw-2rem)] sm:w-96 flex flex-col gap-2 pointer-events-none ${className}`}
    >
      {toasts.map((toast, idx) => {
        const key = toast.id ?? idx;
        return (
          <Toast
            key={key}
            variant={toast.variant}
            title={toast.title}
            message={toast.message}
            duration={toast.duration}
            onClose={() => onDismiss(key)}
          />
        );
      })}
    </div>
  );
};
