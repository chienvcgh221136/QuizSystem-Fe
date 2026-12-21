import React, { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { MoreVertical, Loader2, ShieldAlert, Lock, X } from 'lucide-react';
import { Badge, SearchMagnifierIcon, type QuizBadgeStatus } from '../ui';
export { SearchMagnifierIcon };

export type ExamActionTone = 'default' | 'primary' | 'info' | 'warning' | 'danger';

export interface ExamActionMenuBadge {
  label: string;
  tone: 'success' | 'warning';
}

export interface ExamActionMenuItem {
  id: string;
  label: string;
  description?: string;
  icon: React.ReactNode;
  tone?: ExamActionTone;
  plainIcon?: boolean;
  badge?: ExamActionMenuBadge;
  trailingIcon?: React.ReactNode;
  disabled?: boolean;
  onSelect: () => void;
}

export const EditPencilIcon: React.FC<{ size?: number }> = ({ size = 20 }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className="qc-exm-icon-edit"
    aria-hidden="true"
  >
    <g className="qc-exm-edit-body" transform="rotate(45 12 12)">
      {/* Red eraser cap */}
      <path d="M9 5.3V4.5a3 3 0 0 1 6 0v.8H9Z" fill="#D9534F" />
      {/* Ferrule */}
      <rect x="9" y="5.3" width="6" height="0.9" fill="#E9E2BE" />
      <rect x="9" y="6.2" width="6" height="1" fill="#B8C0C8" />
      <rect x="9" y="7.2" width="6" height="0.9" fill="#E9E2BE" />
      {/* Pencil barrel */}
      <rect x="9" y="8.1" width="1.8" height="7.6" fill="#EA8C1E" />
      <rect x="10.8" y="8.1" width="2.4" height="7.6" fill="#F8C630" />
      <rect x="13.2" y="8.1" width="1.8" height="7.6" fill="#EA8C1E" />
      {/* Wooden cone */}
      <path d="M9 15.7l1.5 1.1L12 15.7l1.5 1.1L15 15.7l-3 6.5-3-6.5Z" fill="#F6D0A4" />
      {/* Zig-zag trim */}
      <path
        d="M9 15.2l1.5 1.1L12 15.2l1.5 1.1L15 15.2v.9l-1.5 1.1L12 16.1l-1.5 1.1L9 16.1v-.9Z"
        fill="#E5B223"
      />
      {/* Graphite tip */}
      <path d="M11.15 20.35h1.7L12 22.2l-.85-1.85Z" fill="#374151" />
    </g>
  </svg>
);

export const DownloadCircleIcon: React.FC<{ size?: number }> = ({ size = 20 }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className="qc-exm-icon-download"
    aria-hidden="true"
  >
    <circle cx="12" cy="12" r="11" fill="#27A85E" />
    <path
      className="qc-exm-download-arrow"
      d="M12 6.8v7.3m0 0l-3.1-3.1m3.1 3.1l3.1-3.1"
      stroke="#FFFFFF"
      strokeWidth="2.1"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <path
      d="M7.2 14.3v2.1a1.2 1.2 0 0 0 1.2 1.2h7.2a1.2 1.2 0 0 0 1.2-1.2v-2.1"
      stroke="#FFFFFF"
      strokeWidth="2.1"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

export const ArchiveBoxIcon: React.FC<{ size?: number }> = ({ size = 20 }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className="qc-exm-icon-archive"
    aria-hidden="true"
  >
    {/* Box body */}
    <path
      d="M4.6 8.2h14.8v9.9a1.4 1.4 0 0 1-1.4 1.4H6a1.4 1.4 0 0 1-1.4-1.4V8.2Z"
      fill="#E3A54F"
      stroke="#111827"
      strokeWidth="1.4"
      strokeLinejoin="round"
    />
    {/* Box lid */}
    <g className="qc-exm-archive-lid">
      <rect x="3.1" y="4.5" width="17.8" height="3.7" rx="0.4" fill="#F7C36A" />
      <path
        d="M10 4.5h10.9v3.7H3.1V4.5h2.2M7.1 4.5h1.1"
        stroke="#111827"
        strokeWidth="1.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </g>
    {/* Handle cutout */}
    <rect
      x="9.2"
      y="10.2"
      width="5.6"
      height="2.2"
      rx="1.1"
      fill="#FFF8F4"
      stroke="#111827"
      strokeWidth="1.35"
    />
    {/* Blue label slot */}
    <rect
      x="8.2"
      y="14.2"
      width="7.6"
      height="3.3"
      rx="0.4"
      fill="#2B3F7C"
      stroke="#111827"
      strokeWidth="1.35"
      strokeLinejoin="round"
    />
    <path d="M10 15.85h4" stroke="#111827" strokeWidth="1.3" strokeLinecap="round" />
  </svg>
);

export const CloneExamIcon: React.FC<{ size?: number }> = ({ size = 20 }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className="qc-exm-icon-clone"
    aria-hidden="true"
  >
    {/* Back royal-blue layered sheet with concentric curved cutout */}
    <path
      className="qc-exm-clone-back"
      d="M5.7 5.6H4.8A3.2 3.2 0 0 0 1.6 8.8v10.4a3.2 3.2 0 0 0 3.2 3.2h10.4a3.2 3.2 0 0 0 3.2-3.2v-.9H10.6a4.9 4.9 0 0 1-4.9-4.9V5.6Z"
      fill="#1875D1"
    />
    {/* Front vibrant-blue rounded square */}
    <rect
      className="qc-exm-clone-front"
      x="7.2"
      y="1.6"
      width="15.2"
      height="15.2"
      rx="3.4"
      fill="#1C96F3"
    />
  </svg>
);

export const ApproveShieldIcon: React.FC<{ size?: number }> = ({ size = 20 }) => {
  const clipId = useId();
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className="qc-exm-icon-approve"
      aria-hidden="true"
    >
      <defs>
        <clipPath id={clipId}>
          <path d="M12 1.6c.4 0 .8.08 1.18.23l7.15 2.75c.78.3 1.32 1.02 1.4 1.85.32 3.1.24 6.53-.4 8.95-.93 3.5-3.82 5.42-8.2 7.22-.72.3-1.54.3-2.26 0-4.38-1.8-7.27-3.72-8.2-7.22-.64-2.42-.72-5.85-.4-8.95.08-.83.62-1.55 1.4-1.85L10.82 1.83c.38-.15.78-.23 1.18-.23Z" />
        </clipPath>
      </defs>
      <g className="qc-exm-approve-shield" clipPath={`url(#${clipId})`}>
        {/* Emerald base / lower-right shade */}
        <rect x="0" y="0" width="24" height="24" fill="#21CE57" />
        {/* Fresh mint-green upper-left sweep */}
        <path d="M0 0h17.5c1.5 5.2.9 10.7-2.6 14.8-3.1 3.6-7.6 4.7-14.9 4.2V0Z" fill="#6EE080" />
      </g>
      {/* Bold rounded white checkmark */}
      <path
        className="qc-exm-approve-check"
        d="M7.5 11.9l3.1 3.1 6.1-6.3"
        stroke="#FFFFFF"
        strokeWidth="2.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
};

export const DeleteTrashIcon: React.FC<{ size?: number }> = ({ size = 20 }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className="qc-exm-icon-delete"
    aria-hidden="true"
  >
    <g className="qc-exm-delete-lid">
      {/* Handle */}
      <rect x="9.2" y="3" width="5.6" height="2.3" rx="0.7" fill="currentColor" />
      {/* Lid */}
      <path
        d="M4.6 8.6V7.5a1.5 1.5 0 0 1 1.5-1.5h11.8a1.5 1.5 0 0 1 1.5 1.5v1.1H4.6Z"
        fill="currentColor"
      />
    </g>
    {/* Tapered body with transparent vertical cutouts */}
    <path
      fillRule="evenodd"
      clipRule="evenodd"
      d="M5.6 9.6h12.8l-1.15 9.7a1.5 1.5 0 0 1-1.49 1.3H8.24a1.5 1.5 0 0 1-1.49-1.3L5.6 9.6Zm3.7 2.1a.7.7 0 0 1 .7.7v5.7a.7.7 0 1 1-1.4 0v-5.7a.7.7 0 0 1 .7-.7Zm5.4 0a.7.7 0 0 1 .7.7v5.7a.7.7 0 1 1-1.4 0v-5.7a.7.7 0 0 1 .7-.7Z"
      fill="currentColor"
    />
  </svg>
);

export const MenuItemLockIcon: React.FC<{ size?: number }> = ({ size = 13 }) => (
  <Lock size={size} className="text-slate-400 shrink-0" aria-hidden="true" />
);

export interface ExamActionMenuProps {
  examTitle: string;
  examStatus: Extract<QuizBadgeStatus, 'Draft' | 'Published' | 'Archived'>;
  isOpen: boolean;
  onOpenChange: (nextOpen: boolean) => void;
  items: ExamActionMenuItem[];
  dangerItems?: ExamActionMenuItem[];
  footerNote?: string;
  readyIndicator?: boolean;
  readyTooltip?: string;
  busy?: boolean;
  busyLabel?: string;
}

const VIEWPORT_MARGIN = 8;
const MENU_OFFSET = 6;
const DESKTOP_EXIT_MS = 140;
const MOBILE_EXIT_MS = 190;
const MOBILE_MEDIA_QUERY = '(max-width: 639px)';

const getEnabledMenuItems = (containerEl: HTMLDivElement | null): HTMLButtonElement[] => {
  if (!containerEl) return [];
  return Array.from(
    containerEl.querySelectorAll<HTMLButtonElement>('button[role="menuitem"]:not(:disabled)')
  );
};

const getSheetFocusableElements = (sheetEl: HTMLDivElement | null): HTMLElement[] => {
  if (!sheetEl) return [];
  return Array.from(
    sheetEl.querySelectorAll<HTMLElement>(
      'button:not([disabled]), [tabindex]:not([tabindex="-1"])'
    )
  ).filter((el) => el.offsetParent !== null || el === document.activeElement);
};

const ExamActionMenu: React.FC<ExamActionMenuProps> = ({
  examTitle,
  examStatus,
  isOpen,
  onOpenChange,
  items,
  dangerItems = [],
  footerNote,
  readyIndicator = false,
  readyTooltip = 'Đề đã đủ điều kiện duyệt & đăng',
  busy = false,
  busyLabel = 'Đang xuất...',
}) => {
  const triggerId = useId();
  const menuId = useId();
  const headerTitleId = useId();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const sheetRef = useRef<HTMLDivElement>(null);
  const openedByKeyboardRef = useRef<'first' | 'last' | null>(null);
  const restoreFocusOnCloseRef = useRef(false);

  const [isMobile, setIsMobile] = useState<boolean>(() =>
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia(MOBILE_MEDIA_QUERY).matches
      : false
  );
  const [keepMounted, setKeepMounted] = useState(false);
  const shouldRender = isOpen || keepMounted;

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia(MOBILE_MEDIA_QUERY);
    const update = () => setIsMobile(mq.matches);
    update();
    if (typeof mq.addEventListener === 'function') {
      mq.addEventListener('change', update);
      return () => mq.removeEventListener('change', update);
    }
    mq.addListener(update);
    return () => mq.removeListener(update);
  }, []);

  const closeMenu = useCallback(
    (restoreFocus = false) => {
      restoreFocusOnCloseRef.current = restoreFocus;
      onOpenChange(false);
    },
    [onOpenChange]
  );

  const applyPosition = useCallback(() => {
    if (isMobile) return;
    const triggerEl = triggerRef.current;
    const menuEl = menuRef.current;
    if (!triggerEl || !menuEl) return;

    const triggerRect = triggerEl.getBoundingClientRect();
    const menuWidth = menuEl.offsetWidth || 264;
    const menuHeight = menuEl.offsetHeight || 220;
    const vw = window.innerWidth;
    const vh = window.innerHeight;

    // Close automatically if trigger scrolled completely out of viewport
    if (triggerRect.bottom < 0 || triggerRect.top > vh) {
      closeMenu(false);
      return;
    }

    const spaceBelow = vh - triggerRect.bottom - VIEWPORT_MARGIN;
    const spaceAbove = triggerRect.top - VIEWPORT_MARGIN;
    const shouldFlipTop =
      spaceBelow < menuHeight + MENU_OFFSET && spaceAbove >= menuHeight + MENU_OFFSET;

    let top = shouldFlipTop
      ? triggerRect.top - MENU_OFFSET - menuHeight
      : triggerRect.bottom + MENU_OFFSET;

    top = Math.max(VIEWPORT_MARGIN, Math.min(top, vh - menuHeight - VIEWPORT_MARGIN));

    let left = triggerRect.right - menuWidth;
    let align: 'right' | 'left' = 'right';
    if (left < VIEWPORT_MARGIN) {
      left = triggerRect.left;
      align = 'left';
    }
    left = Math.max(VIEWPORT_MARGIN, Math.min(left, vw - menuWidth - VIEWPORT_MARGIN));

    menuEl.style.top = `${Math.round(top)}px`;
    menuEl.style.left = `${Math.round(left)}px`;
    menuEl.dataset.placement = shouldFlipTop ? 'top' : 'bottom';
    menuEl.dataset.align = align;
  }, [closeMenu, isMobile]);

  // Keep portal mounted briefly during close fade-out / slide-down animation
  useEffect(() => {
    if (isOpen) {
      const raf = window.requestAnimationFrame(() => {
        setKeepMounted(true);
      });
      return () => window.cancelAnimationFrame(raf);
    }

    if (restoreFocusOnCloseRef.current) {
      restoreFocusOnCloseRef.current = false;
      triggerRef.current?.focus({ preventScroll: true });
    }

    if (!keepMounted) return;
    const prefersReducedMotion =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const delay = prefersReducedMotion ? 0 : isMobile ? MOBILE_EXIT_MS : DESKTOP_EXIT_MS;
    const timer = window.setTimeout(() => {
      setKeepMounted(false);
    }, delay);
    return () => window.clearTimeout(timer);
  }, [isOpen, keepMounted, isMobile]);

  // Measure & position desktop dropdown synchronously before paint
  useLayoutEffect(() => {
    if (!shouldRender || !isOpen || isMobile) return;
    applyPosition();
  }, [shouldRender, isOpen, isMobile, applyPosition, items.length, dangerItems.length, footerNote]);

  // Lock body scroll on mobile bottom sheet when open
  useEffect(() => {
    if (!isOpen || !isMobile) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [isOpen, isMobile]);

  // Manage initial focus when opened
  useEffect(() => {
    if (!isOpen) return;
    const keyboardMode = openedByKeyboardRef.current;
    openedByKeyboardRef.current = null;

    if (!isMobile && !keyboardMode) return;

    const raf = window.requestAnimationFrame(() => {
      const container = isMobile ? sheetRef.current : menuRef.current;
      const enabled = getEnabledMenuItems(container);
      if (enabled.length > 0) {
        const target = keyboardMode === 'last' ? enabled[enabled.length - 1] : enabled[0];
        target?.focus({ preventScroll: true });
        return;
      }
      if (isMobile) {
        const fallbackFocusable = getSheetFocusableElements(sheetRef.current);
        fallbackFocusable[0]?.focus({ preventScroll: true });
      }
    });
    return () => window.cancelAnimationFrame(raf);
  }, [isOpen, isMobile]);

  // Click outside, Escape, Scroll & Resize listeners
  useEffect(() => {
    if (!isOpen) return;

    const handlePointerDown = (event: PointerEvent) => {
      if (isMobile) return; // Mobile uses backdrop click
      const target = event.target as Node | null;
      if (target && (triggerRef.current?.contains(target) || menuRef.current?.contains(target))) {
        return;
      }
      closeMenu(false);
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        closeMenu(true);
      }
    };

    const handleScroll = (event: Event) => {
      if (isMobile) return;
      const target = event.target as Node | null;
      if (target && menuRef.current?.contains(target)) return;
      applyPosition();
    };

    const handleResize = () => {
      if (!isMobile) applyPosition();
    };

    document.addEventListener('pointerdown', handlePointerDown, true);
    document.addEventListener('keydown', handleKeyDown, true);
    document.addEventListener('scroll', handleScroll, true);
    window.addEventListener('resize', handleResize);

    return () => {
      document.removeEventListener('pointerdown', handlePointerDown, true);
      document.removeEventListener('keydown', handleKeyDown, true);
      document.removeEventListener('scroll', handleScroll, true);
      window.removeEventListener('resize', handleResize);
    };
  }, [isOpen, isMobile, closeMenu, applyPosition]);

  const handleTriggerKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>) => {
    if (event.key === 'ArrowDown' || event.key === 'Enter' || event.key === ' ') {
      if (!isOpen) {
        event.preventDefault();
        openedByKeyboardRef.current = 'first';
        onOpenChange(true);
      } else if (event.key === 'ArrowDown') {
        event.preventDefault();
        const enabled = getEnabledMenuItems(isMobile ? sheetRef.current : menuRef.current);
        enabled[0]?.focus({ preventScroll: true });
      }
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      if (!isOpen) {
        openedByKeyboardRef.current = 'last';
        onOpenChange(true);
      } else {
        const enabled = getEnabledMenuItems(isMobile ? sheetRef.current : menuRef.current);
        enabled[enabled.length - 1]?.focus({ preventScroll: true });
      }
    } else if (event.key === 'Escape' && isOpen) {
      event.preventDefault();
      closeMenu(true);
    }
  };

  const handleContainerKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Tab') {
      if (!isMobile) {
        closeMenu(false);
        return;
      }

      const focusable = getSheetFocusableElements(sheetRef.current);
      if (focusable.length === 0) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus({ preventScroll: true });
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus({ preventScroll: true });
      }
      return;
    }

    const container = isMobile ? sheetRef.current : menuRef.current;
    const enabled = getEnabledMenuItems(container);
    if (enabled.length === 0) return;
    const currentIdx = enabled.indexOf(document.activeElement as HTMLButtonElement);

    if (event.key === 'ArrowDown') {
      event.preventDefault();
      enabled[(currentIdx + 1) % enabled.length]?.focus({ preventScroll: true });
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      enabled[(currentIdx - 1 + enabled.length) % enabled.length]?.focus({ preventScroll: true });
    } else if (event.key === 'Home') {
      event.preventDefault();
      enabled[0]?.focus({ preventScroll: true });
    } else if (event.key === 'End') {
      event.preventDefault();
      enabled[enabled.length - 1]?.focus({ preventScroll: true });
    }
  };

  const renderMenuItem = (item: ExamActionMenuItem, mobileVariant = false) => {
    const toneClass =
      item.tone === 'primary'
        ? 'is-primary'
        : item.tone === 'info'
          ? 'is-info'
          : item.tone === 'warning'
            ? 'is-warning'
            : item.tone === 'danger'
              ? 'is-danger'
              : '';

    const badgeToneCls =
      item.badge?.tone === 'success'
        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
        : 'bg-amber-50 text-amber-800 border-amber-200';

    return (
      <button
        key={item.id}
        type="button"
        role="menuitem"
        tabIndex={mobileVariant ? 0 : -1}
        disabled={item.disabled}
        onClick={() => {
          if (item.disabled) return;
          closeMenu(false);
          item.onSelect();
        }}
        className={`qc-exm-menu-item ${mobileVariant ? 'is-mobile' : ''} ${toneClass}`}
      >
        <span
          className={`qc-exm-menu-item-icon ${item.plainIcon ? 'is-plain' : ''}`}
          aria-hidden="true"
        >
          {item.icon}
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex items-center justify-between gap-2 min-w-0">
            <span className="text-xs sm:text-[12.5px] font-bold leading-snug truncate">
              {item.label}
            </span>
            {item.badge && (
              <span
                className={`inline-flex items-center rounded-full border px-1.5 py-0.5 text-[10px] font-bold leading-none whitespace-nowrap shrink-0 ${badgeToneCls}`}
              >
                {item.badge.label}
              </span>
            )}
            {item.trailingIcon && (
              <span className="shrink-0 inline-flex items-center">{item.trailingIcon}</span>
            )}
          </span>
          {item.description && (
            <span className="block text-[11px] font-medium text-slate-500 leading-tight mt-0.5 truncate">
              {item.description}
            </span>
          )}
        </span>
      </button>
    );
  };

  const hasDangerSection = dangerItems.length > 0 || Boolean(footerNote);
  const triggerTitle = busy
    ? busyLabel
    : readyIndicator
      ? readyTooltip
      : 'Thao tác khác';

  return (
    <>
      <button
        ref={triggerRef}
        id={triggerId}
        type="button"
        aria-haspopup="menu"
        aria-expanded={isOpen}
        aria-controls={shouldRender ? menuId : undefined}
        aria-label={
          readyIndicator
            ? `Thao tác khác cho đề ${examTitle} (${readyTooltip})`
            : `Thao tác khác cho đề ${examTitle}`
        }
        title={triggerTitle}
        onClick={() => {
          openedByKeyboardRef.current = null;
          onOpenChange(!isOpen);
        }}
        onKeyDown={handleTriggerKeyDown}
        className={`qc-exm-more-btn relative h-9 rounded-xl border border-surface-border bg-surface-card text-slate-600 inline-flex items-center justify-center gap-1.5 text-xs font-bold focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 ${
          busy ? 'px-2.5 w-auto' : 'w-9'
        }`}
      >
        {busy ? (
          <>
            <Loader2 size={15} className="animate-spin text-primary shrink-0" aria-hidden="true" />
            <span className="text-[11px] font-bold text-primary whitespace-nowrap">
              {busyLabel}
            </span>
          </>
        ) : (
          <MoreVertical
            size={16}
            className="qc-exm-more-icon"
            aria-hidden="true"
          />
        )}

        {!busy && readyIndicator && (
          <span
            className="qc-exm-ready-dot"
            aria-hidden="true"
          />
        )}
      </button>

      {shouldRender &&
        typeof document !== 'undefined' &&
        createPortal(
          isMobile ? (
            <div
              className={`qc-exm-sheet-backdrop ${isOpen ? 'is-open' : 'is-closing'}`}
              onClick={() => closeMenu(true)}
              role="presentation"
            >
              <div
                ref={sheetRef}
                id={menuId}
                role="dialog"
                aria-modal="true"
                aria-labelledby={headerTitleId}
                onClick={(e) => e.stopPropagation()}
                onKeyDown={handleContainerKeyDown}
                className={`qc-exm-sheet ${isOpen ? 'is-open' : 'is-closing'}`}
              >
                <div className="flex justify-center pt-2 pb-1" aria-hidden="true">
                  <span className="h-1 w-10 rounded-full bg-slate-300/80" />
                </div>

                {/* Mobile Context Header */}
                <div className="flex items-start justify-between gap-3 px-4 pt-1.5 pb-3 border-b border-slate-100">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 mb-1">
                      <Badge status={examStatus} dot size="sm" />
                      {readyIndicator && (
                        <span className="inline-flex items-center rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
                          Đủ điều kiện duyệt
                        </span>
                      )}
                    </div>
                    <p
                      id={headerTitleId}
                      className="text-sm font-bold text-slate-900 truncate"
                      title={examTitle}
                    >
                      {examTitle}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => closeMenu(true)}
                    aria-label="Đóng menu thao tác"
                    className="w-9 h-9 rounded-xl border border-slate-200 bg-slate-50 flex items-center justify-center text-slate-500 hover:text-slate-800 hover:bg-slate-100 transition-colors shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
                  >
                    <X size={16} aria-hidden="true" />
                  </button>
                </div>

                {/* Action List */}
                <div role="menu" aria-labelledby={headerTitleId} className="px-2.5 py-2.5 overflow-y-auto">
                  <div className="flex flex-col gap-1">
                    {items.map((item) => renderMenuItem(item, true))}
                  </div>

                  {hasDangerSection && items.length > 0 && (
                    <hr aria-hidden="true" className="qc-exm-menu-sep my-2" />
                  )}

                  {dangerItems.length > 0 && (
                    <div className="flex flex-col gap-1">
                      {dangerItems.map((item) => renderMenuItem(item, true))}
                    </div>
                  )}

                  {footerNote && (
                    <div className="qc-exm-menu-note" role="note">
                      <ShieldAlert
                        size={13}
                        className="shrink-0 mt-0.5 text-slate-400"
                        aria-hidden="true"
                      />
                      <span>{footerNote}</span>
                    </div>
                  )}
                </div>
              </div>
            </div>
          ) : (
            <div
              ref={menuRef}
              id={menuId}
              role="menu"
              aria-labelledby={headerTitleId}
              onKeyDown={handleContainerKeyDown}
              className={`qc-exm-menu ${isOpen ? 'is-open' : 'is-closing'}`}
            >
              {/* Desktop Context Header */}
              <div className="qc-exm-menu-hd">
                <div className="flex items-center justify-between gap-2">
                  <p
                    id={headerTitleId}
                    className="text-xs font-bold text-slate-900 truncate min-w-0"
                    title={examTitle}
                  >
                    {examTitle}
                  </p>
                  <Badge status={examStatus} dot size="sm" />
                </div>
              </div>

              <div className="flex flex-col gap-0.5">
                {items.map((item) => renderMenuItem(item, false))}
              </div>

              {hasDangerSection && items.length > 0 && (
                <hr aria-hidden="true" className="qc-exm-menu-sep" />
              )}

              {dangerItems.length > 0 && (
                <div className="flex flex-col gap-0.5">
                  {dangerItems.map((item) => renderMenuItem(item, false))}
                </div>
              )}

              {footerNote && (
                <div className="qc-exm-menu-note" role="note">
                  <ShieldAlert
                    size={13}
                    className="shrink-0 mt-0.5 text-slate-400"
                    aria-hidden="true"
                  />
                  <span>{footerNote}</span>
                </div>
              )}
            </div>
          ),
          document.body
        )}
    </>
  );
};

export default ExamActionMenu;
