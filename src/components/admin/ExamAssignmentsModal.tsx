import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  examAssignmentsApi,
  examsApi,
  studentGroupsApi,
  usersApi,
  type AdminExamItem,
  type ExamAssignmentDetail,
  type ExamAssignmentItem,
  type StudentGroupItem,
} from '../../api/services';
import { Modal, ConfirmDialog, Badge } from '../ui';
import {
  CalendarClock,
  Plus,
  Pencil,
  Ban,
  Eye,
  Users,
  User as UserIcon,
  Loader2,
  AlertCircle,
  History,
  Globe,
  Lock,
  ArrowLeft,
  CheckCircle2,
  Clock,
} from 'lucide-react';
import {
  formatVietnamDateTime,
  isoToVietnamDatetimeLocal,
  vietnamDatetimeLocalToIso,
} from '../../utils/examTime';

interface StudentOption {
  userId: number;
  username: string;
  fullName?: string;
  email?: string;
  role: string;
  isActive?: boolean;
}

interface ExamAssignmentsModalProps {
  exam: AdminExamItem | null;
  onClose: () => void;
  onChanged: () => void;
  onToast: (toast: { message: string; variant: 'success' | 'error' | 'warning' | 'info' }) => void;
}

const getApiError = (err: unknown, fallback: string): string => {
  const axiosErr = err as { response?: { data?: { message?: string } } };
  return axiosErr?.response?.data?.message || fallback;
};

const SOURCE_TYPE_LABEL: Record<string, string> = {
  Group: 'Nhóm',
  Direct: 'Trực tiếp',
  Both: 'Nhóm + Trực tiếp',
};

const RECIPIENT_STATUS_META: Record<string, { label: string; variant: 'success' | 'danger' | 'warning' | 'info' | 'neutral' | 'primary' }> = {
  Submitted: { label: 'Đã nộp', variant: 'success' },
  Expired: { label: 'Hết giờ', variant: 'danger' },
  InProgress: { label: 'Đang làm', variant: 'warning' },
  Overdue: { label: 'Quá hạn', variant: 'danger' },
  CompletedBeforeAssignment: { label: 'Đã thi trước đợt', variant: 'info' },
  AttemptedBefore: { label: 'Đang thi từ đợt trước', variant: 'warning' },
  Revoked: { label: 'Đã thu hồi', variant: 'neutral' },
  NotStarted: { label: 'Chưa làm', variant: 'neutral' },
};

const ACTION_LABEL: Record<string, string> = {
  Granted: 'Cấp quyền',
  Revoked: 'Thu hồi',
  SourceChanged: 'Đổi nguồn',
};

const ExamAssignmentsModal: React.FC<ExamAssignmentsModalProps> = ({
  exam,
  onClose,
  onChanged,
  onToast,
}) => {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [accessMode, setAccessMode] = useState<'Public' | 'Assigned'>('Public');
  const [assignments, setAssignments] = useState<ExamAssignmentItem[]>([]);

  // Reference options for create/edit form
  const [groups, setGroups] = useState<StudentGroupItem[]>([]);
  const [students, setStudents] = useState<StudentOption[]>([]);

  // Sub-views inside modal: 'list' | 'form' | 'detail'
  const [view, setView] = useState<'list' | 'form' | 'detail'>('list');
  const [editingAssignment, setEditingAssignment] = useState<ExamAssignmentItem | null>(null);
  const [detailData, setDetailData] = useState<ExamAssignmentDetail | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [detailTab, setDetailTab] = useState<'recipients' | 'history'>('recipients');

  // Form state
  const [formTitle, setFormTitle] = useState('');
  const [formOpenAt, setFormOpenAt] = useState('');
  const [formDueAt, setFormDueAt] = useState('');
  const [selectedGroupIds, setSelectedGroupIds] = useState<number[]>([]);
  const [selectedUserIds, setSelectedUserIds] = useState<number[]>([]);
  const [userSearch, setUserSearch] = useState('');
  const [savingForm, setSavingForm] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Confirmations
  const [cancelTarget, setCancelTarget] = useState<ExamAssignmentItem | null>(null);
  const [cancelling, setCancelling] = useState(false);
  const [switchModeConfirm, setSwitchModeConfirm] = useState<'Public' | 'Assigned' | null>(null);
  const [switchingMode, setSwitchingMode] = useState(false);

  const loadData = useCallback(async (examId: number) => {
    setLoading(true);
    setError(null);
    try {
      const [asgRes, grpRes, usrRes] = await Promise.all([
        examAssignmentsApi.getByExam(examId),
        studentGroupsApi.getAll(),
        usersApi.getAll(),
      ]);
      setAccessMode(asgRes.data.accessMode === 'Assigned' ? 'Assigned' : 'Public');
      setAssignments(Array.isArray(asgRes.data.assignments) ? asgRes.data.assignments : []);
      setGroups(Array.isArray(grpRes.data) ? grpRes.data : []);
      const rawUsers = Array.isArray(usrRes.data) ? (usrRes.data as StudentOption[]) : [];
      setStudents(rawUsers.filter((u) => u.role === 'User' && u.isActive !== false));
    } catch (e) {
      setError(getApiError(e, 'Không thể tải dữ liệu giao đề.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!exam) return;
    const timer = window.setTimeout(() => {
      setView('list');
      setDetailData(null);
      setEditingAssignment(null);
      void loadData(exam.examId);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [exam, loadData]);

  const openCreateForm = () => {
    setEditingAssignment(null);
    setFormTitle('');
    setFormOpenAt('');
    setFormDueAt('');
    setSelectedGroupIds([]);
    setSelectedUserIds([]);
    setUserSearch('');
    setFormError(null);
    setView('form');
  };

  const openEditForm = (asg: ExamAssignmentItem) => {
    setEditingAssignment(asg);
    setFormTitle(asg.title ?? '');
    setFormOpenAt(isoToVietnamDatetimeLocal(asg.openAt));
    setFormDueAt(isoToVietnamDatetimeLocal(asg.dueAt));
    setSelectedGroupIds(asg.groups.filter((g) => g.isActive).map((g) => g.groupId));
    setSelectedUserIds(asg.users.filter((u) => u.isActive).map((u) => u.userId));
    setUserSearch('');
    setFormError(null);
    setView('form');
  };

  const openDetailView = async (assignmentId: number) => {
    setLoadingDetail(true);
    setDetailTab('recipients');
    setView('detail');
    try {
      const res = await examAssignmentsApi.getDetail(assignmentId);
      setDetailData(res.data);
    } catch (e) {
      onToast({ message: getApiError(e, 'Không thể tải chi tiết đợt giao.'), variant: 'error' });
      setView('list');
    } finally {
      setLoadingDetail(false);
    }
  };

  const handleSubmitForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!exam) return;
    if (selectedGroupIds.length === 0 && selectedUserIds.length === 0) {
      setFormError('Vui lòng chọn ít nhất 1 nhóm học viên hoặc 1 học viên.');
      return;
    }

    const payload = {
      title: formTitle.trim() || null,
      openAt: vietnamDatetimeLocalToIso(formOpenAt),
      dueAt: vietnamDatetimeLocalToIso(formDueAt),
      groupIds: selectedGroupIds,
      userIds: selectedUserIds,
    };

    setSavingForm(true);
    setFormError(null);
    try {
      if (editingAssignment) {
        await examAssignmentsApi.update(editingAssignment.assignmentId, payload);
        onToast({ message: 'Đã cập nhật đợt giao đề thành công.', variant: 'success' });
      } else {
        await examAssignmentsApi.create(exam.examId, payload);
        onToast({ message: 'Đã tạo đợt giao đề thành công.', variant: 'success' });
      }
      setView('list');
      await loadData(exam.examId);
      onChanged();
    } catch (err) {
      setFormError(getApiError(err, 'Không thể lưu đợt giao đề.'));
    } finally {
      setSavingForm(false);
    }
  };

  const handleConfirmCancel = async () => {
    if (!cancelTarget || !exam) return;
    setCancelling(true);
    try {
      await examAssignmentsApi.cancel(cancelTarget.assignmentId);
      onToast({ message: 'Đã hủy đợt giao đề.', variant: 'success' });
      setCancelTarget(null);
      await loadData(exam.examId);
      onChanged();
    } catch (err) {
      onToast({ message: getApiError(err, 'Không thể hủy đợt giao đề.'), variant: 'error' });
    } finally {
      setCancelling(false);
    }
  };

  const handleConfirmSwitchMode = async () => {
    if (!switchModeConfirm || !exam) return;
    setSwitchingMode(true);
    try {
      await examsApi.updateAccessMode(exam.examId, switchModeConfirm);
      onToast({
        message:
          switchModeConfirm === 'Assigned'
            ? 'Đã chuyển đề sang chế độ Chỉ định.'
            : 'Đã chuyển đề sang chế độ Công khai.',
        variant: 'success',
      });
      setSwitchModeConfirm(null);
      await loadData(exam.examId);
      onChanged();
    } catch (err) {
      onToast({ message: getApiError(err, 'Không thể chuyển chế độ truy cập đề thi.'), variant: 'error' });
    } finally {
      setSwitchingMode(false);
    }
  };

  const filteredStudents = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    if (!q) return students;
    return students.filter(
      (s) =>
        s.username.toLowerCase().includes(q) ||
        (s.fullName?.toLowerCase().includes(q) ?? false) ||
        (s.email?.toLowerCase().includes(q) ?? false)
    );
  }, [students, userSearch]);

  const toggleId = (list: number[], id: number, setter: React.Dispatch<React.SetStateAction<number[]>>) => {
    setter(list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);
  };

  if (!exam) return null;

  return (
    <>
      <Modal
        isOpen={exam !== null}
        onClose={onClose}
        size="5xl"
        title={`Giao đề thi: ${exam.title}`}
      >
        <div className="flex flex-col gap-4">
          {/* AccessMode bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-50 border border-surface-border rounded-xl p-3.5">
            <div className="flex items-center gap-2.5">
              {accessMode === 'Assigned' ? (
                <Lock size={16} className="text-primary" />
              ) : (
                <Globe size={16} className="text-blue-600" />
              )}
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold text-slate-800">Chế độ hiển thị:</span>
                  <Badge status={accessMode === 'Assigned' ? 'Assigned' : 'Public'} />
                </div>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  {accessMode === 'Assigned'
                    ? 'Chỉ học viên được giao đề trong các đợt đang hoạt động mới thấy đề này.'
                    : 'Tất cả học viên đều thấy đề thi này. Tạo đợt giao đầu tiên sẽ tự động chuyển sang Chỉ định.'}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              {accessMode === 'Public' ? (
                <button
                  type="button"
                  onClick={() => setSwitchModeConfirm('Assigned')}
                  className="h-8 px-3 rounded-lg border border-amber-300 bg-amber-50 text-amber-800 text-xs font-bold hover:bg-amber-100"
                >
                  Chuyển sang Chỉ định
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setSwitchModeConfirm('Public')}
                  className="h-8 px-3 rounded-lg border border-surface-border bg-white text-slate-700 text-xs font-bold hover:bg-surface-muted"
                >
                  Chuyển sang Công khai
                </button>
              )}

              {view === 'list' && (
                <button
                  type="button"
                  onClick={openCreateForm}
                  className="inline-flex items-center gap-1.5 h-8 px-3.5 rounded-lg bg-primary text-white text-xs font-bold hover:bg-primary-dark"
                >
                  <Plus size={14} /> Tạo đợt giao mới
                </button>
              )}
            </div>
          </div>

          {error && (
            <div className="rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-xs font-semibold text-red-700 flex items-center gap-2">
              <AlertCircle size={15} />
              <span>{error}</span>
            </div>
          )}

          {loading ? (
            <div className="py-12 flex items-center justify-center gap-2 text-slate-500 text-sm">
              <Loader2 size={18} className="animate-spin text-primary" />
              <span>Đang tải danh sách đợt giao...</span>
            </div>
          ) : view === 'form' ? (
            <form onSubmit={handleSubmitForm} className="flex flex-col gap-4">
              <div className="flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => setView('list')}
                  className="inline-flex items-center gap-1 text-xs font-bold text-slate-600 hover:text-slate-900"
                >
                  <ArrowLeft size={14} /> Quay lại danh sách đợt giao
                </button>
                <span className="text-xs font-bold text-primary">
                  {editingAssignment ? `Chỉnh sửa đợt #${editingAssignment.assignmentId}` : 'Tạo đợt giao mới'}
                </span>
              </div>

              {!editingAssignment && accessMode === 'Public' && (
                <div className="rounded-xl bg-amber-50 border border-amber-200 p-3 text-xs text-amber-800">
                  <strong>Lưu ý:</strong> Đề thi đang ở chế độ <strong>Công khai</strong>. Khi tạo đợt giao, đề sẽ chuyển sang <strong>Chỉ định</strong> và xóa thông báo công khai cũ.
                </div>
              )}

              {formError && (
                <div className="rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-xs font-semibold text-red-700">
                  {formError}
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Tên đợt giao (tùy chọn)</label>
                  <input
                    type="text"
                    value={formTitle}
                    onChange={(e) => setFormTitle(e.target.value)}
                    maxLength={200}
                    placeholder="VD: Kiểm tra giữa kỳ lớp 12A"
                    className="w-full h-9 px-3 rounded-lg border border-surface-border text-xs outline-none focus:border-primary"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Giờ mở đề (GMT+7 — trống = mở ngay)
                  </label>
                  <input
                    type="datetime-local"
                    value={formOpenAt}
                    onChange={(e) => setFormOpenAt(e.target.value)}
                    className="w-full h-9 px-3 rounded-lg border border-surface-border text-xs outline-none focus:border-primary"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Hạn nộp bài (GMT+7 — trống = không giới hạn)
                  </label>
                  <input
                    type="datetime-local"
                    value={formDueAt}
                    onChange={(e) => setFormDueAt(e.target.value)}
                    className="w-full h-9 px-3 rounded-lg border border-surface-border text-xs outline-none focus:border-primary"
                  />
                </div>
              </div>

              <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 text-xs text-slate-600 leading-relaxed">
                <strong className="text-slate-800">Lưu ý giao lại đề:</strong> Học viên đã hoàn thành đề thi này trước đó sẽ giữ nguyên kết quả cũ (trạng thái <strong>Đã thi trước đợt</strong>) và không nhận thông báo làm lại. Nếu muốn tổ chức thi lại hoặc đổi câu hỏi, hãy <strong>Nhân bản đề</strong> thành bản nháp mới.
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* Chọn nhóm */}
                <div className="border border-surface-border rounded-xl p-3 flex flex-col gap-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-800 inline-flex items-center gap-1.5">
                      <Users size={14} className="text-primary" /> Nhóm học viên ({selectedGroupIds.length} đã chọn)
                    </span>
                  </div>
                  <div className="max-h-48 overflow-y-auto divide-y divide-slate-100">
                    {groups.length === 0 ? (
                      <p className="text-xs text-slate-400 py-4 text-center">
                        Chưa có nhóm nào. Hãy tạo nhóm ở trang Quản lý người dùng.
                      </p>
                    ) : (
                      groups.map((g) => (
                        <label
                          key={g.groupId}
                          className="flex items-center justify-between gap-2 py-2 px-1 hover:bg-slate-50 cursor-pointer text-xs"
                        >
                          <span className="flex items-center gap-2 min-w-0">
                            <input
                              type="checkbox"
                              checked={selectedGroupIds.includes(g.groupId)}
                              onChange={() => toggleId(selectedGroupIds, g.groupId, setSelectedGroupIds)}
                              className="rounded border-slate-300 text-primary focus:ring-primary"
                            />
                            <span className="font-semibold text-slate-800 truncate">{g.name}</span>
                          </span>
                          <span className="text-[11px] text-slate-500 shrink-0">{g.activeMemberCount} HV</span>
                        </label>
                      ))
                    )}
                  </div>
                </div>

                {/* Chọn học viên lẻ */}
                <div className="border border-surface-border rounded-xl p-3 flex flex-col gap-2">
                  <span className="text-xs font-bold text-slate-800 inline-flex items-center gap-1.5">
                    <UserIcon size={14} className="text-primary" /> Học viên lẻ ({selectedUserIds.length} đã chọn)
                  </span>
                  <input
                    type="text"
                    value={userSearch}
                    onChange={(e) => setUserSearch(e.target.value)}
                    placeholder="Tìm học viên theo tên hoặc username..."
                    className="w-full h-8 px-2.5 rounded-lg border border-surface-border text-xs outline-none focus:border-primary"
                  />
                  <div className="max-h-40 overflow-y-auto divide-y divide-slate-100">
                    {filteredStudents.length === 0 ? (
                      <p className="text-xs text-slate-400 py-4 text-center">Không tìm thấy học viên hoạt động.</p>
                    ) : (
                      filteredStudents.map((s) => (
                        <label
                          key={s.userId}
                          className="flex items-center gap-2 py-1.5 px-1 hover:bg-slate-50 cursor-pointer text-xs"
                        >
                          <input
                            type="checkbox"
                            checked={selectedUserIds.includes(s.userId)}
                            onChange={() => toggleId(selectedUserIds, s.userId, setSelectedUserIds)}
                            className="rounded border-slate-300 text-primary focus:ring-primary"
                          />
                          <span className="font-semibold text-slate-800 truncate">{s.fullName || s.username}</span>
                          <span className="text-[11px] text-slate-400">@{s.username}</span>
                        </label>
                      ))
                    )}
                  </div>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  disabled={savingForm}
                  onClick={() => setView('list')}
                  className="h-9 px-4 rounded-xl border border-surface-border text-xs font-semibold text-slate-700 hover:bg-surface-muted"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={savingForm}
                  className="h-9 px-4 rounded-xl bg-primary text-white text-xs font-bold hover:bg-primary-dark disabled:opacity-60 inline-flex items-center gap-1.5"
                >
                  {savingForm && <Loader2 size={14} className="animate-spin" />}
                  <span>{editingAssignment ? 'Lưu thay đổi đợt giao' : 'Xác nhận giao đề'}</span>
                </button>
              </div>
            </form>
          ) : view === 'detail' ? (
            <div className="flex flex-col gap-4">
              <div className="flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => setView('list')}
                  className="inline-flex items-center gap-1 text-xs font-bold text-slate-600 hover:text-slate-900"
                >
                  <ArrowLeft size={14} /> Quay lại danh sách đợt giao
                </button>
                {detailData && (
                  <div className="flex items-center gap-2">
                    <Badge
                      status={
                        (detailData.availabilityStatus as 'Open' | 'Upcoming' | 'Overdue' | 'Cancelled') ||
                        'Open'
                      }
                    />
                    <span className="text-xs font-bold text-slate-800">
                      {detailData.title || `Đợt #${detailData.assignmentId}`}
                    </span>
                  </div>
                )}
              </div>

              {loadingDetail || !detailData ? (
                <div className="py-10 flex items-center justify-center gap-2 text-slate-500 text-sm">
                  <Loader2 size={18} className="animate-spin text-primary" />
                  <span>Đang tải chi tiết đợt giao...</span>
                </div>
              ) : (
                <>
                  {/* Thống kê 8 trạng thái + overdueType */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
                    <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-2.5">
                      <div className="text-emerald-700 font-semibold">Đã nộp</div>
                      <div className="text-lg font-extrabold text-emerald-900">{detailData.stats.submittedCount}</div>
                    </div>
                    <div className="rounded-xl bg-red-50 border border-red-200 p-2.5">
                      <div className="text-red-700 font-semibold">Hết giờ (Expired)</div>
                      <div className="text-lg font-extrabold text-red-900">{detailData.stats.expiredCount}</div>
                    </div>
                    <div className="rounded-xl bg-amber-50 border border-amber-200 p-2.5">
                      <div className="text-amber-700 font-semibold">Đang làm</div>
                      <div className="text-lg font-extrabold text-amber-900">{detailData.stats.inProgressCount}</div>
                    </div>
                    <div className="rounded-xl bg-rose-50 border border-rose-200 p-2.5">
                      <div className="text-rose-700 font-semibold">Quá hạn ({detailData.stats.overdueCount})</div>
                      <div className="text-[11px] text-rose-800 mt-0.5">
                        Chưa làm: <strong>{detailData.stats.overdueNotStartedCount}</strong> · Đang dở:{' '}
                        <strong>{detailData.stats.overdueInProgressCount}</strong>
                      </div>
                    </div>
                    <div className="rounded-xl bg-slate-50 border border-slate-200 p-2.5">
                      <div className="text-slate-600 font-semibold">Chưa làm</div>
                      <div className="text-lg font-extrabold text-slate-900">{detailData.stats.notStartedCount}</div>
                    </div>
                    <div className="rounded-xl bg-blue-50 border border-blue-200 p-2.5">
                      <div className="text-blue-700 font-semibold">Đã thi trước đợt</div>
                      <div className="text-lg font-extrabold text-blue-900">{detailData.stats.completedBeforeCount}</div>
                    </div>
                    <div className="rounded-xl bg-orange-50 border border-orange-200 p-2.5">
                      <div className="text-orange-700 font-semibold">Đang thi đợt trước</div>
                      <div className="text-lg font-extrabold text-orange-900">{detailData.stats.attemptedBeforeCount}</div>
                    </div>
                    <div className="rounded-xl bg-slate-100 border border-slate-200 p-2.5">
                      <div className="text-slate-600 font-semibold">Đã thu hồi</div>
                      <div className="text-lg font-extrabold text-slate-800">{detailData.stats.revokedCount}</div>
                    </div>
                  </div>

                  {/* Sub-tabs: Recipients vs Audit History */}
                  <div className="flex items-center gap-2 border-b border-slate-200 pb-2">
                    <button
                      type="button"
                      onClick={() => setDetailTab('recipients')}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold ${
                        detailTab === 'recipients'
                          ? 'bg-primary text-white'
                          : 'bg-surface-muted text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Người nhận ({detailData.recipients.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setDetailTab('history')}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold ${
                        detailTab === 'history'
                          ? 'bg-primary text-white'
                          : 'bg-surface-muted text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      <History size={13} /> Lịch sử kiểm toán ({detailData.history.length})
                    </button>
                  </div>

                  {detailTab === 'recipients' ? (
                    <div className="max-h-72 overflow-y-auto border border-surface-border rounded-xl">
                      <table className="w-full text-xs text-left">
                        <thead className="bg-slate-50 text-slate-600 font-bold border-b border-surface-border sticky top-0">
                          <tr>
                            <th className="px-3 py-2">Học viên</th>
                            <th className="px-3 py-2">Nguồn</th>
                            <th className="px-3 py-2">Trạng thái</th>
                            <th className="px-3 py-2">Điểm</th>
                            <th className="px-3 py-2">Quyền hiện tại</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {detailData.recipients.length === 0 ? (
                            <tr>
                              <td colSpan={5} className="px-3 py-6 text-center text-slate-400">
                                Chưa có người nhận nào trong đợt này.
                              </td>
                            </tr>
                          ) : (
                            detailData.recipients.map((rec) => {
                              const meta = RECIPIENT_STATUS_META[rec.status] ?? {
                                label: rec.status,
                                variant: 'neutral' as const,
                              };
                              const overdueSuffix =
                                rec.status === 'Overdue' && rec.overdueType
                                  ? rec.overdueType === 'InProgress'
                                    ? ' (Đang dở)'
                                    : ' (Chưa làm)'
                                  : '';
                              return (
                                <tr key={rec.recipientId} className="hover:bg-slate-50">
                                  <td className="px-3 py-2">
                                    <div className="font-bold text-slate-900">
                                      {rec.fullName || rec.username}
                                    </div>
                                    <div className="text-[11px] text-slate-400">@{rec.username}</div>
                                  </td>
                                  <td className="px-3 py-2">
                                    <Badge variant="info">{SOURCE_TYPE_LABEL[rec.sourceType] ?? rec.sourceType}</Badge>
                                  </td>
                                  <td className="px-3 py-2">
                                    <Badge variant={meta.variant}>
                                      {meta.label}
                                      {overdueSuffix}
                                    </Badge>
                                  </td>
                                  <td className="px-3 py-2 font-semibold text-slate-700">
                                    {typeof rec.score === 'number' ? `${rec.score}/10` : '—'}
                                  </td>
                                  <td className="px-3 py-2">
                                    {rec.isActive ? (
                                      <span className="text-emerald-700 font-semibold inline-flex items-center gap-1">
                                        <CheckCircle2 size={12} /> Còn hiệu lực
                                      </span>
                                    ) : (
                                      <span className="text-slate-500">
                                        Thu hồi ({rec.revokedReason || 'N/A'})
                                      </span>
                                    )}
                                  </td>
                                </tr>
                              );
                            })
                          )}
                        </tbody>
                      </table>
                    </div>
                  ) : (
                    <div className="max-h-72 overflow-y-auto border border-surface-border rounded-xl divide-y divide-slate-100">
                      {detailData.history.length === 0 ? (
                        <p className="text-xs text-slate-400 py-6 text-center">Chưa có lịch sử kiểm toán.</p>
                      ) : (
                        detailData.history.map((h) => (
                          <div key={h.historyId} className="px-3.5 py-2.5 text-xs flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-2">
                              <Badge
                                variant={
                                  h.action === 'Granted'
                                    ? 'success'
                                    : h.action === 'Revoked'
                                      ? 'danger'
                                      : 'warning'
                                }
                              >
                                {ACTION_LABEL[h.action] ?? h.action}
                              </Badge>
                              <span className="font-bold text-slate-900">
                                {h.fullName || h.username || `User #${h.userId}`}
                              </span>
                              {(h.previousSourceType || h.newSourceType) && (
                                <span className="text-slate-600">
                                  ({h.previousSourceType ? SOURCE_TYPE_LABEL[h.previousSourceType] ?? h.previousSourceType : '—'} →{' '}
                                  {h.newSourceType ? SOURCE_TYPE_LABEL[h.newSourceType] ?? h.newSourceType : '—'})
                                </span>
                              )}
                              {h.reason && <span className="text-slate-500">· Lý do: {h.reason}</span>}
                            </div>
                            <div className="text-[11px] text-slate-400">
                              {h.changedByName ? `${h.changedByName} · ` : ''}
                              {formatVietnamDateTime(h.changedAt, true)}
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  )}
                </>
              )}
            </div>
          ) : assignments.length === 0 ? (
            <div className="py-10 text-center border border-dashed border-slate-200 rounded-xl flex flex-col items-center gap-2">
              <CalendarClock size={30} className="text-slate-300" />
              <p className="text-sm font-bold text-slate-700">Chưa có đợt giao nào cho đề thi này</p>
              <p className="text-xs text-slate-500">
                Bấm "Tạo đợt giao mới" để chỉ định nhóm học viên hoặc học viên cụ thể kèm giờ mở và hạn nộp.
              </p>
            </div>
          ) : (
            <div className="flex flex-col gap-3 max-h-[60vh] overflow-y-auto pr-1">
              {assignments.map((a) => (
                <div
                  key={a.assignmentId}
                  className={`border rounded-xl p-4 flex flex-col gap-3 ${
                    a.isActive ? 'bg-white border-surface-border' : 'bg-slate-50 border-slate-200 opacity-80'
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h4 className="text-sm font-extrabold text-slate-900">
                          {a.title || `Đợt giao #${a.assignmentId}`}
                        </h4>
                        <Badge
                          status={
                            (a.availabilityStatus as 'Open' | 'Upcoming' | 'Overdue' | 'Cancelled') ||
                            'Open'
                          }
                          dot
                        />
                      </div>
                      <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500 mt-1">
                        <span className="inline-flex items-center gap-1">
                          <Clock size={12} /> Mở: <strong>{a.openAt ? formatVietnamDateTime(a.openAt) : 'Mở ngay'}</strong>
                        </span>
                        <span>
                          Hạn nộp: <strong>{a.dueAt ? formatVietnamDateTime(a.dueAt) : 'Không giới hạn'}</strong>
                        </span>
                        <span>
                          Đối tượng: {a.groupCount} nhóm · {a.directUserCount} cá nhân
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => void openDetailView(a.assignmentId)}
                        className="inline-flex items-center gap-1 h-8 px-2.5 rounded-lg bg-primary-light text-primary-dark text-xs font-bold hover:bg-primary hover:text-white"
                      >
                        <Eye size={13} /> Chi tiết
                      </button>
                      {a.isActive && (
                        <>
                          <button
                            type="button"
                            onClick={() => openEditForm(a)}
                            className="inline-flex items-center gap-1 h-8 px-2.5 rounded-lg border border-surface-border text-slate-700 text-xs font-semibold hover:bg-surface-muted"
                          >
                            <Pencil size={13} /> Sửa
                          </button>
                          <button
                            type="button"
                            onClick={() => setCancelTarget(a)}
                            className="inline-flex items-center gap-1 h-8 px-2.5 rounded-lg border border-red-200 text-red-600 text-xs font-semibold hover:bg-red-50"
                          >
                            <Ban size={13} /> Hủy đợt
                          </button>
                        </>
                      )}
                    </div>
                  </div>

                  {/* Quick 8-status stats summary row */}
                  <div className="flex flex-wrap items-center gap-2 text-[11px] pt-2 border-t border-slate-100">
                    <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 font-semibold">
                      Tổng: {a.stats.totalRecipients} ({a.stats.activeRecipientCount} hiệu lực)
                    </span>
                    <span className="px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 font-semibold">
                      Đã nộp: {a.stats.submittedCount}
                    </span>
                    <span className="px-2 py-0.5 rounded-md bg-red-50 text-red-700 font-semibold">
                      Hết giờ: {a.stats.expiredCount}
                    </span>
                    <span className="px-2 py-0.5 rounded-md bg-amber-50 text-amber-800 font-semibold">
                      Đang làm: {a.stats.inProgressCount}
                    </span>
                    <span className="px-2 py-0.5 rounded-md bg-rose-50 text-rose-700 font-semibold">
                      Quá hạn: {a.stats.overdueCount} ({a.stats.overdueNotStartedCount} chưa làm / {a.stats.overdueInProgressCount} đang dở)
                    </span>
                    <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 font-semibold">
                      Chưa làm: {a.stats.notStartedCount}
                    </span>
                    {a.stats.completedBeforeCount > 0 && (
                      <span className="px-2 py-0.5 rounded-md bg-blue-50 text-blue-700 font-semibold">
                        Thi trước: {a.stats.completedBeforeCount}
                      </span>
                    )}
                    {a.stats.attemptedBeforeCount > 0 && (
                      <span className="px-2 py-0.5 rounded-md bg-orange-50 text-orange-700 font-semibold">
                        Đang thi đợt trước: {a.stats.attemptedBeforeCount}
                      </span>
                    )}
                    {a.stats.revokedCount > 0 && (
                      <span className="px-2 py-0.5 rounded-md bg-slate-200 text-slate-700 font-semibold">
                        Thu hồi: {a.stats.revokedCount}
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </Modal>

      <ConfirmDialog
        isOpen={cancelTarget !== null}
        title="Hủy đợt giao đề"
        description={
          cancelTarget
            ? `Hủy đợt "${cancelTarget.title || `#${cancelTarget.assignmentId}`}" sẽ thu hồi quyền nhận đề của học viên chưa thi. Các phiên đang làm dở và kết quả đã nộp vẫn được giữ nguyên.`
            : ''
        }
        confirmLabel="Xác nhận hủy đợt"
        variant="danger"
        loading={cancelling}
        onClose={() => setCancelTarget(null)}
        onConfirm={() => void handleConfirmCancel()}
      />

      <ConfirmDialog
        isOpen={switchModeConfirm !== null}
        title={
          switchModeConfirm === 'Assigned'
            ? 'Chuyển sang chế độ Chỉ định'
            : 'Chuyển sang chế độ Công khai'
        }
        description={
          switchModeConfirm === 'Assigned'
            ? 'Đề thi sẽ không còn hiển thị công khai cho toàn bộ học viên và các thông báo công khai cũ của đề sẽ bị gỡ bỏ. Tiếp tục?'
            : 'Đề thi sẽ hiển thị công khai cho tất cả học viên (chỉ cho phép khi không còn đợt giao đang hoạt động). Tiếp tục?'
        }
        confirmLabel="Xác nhận chuyển"
        variant={switchModeConfirm === 'Assigned' ? 'warning' : 'primary'}
        loading={switchingMode}
        onClose={() => setSwitchModeConfirm(null)}
        onConfirm={() => void handleConfirmSwitchMode()}
      />
    </>
  );
};

export default ExamAssignmentsModal;
