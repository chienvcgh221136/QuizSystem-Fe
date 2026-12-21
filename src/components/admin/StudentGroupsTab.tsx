import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  studentGroupsApi,
  type StudentGroupDetail,
  type StudentGroupItem,
} from '../../api/services';
import { Modal, ConfirmDialog, Badge, RefreshCircleIcon, SearchMagnifierIcon } from '../ui';
import {
  Users,
  Plus,
  Edit2,
  Trash2,
  UserPlus,
  UserMinus,
  Loader2,
  AlertCircle,
  CalendarClock,
} from 'lucide-react';
import { formatVietnamDateTime } from '../../utils/examTime';

export interface SimpleStudentUser {
  userId: number;
  username: string;
  fullName?: string;
  email?: string;
  role: string;
  isActive?: boolean;
}

interface StudentGroupsTabProps {
  users: SimpleStudentUser[];
  onToast: (toast: { message: string; variant: 'success' | 'error' | 'warning' | 'info' }) => void;
}

const getApiError = (err: unknown, fallback: string): string => {
  const axiosErr = err as { response?: { data?: { message?: string } } };
  return axiosErr?.response?.data?.message || fallback;
};

const StudentGroupsTab: React.FC<StudentGroupsTabProps> = ({ users, onToast }) => {
  const [groups, setGroups] = useState<StudentGroupItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [search, setSearch] = useState('');

  // Create / Edit Group modal
  const [showGroupModal, setShowGroupModal] = useState(false);
  const [editingGroup, setEditingGroup] = useState<StudentGroupItem | null>(null);
  const [groupForm, setGroupForm] = useState({ name: '', description: '' });
  const [initialSelectedUserIds, setInitialSelectedUserIds] = useState<number[]>([]);
  const [studentPickerSearch, setStudentPickerSearch] = useState('');
  const [savingGroup, setSavingGroup] = useState(false);
  const [groupFormError, setGroupFormError] = useState<string | null>(null);

  // Manage Members modal
  const [managingGroup, setManagingGroup] = useState<StudentGroupDetail | null>(null);
  const [loadingMembers, setLoadingMembers] = useState(false);
  const [addMemberIds, setAddMemberIds] = useState<number[]>([]);
  const [memberSearch, setMemberSearch] = useState('');
  const [busyMemberAction, setBusyMemberAction] = useState(false);

  // Delete confirmation
  const [deleteTarget, setDeleteTarget] = useState<StudentGroupItem | null>(null);
  const [deleting, setDeleting] = useState(false);

  const activeStudents = useMemo(
    () => users.filter((u) => u.role === 'User' && u.isActive !== false),
    [users]
  );

  const fetchGroups = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const res = await studentGroupsApi.getAll();
      setGroups(Array.isArray(res.data) ? res.data : []);
    } catch (e) {
      setLoadError(getApiError(e, 'Không thể tải danh sách nhóm học viên.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void fetchGroups();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [fetchGroups]);

  const filteredGroups = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return groups;
    return groups.filter(
      (g) =>
        g.name.toLowerCase().includes(q) ||
        (g.description?.toLowerCase().includes(q) ?? false)
    );
  }, [groups, search]);

  const openCreateModal = () => {
    setEditingGroup(null);
    setGroupForm({ name: '', description: '' });
    setInitialSelectedUserIds([]);
    setStudentPickerSearch('');
    setGroupFormError(null);
    setShowGroupModal(true);
  };

  const openEditModal = (g: StudentGroupItem) => {
    setEditingGroup(g);
    setGroupForm({ name: g.name, description: g.description ?? '' });
    setGroupFormError(null);
    setShowGroupModal(true);
  };

  const handleSaveGroup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!groupForm.name.trim()) {
      setGroupFormError('Vui lòng nhập tên nhóm học viên.');
      return;
    }
    setSavingGroup(true);
    setGroupFormError(null);
    try {
      if (editingGroup) {
        await studentGroupsApi.update(editingGroup.groupId, {
          name: groupForm.name.trim(),
          description: groupForm.description.trim() || undefined,
        });
        onToast({ message: `Đã cập nhật nhóm "${groupForm.name.trim()}".`, variant: 'success' });
      } else {
        if (initialSelectedUserIds.length < 2) {
          setGroupFormError('Mỗi nhóm học viên bắt buộc phải có ít nhất 2 thành viên.');
          setSavingGroup(false);
          return;
        }
        await studentGroupsApi.create({
          name: groupForm.name.trim(),
          description: groupForm.description.trim() || undefined,
          userIds: initialSelectedUserIds,
        });
        onToast({ message: `Đã tạo nhóm "${groupForm.name.trim()}".`, variant: 'success' });
      }
      setShowGroupModal(false);
      await fetchGroups();
    } catch (err) {
      setGroupFormError(getApiError(err, 'Không thể lưu nhóm học viên.'));
    } finally {
      setSavingGroup(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await studentGroupsApi.delete(deleteTarget.groupId);
      onToast({ message: `Đã xóa nhóm "${deleteTarget.name}".`, variant: 'success' });
      setDeleteTarget(null);
      await fetchGroups();
    } catch (err) {
      onToast({ message: getApiError(err, 'Không thể xóa nhóm học viên.'), variant: 'error' });
    } finally {
      setDeleting(false);
    }
  };

  const openMembersModal = async (groupId: number) => {
    setLoadingMembers(true);
    setAddMemberIds([]);
    setMemberSearch('');
    try {
      const res = await studentGroupsApi.getById(groupId);
      setManagingGroup(res.data);
    } catch (err) {
      onToast({ message: getApiError(err, 'Không thể tải danh sách thành viên nhóm.'), variant: 'error' });
    } finally {
      setLoadingMembers(false);
    }
  };

  const handleAddMembers = async () => {
    if (!managingGroup || addMemberIds.length === 0) return;
    setBusyMemberAction(true);
    try {
      const res = await studentGroupsApi.addMembers(managingGroup.groupId, addMemberIds);
      onToast({
        message: res.data?.message || `Đã thêm ${addMemberIds.length} học viên vào nhóm.`,
        variant: 'success',
      });
      setAddMemberIds([]);
      const detail = await studentGroupsApi.getById(managingGroup.groupId);
      setManagingGroup(detail.data);
      await fetchGroups();
    } catch (err) {
      onToast({ message: getApiError(err, 'Không thể thêm thành viên vào nhóm.'), variant: 'error' });
    } finally {
      setBusyMemberAction(false);
    }
  };

  const handleRemoveMember = async (userId: number, label: string) => {
    if (!managingGroup) return;
    setBusyMemberAction(true);
    try {
      await studentGroupsApi.removeMember(managingGroup.groupId, userId);
      onToast({ message: `Đã xóa ${label} khỏi nhóm.`, variant: 'success' });
      const detail = await studentGroupsApi.getById(managingGroup.groupId);
      setManagingGroup(detail.data);
      await fetchGroups();
    } catch (err) {
      onToast({ message: getApiError(err, 'Không thể xóa thành viên khỏi nhóm.'), variant: 'error' });
    } finally {
      setBusyMemberAction(false);
    }
  };

  const availableStudentsForGroup = useMemo(() => {
    if (!managingGroup) return [];
    const currentIds = new Set(managingGroup.members.map((m) => m.userId));
    const q = memberSearch.trim().toLowerCase();
    return activeStudents.filter((u) => {
      if (currentIds.has(u.userId)) return false;
      if (!q) return true;
      return (
        u.username.toLowerCase().includes(q) ||
        (u.fullName?.toLowerCase().includes(q) ?? false) ||
        (u.email?.toLowerCase().includes(q) ?? false)
      );
    });
  }, [managingGroup, activeStudents, memberSearch]);

  const pickerFilteredStudents = useMemo(() => {
    const q = studentPickerSearch.trim().toLowerCase();
    if (!q) return activeStudents;
    return activeStudents.filter(
      (u) =>
        u.username.toLowerCase().includes(q) ||
        (u.fullName?.toLowerCase().includes(q) ?? false) ||
        (u.email?.toLowerCase().includes(q) ?? false)
    );
  }, [activeStudents, studentPickerSearch]);

  const toggleId = (list: number[], id: number, setter: React.Dispatch<React.SetStateAction<number[]>>) => {
    setter(list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="bg-surface-card border border-surface-border rounded-2xl p-4 shadow-sm flex flex-col sm:flex-row sm:items-center gap-3 justify-between">
        <div className="relative flex-1 max-w-md">
          <SearchMagnifierIcon
            size={17}
            className="absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
          />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Tìm kiếm nhóm học viên..."
            className="w-full h-10 pl-9 pr-3 bg-surface-bg border border-surface-border rounded-xl text-sm text-slate-900 placeholder:text-slate-400 focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none"
          />
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void fetchGroups()}
            className="inline-flex items-center gap-1.5 h-10 px-3.5 rounded-xl bg-white border border-surface-border text-xs font-semibold text-slate-700 hover:bg-surface-muted transition-colors"
          >
            <RefreshCircleIcon size={17} spinning={loading} />
            <span>Làm mới</span>
          </button>
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-1.5 h-10 px-4 rounded-xl bg-primary text-white text-xs font-bold hover:bg-primary-dark shadow-sm shadow-primary/20 transition-colors"
          >
            <Plus size={15} aria-hidden="true" />
            <span>Tạo nhóm mới</span>
          </button>
        </div>
      </div>

      {loadError && (
        <div
          role="alert"
          className="flex items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700"
        >
          <div className="flex items-center gap-2">
            <AlertCircle size={17} />
            <span>{loadError}</span>
          </div>
          <button
            type="button"
            onClick={() => void fetchGroups()}
            className="px-3 py-1.5 rounded-lg bg-red-600 text-white text-xs font-semibold hover:bg-red-700"
          >
            Thử lại
          </button>
        </div>
      )}

      {loading ? (
        <div className="flex items-center justify-center py-14 text-slate-500 text-sm gap-2">
          <Loader2 size={18} className="animate-spin text-primary" />
          <span>Đang tải danh sách nhóm học viên...</span>
        </div>
      ) : filteredGroups.length === 0 ? (
        <div className="bg-surface-card border border-surface-border rounded-2xl p-10 text-center flex flex-col items-center gap-2">
          <Users size={32} className="text-slate-300" />
          <p className="text-sm font-bold text-slate-700">Chưa có nhóm học viên nào</p>
          <p className="text-xs text-slate-500 max-w-sm">
            Tạo nhóm lớp hoặc nhóm ôn tập để giao đề thi nhanh cho nhiều học viên cùng lúc và tự động đồng bộ khi thành viên thay đổi.
          </p>
          <button
            type="button"
            onClick={openCreateModal}
            className="mt-2 inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-primary text-white text-xs font-bold hover:bg-primary-dark"
          >
            <Plus size={14} /> Tạo nhóm đầu tiên
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filteredGroups.map((g) => (
            <div
              key={g.groupId}
              className="bg-surface-card border border-surface-border rounded-2xl p-5 flex flex-col gap-3 shadow-sm hover:border-primary/40 transition-colors"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <h3 className="text-base font-extrabold text-slate-900 truncate">{g.name}</h3>
                  {g.description && (
                    <p className="text-xs text-slate-500 mt-1 line-clamp-2">{g.description}</p>
                  )}
                </div>
                <Badge variant="primary">{g.activeMemberCount} thành viên</Badge>
              </div>

              <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500 pt-1">
                <span className="inline-flex items-center gap-1">
                  <CalendarClock size={13} className="text-slate-400" />
                  {g.activeAssignmentCount} đợt giao đang hoạt động
                </span>
                <span>Tạo: {formatVietnamDateTime(g.createdAt)}</span>
              </div>

              <div className="flex items-center gap-2 pt-2 mt-auto border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => void openMembersModal(g.groupId)}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 h-9 px-3 rounded-xl bg-primary-light text-primary-dark text-xs font-bold hover:bg-primary hover:text-white transition-colors"
                >
                  <UserPlus size={14} />
                  <span>Thành viên</span>
                </button>
                <button
                  type="button"
                  onClick={() => openEditModal(g)}
                  title="Chỉnh sửa nhóm"
                  className="h-9 w-9 rounded-xl border border-surface-border text-slate-600 hover:bg-surface-muted inline-flex items-center justify-center"
                >
                  <Edit2 size={14} />
                </button>
                <button
                  type="button"
                  onClick={() => setDeleteTarget(g)}
                  title={
                    g.activeAssignmentCount > 0
                      ? 'Nhóm đang có đợt giao hoạt động'
                      : 'Xóa nhóm học viên'
                  }
                  className="h-9 w-9 rounded-xl border border-red-200 text-red-600 hover:bg-red-50 inline-flex items-center justify-center"
                >
                  <Trash2 size={14} />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Modal Tạo / Sửa Nhóm */}
      <Modal
        isOpen={showGroupModal}
        onClose={() => !savingGroup && setShowGroupModal(false)}
        title={editingGroup ? 'Chỉnh sửa nhóm học viên' : 'Tạo nhóm học viên mới'}
      >
        <form onSubmit={handleSaveGroup} className="flex flex-col gap-4">
          {groupFormError && (
            <div className="rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-xs font-semibold text-red-700">
              {groupFormError}
            </div>
          )}

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">
              Tên nhóm <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              value={groupForm.name}
              onChange={(e) => setGroupForm((p) => ({ ...p, name: e.target.value }))}
              maxLength={120}
              placeholder="Ví dụ: Lớp 12A1 - Toán nâng cao"
              className="w-full h-10 px-3 rounded-xl border border-surface-border bg-white text-sm focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none"
              required
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">Mô tả</label>
            <textarea
              value={groupForm.description}
              onChange={(e) => setGroupForm((p) => ({ ...p, description: e.target.value }))}
              maxLength={500}
              rows={2}
              placeholder="Mô tả ngắn gọn về mục đích của nhóm..."
              className="w-full p-3 rounded-xl border border-surface-border bg-white text-sm focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none resize-none"
            />
          </div>

          {!editingGroup && (
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-xs font-bold text-slate-700">
                  Chọn học viên ban đầu ({initialSelectedUserIds.length} đã chọn) <span className="text-red-500">*</span>
                </label>
                <span className="text-[11px] font-semibold text-slate-500">
                  Tối thiểu 2 thành viên
                </span>
              </div>
              <input
                type="text"
                value={studentPickerSearch}
                onChange={(e) => setStudentPickerSearch(e.target.value)}
                placeholder="Tìm theo tên hoặc username..."
                className="w-full h-9 px-3 mb-2 rounded-lg border border-surface-border text-xs outline-none focus:border-primary"
              />
              <div className="max-h-44 overflow-y-auto border border-surface-border rounded-xl divide-y divide-slate-100">
                {pickerFilteredStudents.length === 0 ? (
                  <p className="text-xs text-slate-400 p-3 text-center">Không tìm thấy học viên đang hoạt động.</p>
                ) : (
                  pickerFilteredStudents.map((u) => {
                    const checked = initialSelectedUserIds.includes(u.userId);
                    return (
                      <label
                        key={u.userId}
                        className="flex items-center gap-2.5 px-3 py-2 hover:bg-slate-50 cursor-pointer text-xs"
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() =>
                            toggleId(initialSelectedUserIds, u.userId, setInitialSelectedUserIds)
                          }
                          className="rounded border-slate-300 text-primary focus:ring-primary"
                        />
                        <span className="font-semibold text-slate-800">{u.fullName || u.username}</span>
                        <span className="text-slate-400">@{u.username}</span>
                      </label>
                    );
                  })
                )}
              </div>
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              disabled={savingGroup}
              onClick={() => setShowGroupModal(false)}
              className="h-9 px-4 rounded-xl border border-surface-border text-xs font-semibold text-slate-700 hover:bg-surface-muted"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={savingGroup}
              className="h-9 px-4 rounded-xl bg-primary text-white text-xs font-bold hover:bg-primary-dark disabled:opacity-60 inline-flex items-center gap-1.5"
            >
              {savingGroup && <Loader2 size={14} className="animate-spin" />}
              <span>{editingGroup ? 'Lưu thay đổi' : 'Tạo nhóm'}</span>
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal Quản lý Thành viên Nhóm */}
      <Modal
        isOpen={managingGroup !== null || loadingMembers}
        onClose={() => !busyMemberAction && setManagingGroup(null)}
        title={managingGroup ? `Thành viên nhóm: ${managingGroup.name}` : 'Đang tải thành viên...'}
        size="2xl"
      >
        {loadingMembers || !managingGroup ? (
          <div className="py-10 flex items-center justify-center gap-2 text-slate-500 text-sm">
            <Loader2 size={18} className="animate-spin text-primary" />
            <span>Đang tải dữ liệu nhóm...</span>
          </div>
        ) : (
          <div className="flex flex-col gap-5">
            {/* Thêm học viên mới */}
            <div className="bg-slate-50 border border-surface-border rounded-xl p-3.5 flex flex-col gap-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-slate-700">
                  Thêm học viên vào nhóm ({addMemberIds.length} đã chọn)
                </span>
                <button
                  type="button"
                  disabled={addMemberIds.length === 0 || busyMemberAction}
                  onClick={() => void handleAddMembers()}
                  className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-primary text-white text-xs font-bold hover:bg-primary-dark disabled:opacity-50"
                >
                  {busyMemberAction ? <Loader2 size={13} className="animate-spin" /> : <UserPlus size={13} />}
                  <span>Thêm vào nhóm</span>
                </button>
              </div>
              <input
                type="text"
                value={memberSearch}
                onChange={(e) => setMemberSearch(e.target.value)}
                placeholder="Tìm học viên chưa thuộc nhóm..."
                className="w-full h-9 px-3 rounded-lg border border-surface-border bg-white text-xs outline-none focus:border-primary"
              />
              <div className="max-h-36 overflow-y-auto bg-white border border-surface-border rounded-lg divide-y divide-slate-100">
                {availableStudentsForGroup.length === 0 ? (
                  <p className="text-xs text-slate-400 p-3 text-center">
                    Không còn học viên hoạt động nào ngoài nhóm.
                  </p>
                ) : (
                  availableStudentsForGroup.map((u) => (
                    <label
                      key={u.userId}
                      className="flex items-center gap-2.5 px-3 py-2 hover:bg-slate-50 cursor-pointer text-xs"
                    >
                      <input
                        type="checkbox"
                        checked={addMemberIds.includes(u.userId)}
                        onChange={() => toggleId(addMemberIds, u.userId, setAddMemberIds)}
                        className="rounded border-slate-300 text-primary focus:ring-primary"
                      />
                      <span className="font-semibold text-slate-800">{u.fullName || u.username}</span>
                      <span className="text-slate-400">@{u.username}</span>
                    </label>
                  ))
                )}
              </div>
            </div>

            {/* Danh sách thành viên hiện tại */}
            <div>
              <div className="flex items-center justify-between mb-2">
                <h4 className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                  Thành viên hiện tại ({managingGroup.members.length})
                </h4>
                {managingGroup.members.length <= 2 && (
                  <span className="text-[11px] font-medium text-amber-700">
                    Nhóm cần tối thiểu 2 thành viên (không thể gỡ thêm)
                  </span>
                )}
              </div>
              {managingGroup.members.length === 0 ? (
                <p className="text-xs text-slate-500 py-4 text-center border border-dashed border-slate-200 rounded-xl">
                  Nhóm chưa có thành viên nào.
                </p>
              ) : (
                <div className="max-h-60 overflow-y-auto border border-surface-border rounded-xl divide-y divide-slate-100">
                  {managingGroup.members.map((m) => (
                    <div key={m.memberId} className="flex items-center justify-between gap-2 px-3.5 py-2.5">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-bold text-slate-900 truncate">
                            {m.fullName || m.username}
                          </span>
                          <span className="text-[11px] text-slate-400">@{m.username}</span>
                          {!m.isAccountActive && <Badge variant="danger">Đã khóa</Badge>}
                        </div>
                        <p className="text-[11px] text-slate-500">
                          Tham gia lúc {formatVietnamDateTime(m.addedAt)}
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={busyMemberAction || managingGroup.members.length <= 2}
                        onClick={() =>
                          void handleRemoveMember(m.userId, m.fullName || m.username || `#${m.userId}`)
                        }
                        title={
                          managingGroup.members.length <= 2
                            ? 'Nhóm học viên bắt buộc phải có ít nhất 2 thành viên'
                            : 'Gỡ khỏi nhóm'
                        }
                        className="inline-flex items-center gap-1 h-8 px-2.5 rounded-lg border border-red-200 text-red-600 text-xs font-semibold hover:bg-red-50 disabled:opacity-45 disabled:cursor-not-allowed"
                      >
                        <UserMinus size={13} />
                        <span>Gỡ</span>
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </Modal>

      <ConfirmDialog
        isOpen={deleteTarget !== null}
        title="Xóa nhóm học viên"
        description={
          deleteTarget
            ? `Bạn có chắc muốn xóa nhóm "${deleteTarget.name}"? Lịch sử tham gia nhóm và thống kê giao đề trước đây vẫn được bảo toàn.`
            : ''
        }
        confirmLabel="Xác nhận xóa"
        variant="danger"
        loading={deleting}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => void handleConfirmDelete()}
      />
    </div>
  );
};

export default StudentGroupsTab;
