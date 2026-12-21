import React from 'react';
import { AlertTriangle, HelpCircle, Loader2 } from 'lucide-react';
import { Modal } from './Modal';

export type ConfirmDialogVariant = 'primary' | 'warning' | 'danger';

export interface ConfirmDialogProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => void | Promise<void>;
  title: string;
  description?: React.ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: ConfirmDialogVariant;
  loading?: boolean;
  confirmDisabled?: boolean;
}

const VARIANT_CONFIG: Record<
  ConfirmDialogVariant,
  {
    iconBg: string;
    iconColor: string;
    confirmBtn: string;
    Icon: typeof HelpCircle;
  }
> = {
  primary: {
    iconBg: 'bg-primary-light',
    iconColor: 'text-primary',
    confirmBtn: 'bg-primary hover:bg-primary-dark text-white focus-visible:ring-primary/40',
    Icon: HelpCircle,
  },
  warning: {
    iconBg: 'bg-amber-100',
    iconColor: 'text-amber-700',
    confirmBtn: 'bg-amber-600 hover:bg-amber-700 text-white focus-visible:ring-amber-500/40',
    Icon: AlertTriangle,
  },
  danger: {
    iconBg: 'bg-red-100',
    iconColor: 'text-red-600',
    confirmBtn: 'bg-red-600 hover:bg-red-700 text-white focus-visible:ring-red-500/40',
    Icon: AlertTriangle,
  },
};

export const ConfirmDialog: React.FC<ConfirmDialogProps> = ({
  isOpen,
  onClose,
  onConfirm,
  title,
  description,
  confirmLabel = 'Xác nhận',
  cancelLabel = 'Hủy',
  variant = 'primary',
  loading = false,
  confirmDisabled = false,
}) => {
  const { iconBg, iconColor, confirmBtn, Icon } = VARIANT_CONFIG[variant];

  return (
    <Modal
      isOpen={isOpen}
      onClose={loading ? () => undefined : onClose}
      size="sm"
      showCloseButton={false}
      closeOnBackdrop={!loading}
      closeOnEsc={!loading}
      bodyClassName="p-5 sm:p-6"
      footer={
        <>
          <button
            type="button"
            onClick={onClose}
            disabled={loading}
            className="w-full sm:w-auto px-4 py-2.5 rounded-xl border border-surface-border bg-surface-card text-sm font-semibold text-slate-700 hover:bg-surface-muted transition-colors disabled:opacity-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={() => void onConfirm()}
            disabled={loading || confirmDisabled}
            className={`w-full sm:w-auto px-5 py-2.5 rounded-xl text-sm font-semibold transition-colors inline-flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed focus:outline-none focus-visible:ring-2 ${confirmBtn}`}
          >
            {loading && <Loader2 size={16} className="animate-spin" aria-hidden="true" />}
            <span>{confirmLabel}</span>
          </button>
        </>
      }
    >
      <div className="flex items-start gap-3.5">
        <div className={`w-10 h-10 rounded-xl ${iconBg} ${iconColor} flex items-center justify-center shrink-0`}>
          <Icon size={20} aria-hidden="true" />
        </div>
        <div className="min-w-0 flex-1">
          <h3 className="text-base font-extrabold text-slate-900 leading-snug">{title}</h3>
          {description && (
            <div className="mt-1.5 text-sm text-slate-600 leading-relaxed">{description}</div>
          )}
        </div>
      </div>
    </Modal>
  );
};
