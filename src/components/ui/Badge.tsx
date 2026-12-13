import React from 'react';

export type BadgeVariant =
  | 'neutral'
  | 'primary'
  | 'success'
  | 'warning'
  | 'danger'
  | 'info'
  | 'ai';

export type QuizBadgeStatus =
  | 'Draft'
  | 'Published'
  | 'Archived'
  | 'Submitted'
  | 'In_Progress'
  | 'Expired'
  | 'Passed'
  | 'Failed'
  | 'NotStarted'
  | 'Admin'
  | 'User'
  | 'Upcoming'
  | 'Open'
  | 'Overdue'
  | 'Cancelled'
  | 'Public'
  | 'Assigned'
  | 'Revoked';

export type BadgeSize = 'sm' | 'md';

export interface BadgeProps {
  variant?: BadgeVariant;
  status?: QuizBadgeStatus;
  size?: BadgeSize;
  dot?: boolean;
  icon?: React.ReactNode;
  children?: React.ReactNode;
  className?: string;
}

const VARIANT_CLASSES: Record<BadgeVariant, string> = {
  neutral: 'bg-slate-100 text-slate-700 border-slate-200',
  primary: 'bg-primary-light text-primary-dark border-primary/20',
  success: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  warning: 'bg-amber-50 text-amber-800 border-amber-200',
  danger: 'bg-red-50 text-red-700 border-red-200',
  info: 'bg-blue-50 text-blue-800 border-blue-200',
  ai: 'bg-teal-50 text-teal-800 border-teal-200',
};

const DOT_CLASSES: Record<BadgeVariant, string> = {
  neutral: 'bg-slate-500',
  primary: 'bg-primary',
  success: 'bg-emerald-600',
  warning: 'bg-amber-600',
  danger: 'bg-red-600',
  info: 'bg-blue-600',
  ai: 'bg-teal-600',
};

const STATUS_MAP: Record<QuizBadgeStatus, { variant: BadgeVariant; label: string }> = {
  Draft: { variant: 'warning', label: 'Bản nháp' },
  Published: { variant: 'success', label: 'Đã đăng' },
  Archived: { variant: 'neutral', label: 'Lưu trữ' },
  Submitted: { variant: 'success', label: 'Đã nộp' },
  In_Progress: { variant: 'warning', label: 'Đang làm' },
  Expired: { variant: 'danger', label: 'Hết giờ' },
  Passed: { variant: 'success', label: 'Đạt' },
  Failed: { variant: 'danger', label: 'Chưa đạt' },
  NotStarted: { variant: 'neutral', label: 'Chưa bắt đầu' },
  Admin: { variant: 'primary', label: 'Admin' },
  User: { variant: 'info', label: 'User' },
  Upcoming: { variant: 'info', label: 'Sắp mở' },
  Open: { variant: 'success', label: 'Đang mở' },
  Overdue: { variant: 'danger', label: 'Quá hạn' },
  Cancelled: { variant: 'neutral', label: 'Đã hủy' },
  Public: { variant: 'info', label: 'Công khai' },
  Assigned: { variant: 'primary', label: 'Chỉ định' },
  Revoked: { variant: 'neutral', label: 'Đã thu hồi' },
};

const SIZE_CLASSES: Record<BadgeSize, string> = {
  sm: 'px-2.5 py-0.5 text-[11px]',
  md: 'px-3 py-1 text-xs',
};

export const Badge: React.FC<BadgeProps> = ({
  variant,
  status,
  size = 'sm',
  dot = false,
  icon,
  children,
  className = '',
}) => {
  const mapped = status ? STATUS_MAP[status] : undefined;
  const resolvedVariant: BadgeVariant = variant ?? mapped?.variant ?? 'neutral';
  const resolvedContent = children ?? mapped?.label ?? null;

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border font-semibold whitespace-nowrap shrink-0 leading-tight ${VARIANT_CLASSES[resolvedVariant]} ${SIZE_CLASSES[size]} ${className}`}
    >
      {dot && (
        <span
          className={`w-1.5 h-1.5 rounded-full shrink-0 ${DOT_CLASSES[resolvedVariant]}`}
          aria-hidden="true"
        />
      )}
      {icon && <span className="shrink-0 inline-flex items-center" aria-hidden="true">{icon}</span>}
      <span>{resolvedContent}</span>
    </span>
  );
};
