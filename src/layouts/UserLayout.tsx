import { useState, useEffect, useRef } from 'react';
import type { ReactNode } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/auth-context';
import { BookOpen, Bell, LogOut, Menu, X, KeyRound } from 'lucide-react';
import { notificationsApi } from '../api/services';
import UserChatbot from '../pages/user/UserChatbot';
import ChangePasswordModal from '../components/auth/ChangePasswordModal';
import { Toast } from '../components/ui';

interface NotificationItem {
  notificationId: number;
  title: string;
  message: string;
  type: string;
  targetId?: number;
  isRead: boolean;
  createdAt: string;
}

const navItems = [
  { to: '/user/dashboard', label: 'Trang chủ' },
  { to: '/user/exams', label: 'Đề thi' },
  { to: '/user/history', label: 'Kết quả' },
  { to: '/user/wrong-questions', label: 'Ôn tập câu sai' },
];

const UserLayout = ({ children }: { children: ReactNode }) => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const [isOpen, setIsOpen] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [notificationsUnavailable, setNotificationsUnavailable] = useState(false);
  const [changePasswordOpen, setChangePasswordOpen] = useState(false);
  const [passwordToast, setPasswordToast] = useState<string | null>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);

  const fetchNotifications = async () => {
    try {
      const res = await notificationsApi.getAll();
      setNotifications(res.data);
      setNotificationsUnavailable(false);
      
      const lastCheckedTimeStr = localStorage.getItem('lastCheckedNotificationTime') || '1970-01-01T00:00:00.000Z';
      const lastCheckedTime = new Date(lastCheckedTimeStr);
      
      const unread = res.data.filter((n: NotificationItem) => new Date(n.createdAt) > lastCheckedTime).length;
      setUnreadCount(unread);
    } catch (e) {
      setNotificationsUnavailable(true);
    }
  };

  useEffect(() => {
    fetchNotifications();
    if (notificationsUnavailable) {
      return;
    }

    const interval = setInterval(fetchNotifications, 10000);
    return () => clearInterval(interval);
  }, [notificationsUnavailable]);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsOpen(false);
        setMobileNavOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  const handleToggleDropdown = () => {
    if (!isOpen) {
      // Clear unread count locally when opening dropdown
      localStorage.setItem('lastCheckedNotificationTime', new Date().toISOString());
      setUnreadCount(0);
      void fetchNotifications();
    }
    setIsOpen(!isOpen);
  };

  const handleMarkAllRead = async () => {
    try {
      await notificationsApi.markAllRead();
      fetchNotifications();
    } catch (e) {
      console.error("Failed to mark notifications as read:", e);
    }
  };

  const handleNotificationClick = () => {
    setIsOpen(false);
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
    <div className="flex flex-col min-h-screen bg-surface-bg font-sans">
      {/* Topbar */}
      <header className="bg-surface-card border-b border-surface-border sticky top-0 z-40 shadow-sm">
        <div className="h-14 flex items-center px-4 sm:px-6 lg:px-7 gap-3 sm:gap-6">
          <button
            type="button"
            onClick={() => setMobileNavOpen(prev => !prev)}
            aria-label={mobileNavOpen ? 'Đóng menu điều hướng' : 'Mở menu điều hướng'}
            aria-expanded={mobileNavOpen}
            aria-controls="user-mobile-nav"
            className="md:hidden w-10 h-10 rounded-xl border border-surface-border flex items-center justify-center text-slate-700 hover:bg-surface-muted hover:text-primary transition-colors shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
          >
            {mobileNavOpen ? <X size={18} aria-hidden="true" /> : <Menu size={18} aria-hidden="true" />}
          </button>

          <div className="flex items-center gap-2 text-primary font-bold text-lg whitespace-nowrap shrink-0">
            <BookOpen size={22} aria-hidden="true" />
            <span>QuizChat</span>
          </div>

          <nav aria-label="Điều hướng chính" className="hidden md:flex items-center gap-1 flex-1">
            {navItems.map(({ to, label }) => (
              <NavLink
                key={to}
                to={to}
                className={({ isActive }) =>
                  `px-3.5 py-2 rounded-xl text-sm font-medium transition-colors whitespace-nowrap focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 ${
                    isActive
                      ? 'bg-primary-light text-primary-dark font-semibold'
                      : 'text-slate-600 hover:text-primary hover:bg-primary-light/60'
                  }`
                }
              >
                {label}
              </NavLink>
            ))}
          </nav>

          <div className="flex items-center gap-2 ml-auto shrink-0">
            {/* Notification System */}
            <div className="relative" ref={dropdownRef}>
              <button
                type="button"
                onClick={handleToggleDropdown}
                aria-label={unreadCount > 0 ? `Thông báo (${unreadCount} chưa đọc)` : 'Thông báo'}
                aria-expanded={isOpen}
                aria-haspopup="true"
                className="relative w-10 h-10 rounded-xl border border-surface-border flex items-center justify-center text-slate-600 hover:text-primary hover:bg-surface-muted transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
              >
                <Bell size={18} aria-hidden="true" />
                {unreadCount > 0 && (
                  <span
                    aria-hidden="true"
                    className="absolute -top-1 -right-1 min-w-4 h-4 px-1 bg-red-600 text-white text-[10px] font-black rounded-full flex items-center justify-center border border-white"
                  >
                    {unreadCount}
                  </span>
                )}
              </button>

              {/* Dropdown Menu */}
              {isOpen && (
                <div
                  role="region"
                  aria-label="Danh sách thông báo"
                  className="fixed left-4 right-4 top-16 sm:absolute sm:left-auto sm:right-0 sm:top-auto sm:mt-2 sm:w-80 bg-surface-card border border-surface-border rounded-2xl shadow-xl z-50 overflow-hidden"
                >
                  {/* Header */}
                  <div className="px-4 py-3 border-b border-surface-border bg-surface-bg flex items-center justify-between">
                    <h4 className="text-xs font-bold text-slate-700 uppercase tracking-wider">Thông báo</h4>
                    {unreadCount > 0 && (
                      <button
                        type="button"
                        onClick={handleMarkAllRead}
                        className="text-xs font-bold text-primary hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 rounded px-1"
                      >
                        Đọc tất cả
                      </button>
                    )}
                  </div>

                  {/* List Items */}
                  <div className="max-h-80 overflow-y-auto divide-y divide-slate-100">
                    {notificationsUnavailable && notifications.length === 0 ? (
                      <div className="px-4 py-8 text-center text-slate-500 text-xs font-medium">
                        Không thể tải thông báo lúc này
                      </div>
                    ) : notifications.length === 0 ? (
                      <div className="px-4 py-8 text-center text-slate-500 text-xs font-medium">
                        Không có thông báo mới
                      </div>
                    ) : (
                      notifications.map((n) => {
                        const lastTime = new Date(localStorage.getItem('lastCheckedNotificationTime') || '1970-01-01T00:00:00.000Z');
                        const isUnread = new Date(n.createdAt) > lastTime;
                        return (
                          <button
                            type="button"
                            key={n.notificationId}
                            onClick={handleNotificationClick}
                            className={`w-full text-left px-4 py-3.5 hover:bg-surface-bg cursor-pointer transition-colors flex items-start gap-3 focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary/40 ${
                              isUnread ? 'bg-primary-light/40' : ''
                            }`}
                          >
                            <div
                              aria-hidden="true"
                              className={`w-2 h-2 rounded-full mt-1.5 shrink-0 ${
                                isUnread ? 'bg-primary' : 'bg-transparent'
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

                  {/* Footer */}
                  <div className="px-4 py-2.5 border-t border-surface-border bg-surface-bg text-center">
                    <button
                      type="button"
                      onClick={() => { setIsOpen(false); navigate('/user/exams'); }}
                      className="text-xs font-bold text-primary hover:text-primary-dark focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 rounded px-2 py-1"
                    >
                      Xem tất cả đề thi
                    </button>
                  </div>
                </div>
              )}
            </div>

            <div className="flex items-center gap-2 min-w-0">
              <div
                aria-hidden="true"
                className="w-8 h-8 rounded-full bg-primary text-white flex items-center justify-center text-sm font-bold shrink-0"
              >
                {user?.fullName?.charAt(0) ?? user?.username?.charAt(0)?.toUpperCase() ?? 'U'}
              </div>
              <span className="hidden sm:inline text-sm font-medium text-slate-800 truncate max-w-[160px]">
                {user?.fullName ?? user?.username}
              </span>
            </div>

            <button
              type="button"
              onClick={() => setChangePasswordOpen(true)}
              aria-label="Đổi mật khẩu"
              title="Đổi mật khẩu"
              className="w-10 h-10 rounded-xl flex items-center justify-center text-slate-500 hover:text-primary hover:bg-primary-light/60 transition-colors shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
            >
              <KeyRound size={17} aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={() => { logout(); navigate('/login'); }}
              aria-label="Đăng xuất"
              title="Đăng xuất"
              className="w-10 h-10 rounded-xl flex items-center justify-center text-slate-500 hover:text-red-600 hover:bg-red-50 transition-colors shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-red-500/40"
            >
              <LogOut size={17} aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Mobile Navigation Drawer */}
        {mobileNavOpen && (
          <nav
            id="user-mobile-nav"
            aria-label="Menu di động"
            className="md:hidden border-t border-surface-border bg-surface-card px-4 py-2.5 flex flex-col gap-1"
          >
            <div className="px-3 py-1.5 text-xs font-semibold text-slate-500 sm:hidden">
              Tài khoản: <span className="text-slate-800">{user?.fullName ?? user?.username}</span>
            </div>
            {navItems.map(({ to, label }) => (
              <NavLink
                key={to}
                to={to}
                onClick={() => setMobileNavOpen(false)}
                className={({ isActive }) =>
                  `px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 ${
                    isActive
                      ? 'bg-primary-light text-primary-dark font-semibold'
                      : 'text-slate-700 hover:text-primary hover:bg-primary-light/60'
                  }`
                }
              >
                {label}
              </NavLink>
            ))}
            <button
              type="button"
              onClick={() => {
                setMobileNavOpen(false);
                setChangePasswordOpen(true);
              }}
              className="flex items-center gap-2 px-3.5 py-2.5 rounded-xl text-sm font-medium text-slate-700 hover:text-primary hover:bg-primary-light/60 transition-colors text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
            >
              <KeyRound size={16} aria-hidden="true" />
              <span>Đổi mật khẩu</span>
            </button>
          </nav>
        )}
      </header>

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-5 sm:py-7 min-w-0">
        {children}
      </main>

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
