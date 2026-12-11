import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/auth-context';
import {
  LayoutDashboard,
  Users,
  Database,
  FileText,
  Bot,
  LogOut,
  PlusCircle,
  Menu,
  X,
  KeyRound,
} from 'lucide-react';
import ChangePasswordModal from '../components/auth/ChangePasswordModal';
import { Toast } from '../components/ui';

const nav = [
  { to: '/admin/dashboard', icon: <LayoutDashboard size={17} aria-hidden="true" />, label: 'Tổng quan' },
  { to: '/admin/users', icon: <Users size={17} aria-hidden="true" />, label: 'Người dùng' },
  { to: '/admin/questions', icon: <Database size={17} aria-hidden="true" />, label: 'Ngân hàng câu hỏi' },
  { to: '/admin/exams', icon: <FileText size={17} aria-hidden="true" />, label: 'Đề thi' },
  { to: '/admin/chatbot', icon: <Bot size={17} aria-hidden="true" />, label: 'Trợ lý AI' },
];

const AdminLayout = ({ children }: { children: ReactNode }) => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [changePasswordOpen, setChangePasswordOpen] = useState(false);
  const [passwordToast, setPasswordToast] = useState<string | null>(null);
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  const isEmbed = window.self !== window.top;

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

  if (isEmbed) {
    return (
      <div className="flex h-screen overflow-hidden font-sans bg-surface-bg">
        <main className="flex-1 overflow-y-auto p-0">
          {children}
        </main>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen lg:h-screen lg:overflow-hidden font-sans bg-surface-bg">
      {/* Mobile Sidebar Backdrop */}
      {sidebarOpen && (
        <div
          aria-hidden="true"
          onClick={() => setSidebarOpen(false)}
          className="fixed inset-0 z-30 bg-slate-900/50 backdrop-blur-sm lg:hidden"
        />
      )}

      {/* Sidebar */}
      <aside
        id="admin-sidebar"
        aria-label="Thanh điều hướng quản trị"
        className={`fixed inset-y-0 left-0 z-40 w-64 lg:w-56 bg-sidebar flex flex-col flex-shrink-0 overflow-y-auto transition-transform duration-200 lg:static lg:translate-x-0 ${
          sidebarOpen ? 'translate-x-0 shadow-2xl' : '-translate-x-full'
        }`}
      >
        <div className="flex items-center justify-between gap-2.5 px-4 py-5 border-b border-white/15 text-white">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-white/95 p-1 flex items-center justify-center shrink-0 shadow-sm">
              <img src="/logo.png" alt="QuizChat" className="w-full h-full object-contain" />
            </div>
            <div className="min-w-0">
              <div className="text-sm font-bold truncate">QuizChat</div>
              <div className="text-[11px] text-emerald-100/90 mt-0.5 truncate">Bảng điều khiển</div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            aria-label="Đóng menu điều hướng"
            className="lg:hidden w-9 h-9 rounded-lg flex items-center justify-center text-emerald-100 hover:bg-white/10 hover:text-white transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        <nav aria-label="Menu quản trị" className="flex-1 px-2.5 py-3 flex flex-col gap-1">
          {nav.map(item => (
            <NavLink
              key={item.to}
              to={item.to}
              onClick={() => setSidebarOpen(false)}
              className={({ isActive }) =>
                `flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-[13.5px] font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-white/70 ${
                  isActive
                    ? 'bg-primary text-white shadow-sm'
                    : 'text-emerald-100/90 hover:bg-white/10 hover:text-white'
                }`
              }
            >
              {item.icon}
              <span>{item.label}</span>
            </NavLink>
          ))}
        </nav>

        <div className="px-2.5 py-3 border-t border-white/15 flex flex-col gap-3">
          <button
            type="button"
            onClick={() => {
              setSidebarOpen(false);
              navigate('/admin/chatbot');
            }}
            className="flex items-center justify-center gap-2 w-full py-2.5 bg-primary hover:bg-primary-mid text-white text-sm font-semibold rounded-xl transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-white/70"
          >
            <PlusCircle size={15} aria-hidden="true" />
            <span>Tạo đề thi mới</span>
          </button>
          <div className="flex items-center gap-2">
            <div
              aria-hidden="true"
              className="w-8 h-8 rounded-full bg-primary text-white flex items-center justify-center text-xs font-bold flex-shrink-0"
            >
              {user?.fullName?.charAt(0) ?? user?.username?.charAt(0)?.toUpperCase() ?? 'A'}
            </div>
            <div className="flex-1 min-w-0">
              <div className="text-xs text-white font-semibold truncate">{user?.fullName ?? user?.username}</div>
              <div className="text-[11px] text-emerald-100/80 truncate">Quản trị viên nội dung</div>
            </div>
            <button
              type="button"
              onClick={() => {
                setSidebarOpen(false);
                setChangePasswordOpen(true);
              }}
              aria-label="Đổi mật khẩu"
              title="Đổi mật khẩu"
              className="w-8 h-8 rounded-lg flex items-center justify-center text-emerald-100/90 hover:text-white hover:bg-white/10 transition-colors shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-white/70"
            >
              <KeyRound size={15} aria-hidden="true" />
            </button>
            <button
              type="button"
              disabled={isLoggingOut}
              onClick={async () => {
                if (isLoggingOut) return;
                setIsLoggingOut(true);
                try {
                  await logout();
                  navigate('/login', { replace: true });
                } finally {
                  setIsLoggingOut(false);
                }
              }}
              aria-label="Đăng xuất"
              title="Đăng xuất"
              className="w-9 h-9 rounded-lg flex items-center justify-center text-emerald-100/90 hover:text-white hover:bg-white/10 disabled:opacity-50 transition-colors shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-white/70"
            >
              <LogOut size={15} aria-hidden="true" />
            </button>
          </div>
        </div>
      </aside>

      {/* Main area */}
      <div className="flex-1 flex flex-col min-w-0 lg:overflow-hidden">
        {/* Topbar */}
        <header className="h-14 bg-surface-card border-b border-surface-border flex items-center px-4 sm:px-6 gap-3 sticky top-0 z-20 flex-shrink-0">
          <button
            type="button"
            onClick={() => setSidebarOpen(prev => !prev)}
            aria-label={sidebarOpen ? 'Đóng menu điều hướng' : 'Mở menu điều hướng'}
            aria-expanded={sidebarOpen}
            aria-controls="admin-sidebar"
            className="lg:hidden w-10 h-10 rounded-xl border border-surface-border flex items-center justify-center text-slate-700 hover:bg-surface-muted hover:text-primary transition-colors shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
          >
            <Menu size={18} aria-hidden="true" />
          </button>

          <div className="flex items-center gap-2 text-primary font-bold text-[15px] min-w-0">
            <img src="/logo.png" alt="QuizChat" className="w-6 h-6 object-contain shrink-0" />
            <span className="truncate">QuizChat</span>
            <span className="text-[10px] bg-primary-light text-primary-dark px-2 py-0.5 rounded-full font-semibold tracking-wide whitespace-nowrap">
              QUẢN TRỊ
            </span>
          </div>

          <div className="flex items-center gap-2.5 ml-auto shrink-0">
            <span className="hidden sm:inline text-xs font-semibold text-slate-700 truncate max-w-[160px]">
              {user?.fullName ?? user?.username}
            </span>
            <div
              aria-hidden="true"
              className="w-8 h-8 rounded-full bg-primary text-white flex items-center justify-center text-xs font-bold"
            >
              {user?.fullName?.charAt(0) ?? user?.username?.charAt(0)?.toUpperCase() ?? 'A'}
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
