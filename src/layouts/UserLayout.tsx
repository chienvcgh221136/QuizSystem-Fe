import { useCallback, useId, useLayoutEffect, useState, useEffect, useRef } from 'react';
import type { CSSProperties, KeyboardEvent as ReactKeyboardEvent, MutableRefObject, ReactNode } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/auth-context';
import {
  LogOut,
  Home,
  FileText,
  History,
  RotateCcw,
  ChevronDown,
} from 'lucide-react';
import { notificationsApi } from '../api/services';
import UserChatbot from '../pages/user/UserChatbot';
import ChangePasswordModal from '../components/auth/ChangePasswordModal';
import { NotificationBellIcon, PasswordKeyIcon, Toast } from '../components/ui';
import './UserLayout.css';

interface NotificationItem {
  notificationId: number;
  title: string;
  message: string;
  type: string;
  targetId?: number;
  assignmentId?: number | null;
  isRead: boolean;
  createdAt: string;
}

const navItems = [
  { to: '/user/dashboard', label: 'Trang chủ', shortLabel: 'Trang chủ', icon: Home },
  { to: '/user/exams', label: 'Đề thi', shortLabel: 'Đề thi', icon: FileText },
  { to: '/user/history', label: 'Kết quả', shortLabel: 'Kết quả', icon: History },
  { to: '/user/wrong-questions', label: 'Ôn tập câu sai', shortLabel: 'Ôn tập', icon: RotateCcw },
];

let lastNavTabIndex: number | null = null;
let lastDesktopPillRect: { x: number; w: number } | null = null;
let lastMobilePillRect: { x: number; w: number } | null = null;

const UserLayout = ({ children }: { children: ReactNode }) => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [isOpen, setIsOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [activeUserItem, setActiveUserItem] = useState(-1);
  const [userHighlightY, setUserHighlightY] = useState(0);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [notificationsUnavailable, setNotificationsUnavailable] = useState(false);
  const [changePasswordOpen, setChangePasswordOpen] = useState(false);
  const [passwordToast, setPasswordToast] = useState<string | null>(null);
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const bellButtonRef = useRef<HTMLButtonElement>(null);
  const notificationMenuRef = useRef<HTMLDivElement>(null);
  const userMenuRef = useRef<HTMLDivElement>(null);
  const userTriggerRef = useRef<HTMLButtonElement>(null);
  const userPanelRef = useRef<HTMLDivElement>(null);
  const userItemRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const userOpenTimerRef = useRef<number | null>(null);
  const userCloseTimerRef = useRef<number | null>(null);
  const userHoverAtRef = useRef(0);
  const desktopTabsRef = useRef<HTMLDivElement>(null);
  const desktopPillRef = useRef<HTMLSpanElement>(null);
  const desktopTabRefs = useRef<(HTMLAnchorElement | null)[]>([]);
  const mobileTabsRef = useRef<HTMLDivElement>(null);
  const mobilePillRef = useRef<HTMLSpanElement>(null);
  const mobileTabRefs = useRef<(HTMLAnchorElement | null)[]>([]);
  const pendingDesktopRectRef = useRef<{ x: number; w: number } | null>(null);
  const pendingMobileRectRef = useRef<{ x: number; w: number } | null>(null);
  const notificationMenuId = useId();
  const userMenuId = useId();

  const activeNavIndex = navItems.findIndex(
    (item) => location.pathname === item.to || location.pathname.startsWith(`${item.to}/`)
  );

  // Chụp snapshot trước khi hiệu ứng chạy để giữ nguyên hiệu ứng trượt pill dưới React StrictMode
  const [mountSnapshot] = useState(() => ({
    prevIndex: lastNavTabIndex,
    prevDesktopRect: lastDesktopPillRect,
    prevMobileRect: lastMobilePillRect,
  }));

  const slideDir =
    mountSnapshot.prevIndex !== null &&
    activeNavIndex !== -1 &&
    activeNavIndex !== mountSnapshot.prevIndex
      ? activeNavIndex > mountSnapshot.prevIndex
        ? 1
        : -1
      : 0;

  useLayoutEffect(() => {
    const syncPill = (
      pillEl: HTMLSpanElement | null,
      tabEl: HTMLAnchorElement | undefined | null,
      prevRect: { x: number; w: number } | null
    ) => {
      if (!pillEl || !tabEl || tabEl.offsetWidth === 0) {
        return null;
      }

      const nextRect = { x: tabEl.offsetLeft, w: tabEl.offsetWidth };
      const prefersReducedMotion =
        typeof window.matchMedia === 'function' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      const shouldAnimate =
        prevRect !== null &&
        (prevRect.x !== nextRect.x || prevRect.w !== nextRect.w) &&
        !prefersReducedMotion;

      pillEl.style.setProperty('--x', `${nextRect.x}px`);
      pillEl.style.setProperty('--w', `${nextRect.w}px`);

      if (shouldAnimate) {
        if (typeof pillEl.animate === 'function') {
          pillEl.getAnimations?.().forEach((anim) => anim.cancel());
          pillEl.animate(
            [
              {
                transform: `translateX(${prevRect.x}px)`,
                width: `${prevRect.w}px`,
              },
              {
                transform: `translateX(${nextRect.x}px)`,
                width: `${nextRect.w}px`,
              },
            ],
            {
              duration: 500,
              easing: 'cubic-bezier(0.34, 1.45, 0.64, 1)',
              fill: 'backwards',
            }
          );
        } else {
          pillEl.style.transition = 'none';
          pillEl.style.setProperty('--x', `${prevRect.x}px`);
          pillEl.style.setProperty('--w', `${prevRect.w}px`);
          window.requestAnimationFrame(() => {
            pillEl.style.transition = '';
            pillEl.style.setProperty('--x', `${nextRect.x}px`);
            pillEl.style.setProperty('--w', `${nextRect.w}px`);
          });
        }
      }

      return nextRect;
    };

    const activeDesktopTab = activeNavIndex >= 0 ? desktopTabRefs.current[activeNavIndex] : null;
    const activeMobileTab = activeNavIndex >= 0 ? mobileTabRefs.current[activeNavIndex] : null;

    const nextDesktopRect = syncPill(
      desktopPillRef.current,
      activeDesktopTab,
      mountSnapshot.prevDesktopRect
    );
    const nextMobileRect = syncPill(
      mobilePillRef.current,
      activeMobileTab,
      mountSnapshot.prevMobileRect
    );

    if (nextDesktopRect) pendingDesktopRectRef.current = nextDesktopRect;
    if (nextMobileRect) pendingMobileRectRef.current = nextMobileRect;
  }, [activeNavIndex, mountSnapshot]);

  useEffect(() => {
    lastNavTabIndex = activeNavIndex;
    if (pendingDesktopRectRef.current) {
      lastDesktopPillRect = pendingDesktopRectRef.current;
    }
    if (pendingMobileRectRef.current) {
      lastMobilePillRect = pendingMobileRectRef.current;
    }
  }, [activeNavIndex]);

  useEffect(() => {
    const snap = (
      pillEl: HTMLSpanElement | null,
      tabEl: HTMLAnchorElement | undefined | null,
      saveRect: (rect: { x: number; w: number } | null) => void,
      respectRunningAnim = false
    ) => {
      if (!pillEl || !tabEl || tabEl.offsetWidth === 0) return;
      const nextRect = { x: tabEl.offsetLeft, w: tabEl.offsetWidth };
      if (
        respectRunningAnim &&
        pillEl.getAnimations?.().some((anim) => anim.playState === 'running')
      ) {
        pillEl.style.setProperty('--x', `${nextRect.x}px`);
        pillEl.style.setProperty('--w', `${nextRect.w}px`);
        saveRect(nextRect);
        return;
      }
      pillEl.getAnimations?.().forEach((anim) => anim.cancel());
      pillEl.style.transition = 'none';
      pillEl.style.setProperty('--x', `${nextRect.x}px`);
      pillEl.style.setProperty('--w', `${nextRect.w}px`);
      void pillEl.offsetWidth;
      pillEl.style.transition = '';
      saveRect(nextRect);
    };

    const handleWindowResize = () => {
      const activeDesktopTab = activeNavIndex >= 0 ? desktopTabRefs.current[activeNavIndex] : null;
      const activeMobileTab = activeNavIndex >= 0 ? mobileTabRefs.current[activeNavIndex] : null;
      snap(desktopPillRef.current, activeDesktopTab, (r) => {
        lastDesktopPillRect = r;
      });
      snap(mobilePillRef.current, activeMobileTab, (r) => {
        lastMobilePillRect = r;
      });
    };

    const observedWidths = new WeakMap<Element, number>();
    const observer =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver((entries) => {
            for (const entry of entries) {
              const width = Math.round(entry.contentRect.width);
              const prevWidth = observedWidths.get(entry.target);
              observedWidths.set(entry.target, width);
              // Bỏ qua lần gọi khởi tạo của ResizeObserver để không hủy hiệu ứng trượt pill khi chuyển trang
              if (prevWidth === undefined || prevWidth === width) {
                continue;
              }
              if (entry.target === desktopTabsRef.current) {
                const activeDesktopTab =
                  activeNavIndex >= 0 ? desktopTabRefs.current[activeNavIndex] : null;
                snap(desktopPillRef.current, activeDesktopTab, (r) => {
                  lastDesktopPillRect = r;
                }, true);
              } else if (entry.target === mobileTabsRef.current) {
                const activeMobileTab =
                  activeNavIndex >= 0 ? mobileTabRefs.current[activeNavIndex] : null;
                snap(mobilePillRef.current, activeMobileTab, (r) => {
                  lastMobilePillRect = r;
                }, true);
              }
            }
          })
        : null;

    if (observer) {
      if (desktopTabsRef.current) observer.observe(desktopTabsRef.current);
      if (mobileTabsRef.current) observer.observe(mobileTabsRef.current);
    }
    window.addEventListener('resize', handleWindowResize);
    return () => {
      observer?.disconnect();
      window.removeEventListener('resize', handleWindowResize);
    };
  }, [activeNavIndex]);

  const handleNavKeyDown = (
    e: ReactKeyboardEvent<HTMLAnchorElement>,
    index: number,
    refs: MutableRefObject<(HTMLAnchorElement | null)[]>
  ) => {
    const len = navItems.length;
    let nextIdx: number | null = null;
    if (e.key === 'ArrowRight') nextIdx = (index + 1) % len;
    else if (e.key === 'ArrowLeft') nextIdx = (index - 1 + len) % len;
    else if (e.key === 'Home') nextIdx = 0;
    else if (e.key === 'End') nextIdx = len - 1;

    if (nextIdx !== null) {
      e.preventDefault();
      refs.current[nextIdx]?.focus({ preventScroll: true });
    }
  };

  const checkedTimeKey = user?.userId
    ? `lastCheckedNotificationTime_${user.userId}`
    : 'lastCheckedNotificationTime';

  const fetchNotifications = useCallback(async (isMounted?: () => boolean) => {
    try {
      const res = await notificationsApi.getAll();
      if (isMounted && !isMounted()) return;
      setNotifications(res.data);
      setNotificationsUnavailable(false);

      const lastCheckedTimeStr = localStorage.getItem(checkedTimeKey) || '1970-01-01T00:00:00.000Z';
      const lastCheckedTime = new Date(lastCheckedTimeStr);

      const unread = res.data.filter((n: NotificationItem) => new Date(n.createdAt) > lastCheckedTime).length;
      setUnreadCount(unread);
    } catch {
      if (isMounted && !isMounted()) return;
      setNotificationsUnavailable(true);
    }
  }, [checkedTimeKey]);

  useEffect(() => {
    let active = true;
    const load = async () => {
      await fetchNotifications(() => active);
    };
    void load();
    if (notificationsUnavailable) {
      return () => {
        active = false;
      };
    }

    const interval = setInterval(() => {
      void fetchNotifications(() => active);
    }, 10000);
    return () => {
      active = false;
      clearInterval(interval);
    };
  }, [notificationsUnavailable, fetchNotifications]);

  const clearUserMenuTimers = useCallback(() => {
    if (userOpenTimerRef.current !== null) {
      window.clearTimeout(userOpenTimerRef.current);
      userOpenTimerRef.current = null;
    }
    if (userCloseTimerRef.current !== null) {
      window.clearTimeout(userCloseTimerRef.current);
      userCloseTimerRef.current = null;
    }
  }, []);

  const setUserMenuState = useCallback(
    (nextOpen: boolean, restoreFocus = false) => {
      clearUserMenuTimers();
      if (nextOpen) {
        setIsOpen(false);
      }
      setUserMenuOpen(nextOpen);
      if (!nextOpen) {
        setActiveUserItem(-1);
        if (restoreFocus) {
          userTriggerRef.current?.focus({ preventScroll: true });
        }
      }
    },
    [clearUserMenuTimers]
  );

  useEffect(() => {
    const el = userPanelRef.current as (HTMLDivElement & { inert?: boolean }) | null;
    if (el) {
      el.inert = !userMenuOpen;
    }
  }, [userMenuOpen]);

  useEffect(() => {
    return () => clearUserMenuTimers();
  }, [clearUserMenuTimers]);

  useEffect(() => {
    const handleClickOutside = (event: PointerEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
      if (userMenuRef.current && !userMenuRef.current.contains(event.target as Node)) {
        setUserMenuState(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        const focusWasInNotif =
          notificationMenuRef.current?.contains(document.activeElement) ?? false;
        const focusWasInUser =
          userPanelRef.current?.contains(document.activeElement) ?? false;
        setIsOpen(false);
        setUserMenuState(false, focusWasInUser);
        if (focusWasInNotif) {
          bellButtonRef.current?.focus({ preventScroll: true });
        }
      }
    };
    document.addEventListener('pointerdown', handleClickOutside, true);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handleClickOutside, true);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [setUserMenuState]);

  const openNotificationDropdown = () => {
    localStorage.setItem(checkedTimeKey, new Date().toISOString());
    setUnreadCount(0);
    void fetchNotifications();
    setIsOpen(true);
  };

  const handleToggleDropdown = () => {
    if (!isOpen) {
      openNotificationDropdown();
      return;
    }
    setIsOpen(false);
  };

  const getNotificationItems = () => {
    if (!notificationMenuRef.current) return [];
    return Array.from(
      notificationMenuRef.current.querySelectorAll<HTMLButtonElement>('[data-notif-item="true"]')
    ).filter((el) => !el.disabled);
  };

  const focusNotificationItem = (target: 'first' | 'last') => {
    const items = getNotificationItems();
    if (items.length === 0) return;
    const item = target === 'first' ? items[0] : items[items.length - 1];
    item.focus({ preventScroll: true });
  };

  const handleBellKeyDown = (e: ReactKeyboardEvent<HTMLButtonElement>) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      setUserMenuState(false);
      if (!isOpen) {
        openNotificationDropdown();
      }
      const target = e.key === 'ArrowDown' ? 'first' : 'last';
      window.requestAnimationFrame(() => focusNotificationItem(target));
    } else if (e.key === 'Escape' && isOpen) {
      e.stopPropagation();
      setIsOpen(false);
    }
  };

  const markUserItem = (idx: number, shouldFocus = false) => {
    setActiveUserItem(idx);
    if (idx >= 0) {
      const btn = userItemRefs.current[idx];
      const top = btn?.parentElement?.offsetTop ?? 0;
      setUserHighlightY(top);
      if (shouldFocus) {
        btn?.focus({ preventScroll: true });
      }
    }
  };

  const handleUserMenuPointerEnter = (e: React.PointerEvent<HTMLElement>) => {
    if (e.pointerType !== 'mouse') return;
    if (userCloseTimerRef.current !== null) {
      window.clearTimeout(userCloseTimerRef.current);
      userCloseTimerRef.current = null;
    }
    if (!userMenuOpen && userOpenTimerRef.current === null) {
      userOpenTimerRef.current = window.setTimeout(() => {
        userOpenTimerRef.current = null;
        userHoverAtRef.current = Date.now();
        setUserMenuState(true);
      }, 120);
    }
  };

  const handleUserMenuPointerLeave = (e: React.PointerEvent<HTMLElement>) => {
    if (e.pointerType !== 'mouse') return;
    if (userOpenTimerRef.current !== null) {
      window.clearTimeout(userOpenTimerRef.current);
      userOpenTimerRef.current = null;
    }
    if (userMenuOpen && userCloseTimerRef.current === null) {
      userCloseTimerRef.current = window.setTimeout(() => {
        userCloseTimerRef.current = null;
        setUserMenuState(false);
      }, 240);
    }
  };

  const handleUserTriggerKeyDown = (e: ReactKeyboardEvent<HTMLButtonElement>) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      setUserMenuState(true);
      const targetIdx = e.key === 'ArrowDown' ? 0 : 1;
      window.requestAnimationFrame(() => markUserItem(targetIdx, true));
    } else if (e.key === 'Escape' && userMenuOpen) {
      e.preventDefault();
      e.stopPropagation();
      setUserMenuState(false, true);
    }
  };

  const handleUserPanelKeyDown = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    const count = 2;
    const focusedIdx = userItemRefs.current.indexOf(document.activeElement as HTMLButtonElement);
    const currentIdx = activeUserItem >= 0 ? activeUserItem : focusedIdx;

    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      setUserMenuState(false, true);
      return;
    }

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      markUserItem((currentIdx + 1) % count, true);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      markUserItem((currentIdx - 1 + count) % count, true);
    } else if (e.key === 'Home') {
      e.preventDefault();
      markUserItem(0, true);
    } else if (e.key === 'End') {
      e.preventDefault();
      markUserItem(count - 1, true);
    }
  };

  const handleNotificationMenuKeyDown = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    const items = getNotificationItems();
    const currentIndex = items.indexOf(document.activeElement as HTMLButtonElement);

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (items.length > 0) {
        items[(currentIndex + 1) % items.length].focus();
      }
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (items.length > 0) {
        items[(currentIndex - 1 + items.length) % items.length].focus();
      }
    } else if (e.key === 'Home') {
      e.preventDefault();
      focusNotificationItem('first');
    } else if (e.key === 'End') {
      e.preventDefault();
      focusNotificationItem('last');
    } else if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      setIsOpen(false);
      bellButtonRef.current?.focus({ preventScroll: true });
    } else if (e.key === 'Tab') {
      setIsOpen(false);
    }
  };

  const handleMarkAllRead = async () => {
    try {
      await notificationsApi.markAllRead();
      fetchNotifications();
    } catch (e) {
      console.error("Failed to mark notifications as read:", e);
    }
  };

  const handleNotificationClick = (n: NotificationItem) => {
    setIsOpen(false);
    if (n.type === 'Exam' && n.targetId) {
      const targetUrl = n.assignmentId
        ? `/user/exams/${n.targetId}?assignmentId=${n.assignmentId}`
        : `/user/exams/${n.targetId}`;
      navigate(targetUrl);
      return;
    }
    navigate('/user/exams');
  };

  const formatRelativeTime = (dateStr: string) => {
    const d = new Date(dateStr);
    const now = new Date();
    const diffMs = now.getTime() - d.getTime();
    const diffSec = Math.floor(diffMs / 1000);
    const diffMin = Math.floor(diffSec / 60);
    const diffHr = Math.floor(diffMin / 60);
    const diffDay = Math.floor(diffHr / 24);

    if (diffSec < 60) return 'Vừa xong';
    if (diffMin < 60) return `${diffMin} phút trước`;
    if (diffHr < 24) return `${diffHr} giờ trước`;
    if (diffDay < 7) return `${diffDay} ngày trước`;
    return d.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' });
  };

  return (
    <div className="flex flex-col min-h-screen bg-surface-bg font-sans overflow-x-clip">
      {/* Topbar */}
      <header className="bg-surface-card/95 backdrop-blur-md border-b border-surface-border sticky top-0 z-40 shadow-sm">
        <div className="h-14 flex items-center px-4 sm:px-6 lg:px-7 gap-3 sm:gap-5 max-w-7xl mx-auto">
          <Link
            to="/user/dashboard"
            className="flex items-center gap-2 text-primary font-bold text-lg whitespace-nowrap shrink-0 rounded-xl px-1 py-0.5 hover:opacity-90 transition-opacity focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
          >
            <img src="/logo.png" alt="QuizChat" className="w-7 h-7 object-contain shrink-0" />
            <span>QuizChat</span>
          </Link>

          <nav aria-label="Điều hướng chính" className="hidden md:flex items-center flex-1">
            <div
              ref={desktopTabsRef}
              className={`qc-u039-tabs ${activeNavIndex >= 0 ? 'has-pill' : ''} ${
                slideDir !== 0 ? 'is-sliding' : ''
              }`}
            >
              <span ref={desktopPillRef} className="qc-u039-pill" aria-hidden="true" />
              {navItems.map(({ to, label, icon: Icon }, index) => (
                <NavLink
                  key={to}
                  ref={(el) => {
                    desktopTabRefs.current[index] = el;
                  }}
                  to={to}
                  onKeyDown={(e) => handleNavKeyDown(e, index, desktopTabRefs)}
                  className="qc-u039-tab"
                >
                  <Icon size={15} aria-hidden="true" />
                  <span>{label}</span>
                </NavLink>
              ))}
            </div>
          </nav>

          <div className="flex items-center gap-2 ml-auto shrink-0">
            {/* Notification System */}
            <div className={`qc-u408 ${isOpen ? 'is-open' : ''}`} ref={dropdownRef}>
              <button
                ref={bellButtonRef}
                type="button"
                onClick={() => {
                  setUserMenuState(false);
                  handleToggleDropdown();
                }}
                onKeyDown={handleBellKeyDown}
                aria-label={unreadCount > 0 ? `Thông báo (${unreadCount} chưa đọc)` : 'Thông báo'}
                aria-expanded={isOpen}
                aria-haspopup="true"
                aria-controls={notificationMenuId}
                className="qc-u408-bell"
              >
                <NotificationBellIcon size={32} />
                {unreadCount > 0 && (
                  <span aria-hidden="true" className="qc-u408-badge">
                    {unreadCount > 99 ? '99+' : unreadCount}
                  </span>
                )}
              </button>

              {/* Dropdown Menu */}
              <div
                id={notificationMenuId}
                ref={notificationMenuRef}
                role="region"
                aria-label="Danh sách thông báo"
                aria-hidden={!isOpen}
                onKeyDown={handleNotificationMenuKeyDown}
                className="qc-u408-m"
              >
                {/* Header */}
                <div
                  className="qc-u408-stagger qc-u408-hd"
                  style={{ '--i': 0 } as CSSProperties}
                >
                  <div className="flex items-center gap-2">
                    <h4 className="text-[13px] font-bold text-slate-900 tracking-tight">Thông báo</h4>
                    {notifications.length > 0 && (
                      <span className="inline-flex items-center px-1.5 py-0.5 rounded-full bg-surface-muted text-slate-500 text-[10px] font-bold">
                        {notifications.length}
                      </span>
                    )}
                  </div>
                  {unreadCount > 0 && (
                    <button
                      type="button"
                      data-notif-item="true"
                      tabIndex={isOpen ? 0 : -1}
                      onClick={handleMarkAllRead}
                      className="text-xs font-bold text-primary hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 rounded px-1.5 py-0.5"
                    >
                      Đọc tất cả
                    </button>
                  )}
                </div>

                <div
                  className="qc-u408-stagger qc-u408-hr"
                  role="separator"
                  style={{ '--i': 1 } as CSSProperties}
                />

                {/* List Items */}
                <div className="qc-u408-list">
                  {notificationsUnavailable && notifications.length === 0 ? (
                    <div
                      className="qc-u408-stagger px-4 py-8 text-center text-slate-500 text-xs font-medium"
                      style={{ '--i': 2 } as CSSProperties}
                    >
                      Không thể tải thông báo lúc này
                    </div>
                  ) : notifications.length === 0 ? (
                    <div
                      className="qc-u408-stagger px-4 py-8 text-center text-slate-500 text-xs font-medium"
                      style={{ '--i': 2 } as CSSProperties}
                    >
                      Không có thông báo mới
                    </div>
                  ) : (
                    notifications.map((n, index) => {
                      const lastTime = new Date(
                        localStorage.getItem(checkedTimeKey) || '1970-01-01T00:00:00.000Z'
                      );
                      const isUnread = new Date(n.createdAt) > lastTime;
                      const staggerIndex = Math.min(index + 2, 9);
                      return (
                        <button
                          type="button"
                          key={n.notificationId}
                          data-notif-item="true"
                          tabIndex={isOpen ? 0 : -1}
                          onClick={() => handleNotificationClick(n)}
                          style={{ '--i': staggerIndex } as CSSProperties}
                          className={`qc-u408-stagger qc-u408-it ${isUnread ? 'is-unread' : ''}`}
                        >
                          <div
                            aria-hidden="true"
                            className={`w-2 h-2 rounded-full mt-1.5 shrink-0 ${
                              isUnread ? 'bg-primary' : 'bg-slate-300/70'
                            }`}
                          />
                          <div className="flex-1 min-w-0">
                            <p className="text-xs font-bold text-slate-800 truncate mb-0.5">{n.title}</p>
                            <p className="text-xs text-slate-600 leading-relaxed break-words">{n.message}</p>
                            <span className="text-[11px] font-medium text-slate-500 mt-1 block">
                              {formatRelativeTime(n.createdAt)}
                            </span>
                          </div>
                        </button>
                      );
                    })
                  )}
                </div>

                <div
                  className="qc-u408-stagger qc-u408-hr"
                  role="separator"
                  style={{ '--i': Math.min(notifications.length + 2, 10) } as CSSProperties}
                />

                {/* Footer */}
                <div
                  className="qc-u408-stagger qc-u408-ft"
                  style={{ '--i': Math.min(notifications.length + 3, 11) } as CSSProperties}
                >
                  <button
                    type="button"
                    data-notif-item="true"
                    tabIndex={isOpen ? 0 : -1}
                    onClick={() => {
                      setIsOpen(false);
                      navigate('/user/exams');
                    }}
                    className="qc-u408-ft-btn"
                  >
                    Xem tất cả đề thi
                  </button>
                </div>
              </div>
            </div>

            {/* User Account Dropdown (#413) */}
            <div
              className={`qc-u413 ${userMenuOpen ? 'is-open' : ''}`}
              ref={userMenuRef}
              onBlur={(e) => {
                if (
                  userMenuOpen &&
                  e.relatedTarget &&
                  !userMenuRef.current?.contains(e.relatedTarget as Node)
                ) {
                  setUserMenuState(false);
                }
              }}
            >
              <button
                ref={userTriggerRef}
                type="button"
                onPointerEnter={handleUserMenuPointerEnter}
                onPointerLeave={handleUserMenuPointerLeave}
                onClick={() => {
                  if (userMenuOpen && Date.now() - userHoverAtRef.current < 500) return;
                  setUserMenuState(!userMenuOpen);
                }}
                onKeyDown={handleUserTriggerKeyDown}
                aria-expanded={userMenuOpen}
                aria-haspopup="menu"
                aria-controls={userMenuId}
                aria-label="Menu tài khoản"
                className="qc-u413-tr"
              >
                <div
                  aria-hidden="true"
                  className="w-7 h-7 rounded-full bg-primary text-white flex items-center justify-center text-xs font-bold shrink-0"
                >
                  {user?.fullName?.charAt(0) ?? user?.username?.charAt(0)?.toUpperCase() ?? 'U'}
                </div>
                <span className="hidden sm:inline truncate max-w-[140px]">
                  {user?.fullName ?? user?.username}
                </span>
                <ChevronDown size={14} aria-hidden="true" className="qc-u413-chev" />
              </button>

              <div
                ref={userPanelRef}
                id={userMenuId}
                role="menu"
                aria-label="Tài khoản người dùng"
                aria-hidden={!userMenuOpen}
                onPointerEnter={handleUserMenuPointerEnter}
                onPointerLeave={(e) => {
                  markUserItem(-1);
                  handleUserMenuPointerLeave(e);
                }}
                onKeyDown={handleUserPanelKeyDown}
                className={[
                  'qc-u413-pn',
                  activeUserItem >= 0 ? 'is-hl' : '',
                  activeUserItem === 1 ? 'is-hl-danger' : '',
                ]
                  .filter(Boolean)
                  .join(' ')}
              >
                <div className="qc-u413-hd">
                  <p className="text-xs font-bold text-slate-900 truncate">
                    {user?.fullName ?? user?.username}
                  </p>
                  {user?.username && (
                    <p className="text-[11px] text-slate-500 truncate mt-0.5">@{user.username}</p>
                  )}
                </div>

                <div className="qc-u413-list-wrap">
                  <span
                    className="qc-u413-hl"
                    aria-hidden="true"
                    style={{ '--hy': `${userHighlightY}px` } as CSSProperties}
                  />
                  <ul className="qc-u413-ls" role="none">
                    <li role="none">
                      <button
                        ref={(el) => {
                          userItemRefs.current[0] = el;
                        }}
                        type="button"
                        role="menuitem"
                        tabIndex={userMenuOpen ? 0 : -1}
                        style={{ '--i': 0 } as CSSProperties}
                        onPointerEnter={() => markUserItem(0)}
                        onClick={() => {
                          setUserMenuState(false, true);
                          setChangePasswordOpen(true);
                        }}
                        className={`qc-u413-it ${activeUserItem === 0 ? 'is-on' : ''}`}
                      >
                        <span className="qc-u413-ic qc-u413-c-pass" aria-hidden="true">
                          <PasswordKeyIcon size={20} />
                        </span>
                        <span className="min-w-0">
                          <b>Đổi mật khẩu</b>
                          <small>Cập nhật mật khẩu tài khoản</small>
                        </span>
                      </button>
                    </li>
                    <li role="separator" aria-hidden="true" className="qc-u413-hr" />
                    <li role="none">
                      <button
                        ref={(el) => {
                          userItemRefs.current[1] = el;
                        }}
                        type="button"
                        role="menuitem"
                        tabIndex={userMenuOpen ? 0 : -1}
                        disabled={isLoggingOut}
                        style={{ '--i': 1 } as CSSProperties}
                        onPointerEnter={() => markUserItem(1)}
                        onClick={async () => {
                          if (isLoggingOut) return;
                          setIsLoggingOut(true);
                          setUserMenuState(false);
                          try {
                            await logout();
                            navigate('/login', { replace: true });
                          } finally {
                            setIsLoggingOut(false);
                          }
                        }}
                        className={`qc-u413-it is-danger ${activeUserItem === 1 ? 'is-on' : ''}`}
                      >
                        <span className="qc-u413-ic qc-u413-c-out" aria-hidden="true">
                          <LogOut size={16} />
                        </span>
                        <span className="min-w-0">
                          <b>{isLoggingOut ? 'Đang đăng xuất...' : 'Đăng xuất'}</b>
                          <small>Thoát phiên làm việc hiện tại</small>
                        </span>
                      </button>
                    </li>
                  </ul>
                </div>
              </div>
            </div>
          </div>
        </div>
      </header>

      <main
        style={slideDir !== 0 ? ({ '--dir': slideDir } as CSSProperties) : undefined}
        className={`flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-5 sm:py-6 pb-28 md:pb-20 min-w-0 qc-u039-main ${
          slideDir !== 0 ? 'is-slide' : ''
        }`}
      >
        {children}
      </main>

      {/* Mobile Bottom Tab Bar */}
      <nav
        aria-label="Điều hướng di động"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-surface-card/95 backdrop-blur-md border-t border-surface-border shadow-[0_-4px_16px_rgba(15,23,42,0.06)]"
      >
        <div
          ref={mobileTabsRef}
          className={`qc-u039-mobile ${activeNavIndex >= 0 ? 'has-pill' : ''} ${
            slideDir !== 0 ? 'is-sliding' : ''
          }`}
        >
          <span ref={mobilePillRef} className="qc-u039-pill" aria-hidden="true" />
          {navItems.map(({ to, shortLabel, icon: Icon }, index) => (
            <NavLink
              key={to}
              ref={(el) => {
                mobileTabRefs.current[index] = el;
              }}
              to={to}
              onKeyDown={(e) => handleNavKeyDown(e, index, mobileTabRefs)}
              className="qc-u039-mobile-tab"
            >
              <Icon size={19} aria-hidden="true" />
              <span className="truncate max-w-full px-1">{shortLabel}</span>
            </NavLink>
          ))}
        </div>
      </nav>

      {/* NHÚNG GIA SƯ AI VÀO MỌI TRANG CỦA USER */}
      <UserChatbot />

      {passwordToast && (
        <div className="fixed top-4 right-4 z-50 w-[calc(100vw-2rem)] sm:w-96">
          <Toast
            variant="success"
            message={passwordToast}
            duration={4000}
            onClose={() => setPasswordToast(null)}
          />
        </div>
      )}

      <ChangePasswordModal
        isOpen={changePasswordOpen}
        onClose={() => setChangePasswordOpen(false)}
        onSuccess={() => setPasswordToast('Đổi mật khẩu thành công!')}
      />
    </div>
  );
};

export default UserLayout;
