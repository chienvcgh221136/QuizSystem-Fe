import React, { useEffect, useId, useState } from 'react';
import AdminLayout from '../../layouts/AdminLayout';
import {
  getAttemptStatusBadge,
  isCompletedAttemptStatus,
  resolveAttemptMetrics,
  usersApi,
} from '../../api/services';
import { UserPlus, Search, Edit2, Trash2, Shield, User as UserIcon, Check, Eye, History, Clock, Award, AlertCircle, Loader2, FileSpreadsheet } from 'lucide-react';
import { Modal, ConfirmDialog, Toast, Badge } from '../../components/ui';
import ExcelUserImportModal from '../../components/admin/ExcelUserImportModal';

interface User {
  userId: number;
  username: string;
  fullName?: string;
  email?: string;
  role: string;
  createdAt: string;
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

const AdminUsers: React.FC = () => {
  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [showModal, setShowModal] = useState(false);
  const [editingUser, setEditingUser] = useState<User | null>(null);
  const [form, setForm] = useState({ username: '', fullName: '', email: '', role: 'User', passwordHash: '' });
  const [saving, setSaving] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [selectedUser, setSelectedUser] = useState<User | null>(null);
  const [history, setHistory] = useState<ExamHistory[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [historyError, setHistoryError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<User | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [showImportModal, setShowImportModal] = useState(false);
  const [toast, setToast] = useState<{ message: string; variant: 'success' | 'error' | 'warning' | 'info' } | null>(null);

  const searchInputId = useId();
  const usernameId = useId();
  const fullNameId = useId();
  const emailId = useId();
  const passwordId = useId();
  const roleId = useId();

  const fetchUsers = React.useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const res = await usersApi.getAll();
      setUsers(res.data);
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
    init();
  }, [fetchUsers]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.username.trim()) {
      setError('Vui lòng nhập Username.');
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
        setToast({ message: `Đã tạo tài khoản @${form.username.trim()}.`, variant: 'success' });
      }
      setShowModal(false);
      fetchUsers();
    } catch (e: unknown) {
      console.error(e);
      const axiosErr = e as { response?: { data?: { message?: string } } };
      const errMsg = axiosErr.response?.data?.message || 'Có lỗi xảy ra, vui lòng thử lại.';
      setError(errMsg);
    }
    finally { setSaving(false); }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await usersApi.delete(deleteTarget.userId);
      setToast({ message: `Đã xóa tài khoản @${deleteTarget.username}.`, variant: 'success' });
      setDeleteTarget(null);
      fetchUsers();
    } catch (e) {
      console.error(e);
      setToast({ message: 'Không thể xóa người dùng. Vui lòng thử lại.', variant: 'error' });
    } finally {
      setDeleting(false);
    }
  };

  const openEdit = (user: User) => {
    setError(null);
    setEditingUser(user);
    setForm({ username: user.username, fullName: user.fullName || '', email: user.email || '', role: user.role, passwordHash: '' });
    setShowModal(true);
  };

  const openHistory = async (user: User) => {
    setSelectedUser(user);
    setShowHistory(true);
    setLoadingHistory(true);
    setHistoryError(null);
    setHistory([]);
    try {
      const res = await usersApi.getHistory(user.userId);
      setHistory(res.data);
    } catch (e) {
      console.error(e);
      setHistoryError('Không thể tải lịch sử làm bài của người dùng này.');
    } finally {
      setLoadingHistory(false);
    }
  };

  const openCreate = () => {
    setError(null);
    setEditingUser(null);
    setForm({ username: '', fullName: '', email: '', role: 'User', passwordHash: '' });
    setShowModal(true);
  };

  const filtered = users.filter(u => 
    u.username.toLowerCase().includes(search.toLowerCase()) || 
    u.fullName?.toLowerCase().includes(search.toLowerCase()) ||
    u.email?.toLowerCase().includes(search.toLowerCase())
  );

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

        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-xl sm:text-2xl font-black text-slate-900">Quản lý người dùng</h1>
            <p className="text-sm text-slate-600 mt-1">Quản lý tài khoản, phân quyền và thông tin thí sinh.</p>
          </div>
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 w-full sm:w-auto">
            <button
              type="button"
              onClick={() => setShowImportModal(true)}
              className="w-full sm:w-auto flex items-center justify-center gap-2 bg-surface-card border border-surface-border text-slate-800 px-4 py-2.5 rounded-xl text-sm font-bold hover:bg-surface-muted transition-colors shadow-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
            >
              <FileSpreadsheet size={18} className="text-primary" aria-hidden="true" />
              Import Excel
            </button>
            <button
              type="button"
              onClick={openCreate}
              className="w-full sm:w-auto flex items-center justify-center gap-2 bg-primary text-white px-5 py-2.5 rounded-xl text-sm font-bold hover:bg-primary-dark transition-colors shadow-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
            >
              <UserPlus size={18} aria-hidden="true" />
              Thêm người dùng
            </button>
          </div>
        </div>

        {/* Toolbar */}
        <div className="bg-surface-card border border-surface-border rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-4 shadow-sm">
          <div className="relative flex-1 min-w-0">
            <label htmlFor={searchInputId} className="sr-only">Tìm kiếm theo tên, username hoặc email</label>
            <Search aria-hidden="true" className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500 pointer-events-none" size={17} />
            <input
              id={searchInputId}
              type="text"
              placeholder="Tìm kiếm theo tên, username hoặc email..."
              className="w-full pl-10 pr-4 py-2.5 bg-surface-bg border border-surface-border rounded-xl text-sm text-slate-900 placeholder:text-slate-400 focus:bg-surface-card focus:outline-none focus:border-primary focus-visible:ring-2 focus-visible:ring-primary/20 transition-all"
              value={search}
              onChange={e => setSearch(e.target.value)}
            />
          </div>
          <div className="flex items-center gap-1.5 text-sm text-slate-600 bg-surface-bg px-3.5 py-2 rounded-xl border border-surface-border shrink-0 self-start sm:self-auto">
            <span className="font-bold text-primary">{filtered.length}</span> người dùng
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
            <div role="alert" className="m-4 flex flex-col items-center justify-center py-12 px-4 gap-3 bg-red-50 border border-red-200 rounded-xl text-center">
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
          ) : filtered.length === 0 ? (
            <div className="px-6 py-14 text-center text-slate-600">
              <UserIcon size={32} className="mx-auto text-slate-400 mb-2.5" aria-hidden="true" />
              <p className="text-sm font-semibold text-slate-700">Không tìm thấy người dùng nào.</p>
            </div>
          ) : (
            <>
              {/* Mobile Card View (< md) */}
              <div className="md:hidden divide-y divide-surface-border">
                {filtered.map(user => (
                  <div key={user.userId} className="p-4 flex flex-col gap-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <div
                          aria-hidden="true"
                          className="w-10 h-10 rounded-full bg-primary-light text-primary-dark flex items-center justify-center font-bold shrink-0"
                        >
                          {user.fullName?.charAt(0).toUpperCase() || user.username.charAt(0).toUpperCase()}
                        </div>
                        <div className="min-w-0">
                          <div className="text-sm font-bold text-slate-900 truncate">{user.fullName || 'Chưa cập nhật'}</div>
                          <div className="text-xs text-slate-600 truncate">@{user.username}</div>
                        </div>
                      </div>
                      <Badge
                        variant={user.role === 'Admin' ? 'primary' : 'info'}
                        icon={user.role === 'Admin' ? <Shield size={11} /> : <UserIcon size={11} />}
                      >
                        {user.role}
                      </Badge>
                    </div>

                    <div className="text-xs text-slate-600 flex flex-wrap items-center justify-between gap-2">
                      <span className="truncate">{user.email || 'Chưa có email'}</span>
                      <span className="text-slate-500">Ngày tạo: {new Date(user.createdAt).toLocaleDateString('vi-VN')}</span>
                    </div>

                    <div className="flex items-center justify-end gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => openHistory(user)}
                        aria-label={`Xem lịch sử làm bài của ${user.fullName || user.username}`}
                        className="px-3 py-1.5 text-xs font-semibold text-primary-dark bg-primary-light/70 hover:bg-primary-light rounded-xl inline-flex items-center gap-1.5 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
                      >
                        <Eye size={14} aria-hidden="true" /> Lịch sử
                      </button>
                      <button
                        type="button"
                        onClick={() => openEdit(user)}
                        aria-label={`Chỉnh sửa tài khoản ${user.username}`}
                        className="w-9 h-9 flex items-center justify-center text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-xl transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/40"
                      >
                        <Edit2 size={15} aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(user)}
                        aria-label={`Xóa tài khoản ${user.username}`}
                        className="w-9 h-9 flex items-center justify-center text-red-600 bg-red-50 hover:bg-red-100 rounded-xl transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-red-500/40"
                      >
                        <Trash2 size={15} aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              {/* Desktop / Tablet Table View (>= md) */}
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full min-w-[680px]">
                  <thead>
                    <tr className="bg-surface-bg border-b border-surface-border">
                      <th scope="col" className="px-6 py-3.5 text-left text-xs font-bold text-slate-600 uppercase tracking-wider">Người dùng</th>
                      <th scope="col" className="px-6 py-3.5 text-left text-xs font-bold text-slate-600 uppercase tracking-wider">Email</th>
                      <th scope="col" className="px-6 py-3.5 text-left text-xs font-bold text-slate-600 uppercase tracking-wider">Vai trò</th>
                      <th scope="col" className="px-6 py-3.5 text-left text-xs font-bold text-slate-600 uppercase tracking-wider">Ngày tạo</th>
                      <th scope="col" className="px-6 py-3.5 text-right text-xs font-bold text-slate-600 uppercase tracking-wider">Thao tác</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filtered.map(user => (
                      <tr key={user.userId} className="hover:bg-surface-bg/70 transition-colors">
                        <td className="px-6 py-4 whitespace-nowrap">
                          <div className="flex items-center gap-3">
                            <div
                              aria-hidden="true"
                              className="w-10 h-10 rounded-full bg-primary-light text-primary-dark flex items-center justify-center font-bold shrink-0"
                            >
                              {user.fullName?.charAt(0).toUpperCase() || user.username.charAt(0).toUpperCase()}
                            </div>
                            <div>
                              <div className="text-sm font-bold text-slate-900">{user.fullName || 'Chưa cập nhật'}</div>
                              <div className="text-xs text-slate-600">@{user.username}</div>
                            </div>
                          </div>
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm text-slate-700">
                          {user.email || <span className="text-slate-400 italic">Chưa cập nhật</span>}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap">
                          <Badge
                            variant={user.role === 'Admin' ? 'primary' : 'info'}
                            icon={user.role === 'Admin' ? <Shield size={12} /> : <UserIcon size={12} />}
                          >
                            {user.role}
                          </Badge>
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm text-slate-600">
                          {new Date(user.createdAt).toLocaleDateString('vi-VN')}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-right text-sm font-medium">
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => openHistory(user)}
                              aria-label={`Xem lịch sử làm bài của ${user.fullName || user.username}`}
                              title="Xem lịch sử làm bài"
                              className="w-9 h-9 inline-flex items-center justify-center text-primary hover:bg-primary-light rounded-xl transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
                            >
                              <Eye size={16} aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              onClick={() => openEdit(user)}
                              aria-label={`Chỉnh sửa tài khoản ${user.username}`}
                              title="Chỉnh sửa"
                              className="w-9 h-9 inline-flex items-center justify-center text-blue-700 hover:bg-blue-50 rounded-xl transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/40"
                            >
                              <Edit2 size={16} aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(user)}
                              aria-label={`Xóa tài khoản ${user.username}`}
                              title="Xóa người dùng"
                              className="w-9 h-9 inline-flex items-center justify-center text-red-600 hover:bg-red-50 rounded-xl transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-red-500/40"
                            >
                              <Trash2 size={16} aria-hidden="true" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>

        {/* User Create / Edit Modal */}
        <Modal
          isOpen={showModal}
          onClose={() => !saving && setShowModal(false)}
          title={editingUser ? 'Chỉnh sửa người dùng' : 'Thêm người dùng mới'}
          size="md"
          closeOnBackdrop={!saving}
          closeOnEsc={!saving}
        >
          <form onSubmit={handleSave} className="space-y-4">
            {error && (
              <div role="alert" className="p-3 bg-red-50 border border-red-200 text-red-700 rounded-xl text-xs font-bold flex items-center gap-2">
                <AlertCircle size={15} className="shrink-0" aria-hidden="true" />
                <span>{error}</span>
              </div>
            )}
            <div>
              <label htmlFor={usernameId} className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                Username
              </label>
              <input
                id={usernameId}
                type="text"
                required
                disabled={!!editingUser}
                className="w-full px-3.5 py-2.5 bg-surface-bg border border-surface-border rounded-xl text-sm text-slate-900 focus:bg-surface-card focus:outline-none focus:border-primary focus-visible:ring-2 focus-visible:ring-primary/20 transition-all disabled:opacity-60"
                value={form.username}
                onChange={e => setForm({ ...form, username: e.target.value })}
              />
            </div>
            <div>
              <label htmlFor={fullNameId} className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                Họ và tên
              </label>
              <input
                id={fullNameId}
                type="text"
                className="w-full px-3.5 py-2.5 bg-surface-bg border border-surface-border rounded-xl text-sm text-slate-900 focus:bg-surface-card focus:outline-none focus:border-primary focus-visible:ring-2 focus-visible:ring-primary/20 transition-all"
                value={form.fullName}
                onChange={e => setForm({ ...form, fullName: e.target.value })}
              />
            </div>
            <div>
              <label htmlFor={emailId} className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                Email
              </label>
              <input
                id={emailId}
                type="email"
                className="w-full px-3.5 py-2.5 bg-surface-bg border border-surface-border rounded-xl text-sm text-slate-900 focus:bg-surface-card focus:outline-none focus:border-primary focus-visible:ring-2 focus-visible:ring-primary/20 transition-all"
                value={form.email}
                onChange={e => setForm({ ...form, email: e.target.value })}
              />
            </div>
            <div>
              <label htmlFor={passwordId} className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                Mật khẩu {editingUser && '(để trống nếu không đổi)'}
              </label>
              <input
                id={passwordId}
                type="password"
                name={editingUser ? 'new-password' : 'password'}
                autoComplete="new-password"
                required={!editingUser}
                className="w-full px-3.5 py-2.5 bg-surface-bg border border-surface-border rounded-xl text-sm text-slate-900 focus:bg-surface-card focus:outline-none focus:border-primary focus-visible:ring-2 focus-visible:ring-primary/20 transition-all"
                value={form.passwordHash}
                onChange={e => setForm({ ...form, passwordHash: e.target.value })}
              />
            </div>
            <div>
              <label htmlFor={roleId} className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                Vai trò
              </label>
              <select
                id={roleId}
                className="w-full px-3.5 py-2.5 bg-surface-bg border border-surface-border rounded-xl text-sm text-slate-900 focus:bg-surface-card focus:outline-none focus:border-primary focus-visible:ring-2 focus-visible:ring-primary/20 transition-all cursor-pointer"
                value={form.role}
                onChange={e => setForm({ ...form, role: e.target.value })}
              >
                <option value="User">User (Thí sinh)</option>
                <option value="Admin">Admin (Quản trị viên)</option>
              </select>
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
                  <><Loader2 size={16} className="animate-spin" aria-hidden="true" /> Đang lưu...</>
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
          title={selectedUser ? (selectedUser.fullName || selectedUser.username) : ''}
          subtitle="Lịch sử bài thi đã thực hiện"
          size="2xl"
          headerIcon={
            selectedUser ? (
              <span className="font-black text-base">
                {selectedUser.fullName?.charAt(0).toUpperCase() || selectedUser.username.charAt(0).toUpperCase()}
              </span>
            ) : undefined
          }
          footer={
            <button
              type="button"
              onClick={() => setShowHistory(false)}
              className="w-full sm:w-auto px-6 py-2.5 bg-slate-900 text-white text-sm font-bold rounded-xl hover:bg-slate-800 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-900/40"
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
            <div role="alert" className="flex flex-col items-center justify-center py-12 px-4 gap-3 bg-red-50 border border-red-200 rounded-2xl text-center">
              <AlertCircle size={26} className="text-red-600" aria-hidden="true" />
              <p className="text-sm font-semibold text-red-800">{historyError}</p>
            </div>
          ) : history.length === 0 ? (
            <div className="text-center py-14 bg-surface-bg rounded-2xl border border-dashed border-surface-border">
              <History size={42} className="mx-auto text-slate-400 mb-3" aria-hidden="true" />
              <p className="text-slate-600 text-sm font-medium">Người dùng này chưa thực hiện bài thi nào.</p>
            </div>
          ) : (() => {
            const completedHistories = history.filter(
              (h) => !h.status || isCompletedAttemptStatus(h.status)
            );
            const scoredPercentages = completedHistories
              .map((h) => resolveAttemptMetrics(h).percentage)
              .filter((pct): pct is number => pct !== null);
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
                {/* Summary Card */}
                <div className="bg-gradient-to-br from-slate-900 to-slate-800 rounded-2xl p-5 text-white flex items-center justify-between gap-4 shadow-md">
                  <div className="flex items-center gap-3.5">
                    <div className="w-11 h-11 rounded-xl bg-white/10 flex items-center justify-center shrink-0">
                      <Award className="text-yellow-400" size={22} aria-hidden="true" />
                    </div>
                    <div>
                      <div className="text-[11px] font-bold text-slate-300 uppercase tracking-wider">Tỷ lệ điểm trung bình</div>
                      <div className="text-2xl font-black">
                        {avgPercentage !== null ? `${avgPercentage}%` : '--'}
                      </div>
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-[11px] font-bold text-slate-300 uppercase tracking-wider">Bài đã hoàn thành</div>
                    <div className="text-2xl font-black">{completedHistories.length}</div>
                  </div>
                </div>

                <div className="text-xs font-bold text-slate-600 uppercase tracking-wider px-1">Chi tiết kết quả</div>
                {history.map((h) => {
                  const { percentage: pct, passed } = resolveAttemptMetrics(h);
                  const statusBadge = h.status ? getAttemptStatusBadge(h.status) : null;
                  let colorClass = 'bg-slate-100 text-slate-700 border-slate-200';
                  if (pct !== null && passed !== null) {
                    if (pct >= 80) colorClass = 'bg-emerald-50 text-emerald-800 border-emerald-200';
                    else if (passed) colorClass = 'bg-amber-50 text-amber-800 border-amber-200';
                    else colorClass = 'bg-red-50 text-red-700 border-red-200';
                  }

                  return (
                    <div key={h.resultId} className="bg-surface-card border border-surface-border rounded-2xl p-4 hover:border-primary/30 transition-all shadow-sm">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="flex-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-2 mb-1">
                            <h4 className="font-bold text-slate-900 break-words">{h.title}</h4>
                            {statusBadge && statusBadge !== 'NotStarted' && (
                              <Badge status={statusBadge} size="sm" dot />
                            )}
                          </div>
                          <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600 font-medium">
                            <div className="flex items-center gap-1.5">
                              <Clock size={12} className="text-slate-500" aria-hidden="true" />
                              {h.duration}
                            </div>
                            <div className="flex items-center gap-1.5">
                              <History size={12} className="text-slate-500" aria-hidden="true" />
                              {h.submitTime}
                            </div>
                          </div>
                        </div>
                        <div className={`px-3.5 py-2 rounded-xl border inline-flex items-center gap-1.5 font-black self-start sm:self-auto shrink-0 ${colorClass}`}>
                          <span className="text-lg leading-none">{h.score ?? '--'}</span>
                          <span className="text-xs opacity-75">/ {h.totalScore ?? '--'}</span>
                          {pct !== null && <span className="text-xs font-bold opacity-85 ml-1">({pct}%)</span>}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            );
          })()}
        </Modal>

        {/* Confirm Dialog: Xóa người dùng */}
        <ConfirmDialog
          isOpen={deleteTarget !== null}
          onClose={() => !deleting && setDeleteTarget(null)}
          onConfirm={confirmDelete}
          title={deleteTarget ? `Xóa tài khoản @${deleteTarget.username}?` : 'Xóa người dùng?'}
          description="Tài khoản này sẽ bị xóa vĩnh viễn khỏi hệ thống và không thể khôi phục."
          confirmLabel="Xóa tài khoản"
          cancelLabel="Hủy"
          variant="danger"
          loading={deleting}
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
