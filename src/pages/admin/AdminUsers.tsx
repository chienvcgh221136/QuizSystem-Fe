import React, { useEffect, useId, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import AdminLayout from '../../layouts/AdminLayout';
import { useAuth } from '../../context/auth-context';
import {
  getAttemptStatusBadge,
  isCompletedAttemptStatus,
  resolveAttemptMetrics,
  usersApi,
  type AdminCreatedExamHistoryItem,
} from '../../api/services';
import { stripCreatedByAI } from '../../utils/strings';
import {
  UserPlus,
  Edit2,
  Trash2,
  Shield,
  User as UserIcon,
  Check,
  History,
  Clock,
  Award,
  AlertCircle,
  Loader2,
  FileSpreadsheet,
  X,
  Eye,
  EyeOff,
  CheckCircle2,
  XCircle,
  Users as UsersIcon,
  ChevronLeft,
  ChevronRight,
  Power,
  Layers,
  FileText,
  Sparkles,
  BookOpen,
} from 'lucide-react';
import { Modal, ConfirmDialog, Toast, Badge, GliderTabs, RefreshCircleIcon, SearchMagnifierIcon } from '../../components/ui';
import ExcelUserImportModal from '../../components/admin/ExcelUserImportModal';
import StudentGroupsTab from '../../components/admin/StudentGroupsTab';

interface User {
  userId: number;
  username: string;
  fullName?: string;
  email?: string;
  role: string;
  isActive?: boolean;
  createdAt: string;
  attemptCount?: number;
  inProgressAttemptCount?: number;
  activeGroupCount?: number;
  blockingGroupCount?: number;
  blockingAssignmentCount?: number;
  pastAssignmentCount?: number;
  ownedGroupCount?: number;
  ownedAssignmentCount?: number;
}

interface ExamHistory {
  resultId: number;
  title: string;
  score: number | null;
  totalScore: number | null;
  duration: string;
  submitTime: string;
  status?: string;
  percentage?: number | null;
  passed?: boolean | null;
  scoringVersion?: string | null;
  snapshotVersion?: number | null;
  correctAnswers?: number | null;
  totalQuestions?: number | null;
}

type RoleFilter = 'All' | 'User' | 'Admin';
type StatusFilter = 'all' | 'active' | 'inactive';

const PAGE_SIZE = 15;

const getScoreTone = (pct: number | null, passed: boolean | null) => {
  if (passed === false || (pct !== null && pct < 50)) {
    return {
      badge: 'bg-red-50 text-red-700 border-red-200',
      bar: 'bg-red-500',
    };
  }
  if (pct !== null && pct >= 80) {
    return {
      badge: 'bg-emerald-50 text-emerald-800 border-emerald-200',
      bar: 'bg-emerald-500',
    };
  }
  if (pct !== null && pct >= 50) {
    return {
      badge: 'bg-sky-50 text-sky-800 border-sky-200',
      bar: 'bg-sky-500',
    };
  }
  if (passed === true) {
    return {
      badge: 'bg-emerald-50 text-emerald-800 border-emerald-200',
      bar: 'bg-emerald-500',
    };
  }
  return {
    badge: 'bg-slate-100 text-slate-700 border-slate-200',
    bar: 'bg-slate-300',
  };
};

const AdminUsers: React.FC = () => {
  const { user: currentUser } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState(() => searchParams.get('search') ?? '');
  const [sectionTab, setSectionTab] = useState<'users' | 'groups'>(() =>
    searchParams.get('tab') === 'groups' ? 'groups' : 'users'
  );
  const [roleFilter, setRoleFilter] = useState<RoleFilter>('All');
  const [togglingActiveId, setTogglingActiveId] = useState<number | null>(null);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [currentPage, setCurrentPage] = useState(1);

  const [showModal, setShowModal] = useState(() => searchParams.get('action') === 'create');
  const [editingUser, setEditingUser] = useState<User | null>(null);
  const [form, setForm] = useState({
    username: '',
    fullName: '',
    email: '',
    role: 'User',
    passwordHash: '',
  });
  const [showPassword, setShowPassword] = useState(false);
  const [saving, setSaving] = useState(false);

  const [showHistory, setShowHistory] = useState(false);
  const [selectedUser, setSelectedUser] = useState<User | null>(null);
  const [history, setHistory] = useState<ExamHistory[]>([]);
  const [createdExams, setCreatedExams] = useState<AdminCreatedExamHistoryItem[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [historyError, setHistoryError] = useState<string | null>(null);

  const [error, setError] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<User | null>(null);
  const [deleteConfirmAck, setDeleteConfirmAck] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [showImportModal, setShowImportModal] = useState(
    () => searchParams.get('action') === 'import'
  );
  const [toast, setToast] = useState<{
    message: string;
    variant: 'success' | 'error' | 'warning' | 'info';
  } | null>(null);

  const searchInputId = useId();
  const statusFilterSelectId = useId();
  const usernameId = useId();
  const fullNameId = useId();
  const emailId = useId();
  const passwordId = useId();
  const roleLabelId = useId();

  const fetchUsers = React.useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const res = await usersApi.getAll();
      setUsers(Array.isArray(res.data) ? res.data : []);
    } catch (e) {
      console.error(e);
      setLoadError('Không thể tải danh sách người dùng. Vui lòng thử lại.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const init = async () => {
      await fetchUsers();
    };
    void init();
  }, [fetchUsers]);

  useEffect(() => {
    if (!searchParams.has('action')) return;
    const next = new URLSearchParams(searchParams);
    next.delete('action');
    setSearchParams(next, { replace: true });
  }, [searchParams, setSearchParams]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.username.trim()) {
      setError('Vui lòng nhập Username.');
      return;
    }
    if (editingUser && isSelfUser(editingUser)) {
      setError('Không thể chỉnh sửa chính tài khoản đang đăng nhập.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      if (editingUser) {
        await usersApi.update(editingUser.userId, { ...editingUser, ...form });
        setToast({ message: `Đã cập nhật tài khoản @${editingUser.username}.`, variant: 'success' });
      } else {
        await usersApi.create(form);
        setToast({
          message: `Đã tạo tài khoản @${form.username.trim()}.`,
          variant: 'success',
        });
      }
      setShowModal(false);
      await fetchUsers();
    } catch (e: unknown) {
      console.error(e);
      const axiosErr = e as { response?: { data?: { message?: string } } };
      const errMsg = axiosErr.response?.data?.message || 'Có lỗi xảy ra, vui lòng thử lại.';
      setError(errMsg);
    } finally {
      setSaving(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget || !deleteConfirmAck) return;
    setDeleting(true);
    try {
      await usersApi.delete(deleteTarget.userId);
      setToast({ message: `Đã xóa tài khoản @${deleteTarget.username}.`, variant: 'success' });
      setDeleteTarget(null);
      setDeleteConfirmAck(false);
      await fetchUsers();
    } catch (e: unknown) {
      console.error(e);
      const axiosErr = e as { response?: { data?: { message?: string } } };
      setToast({
        message: axiosErr?.response?.data?.message || 'Không thể xóa người dùng. Vui lòng thử lại.',
        variant: 'error',
      });
    } finally {
      setDeleting(false);
    }
  };

  const getDeactivateBlockReason = (target: User): string | null => {
    if (isSelfUser(target)) return 'Không thể vô hiệu hóa tài khoản đang đăng nhập';
    if (target.isActive !== false && (target.inProgressAttemptCount ?? 0) > 0) {
      return `Học viên đang có ${target.inProgressAttemptCount} bài thi đang làm dở — không thể vô hiệu hóa`;
    }
    return null;
  };

  const getDeleteBlockReason = (target: User): string | null => {
    if (isSelfUser(target)) return 'Không thể xóa tài khoản đang đăng nhập';
    if (target.isActive !== false) return 'Vô hiệu hóa tài khoản trước khi xóa vĩnh viễn';
    if ((target.inProgressAttemptCount ?? 0) > 0) {
      return `Đang có ${target.inProgressAttemptCount} bài thi đang làm dở — không thể xóa`;
    }
    if ((target.blockingGroupCount ?? 0) > 0) {
      return `Đang thuộc ${target.blockingGroupCount} nhóm sẽ còn dưới 2 thành viên nếu xóa`;
    }
    if ((target.blockingAssignmentCount ?? 0) > 0) {
      return `Đang nằm trong ${target.blockingAssignmentCount} đợt giao đề còn hiệu lực`;
    }
    return null;
  };

  const handleToggleActive = async (target: User) => {
    if (togglingActiveId !== null || getDeactivateBlockReason(target)) return;
    const nextActive = target.isActive === false;
    setTogglingActiveId(target.userId);
    try {
      await usersApi.update(target.userId, {
        ...target,
        isActive: nextActive,
      });
      setToast({
        message: nextActive
          ? `Đã kích hoạt lại tài khoản @${target.username}.`
          : `Đã vô hiệu hóa tài khoản @${target.username}.`,
        variant: 'success',
      });
      await fetchUsers();
    } catch (e: unknown) {
      const axiosErr = e as { response?: { data?: { message?: string } } };
      setToast({
        message: axiosErr?.response?.data?.message || 'Không thể thay đổi trạng thái tài khoản.',
        variant: 'error',
      });
    } finally {
      setTogglingActiveId(null);
    }
  };

  const openEdit = (user: User) => {
    if (isSelfUser(user)) return;
    setError(null);
    setShowPassword(false);
    setEditingUser(user);
    setForm({
      username: user.username,
      fullName: user.fullName || '',
      email: user.email || '',
      role: user.role,
      passwordHash: '',
    });
    setShowModal(true);
  };

  const openHistory = async (user: User) => {
    setSelectedUser(user);
    setShowHistory(true);
    setLoadingHistory(true);
    setHistoryError(null);
    setHistory([]);
    setCreatedExams([]);
    try {
      if (user.role === 'Admin') {
        const res = await usersApi.getCreatedExams(user.userId);
        setCreatedExams(Array.isArray(res.data) ? res.data : []);
      } else {
        const res = await usersApi.getHistory(user.userId);
        setHistory(Array.isArray(res.data) ? res.data : []);
      }
    } catch (e) {
      console.error(e);
      setHistoryError(
        user.role === 'Admin'
          ? 'Không thể tải lịch sử tạo đề thi của quản trị viên này.'
          : 'Không thể tải lịch sử làm bài của người dùng này.'
      );
    } finally {
      setLoadingHistory(false);
    }
  };

  const openCreate = () => {
    setError(null);
    setShowPassword(false);
    setEditingUser(null);
    setForm({ username: '', fullName: '', email: '', role: 'User', passwordHash: '' });
    setShowModal(true);
  };

  const isSelfUser = (u: User) =>
    (currentUser?.userId !== undefined && u.userId === currentUser.userId) ||
    (currentUser?.username !== undefined &&
      u.username.toLowerCase() === currentUser.username.toLowerCase());

  const roleCounts = useMemo(() => {
    let admin = 0;
    let student = 0;
    for (const u of users) {
      if (u.role === 'Admin') admin += 1;
      else student += 1;
    }
    return {
      all: users.length,
      student,
      admin,
    };
  }, [users]);

  const filteredAndSorted = useMemo(() => {
    const q = search.trim().toLowerCase();
    const filtered = users.filter((u) => {
      if (roleFilter === 'Admin' && u.role !== 'Admin') return false;
      if (roleFilter === 'User' && u.role === 'Admin') return false;
      if (statusFilter === 'active' && u.isActive === false) return false;
      if (statusFilter === 'inactive' && u.isActive !== false) return false;
      if (!q) return true;
      return (
        u.username.toLowerCase().includes(q) ||
        (u.fullName?.toLowerCase().includes(q) ?? false) ||
        (u.email?.toLowerCase().includes(q) ?? false)
      );
    });

    return [...filtered].sort((a, b) => {
      const timeA = new Date(a.createdAt).getTime() || 0;
      const timeB = new Date(b.createdAt).getTime() || 0;
      return timeB - timeA;
    });
  }, [users, roleFilter, statusFilter, search]);

  const totalPages = Math.max(1, Math.ceil(filteredAndSorted.length / PAGE_SIZE));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedUsers = filteredAndSorted.slice(
    (safePage - 1) * PAGE_SIZE,
    safePage * PAGE_SIZE
  );
  const startIndex = filteredAndSorted.length === 0 ? 0 : (safePage - 1) * PAGE_SIZE + 1;
  const endIndex = Math.min(safePage * PAGE_SIZE, filteredAndSorted.length);

  const hasActiveFilters =
    search.trim().length > 0 || roleFilter !== 'All' || statusFilter !== 'all';

  const resetFilters = () => {
    setSearch('');
    setRoleFilter('All');
    setStatusFilter('all');
    setCurrentPage(1);
  };

  return (
    <AdminLayout>
      <div className="flex flex-col gap-5 sm:gap-6">
        {toast && (
          <div className="fixed top-4 right-4 z-50 w-[calc(100vw-2rem)] sm:w-96">
            <Toast
              variant={toast.variant}
              message={toast.message}
              duration={4000}
              onClose={() => setToast(null)}
            />
          </div>
        )}

        {/* Header */}
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div>
            <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight">
              Quản lý người dùng
            </h1>
            <p className="text-sm text-slate-600 mt-1">
              Quản lý tài khoản, phân quyền truy cập và theo dõi lịch sử làm bài của thí sinh.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => void fetchUsers()}
              disabled={loading}
              className="inline-flex items-center justify-center gap-2 bg-surface-card border border-surface-border text-slate-700 px-3.5 py-2.5 rounded-xl text-xs sm:text-sm font-semibold hover:bg-surface-muted transition-colors shadow-sm disabled:opacity-60 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
            >
              <RefreshCircleIcon size={18} spinning={loading} />
              <span>Làm mới</span>
            </button>
            <button
              type="button"
              onClick={() => setShowImportModal(true)}
              className="inline-flex items-center justify-center gap-2 bg-surface-card border border-surface-border text-slate-800 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold hover:bg-surface-muted transition-colors shadow-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
            >
              <FileSpreadsheet size={17} className="text-primary" aria-hidden="true" />
              <span>Import Excel</span>
            </button>
            <button
              type="button"
              onClick={openCreate}
              className="inline-flex items-center justify-center gap-2 bg-primary text-white px-4 sm:px-5 py-2.5 rounded-xl text-xs sm:text-sm font-bold hover:bg-primary-dark transition-colors shadow-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
            >
              <UserPlus size={17} aria-hidden="true" />
              <span>Thêm người dùng</span>
            </button>
          </div>
        </div>

        {/* Top-level Section Tabs: Tài khoản / Nhóm học viên */}
        <section aria-label="Chế độ quản lý người dùng và nhóm">
          <GliderTabs<'users' | 'groups'>
            ariaLabel="Chọn mục quản lý"
            value={sectionTab}
            onChange={(next) => setSectionTab(next)}
            items={[
              {
                id: 'users',
                label: 'Tài khoản người dùng',
                count: loading ? '...' : users.length,
                icon: <UsersIcon size={15} />,
                tone: 'primary',
              },
              {
                id: 'groups',
                label: 'Nhóm học viên',
                icon: <Layers size={15} />,
                tone: 'blue',
              },
            ]}
          />
        </section>

        {sectionTab === 'groups' ? (
          <StudentGroupsTab users={users} onToast={setToast} />
        ) : (
        <>
        {/* Role Glider Tabs */}
        <section aria-label="Lọc người dùng theo vai trò">
          <GliderTabs<RoleFilter>
            ariaLabel="Lọc người dùng theo vai trò"
            value={roleFilter}
            onChange={(nextRole) => {
              setRoleFilter(nextRole);
              setCurrentPage(1);
            }}
            items={[
              {
                id: 'All',
                label: 'Tất cả',
                count: loading ? '...' : roleCounts.all,
                icon: <UsersIcon size={15} />,
                tone: 'primary',
              },
              {
                id: 'User',
                label: 'Thí sinh',
                count: loading ? '...' : roleCounts.student,
                icon: <UserIcon size={15} />,
                tone: 'blue',
              },
              {
                id: 'Admin',
                label: 'Quản trị viên',
                count: loading ? '...' : roleCounts.admin,
                icon: <Shield size={15} />,
                tone: 'primary',
              },
            ]}
          />
        </section>

        {/* Toolbar */}
        <div className="bg-surface-card border border-surface-border rounded-2xl p-3.5 sm:p-4 flex flex-col md:flex-row md:items-center gap-3 shadow-sm">
          <div className="relative flex-1 min-w-0">
            <label htmlFor={searchInputId} className="sr-only">
              Tìm kiếm theo tên, username hoặc email
            </label>
            <SearchMagnifierIcon
              className="absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              size={18}
            />
            <input
              id={searchInputId}
              type="text"
              placeholder="Tìm kiếm theo tên, @username hoặc email..."
              className="w-full pl-10 pr-9 py-2.5 bg-surface-bg border border-surface-border rounded-xl text-sm text-slate-900 placeholder:text-slate-400 focus:bg-surface-card focus:outline-none focus:border-primary focus-visible:ring-2 focus-visible:ring-primary/20 transition-all"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setCurrentPage(1);
              }}
            />
            {search.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setSearch('');
                  setCurrentPage(1);
                }}
                aria-label="Xóa từ khóa tìm kiếm"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 w-6 h-6 rounded-full flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-slate-200/70 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              >
                <X size={14} aria-hidden="true" />
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <div className="flex items-center gap-2">
              <label htmlFor={statusFilterSelectId} className="text-xs font-semibold text-slate-500 whitespace-nowrap">
                Trạng thái:
              </label>
              <select
                id={statusFilterSelectId}
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(e.target.value as StatusFilter);
                  setCurrentPage(1);
                }}
                className="px-3 py-2 bg-surface-bg border border-surface-border rounded-xl text-xs font-semibold text-slate-800 focus:bg-surface-card focus:outline-none focus:border-primary focus-visible:ring-2 focus-visible:ring-primary/20 cursor-pointer"
              >
                <option value="all">Tất cả trạng thái</option>
                <option value="active">Còn hoạt động</option>
                <option value="inactive">Đã vô hiệu hóa</option>
              </select>
            </div>

            <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-600 bg-surface-bg px-3 py-2 rounded-xl border border-surface-border tabular-nums">
              <span className="font-bold text-primary">{filteredAndSorted.length}</span>
              <span>/ {users.length} người dùng</span>
            </div>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="text-xs font-bold text-primary hover:underline px-1.5 py-1 rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              >
                Xóa bộ lọc
              </button>
            )}
          </div>
        </div>

        {/* Users List / Table */}
        <div className="bg-surface-card border border-surface-border rounded-2xl overflow-hidden shadow-sm">
          {loading ? (
            <div className="flex flex-col items-center justify-center py-14 gap-3 text-slate-600">
              <Loader2 size={24} className="animate-spin text-primary" aria-hidden="true" />
              <span className="text-sm font-medium">Đang tải danh sách người dùng...</span>
            </div>
          ) : loadError ? (
            <div
              role="alert"
              className="m-4 flex flex-col items-center justify-center py-12 px-4 gap-3 bg-red-50 border border-red-200 rounded-xl text-center"
            >
              <AlertCircle size={26} className="text-red-600" aria-hidden="true" />
              <p className="text-sm font-semibold text-red-800">{loadError}</p>
              <button
                type="button"
                onClick={() => void fetchUsers()}
                className="px-4 py-2 rounded-xl bg-surface-card border border-red-200 text-xs font-bold text-red-700 hover:bg-red-100 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-red-500/40"
              >
                Thử lại
              </button>
            </div>
          ) : filteredAndSorted.length === 0 ? (
            <div className="px-6 py-14 text-center text-slate-600">
              <UserIcon size={32} className="mx-auto text-slate-400 mb-2.5" aria-hidden="true" />
              <p className="text-sm font-semibold text-slate-700">
                Không tìm thấy người dùng nào phù hợp.
              </p>
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="mt-3 inline-flex items-center gap-1.5 rounded-xl border border-surface-border bg-surface-bg px-3.5 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-100 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                >
                  <X size={13} aria-hidden="true" />
                  Đặt lại bộ lọc
                </button>
              )}
            </div>
          ) : (
            <>
              {/* Mobile Card View (< md) */}
              <div className="md:hidden divide-y divide-surface-border">
                {paginatedUsers.map((user) => {
                  const isSelf = isSelfUser(user);
                  const isAdminRole = user.role === 'Admin';
                  const deactivateReason = getDeactivateBlockReason(user);
                  const deleteReason = getDeleteBlockReason(user);
                  const inProgressCount = user.inProgressAttemptCount ?? 0;
                  return (
                    <div key={user.userId} className="p-4 flex flex-col gap-3">
                      <div className="flex items-start justify-between gap-3">
                        <button
                          type="button"
                          onClick={() => void openHistory(user)}
                          className="flex items-center gap-3 min-w-0 text-left group"
                        >
                          <div
                            aria-hidden="true"
                            className={`w-10 h-10 rounded-full flex items-center justify-center font-bold shrink-0 ${
                              isAdminRole
                                ? 'bg-primary-light text-primary-dark ring-1 ring-primary/20'
                                : 'bg-blue-50 text-blue-700 ring-1 ring-blue-200/80'
                            }`}
                          >
                            {user.fullName?.charAt(0).toUpperCase() ||
                              user.username.charAt(0).toUpperCase()}
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="text-sm font-bold text-slate-900 truncate group-hover:text-primary transition-colors">
                                {user.fullName || 'Chưa cập nhật'}
                              </span>
                              {isSelf && (
                                <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-md bg-emerald-100 text-emerald-800 shrink-0">
                                  Bạn
                                </span>
                              )}
                            </div>
                            <div className="text-xs text-slate-600 truncate">@{user.username}</div>
                          </div>
                        </button>
                        <Badge
                          variant={isAdminRole ? 'primary' : 'info'}
                          icon={isAdminRole ? <Shield size={11} /> : <UserIcon size={11} />}
                        >
                          {user.role}
                        </Badge>
                      </div>

                      <div className="text-xs text-slate-600 flex flex-wrap items-center justify-between gap-2">
                        <span className="truncate">{user.email || 'Chưa có email'}</span>
                        <span className="text-slate-500">
                          Ngày tạo: {new Date(user.createdAt).toLocaleDateString('vi-VN')}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                        <Badge variant={user.isActive === false ? 'danger' : 'success'} dot>
                          {user.isActive === false ? 'Vô hiệu hóa' : 'Hoạt động'}
                        </Badge>
                        {inProgressCount > 0 && (
                          <Badge variant="warning">{inProgressCount} đang thi</Badge>
                        )}
                        {!isSelf && (
                          <button
                            type="button"
                            disabled={togglingActiveId === user.userId || Boolean(deactivateReason)}
                            onClick={() => void handleToggleActive(user)}
                            title={
                              deactivateReason ??
                              (user.isActive === false
                                ? 'Kích hoạt lại tài khoản'
                                : 'Vô hiệu hóa tài khoản')
                            }
                            className={`px-2.5 py-1.5 text-xs font-semibold rounded-xl inline-flex items-center gap-1 transition-colors disabled:opacity-45 disabled:cursor-not-allowed ${
                              user.isActive === false
                                ? 'text-emerald-700 bg-emerald-50 hover:bg-emerald-100'
                                : 'text-amber-700 bg-amber-50 hover:bg-amber-100'
                            }`}
                          >
                            <Power size={13} aria-hidden="true" />
                            <span>{user.isActive === false ? 'Kích hoạt' : 'Khóa'}</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => void openHistory(user)}
                          aria-label={
                            user.role === 'Admin'
                              ? `Xem lịch sử tạo đề thi của ${user.fullName || user.username}`
                              : `Xem lịch sử làm bài của ${user.fullName || user.username}`
                          }
                          className="px-3 py-1.5 text-xs font-semibold text-primary-dark bg-primary-light/80 hover:bg-primary-light rounded-xl inline-flex items-center gap-1.5 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
                        >
                          <History size={14} aria-hidden="true" /> Lịch sử
                        </button>
                        <button
                          type="button"
                          disabled={isSelf}
                          onClick={() => openEdit(user)}
                          aria-label={
                            isSelf
                              ? 'Không thể chỉnh sửa tài khoản đang đăng nhập'
                              : `Chỉnh sửa tài khoản ${user.username}`
                          }
                          title={
                            isSelf
                              ? 'Không thể chỉnh sửa tài khoản đang đăng nhập'
                              : 'Chỉnh sửa'
                          }
                          className="w-9 h-9 flex items-center justify-center text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-xl transition-colors disabled:opacity-35 disabled:cursor-not-allowed disabled:hover:bg-blue-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/40"
                        >
                          <Edit2 size={15} aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          disabled={Boolean(deleteReason)}
                          onClick={() => {
                            setDeleteConfirmAck(false);
                            setDeleteTarget(user);
                          }}
                          aria-label={deleteReason ?? `Xóa tài khoản ${user.username}`}
                          title={deleteReason ?? 'Xóa người dùng'}
                          className="w-9 h-9 flex items-center justify-center text-red-600 bg-red-50 hover:bg-red-100 rounded-xl transition-colors disabled:opacity-35 disabled:cursor-not-allowed disabled:hover:bg-red-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-red-500/40"
                        >
                          <Trash2 size={15} aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Desktop / Tablet Table View (>= md) */}
              <div
                tabIndex={0}
                role="region"
                aria-label="Danh sách người dùng"
                className="hidden md:block overflow-x-auto focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              >
                <table className="w-full min-w-[720px]">
                  <thead>
                    <tr className="bg-surface-bg border-b border-surface-border">
                      <th
                        scope="col"
                        className="px-6 py-3.5 text-left text-xs font-bold text-slate-600 uppercase tracking-wider"
                      >
                        Người dùng
                      </th>
                      <th
                        scope="col"
                        className="px-6 py-3.5 text-left text-xs font-bold text-slate-600 uppercase tracking-wider"
                      >
                        Email
                      </th>
                      <th
                        scope="col"
                        className="px-6 py-3.5 text-left text-xs font-bold text-slate-600 uppercase tracking-wider"
                      >
                        Vai trò
                      </th>
                      <th
                        scope="col"
                        className="px-6 py-3.5 text-left text-xs font-bold text-slate-600 uppercase tracking-wider"
                      >
                        Trạng thái
                      </th>
                      <th
                        scope="col"
                        className="px-6 py-3.5 text-left text-xs font-bold text-slate-600 uppercase tracking-wider"
                      >
                        Ngày tạo
                      </th>
                      <th
                        scope="col"
                        className="px-6 py-3.5 text-right text-xs font-bold text-slate-600 uppercase tracking-wider"
                      >
                        Thao tác
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {paginatedUsers.map((user) => {
                      const isSelf = isSelfUser(user);
                      const isAdminRole = user.role === 'Admin';
                      const deactivateReason = getDeactivateBlockReason(user);
                      const deleteReason = getDeleteBlockReason(user);
                      const inProgressCount = user.inProgressAttemptCount ?? 0;
                      return (
                        <tr key={user.userId} className="hover:bg-surface-bg/80 transition-colors">
                          <td className="px-6 py-3.5 whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => void openHistory(user)}
                              className="group flex items-center gap-3 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded-xl"
                            >
                              <div
                                aria-hidden="true"
                                className={`w-10 h-10 rounded-full flex items-center justify-center font-bold shrink-0 ${
                                  isAdminRole
                                    ? 'bg-primary-light text-primary-dark ring-1 ring-primary/20'
                                    : 'bg-blue-50 text-blue-700 ring-1 ring-blue-200/80'
                                }`}
                              >
                                {user.fullName?.charAt(0).toUpperCase() ||
                                  user.username.charAt(0).toUpperCase()}
                              </div>
                              <div>
                                <div className="flex items-center gap-2">
                                  <span className="text-sm font-bold text-slate-900 group-hover:text-primary transition-colors">
                                    {user.fullName || 'Chưa cập nhật'}
                                  </span>
                                  {isSelf && (
                                    <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-md bg-emerald-100 text-emerald-800">
                                      Bạn
                                    </span>
                                  )}
                                </div>
                                <div className="text-xs text-slate-500">@{user.username}</div>
                              </div>
                            </button>
                          </td>
                          <td className="px-6 py-3.5 whitespace-nowrap text-sm text-slate-700">
                            {user.email || (
                              <span className="text-slate-400 italic">Chưa cập nhật</span>
                            )}
                          </td>
                          <td className="px-6 py-3.5 whitespace-nowrap">
                            <Badge
                              variant={isAdminRole ? 'primary' : 'info'}
                              icon={isAdminRole ? <Shield size={12} /> : <UserIcon size={12} />}
                            >
                              {isAdminRole ? 'Admin' : 'Thí sinh'}
                            </Badge>
                          </td>
                          <td className="px-6 py-3.5 whitespace-nowrap">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <Badge variant={user.isActive === false ? 'danger' : 'success'} dot>
                                {user.isActive === false ? 'Đã vô hiệu hóa' : 'Hoạt động'}
                              </Badge>
                              {inProgressCount > 0 && (
                                <Badge variant="warning">{inProgressCount} đang thi</Badge>
                              )}
                            </div>
                          </td>
                          <td className="px-6 py-3.5 whitespace-nowrap text-sm text-slate-600 tabular-nums">
                            {new Date(user.createdAt).toLocaleDateString('vi-VN')}
                          </td>
                          <td className="px-6 py-3.5 whitespace-nowrap text-right text-sm font-medium">
                            <div className="flex items-center justify-end gap-1.5">
                              {!isSelf && (
                                <button
                                  type="button"
                                  disabled={togglingActiveId === user.userId || Boolean(deactivateReason)}
                                  onClick={() => void handleToggleActive(user)}
                                  title={
                                    deactivateReason ??
                                    (user.isActive === false
                                      ? 'Kích hoạt lại tài khoản'
                                      : 'Vô hiệu hóa tài khoản')
                                  }
                                  className={`h-8 px-2.5 inline-flex items-center gap-1 text-xs font-semibold rounded-lg transition-colors disabled:opacity-45 disabled:cursor-not-allowed ${
                                    user.isActive === false
                                      ? 'text-emerald-700 bg-emerald-50 hover:bg-emerald-100'
                                      : 'text-amber-800 bg-amber-50 hover:bg-amber-100'
                                  }`}
                                >
                                  <Power size={13} aria-hidden="true" />
                                  <span>{user.isActive === false ? 'Kích hoạt' : 'Vô hiệu hóa'}</span>
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => void openHistory(user)}
                                aria-label={
                                  user.role === 'Admin'
                                    ? `Xem lịch sử tạo đề thi của ${user.fullName || user.username}`
                                    : `Xem lịch sử làm bài của ${user.fullName || user.username}`
                                }
                                className="h-8 px-2.5 inline-flex items-center gap-1.5 text-xs font-semibold text-primary-dark bg-primary-light/70 hover:bg-primary-light rounded-lg transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
                              >
                                <History size={14} aria-hidden="true" />
                                <span>Lịch sử</span>
                              </button>
                              <button
                                type="button"
                                disabled={isSelf}
                                onClick={() => openEdit(user)}
                                aria-label={
                                  isSelf
                                    ? 'Không thể chỉnh sửa tài khoản đang đăng nhập'
                                    : `Chỉnh sửa tài khoản ${user.username}`
                                }
                                title={
                                  isSelf
                                    ? 'Không thể chỉnh sửa tài khoản đang đăng nhập'
                                    : 'Chỉnh sửa'
                                }
                                className="w-8 h-8 inline-flex items-center justify-center text-blue-700 hover:bg-blue-50 rounded-lg transition-colors disabled:opacity-35 disabled:cursor-not-allowed disabled:hover:bg-transparent focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/40"
                              >
                                <Edit2 size={15} aria-hidden="true" />
                              </button>
                              <button
                                type="button"
                                disabled={Boolean(deleteReason)}
                                onClick={() => {
                                  setDeleteConfirmAck(false);
                                  setDeleteTarget(user);
                                }}
                                aria-label={deleteReason ?? `Xóa tài khoản ${user.username}`}
                                title={deleteReason ?? 'Xóa người dùng'}
                                className="w-8 h-8 inline-flex items-center justify-center text-red-600 hover:bg-red-50 rounded-lg transition-colors disabled:opacity-35 disabled:cursor-not-allowed disabled:hover:bg-transparent focus:outline-none focus-visible:ring-2 focus-visible:ring-red-500/40"
                              >
                                <Trash2 size={15} aria-hidden="true" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Pagination */}
              {totalPages > 1 && (
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 px-5 py-3.5 border-t border-surface-border bg-surface-bg/50">
                  <span className="text-xs font-medium text-slate-600 tabular-nums">
                    Hiển thị {startIndex}–{endIndex} trên {filteredAndSorted.length} người dùng
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={safePage <= 1}
                      onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                      aria-label="Trang trước"
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-surface-border bg-surface-card text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-45 disabled:cursor-not-allowed transition-colors"
                    >
                      <ChevronLeft size={14} aria-hidden="true" />
                      Trước
                    </button>
                    <span className="px-2.5 text-xs font-bold text-slate-700 tabular-nums">
                      Trang {safePage} / {totalPages}
                    </span>
                    <button
                      type="button"
                      disabled={safePage >= totalPages}
                      onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                      aria-label="Trang sau"
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-surface-border bg-surface-card text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-45 disabled:cursor-not-allowed transition-colors"
                    >
                      Sau
                      <ChevronRight size={14} aria-hidden="true" />
                    </button>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
        </>
        )}

        {/* User Create / Edit Modal */}
        <Modal
          isOpen={showModal}
          onClose={() => !saving && setShowModal(false)}
          title={editingUser ? 'Chỉnh sửa người dùng' : 'Thêm người dùng mới'}
          subtitle={
            editingUser
              ? `Cập nhật thông tin cho tài khoản @${editingUser.username}`
              : 'Tạo tài khoản mới cho thí sinh hoặc quản trị viên'
          }
          size="md"
          closeOnBackdrop={!saving}
          closeOnEsc={!saving}
        >
          <form onSubmit={handleSave} className="space-y-4">
            {error && (
              <div
                role="alert"
                className="p-3 bg-red-50 border border-red-200 text-red-700 rounded-xl text-xs font-bold flex items-center gap-2"
              >
                <AlertCircle size={15} className="shrink-0" aria-hidden="true" />
                <span>{error}</span>
              </div>
            )}

            <div>
              <label
                htmlFor={usernameId}
                className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5"
              >
                Username
              </label>
              <input
                id={usernameId}
                type="text"
                required
                disabled={!!editingUser}
                placeholder="vd: nguyenvanan"
                className="w-full px-3.5 py-2.5 bg-surface-bg border border-surface-border rounded-xl text-sm text-slate-900 focus:bg-surface-card focus:outline-none focus:border-primary focus-visible:ring-2 focus-visible:ring-primary/20 transition-all disabled:opacity-60"
                value={form.username}
                onChange={(e) => setForm({ ...form, username: e.target.value })}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label
                  htmlFor={fullNameId}
                  className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5"
                >
                  Họ và tên
                </label>
                <input
                  id={fullNameId}
                  type="text"
                  placeholder="Nguyễn Văn An"
                  className="w-full px-3.5 py-2.5 bg-surface-bg border border-surface-border rounded-xl text-sm text-slate-900 focus:bg-surface-card focus:outline-none focus:border-primary focus-visible:ring-2 focus-visible:ring-primary/20 transition-all"
                  value={form.fullName}
                  onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                />
              </div>

              <div>
                <label
                  htmlFor={emailId}
                  className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5"
                >
                  Email
                </label>
                <input
                  id={emailId}
                  type="email"
                  placeholder="an@exam.com"
                  className="w-full px-3.5 py-2.5 bg-surface-bg border border-surface-border rounded-xl text-sm text-slate-900 focus:bg-surface-card focus:outline-none focus:border-primary focus-visible:ring-2 focus-visible:ring-primary/20 transition-all"
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                />
              </div>
            </div>

            <div>
              <label
                htmlFor={passwordId}
                className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5"
              >
                Mật khẩu {editingUser && '(để trống nếu không đổi)'}
              </label>
              <div className="relative">
                <input
                  id={passwordId}
                  type={showPassword ? 'text' : 'password'}
                  name={editingUser ? 'new-password' : 'password'}
                  autoComplete="new-password"
                  required={!editingUser}
                  placeholder={editingUser ? '••••••••' : 'Nhập mật khẩu'}
                  className="w-full pl-3.5 pr-10 py-2.5 bg-surface-bg border border-surface-border rounded-xl text-sm text-slate-900 focus:bg-surface-card focus:outline-none focus:border-primary focus-visible:ring-2 focus-visible:ring-primary/20 transition-all"
                  value={form.passwordHash}
                  onChange={(e) => setForm({ ...form, passwordHash: e.target.value })}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 w-7 h-7 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                >
                  {showPassword ? (
                    <EyeOff size={16} aria-hidden="true" />
                  ) : (
                    <Eye size={16} aria-hidden="true" />
                  )}
                </button>
              </div>
            </div>

            <div>
              <span
                id={roleLabelId}
                className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5"
              >
                Vai trò tài khoản
              </span>
              <div
                role="radiogroup"
                aria-labelledby={roleLabelId}
                className="grid grid-cols-1 sm:grid-cols-2 gap-2.5"
              >
                {[
                  {
                    value: 'User',
                    title: 'Thí sinh (User)',
                    desc: 'Làm bài thi, xem kết quả và ôn tập',
                    icon: UserIcon,
                  },
                  {
                    value: 'Admin',
                    title: 'Quản trị viên (Admin)',
                    desc: 'Quản lý đề thi, câu hỏi và người dùng',
                    icon: Shield,
                  },
                ].map((opt) => {
                  const Icon = opt.icon;
                  const selected = form.role === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      onClick={() => setForm({ ...form, role: opt.value })}
                      className={`flex items-start gap-2.5 rounded-xl border p-3 text-left transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                        selected
                          ? 'border-primary bg-primary-light/40 ring-2 ring-primary/15'
                          : 'border-surface-border bg-surface-bg/70 hover:bg-slate-50'
                      }`}
                    >
                      <span
                        className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                          selected
                            ? 'bg-primary text-white'
                            : 'bg-white border border-surface-border text-slate-500'
                        }`}
                      >
                        <Icon size={15} aria-hidden="true" />
                      </span>
                      <span className="min-w-0">
                        <span className="block text-xs font-bold text-slate-900">{opt.title}</span>
                        <span className="block text-[11px] text-slate-500 mt-0.5 leading-snug">
                          {opt.desc}
                        </span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="pt-3 flex flex-col-reverse sm:flex-row gap-2.5">
              <button
                type="button"
                disabled={saving}
                onClick={() => setShowModal(false)}
                className="flex-1 px-4 py-2.5 border border-surface-border text-slate-700 font-bold rounded-xl hover:bg-surface-muted transition-colors disabled:opacity-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={saving}
                className="flex-1 bg-primary text-white px-4 py-2.5 rounded-xl font-bold hover:bg-primary-dark transition-colors disabled:opacity-50 flex items-center justify-center gap-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
              >
                {saving ? (
                  <>
                    <Loader2 size={16} className="animate-spin" aria-hidden="true" /> Đang lưu...
                  </>
                ) : (
                  <>
                    <Check size={17} aria-hidden="true" />
                    {editingUser ? 'Cập nhật' : 'Tạo tài khoản'}
                  </>
                )}
              </button>
            </div>
          </form>
        </Modal>

        {/* User History Modal */}
        <Modal
          isOpen={Boolean(showHistory && selectedUser)}
          onClose={() => setShowHistory(false)}
          title={selectedUser ? selectedUser.fullName || selectedUser.username : ''}
          subtitle={
            selectedUser
              ? `@${selectedUser.username} · ${
                  selectedUser.role === 'Admin'
                    ? 'Lịch sử tạo đề thi'
                    : 'Lịch sử bài thi đã thực hiện'
                }`
              : 'Lịch sử'
          }
          size="2xl"
          headerIcon={
            selectedUser ? (
              <span className="font-black text-base">
                {selectedUser.fullName?.charAt(0).toUpperCase() ||
                  selectedUser.username.charAt(0).toUpperCase()}
              </span>
            ) : undefined
          }
          footer={
            <button
              type="button"
              onClick={() => setShowHistory(false)}
              className="w-full sm:w-auto px-6 py-2.5 bg-primary text-white text-sm font-bold rounded-xl hover:bg-primary-dark transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
            >
              Đóng
            </button>
          }
        >
          {loadingHistory ? (
            <div className="flex flex-col items-center justify-center py-16 gap-3">
              <Loader2 size={28} className="text-primary animate-spin" aria-hidden="true" />
              <p className="text-sm text-slate-600 font-medium">Đang tải dữ liệu lịch sử...</p>
            </div>
          ) : historyError ? (
            <div
              role="alert"
              className="flex flex-col items-center justify-center py-12 px-4 gap-3 bg-red-50 border border-red-200 rounded-2xl text-center"
            >
              <AlertCircle size={26} className="text-red-600" aria-hidden="true" />
              <p className="text-sm font-semibold text-red-800">{historyError}</p>
            </div>
          ) : selectedUser?.role === 'Admin' ? (
            createdExams.length === 0 ? (
              <div className="text-center py-14 bg-surface-bg rounded-2xl border border-dashed border-surface-border">
                <FileText size={42} className="mx-auto text-slate-400 mb-3" aria-hidden="true" />
                <p className="text-slate-600 text-sm font-medium">
                  Quản trị viên này chưa tạo đề thi nào.
                </p>
              </div>
            ) : (
              (() => {
                const publishedCount = createdExams.filter((e) => e.status === 'Published').length;
                const draftCount = createdExams.filter((e) => e.status === 'Draft').length;
                const archivedCount = createdExams.filter((e) => e.status === 'Archived').length;
                const aiCount = createdExams.filter((e) => e.createdByAI).length;
                const manualCount = createdExams.length - aiCount;

                return (
                  <div className="space-y-4">
                    {/* Summary Card */}
                    <div className="rounded-2xl bg-gradient-to-br from-[#093718] via-[#0e5224] to-[#1b8f3d] p-5 text-white grid grid-cols-1 sm:grid-cols-3 gap-4 shadow-md">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
                          <FileText className="text-emerald-200" size={20} aria-hidden="true" />
                        </div>
                        <div>
                          <div className="text-[11px] font-bold text-emerald-100/80 uppercase tracking-wider">
                            Tổng đề đã tạo
                          </div>
                          <div className="text-2xl font-black tabular-nums">
                            {createdExams.length}
                          </div>
                          <div className="text-[11px] text-emerald-100/80 mt-0.5">
                            {aiCount > 0
                              ? `${aiCount} đề AI · ${manualCount} thủ công`
                              : 'Tạo thủ công'}
                          </div>
                        </div>
                      </div>

                      <div className="sm:border-l sm:border-white/15 sm:pl-4">
                        <div className="text-[11px] font-bold text-emerald-100/80 uppercase tracking-wider">
                          Đã xuất bản
                        </div>
                        <div className="text-2xl font-black tabular-nums mt-0.5">
                          {publishedCount}{' '}
                          <span className="text-xs font-medium text-emerald-100/80">
                            / {createdExams.length} đề
                          </span>
                        </div>
                      </div>

                      <div className="sm:border-l sm:border-white/15 sm:pl-4">
                        <div className="text-[11px] font-bold text-emerald-100/80 uppercase tracking-wider">
                          Bản nháp & lưu trữ
                        </div>
                        <div className="text-2xl font-black tabular-nums mt-0.5">
                          {draftCount}{' '}
                          <span className="text-xs font-medium text-emerald-100/80">
                            nháp{archivedCount > 0 ? ` · ${archivedCount} lưu trữ` : ''}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="text-xs font-bold text-slate-600 uppercase tracking-wider px-1">
                      Danh sách đề thi đã tạo ({createdExams.length})
                    </div>

                    {createdExams.map((exam) => {
                      const examStatus =
                        exam.status === 'Published' ||
                        exam.status === 'Draft' ||
                        exam.status === 'Archived'
                          ? exam.status
                          : 'Draft';

                      return (
                        <div
                          key={exam.examId}
                          className="bg-surface-card border border-surface-border rounded-2xl p-4 hover:border-primary/35 transition-all shadow-sm"
                        >
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                            <div className="flex-1 min-w-0">
                              <div className="flex flex-wrap items-center gap-2 mb-1.5">
                                <h4 className="font-bold text-slate-900 break-words">
                                  {stripCreatedByAI(exam.title)}
                                </h4>
                                <Badge status={examStatus} size="sm" dot />
                                <Badge
                                  status={exam.accessMode === 'Assigned' ? 'Assigned' : 'Public'}
                                  size="sm"
                                />
                                {exam.createdByAI && (
                                  <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-full bg-teal-50 text-teal-800 border border-teal-200">
                                    <Sparkles size={11} aria-hidden="true" />
                                    AI tạo đề
                                  </span>
                                )}
                              </div>

                              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500 font-medium">
                                <span className="inline-flex items-center gap-1">
                                  <BookOpen size={12} aria-hidden="true" />
                                  {exam.category || 'Chung'} · {exam.level || 'Trung cấp'}
                                </span>
                                <span>{exam.questionCount} câu</span>
                                {exam.timeLimit != null && (
                                  <span className="inline-flex items-center gap-1">
                                    <Clock size={12} aria-hidden="true" />
                                    {exam.timeLimit} phút
                                  </span>
                                )}
                                {exam.createdAt && (
                                  <span className="inline-flex items-center gap-1">
                                    <History size={12} aria-hidden="true" />
                                    Tạo lúc: {exam.createdAt}
                                  </span>
                                )}
                              </div>
                            </div>

                            <div className="px-3 py-2 rounded-xl border border-surface-border bg-surface-bg text-xs font-bold text-slate-700 shrink-0 tabular-nums self-start sm:self-auto">
                              {exam.attemptCount} lượt thi
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                );
              })()
            )
          ) : history.length === 0 ? (
            <div className="text-center py-14 bg-surface-bg rounded-2xl border border-dashed border-surface-border">
              <History size={42} className="mx-auto text-slate-400 mb-3" aria-hidden="true" />
              <p className="text-slate-600 text-sm font-medium">
                Người dùng này chưa thực hiện bài thi nào.
              </p>
            </div>
          ) : (
            (() => {
              const completedHistories = history.filter(
                (h) => !h.status || isCompletedAttemptStatus(h.status)
              );
              const metricsList = completedHistories.map((h) => resolveAttemptMetrics(h));
              const scoredPercentages = metricsList
                .map((m) => m.percentage)
                .filter((pct): pct is number => pct !== null);
              const passedCount = metricsList.filter((m) => m.passed === true).length;
              const passRatePct =
                completedHistories.length > 0
                  ? Math.round((passedCount / completedHistories.length) * 100)
                  : null;
              const avgPercentage =
                scoredPercentages.length > 0
                  ? Number(
                      (
                        scoredPercentages.reduce((acc, pct) => acc + pct, 0) /
                        scoredPercentages.length
                      ).toFixed(1)
                    )
                  : null;

              return (
                <div className="space-y-4">
                  {/* Summary Card (Emerald gradient synced with AdminDashboard) */}
                  <div className="rounded-2xl bg-gradient-to-br from-[#093718] via-[#0e5224] to-[#1b8f3d] p-5 text-white grid grid-cols-1 sm:grid-cols-3 gap-4 shadow-md">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
                        <Award className="text-amber-300" size={20} aria-hidden="true" />
                      </div>
                      <div>
                        <div className="text-[11px] font-bold text-emerald-100/80 uppercase tracking-wider">
                          Điểm trung bình
                        </div>
                        <div className="text-2xl font-black tabular-nums">
                          {avgPercentage !== null ? `${avgPercentage}%` : '--'}
                        </div>
                      </div>
                    </div>

                    <div className="sm:border-l sm:border-white/15 sm:pl-4">
                      <div className="text-[11px] font-bold text-emerald-100/80 uppercase tracking-wider">
                        Bài đã hoàn thành
                      </div>
                      <div className="text-2xl font-black tabular-nums mt-0.5">
                        {completedHistories.length}{' '}
                        <span className="text-xs font-medium text-emerald-100/80">
                          / {history.length} lượt
                        </span>
                      </div>
                    </div>

                    <div className="sm:border-l sm:border-white/15 sm:pl-4">
                      <div className="text-[11px] font-bold text-emerald-100/80 uppercase tracking-wider">
                        Tỷ lệ đạt
                      </div>
                      <div className="text-2xl font-black tabular-nums mt-0.5">
                        {passRatePct !== null ? `${passRatePct}%` : '--'}
                        {completedHistories.length > 0 && (
                          <span className="ml-1.5 text-xs font-medium text-emerald-100/80">
                            ({passedCount}/{completedHistories.length})
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="text-xs font-bold text-slate-600 uppercase tracking-wider px-1">
                    Chi tiết kết quả ({history.length})
                  </div>

                  {history.map((h) => {
                    const { percentage: pct, passed } = resolveAttemptMetrics(h);
                    const completed = !h.status || isCompletedAttemptStatus(h.status);
                    const statusBadge = h.status ? getAttemptStatusBadge(h.status) : null;
                    const tone = getScoreTone(pct, passed);

                    return (
                      <div
                        key={h.resultId}
                        className="bg-surface-card border border-surface-border rounded-2xl p-4 hover:border-primary/35 transition-all shadow-sm"
                      >
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                          <div className="flex-1 min-w-0">
                            <div className="flex flex-wrap items-center gap-2 mb-1.5">
                              <h4 className="font-bold text-slate-900 break-words">
                                {stripCreatedByAI(h.title)}
                              </h4>
                              {statusBadge && statusBadge !== 'NotStarted' && (
                                <Badge status={statusBadge} size="sm" dot />
                              )}
                              {completed && passed !== null && (
                                <span
                                  className={`inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-full ${
                                    passed
                                      ? 'bg-emerald-50 text-emerald-700'
                                      : 'bg-red-50 text-red-600'
                                  }`}
                                >
                                  {passed ? (
                                    <CheckCircle2 size={11} aria-hidden="true" />
                                  ) : (
                                    <XCircle size={11} aria-hidden="true" />
                                  )}
                                  {passed ? 'Đạt' : 'Chưa đạt'}
                                </span>
                              )}
                            </div>
                            <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500 font-medium">
                              <div className="flex items-center gap-1.5">
                                <Clock size={12} aria-hidden="true" />
                                {h.duration}
                              </div>
                              <div className="flex items-center gap-1.5">
                                <History size={12} aria-hidden="true" />
                                {h.submitTime}
                              </div>
                            </div>
                            {pct !== null && (
                              <div className="mt-2.5 h-1.5 w-full max-w-[220px] overflow-hidden rounded-full bg-slate-100">
                                <div
                                  className={`h-full rounded-full ${tone.bar}`}
                                  style={{ width: `${Math.min(100, Math.max(0, pct))}%` }}
                                />
                              </div>
                            )}
                          </div>

                          <div
                            className={`px-3.5 py-2 rounded-xl border inline-flex items-center gap-1.5 font-black self-start sm:self-auto shrink-0 tabular-nums ${tone.badge}`}
                          >
                            <span className="text-lg leading-none">{h.score ?? '--'}</span>
                            <span className="text-xs opacity-75">/ {h.totalScore ?? '--'}</span>
                            {pct !== null && (
                              <span className="text-xs font-bold opacity-85 ml-1">({pct}%)</span>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              );
            })()
          )}
        </Modal>

        {/* Confirm Dialog: Xóa người dùng */}
        <ConfirmDialog
          isOpen={deleteTarget !== null}
          onClose={() => {
            if (deleting) return;
            setDeleteTarget(null);
            setDeleteConfirmAck(false);
          }}
          onConfirm={confirmDelete}
          title={deleteTarget ? `Xóa vĩnh viễn @${deleteTarget.username}?` : 'Xóa người dùng?'}
          description={
            deleteTarget ? (
              <div className="space-y-3">
                <p>
                  Tài khoản <strong>@{deleteTarget.username}</strong> đang ở trạng thái vô hiệu hóa, không có bài thi đang làm dở và không thuộc đợt giao đề còn hiệu lực.
                </p>
                <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 text-xs text-red-900 space-y-1">
                  <p className="font-bold">Lưu ý dữ liệu bị ảnh hưởng khi xóa vĩnh viễn:</p>
                  <ul className="list-disc pl-4 space-y-0.5">
                    {(deleteTarget.attemptCount ?? 0) > 0 && (
                      <li>
                        Xóa <strong>{deleteTarget.attemptCount}</strong> lượt làm bài, đáp án, snapshot và tiến độ câu sai
                      </li>
                    )}
                    {(deleteTarget.activeGroupCount ?? 0) > 0 && (
                      <li>
                        Rút khỏi <strong>{deleteTarget.activeGroupCount}</strong> nhóm học viên hiện tại (các nhóm vẫn giữ tối thiểu 2 thành viên)
                      </li>
                    )}
                    {(deleteTarget.pastAssignmentCount ?? 0) > 0 && (
                      <li>
                        Xóa lịch sử tham gia <strong>{deleteTarget.pastAssignmentCount}</strong> đợt giao đề đã hủy / đã hết hạn
                      </li>
                    )}
                    {((deleteTarget.ownedGroupCount ?? 0) > 0 ||
                      (deleteTarget.ownedAssignmentCount ?? 0) > 0) && (
                      <li>
                        Chuyển quyền sở hữu{' '}
                        {(deleteTarget.ownedGroupCount ?? 0) > 0
                          ? `${deleteTarget.ownedGroupCount} nhóm`
                          : ''}
                        {(deleteTarget.ownedGroupCount ?? 0) > 0 &&
                        (deleteTarget.ownedAssignmentCount ?? 0) > 0
                          ? ' và '
                          : ''}
                        {(deleteTarget.ownedAssignmentCount ?? 0) > 0
                          ? `${deleteTarget.ownedAssignmentCount} đợt giao đề`
                          : ''}{' '}
                        sang tài khoản Admin của bạn
                      </li>
                    )}
                    <li>Xóa thông báo cá nhân và lịch sử trò chuyện AI của tài khoản này</li>
                  </ul>
                </div>
                <label className="flex items-start gap-2 text-xs text-slate-700 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={deleteConfirmAck}
                    onChange={(e) => setDeleteConfirmAck(e.target.checked)}
                    disabled={deleting}
                    className="mt-0.5 h-4 w-4 rounded border-slate-300 text-red-600 focus:ring-red-500"
                  />
                  <span>
                    Tôi hiểu hành động này không thể hoàn tác và đồng ý xóa vĩnh viễn tài khoản này.
                  </span>
                </label>
              </div>
            ) : null
          }
          confirmLabel="Xóa vĩnh viễn"
          cancelLabel="Hủy"
          variant="danger"
          loading={deleting}
          confirmDisabled={!deleteConfirmAck}
        />

        <ExcelUserImportModal
          isOpen={showImportModal}
          onClose={() => setShowImportModal(false)}
          onSuccess={(result) => {
            setToast({
              message:
                result.skippedDuplicates > 0
                  ? `Đã tạo ${result.createdCount} học sinh (bỏ qua ${result.skippedDuplicates} dòng trùng).`
                  : `Đã tạo thành công ${result.createdCount} học sinh từ file Excel.`,
              variant: result.createdCount > 0 ? 'success' : 'warning',
            });
            void fetchUsers();
          }}
        />
      </div>
    </AdminLayout>
  );
};

export default AdminUsers;
