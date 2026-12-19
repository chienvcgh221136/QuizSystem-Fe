import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import type { KeyboardEvent as ReactKeyboardEvent, ReactNode } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/auth-context';
import {
  LayoutDashboard,
  Users,
  Database,
  FileText,
  Bot,
  LogOut,
  Menu,
  X,
  ChevronDown,
  ChevronLeft,
} from 'lucide-react';
import ChangePasswordModal from '../components/auth/ChangePasswordModal';
import { PasswordKeyIcon, StudentViewCapIcon, Toast } from '../components/ui';
import './AdminLayout.css';

const SIDEBAR_COLLAPSED_KEY = 'qc_admin_sidebar_collapsed';

// Lưu vị trí Y trước đó của pill giữa các lần đổi route (kể cả khi AdminLayout remount)
let lastAdminPillY: number | null = null;

const nav = [
  {
    to: '/admin/dashboard',
    icon: LayoutDashboard,
    label: 'Tổng quan',
    pageTitle: 'Tổng quan vận hành',
  },
  {
    to: '/admin/users',
    icon: Users,
    label: 'Người dùng',
    pageTitle: 'Quản lý người dùng',
  },
  {
    to: '/admin/questions',
    icon: Database,
    label: 'Ngân hàng câu hỏi',
    pageTitle: 'Ngân hàng câu hỏi',
  },
  {
    to: '/admin/exams',
    icon: FileText,
    label: 'Đề thi',
    pageTitle: 'Quản lý đề thi',
  },
  {
    to: '/admin/chatbot',
    icon: Bot,
    label: 'Trợ lý AI',
    pageTitle: 'Trợ lý AI soạn đề',
  },
];

const AdminLayout = ({ children }: { children: ReactNode }) => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(() => {
    try {
      return localStorage.getItem(SIDEBAR_COLLAPSED_KEY) === '1';
    } catch {
      return false;
    }
  });
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const [changePasswordOpen, setChangePasswordOpen] = useState(false);
  const [passwordToast, setPasswordToast] = useState<string | null>(null);
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  const accountMenuId = useId();
  const accountMenuRef = useRef<HTMLDivElement>(null);
  const accountTriggerRef = useRef<HTMLButtonElement>(null);
  const accountPanelRef = useRef<HTMLDivElement>(null);
  const accountItemRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const navPillRef = useRef<HTMLLIElement>(null);
  const navItemRefs = useRef<(HTMLAnchorElement | null)[]>([]);
  const pendingPillYRef = useRef<number | null>(null);

  const isEmbed = window.self !== window.top;

  const activeNavIndex = nav.findIndex(
    (item) => location.pathname === item.to || location.pathname.startsWith(`${item.to}/`)
  );
  const currentNav = activeNavIndex >= 0 ? nav[activeNavIndex] : nav[0];

  // Chụp snapshot vị trí pill cũ trước effect để giữ nguyên animation mượt dưới React StrictMode
  const [mountPrevPillY] = useState<number | null>(() => lastAdminPillY);

  useLayoutEffect(() => {
    const pillEl = navPillRef.current;
    const activeLink = activeNavIndex >= 0 ? navItemRefs.current[activeNavIndex] : null;
    const activeLi = activeLink?.parentElement;
    if (!pillEl || !activeLi) return;

    const nextY = activeLi.offsetTop;
    const prevY = pendingPillYRef.current ?? mountPrevPillY;
    const prefersReducedMotion =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    pillEl.style.setProperty('--py', `${nextY}px`);

    if (prevY !== null && prevY !== nextY && !prefersReducedMotion) {
      if (typeof pillEl.animate === 'function') {
        pillEl.getAnimations?.().forEach((anim) => anim.cancel());
        pillEl.animate(
          [
            { transform: `translateY(${prevY}px)` },
            { transform: `translateY(${nextY}px)` },
          ],
          {
            duration: 540,
            easing: 'cubic-bezier(0.3, 1.45, 0.5, 1)',
            fill: 'backwards',
          }
        );
      }
    }

    pendingPillYRef.current = nextY;
    lastAdminPillY = nextY;
  }, [activeNavIndex, mountPrevPillY]);

  const toggleCollapsed = () => {
    setCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(SIDEBAR_COLLAPSED_KEY, next ? '1' : '0');
      } catch {
        // Bỏ qua nếu trình duyệt chặn localStorage
      }
      return next;
    });
  };

  const closeAccountMenu = useCallback((restoreFocus = false) => {
    setAccountMenuOpen(false);
    if (restoreFocus) {
      accountTriggerRef.current?.focus({ preventScroll: true });
    }
  }, []);

  useEffect(() => {
    const el = accountPanelRef.current as (HTMLDivElement & { inert?: boolean }) | null;
    if (el) {
      el.inert = !accountMenuOpen;
    }
  }, [accountMenuOpen]);

  useEffect(() => {
    if (!sidebarOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setSidebarOpen(false);
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [sidebarOpen]);

  useEffect(() => {
    const handlePointerDown = (event: PointerEvent) => {
      if (accountMenuRef.current && !accountMenuRef.current.contains(event.target as Node)) {
        closeAccountMenu(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && accountMenuOpen) {
        const focusInside = accountPanelRef.current?.contains(document.activeElement) ?? false;
        closeAccountMenu(focusInside);
      }
    };
    document.addEventListener('pointerdown', handlePointerDown, true);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown, true);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [accountMenuOpen, closeAccountMenu]);

  const handleNavKeyDown = (e: ReactKeyboardEvent<HTMLAnchorElement>, index: number) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      const nextIdx = e.key === 'ArrowDown' ? index + 1 : index - 1;
      const target = navItemRefs.current[nextIdx];
      if (!target) return;
      e.preventDefault();
      target.focus();
    } else if (e.key === 'Home') {
      e.preventDefault();
      navItemRefs.current[0]?.focus();
    } else if (e.key === 'End') {
      e.preventDefault();
      navItemRefs.current[nav.length - 1]?.focus();
    }
  };

  const handleAccountTriggerKeyDown = (e: ReactKeyboardEvent<HTMLButtonElement>) => {
    const items = accountItemRefs.current.filter(
      (el): el is HTMLButtonElement => Boolean(el && !el.disabled)
    );
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      setAccountMenuOpen(true);
      const targetIdx = e.key === 'ArrowDown' ? 0 : Math.max(0, items.length - 1);
      window.requestAnimationFrame(() => items[targetIdx]?.focus({ preventScroll: true }));
    } else if (e.key === 'Escape' && accountMenuOpen) {
      e.preventDefault();
      e.stopPropagation();
      closeAccountMenu(true);
    }
  };

  const handleAccountPanelKeyDown = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    const items = accountItemRefs.current.filter(
      (el): el is HTMLButtonElement => Boolean(el && !el.disabled)
    );
    if (items.length === 0) return;
    const currentIdx = items.indexOf(document.activeElement as HTMLButtonElement);

    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      closeAccountMenu(true);
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      items[(currentIdx + 1) % items.length]?.focus({ preventScroll: true });
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      items[(currentIdx - 1 + items.length) % items.length]?.focus({ preventScroll: true });
    } else if (e.key === 'Home') {
      e.preventDefault();
      items[0]?.focus({ preventScroll: true });
    } else if (e.key === 'End') {
      e.preventDefault();
      items[items.length - 1]?.focus({ preventScroll: true });
    } else if (e.key === 'Tab') {
      closeAccountMenu(false);
    }
  };

  if (isEmbed) {
    return (
      <div className="flex h-screen overflow-hidden font-sans bg-surface-bg">
        <main className="flex-1 overflow-y-auto p-0">{children}</main>
      </div>
    );
  }

  const displayName = user?.fullName ?? user?.username ?? 'Quản trị viên';
  const avatarInitial =
    user?.fullName?.trim().charAt(0).toUpperCase() ??
    user?.username?.trim().charAt(0).toUpperCase() ??
    'A';

  return (
    <div
      className={`qc-adm-shell ${
        collapsed ? 'is-rail' : ''
      } flex min-h-screen lg:h-screen lg:overflow-hidden font-sans bg-surface-bg`}
    >
      {/* Mobile Sidebar Backdrop */}
      {sidebarOpen && (
        <div
          aria-hidden="true"
          onClick={() => setSidebarOpen(false)}
          className="fixed inset-0 z-30 bg-slate-900/50 backdrop-blur-sm lg:hidden"
        />
      )}

      {/* Sidebar (#417 Rail + Sliding Active Pill) */}
      <aside
        id="admin-sidebar"
        aria-label="Thanh điều hướng quản trị"
        className={`qc-a417-sb ${sidebarOpen ? 'translate-x-0 shadow-2xl' : '-translate-x-full'}`}
      >
        <div className="qc-a417-inner">
          <div className="qc-a417-hd">
            <Link
              to="/admin/dashboard"
              onClick={() => setSidebarOpen(false)}
              title="QuizChat Quản trị"
              className="qc-a417-brand"
            >
              <span className="qc-a417-mk">
                <img src="/logo.png" alt="QuizChat" className="w-full h-full object-contain" />
              </span>
              <span className="qc-a417-lb">
                <span className="block text-[15px] font-extrabold tracking-tight leading-tight">
                  QuizChat
                </span>
                <span className="block text-[11px] font-medium text-emerald-100/75 leading-tight mt-0.5">
                  Cổng quản trị
                </span>
              </span>
            </Link>

            <button
              type="button"
              onClick={() => setSidebarOpen(false)}
              aria-label="Đóng menu điều hướng"
              className="lg:hidden w-9 h-9 rounded-lg flex items-center justify-center text-emerald-100 hover:bg-white/10 hover:text-white transition-colors shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
            >
              <X size={18} aria-hidden="true" />
            </button>
          </div>

          <div className="qc-a417-section-lb" aria-hidden="true">
            Điều hướng
          </div>

          <nav aria-label="Menu quản trị" className="flex-1">
            <ul className={`qc-a417-nav ${activeNavIndex >= 0 ? 'has-pill' : ''}`}>
              <li ref={navPillRef} className="qc-a417-pl" aria-hidden="true" />
              {nav.map((item, idx) => {
                const Icon = item.icon;
                return (
                  <li key={item.to}>
                    <NavLink
                      ref={(el) => {
                        navItemRefs.current[idx] = el;
                      }}
                      to={item.to}
                      title={item.label}
                      aria-label={item.label}
                      onClick={() => setSidebarOpen(false)}
                      onKeyDown={(e) => handleNavKeyDown(e, idx)}
                      className="qc-a417-it"
                    >
                      <Icon size={18} aria-hidden="true" />
                      <span className="qc-a417-lb">{item.label}</span>
                    </NavLink>
                  </li>
                );
              })}
            </ul>
          </nav>

          {/* Compact Role Footer */}
          <div className="qc-a417-foot">
            <div className="qc-a417-foot-card" title={displayName}>
              <span
                aria-hidden="true"
                className="w-7 h-7 rounded-full bg-primary text-white flex items-center justify-center text-xs font-bold shrink-0"
              >
                {avatarInitial}
              </span>
              <span className="qc-a417-lb min-w-0">
                <span className="block text-xs font-bold text-white truncate">{displayName}</span>
                <span className="block text-[10px] text-emerald-200/75 truncate">
                  Quản trị hệ thống
                </span>
              </span>
            </div>
          </div>
        </div>

        {/* Floating Circular Edge Collapse Toggle (#417) */}
        <button
          type="button"
          onClick={toggleCollapsed}
          aria-controls="admin-sidebar"
          aria-expanded={!collapsed}
          aria-label={collapsed ? 'Mở rộng thanh điều hướng' : 'Thu gọn thanh điều hướng'}
          title={collapsed ? 'Mở rộng thanh điều hướng' : 'Thu gọn thanh điều hướng'}
          className="qc-a417-tg"
        >
          <ChevronLeft size={13} strokeWidth={2.4} aria-hidden="true" />
        </button>
      </aside>

      {/* Main area */}
      <div className="flex-1 flex flex-col min-w-0 lg:overflow-hidden">
        {/* Contextual Topbar */}
        <header className="h-14 bg-surface-card/95 backdrop-blur-md border-b border-surface-border flex items-center px-4 sm:px-6 gap-3 sticky top-0 z-20 flex-shrink-0">
          <button
            type="button"
            onClick={() => setSidebarOpen((prev) => !prev)}
            aria-label={sidebarOpen ? 'Đóng menu điều hướng' : 'Mở menu điều hướng'}
            aria-expanded={sidebarOpen}
            aria-controls="admin-sidebar"
            className="lg:hidden w-10 h-10 rounded-xl border border-surface-border flex items-center justify-center text-slate-700 hover:bg-surface-muted hover:text-primary transition-colors shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
          >
            <Menu size={18} aria-hidden="true" />
          </button>

          <div className="flex items-center gap-2 min-w-0">
            <span className="inline-flex items-center text-[10px] bg-primary-light text-primary-dark px-2 py-0.5 rounded-full font-bold tracking-wide uppercase shrink-0">
              Quản trị
            </span>
            <span className="text-slate-300 hidden sm:inline" aria-hidden="true">
              /
            </span>
            <span className="text-sm font-bold text-slate-800 truncate hidden sm:inline">
              {currentNav.pageTitle}
            </span>
          </div>

          <div className="flex items-center gap-2 ml-auto shrink-0">
            {/* Account Popover Menu */}
            <div
              className={`qc-adm-menu ${accountMenuOpen ? 'is-open' : ''}`}
              ref={accountMenuRef}
              onBlur={(e) => {
                if (
                  accountMenuOpen &&
                  e.relatedTarget &&
                  !accountMenuRef.current?.contains(e.relatedTarget as Node)
                ) {
                  closeAccountMenu(false);
                }
              }}
            >
              <button
                ref={accountTriggerRef}
                type="button"
                onClick={() => setAccountMenuOpen((prev) => !prev)}
                onKeyDown={handleAccountTriggerKeyDown}
                aria-expanded={accountMenuOpen}
                aria-haspopup="menu"
                aria-controls={accountMenuId}
                aria-label="Menu tài khoản quản trị"
                className="qc-adm-menu-tr"
              >
                <div
                  aria-hidden="true"
                  className="w-7 h-7 rounded-full bg-primary text-white flex items-center justify-center text-xs font-bold shrink-0"
                >
                  {avatarInitial}
                </div>
                <span className="hidden sm:inline truncate max-w-[150px] text-slate-800">
                  {displayName}
                </span>
                <ChevronDown size={14} aria-hidden="true" className="qc-adm-menu-chev" />
              </button>

              <div
                ref={accountPanelRef}
                id={accountMenuId}
                role="menu"
                aria-label="Tác vụ tài khoản"
                aria-hidden={!accountMenuOpen}
                onKeyDown={handleAccountPanelKeyDown}
                className="qc-adm-menu-pn"
              >
                <div className="qc-adm-menu-hd">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-bold text-slate-900 truncate">{displayName}</p>
                    <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-md bg-primary-light text-primary-dark shrink-0">
                      Admin
                    </span>
                  </div>
                  {user?.username && (
                    <p className="text-[11px] text-slate-500 truncate mt-0.5">@{user.username}</p>
                  )}
                </div>

                <ul className="qc-adm-menu-ls" role="none">
                  <li role="none">
                    <button
                      ref={(el) => {
                        accountItemRefs.current[0] = el;
                      }}
                      type="button"
                      role="menuitem"
                      tabIndex={accountMenuOpen ? 0 : -1}
                      onClick={() => {
                        closeAccountMenu(false);
                        navigate('/user/dashboard');
                      }}
                      className="qc-adm-menu-it"
                    >
                      <span
                        className="qc-adm-menu-ic"
                        style={
                          { '--ic-bg': '#eef7ed', '--ic-fg': '#5e8850' } as React.CSSProperties
                        }
                        aria-hidden="true"
                      >
                        <StudentViewCapIcon size={20} />
                      </span>
                      <span className="min-w-0">
                        <b>Giao diện học viên</b>
                        <small>Chuyển sang trải nghiệm làm bài thi</small>
                      </span>
                    </button>
                  </li>
                  <li role="none">
                    <button
                      ref={(el) => {
                        accountItemRefs.current[1] = el;
                      }}
                      type="button"
                      role="menuitem"
                      tabIndex={accountMenuOpen ? 0 : -1}
                      onClick={() => {
                        closeAccountMenu(true);
                        setChangePasswordOpen(true);
                      }}
                      className="qc-adm-menu-it"
                    >
                      <span
                        className="qc-adm-menu-ic"
                        style={
                          { '--ic-bg': '#fff6e0', '--ic-fg': '#d97706' } as React.CSSProperties
                        }
                        aria-hidden="true"
                      >
                        <PasswordKeyIcon size={20} />
                      </span>
                      <span className="min-w-0">
                        <b>Đổi mật khẩu</b>
                        <small>Cập nhật mật khẩu tài khoản</small>
                      </span>
                    </button>
                  </li>
                  <li role="separator" aria-hidden="true" className="qc-adm-menu-hr" />
                  <li role="none">
                    <button
                      ref={(el) => {
                        accountItemRefs.current[2] = el;
                      }}
                      type="button"
                      role="menuitem"
                      tabIndex={accountMenuOpen ? 0 : -1}
                      disabled={isLoggingOut}
                      onClick={async () => {
                        if (isLoggingOut) return;
                        setIsLoggingOut(true);
                        closeAccountMenu(false);
                        try {
                          await logout();
                          navigate('/login', { replace: true });
                        } finally {
                          setIsLoggingOut(false);
                        }
                      }}
                      className="qc-adm-menu-it is-danger"
                    >
                      <span
                        className="qc-adm-menu-ic"
                        style={
                          { '--ic-bg': '#fee2e2', '--ic-fg': '#dc2626' } as React.CSSProperties
                        }
                        aria-hidden="true"
                      >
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
        </header>

        <main className="flex-1 lg:overflow-y-auto p-4 sm:p-6 bg-surface-bg min-w-0">
          {children}
        </main>
      </div>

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

export default AdminLayout;
