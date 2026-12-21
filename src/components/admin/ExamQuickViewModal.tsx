import React, { useCallback, useEffect, useId, useMemo, useState } from 'react';
import axios from 'axios';
import {
  AlertCircle,
  AlertTriangle,
  Award,
  CalendarClock,
  ChevronLeft,
  ChevronRight,
  Clock,
  FileText,
  Layers,
  Loader2,
  TrendingUp,
  Users,
} from 'lucide-react';
import {
  examsApi,
  type AdminExamAttemptStatus,
  type AdminExamItem,
  type AdminExamOverviewAttempt,
  type AdminExamOverviewResponse,
} from '../../api/services';
import { Badge, Modal, RefreshCircleIcon, SearchMagnifierIcon } from '../ui';
import { formatDurationMinutesSeconds, formatVietnamDateTime } from '../../utils/examTime';
import './ExamQuickViewModal.css';

interface ExamQuickViewModalProps {
  exam: AdminExamItem | null;
  onClose: () => void;
}

const DEFAULT_PAGE_SIZE = 20;

const stripCreatedByAI = (title?: string | null): string =>
  (title || '').replace(/\s*\(Created by AI\)\s*$/i, '').trim() || 'Đề thi không tên';

const formatScoreValue = (value?: number | null): string => {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—';
  return Number.isInteger(value) ? String(value) : value.toFixed(2).replace(/\.?0+$/, '');
};

const getLevelBadgeStyle = (level?: string | null): string => {
  switch (level) {
    case 'Dễ':
      return 'bg-emerald-50 text-emerald-700 border-emerald-200';
    case 'Khó':
      return 'bg-rose-50 text-rose-700 border-rose-200';
    default:
      return 'bg-amber-50 text-amber-700 border-amber-200';
  }
};

const ATTEMPT_STATUS_META: Record<
  AdminExamAttemptStatus,
  { label: string; variant: 'success' | 'warning' | 'danger' }
> = {
  Submitted: { label: 'Đã nộp', variant: 'success' },
  In_Progress: { label: 'Đang làm', variant: 'warning' },
  Expired: { label: 'Hết giờ', variant: 'danger' },
};

const SCHEDULE_STATUS_META: Record<
  'Open' | 'Upcoming' | 'Ended' | 'Cancelled',
  { label: string; variant: 'success' | 'info' | 'neutral' | 'danger' }
> = {
  Open: { label: 'Đang mở', variant: 'success' },
  Upcoming: { label: 'Sắp mở', variant: 'info' },
  Ended: { label: 'Đã đóng', variant: 'neutral' },
  Cancelled: { label: 'Đã hủy', variant: 'danger' },
};

const resolveDurationSeconds = (
  attempt: AdminExamOverviewAttempt,
  serverTimeIso?: string
): number | null => {
  if (typeof attempt.durationSeconds === 'number' && Number.isFinite(attempt.durationSeconds)) {
    return Math.max(0, Math.round(attempt.durationSeconds));
  }

  if (!attempt.startedAt) return null;
  const startMs = Date.parse(attempt.startedAt);
  if (!Number.isFinite(startMs)) return null;

  if (attempt.status === 'In_Progress') {
    if (!serverTimeIso) return null;
    const serverMs = Date.parse(serverTimeIso);
    if (!Number.isFinite(serverMs)) return null;
    return Math.max(0, Math.round((serverMs - startMs) / 1000));
  }

  if (!attempt.endedAt) return null;
  const endMs = Date.parse(attempt.endedAt);
  if (!Number.isFinite(endMs)) return null;
  return Math.max(0, Math.round((endMs - startMs) / 1000));
};

interface ExamQuickViewModalBodyProps {
  exam: AdminExamItem;
  onClose: () => void;
}

const ExamQuickViewModalBody: React.FC<ExamQuickViewModalBodyProps> = ({ exam, onClose }) => {
  const tableCaptionId = useId();
  const examId = exam.examId;

  const [data, setData] = useState<AdminExamOverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [page, setPage] = useState(1);
  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'All' | AdminExamAttemptStatus>('All');
  const [reloadNonce, setReloadNonce] = useState(0);

  // Debounce search query and return to page 1
  useEffect(() => {
    const timer = window.setTimeout(() => {
      const normalized = searchInput.trim();
      setDebouncedSearch((prev) => {
        if (prev !== normalized) {
          setPage(1);
        }
        return normalized;
      });
    }, 300);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    const fetchOverview = async () => {
      setLoading(true);
      setError(null);
      try {
        const res = await examsApi.getAdminOverview(
          examId,
          {
            page,
            pageSize: DEFAULT_PAGE_SIZE,
            search: debouncedSearch || undefined,
            status: statusFilter,
          },
          controller.signal
        );
        if (!active) return;
        setData(res.data);
      } catch (err: unknown) {
        if (!active || axios.isCancel(err)) return;
        const axiosErr = err as { response?: { data?: { message?: string } } };
        setError(
          axiosErr?.response?.data?.message ||
            'Không thể tải thông tin xem nhanh đề thi. Vui lòng thử lại.'
        );
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    };

    void fetchOverview();

    return () => {
      active = false;
      controller.abort();
    };
  }, [examId, page, debouncedSearch, statusFilter, reloadNonce]);

  const handleRefresh = useCallback(() => {
    setReloadNonce((n) => n + 1);
  }, []);

  const handleStatusChange = useCallback((nextStatus: 'All' | AdminExamAttemptStatus) => {
    setStatusFilter(nextStatus);
    setPage(1);
  }, []);

  const resolvedExam = data?.exam;
  const displayTitle = stripCreatedByAI(resolvedExam?.title ?? exam?.title);
  const displayStatus =
    (resolvedExam?.status ?? exam?.status) === 'Published'
      ? 'Published'
      : (resolvedExam?.status ?? exam?.status) === 'Archived'
        ? 'Archived'
        : 'Draft';
  const displayAccessMode =
    (resolvedExam?.accessMode ?? exam?.accessMode) === 'Assigned' ? 'Assigned' : 'Public';
  const totalScore = resolvedExam?.totalScore ?? exam?.totalScore ?? 10;

  const stats = data?.stats;
  const assignmentsSummary = data?.assignmentsSummary;
  const attempts = data?.attempts ?? [];
  const pagination = data?.pagination;

  const isInitialLoading = loading && !data;
  const hasFiltersActive = Boolean(debouncedSearch) || statusFilter !== 'All';

  const pageRangeLabel = useMemo(() => {
    if (!pagination || pagination.totalCount === 0) return '0 lượt làm';
    const start = (pagination.page - 1) * pagination.pageSize + 1;
    const end = Math.min(pagination.totalCount, pagination.page * pagination.pageSize);
    return `Hiển thị ${start}–${end} trên ${pagination.totalCount} lượt`;
  }, [pagination]);

  return (
    <Modal
      isOpen
      onClose={onClose}
      size="5xl"
      title={displayTitle}
      subtitle="Xem nhanh thông tin đề thi, mốc thời gian và danh sách lượt làm của học viên"
      headerIcon={<FileText size={20} className="text-primary" aria-hidden="true" />}
      footer={
        <div className="flex items-center justify-between w-full gap-3">
          <span className="text-xs text-slate-500 tabular-nums">
            {data?.serverTime
              ? `Mốc máy chủ: ${formatVietnamDateTime(data.serverTime, true)} (GMT+7)`
              : 'Múi giờ hiển thị: GMT+7'}
          </span>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors"
          >
            Đóng
          </button>
        </div>
      }
    >
      <div className="space-y-5">
        {/* Error state when no data has loaded */}
        {error && !data && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3.5 flex flex-wrap items-center justify-between gap-3 text-sm text-rose-800">
            <div className="flex items-center gap-2.5">
              <AlertCircle size={18} className="text-rose-600 shrink-0" aria-hidden="true" />
              <span>{error}</span>
            </div>
            <button
              type="button"
              onClick={handleRefresh}
              className="px-3 py-1.5 rounded-lg bg-white border border-rose-200 text-xs font-semibold text-rose-700 hover:bg-rose-100/60"
            >
              Thử lại
            </button>
          </div>
        )}

        {/* Section 1: Exam metadata + audit timestamps + quick KPI stats */}
        <section className="rounded-2xl border border-slate-200/90 bg-slate-50/70 p-4 space-y-3.5">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <Badge status={displayStatus} dot />
            <Badge status={displayAccessMode} />
            <Badge variant="primary">{resolvedExam?.category || exam?.category || 'Chung'}</Badge>
            <span
              className={`px-2.5 py-0.5 rounded-full border text-[11px] font-bold ${getLevelBadgeStyle(
                resolvedExam?.level ?? exam?.level
              )}`}
            >
              {resolvedExam?.level || exam?.level || 'Trung bình'}
            </span>
            <Badge variant="info">
              {resolvedExam?.questionCount ?? exam?.questionCount ?? 0} câu hỏi
            </Badge>
            <span className="inline-flex items-center gap-1 text-slate-600 font-medium tabular-nums">
              <Clock size={13} className="text-slate-400" aria-hidden="true" />
              {resolvedExam?.timeLimit ?? exam?.timeLimit ?? 0} phút
            </span>
            <span className="inline-flex items-center gap-1 text-slate-600 font-medium tabular-nums">
              <Award size={13} className="text-slate-400" aria-hidden="true" />
              Thang {formatScoreValue(totalScore)} điểm
            </span>
          </div>

          {(resolvedExam?.description ?? exam?.description) && (
            <p className="text-xs text-slate-600 leading-relaxed">
              {resolvedExam?.description ?? exam?.description}
            </p>
          )}

          {/* Audit timestamps */}
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500 pt-0.5">
            <span>
              Tạo bởi:{' '}
              <strong className="font-semibold text-slate-700">
                {resolvedExam?.createdBy || exam?.createdBy || '—'}
              </strong>
              {' · '}
              <span className="tabular-nums">
                {formatVietnamDateTime(resolvedExam?.createdAt ?? exam?.createdAt)}
              </span>
            </span>
            {(resolvedExam?.approvedAt || exam?.approvedAt) && (
              <span className="text-emerald-700">
                Duyệt
                {resolvedExam?.approvedByName || exam?.approvedByName
                  ? ` bởi ${resolvedExam?.approvedByName || exam?.approvedByName}`
                  : ''}
                :{' '}
                <span className="font-semibold tabular-nums">
                  {formatVietnamDateTime(resolvedExam?.approvedAt ?? exam?.approvedAt)}
                </span>
              </span>
            )}
          </div>

          {/* Assignment schedule summary when Assigned or when exam has assignment batches */}
          {assignmentsSummary &&
            (displayAccessMode === 'Assigned' || assignmentsSummary.items.length > 0) && (
              <div className="rounded-xl border border-indigo-100 bg-indigo-50/50 px-3.5 py-2.5 space-y-2">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="inline-flex items-center gap-1.5 font-semibold text-indigo-900">
                    <CalendarClock size={14} className="text-indigo-600" aria-hidden="true" />
                    Đợt giao đề:
                  </span>
                  <Badge variant="success">Đang mở: {assignmentsSummary.openCount}</Badge>
                  <Badge variant="info">Sắp mở: {assignmentsSummary.upcomingCount}</Badge>
                  <Badge variant="neutral">Đã đóng: {assignmentsSummary.endedCount}</Badge>
                  {assignmentsSummary.cancelledCount > 0 && (
                    <Badge variant="danger">Đã hủy: {assignmentsSummary.cancelledCount}</Badge>
                  )}
                </div>

                {assignmentsSummary.items.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {assignmentsSummary.items.slice(0, 6).map((asg) => {
                      const meta = SCHEDULE_STATUS_META[asg.scheduleStatus];
                      return (
                        <span
                          key={asg.assignmentId}
                          title={`Mở: ${formatVietnamDateTime(asg.openAt)} · Hạn: ${formatVietnamDateTime(asg.dueAt)}`}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-200/80 bg-white px-2.5 py-1 text-[11px] text-slate-700"
                        >
                          <span className="font-semibold truncate max-w-[180px]">{asg.title}</span>
                          <Badge variant={meta.variant} className="text-[10px] py-0 px-1.5">
                            {meta.label}
                          </Badge>
                        </span>
                      );
                    })}
                    {assignmentsSummary.items.length > 6 && (
                      <span className="inline-flex items-center px-2 py-1 text-[11px] font-medium text-indigo-700">
                        +{assignmentsSummary.items.length - 6} đợt khác
                      </span>
                    )}
                  </div>
                )}
              </div>
            )}

          {/* 4 KPI Stat Tiles */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 pt-1">
            <div className="rounded-xl border border-slate-200 bg-white px-3.5 py-3">
              <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500">
                <span>Tổng lượt làm</span>
                <Layers size={14} className="text-slate-400" aria-hidden="true" />
              </div>
              <div className="mt-1 text-xl font-bold text-slate-900 tabular-nums">
                {isInitialLoading ? '—' : stats?.totalAttempts ?? 0}
              </div>
              <div className="mt-0.5 text-[11px] text-slate-500 tabular-nums">
                {stats
                  ? `Nộp: ${stats.submittedCount} · Hết giờ: ${stats.expiredCount} · Đang làm: ${stats.inProgressCount}`
                  : 'Tất cả trạng thái'}
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white px-3.5 py-3">
              <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500">
                <span>Học viên tham gia</span>
                <Users size={14} className="text-indigo-500" aria-hidden="true" />
              </div>
              <div className="mt-1 text-xl font-bold text-slate-900 tabular-nums">
                {isInitialLoading ? '—' : stats?.uniqueParticipants ?? 0}
              </div>
              <div className="mt-0.5 text-[11px] text-slate-500">
                Tài khoản duy nhất đã làm đề
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white px-3.5 py-3">
              <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500">
                <span>Điểm trung bình</span>
                <TrendingUp size={14} className="text-emerald-600" aria-hidden="true" />
              </div>
              <div className="mt-1 flex items-baseline gap-1.5 flex-wrap">
                <span className="text-xl font-bold text-slate-900 tabular-nums">
                  {isInitialLoading
                    ? '—'
                    : stats?.averageScore !== null && stats?.averageScore !== undefined
                      ? `${formatScoreValue(stats.averageScore)}/${formatScoreValue(totalScore)}`
                      : '—'}
                </span>
                {stats && (
                  <span className="text-[11px] font-medium text-slate-500 tabular-nums">
                    ({stats.scoredAttemptCount} lượt có điểm)
                  </span>
                )}
              </div>
              <div className="mt-0.5 text-[11px] text-slate-500">
                Không tính lượt đang làm
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white px-3.5 py-3">
              <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500">
                <span>Điểm cao nhất</span>
                <Award size={14} className="text-amber-500" aria-hidden="true" />
              </div>
              <div className="mt-1 text-xl font-bold text-slate-900 tabular-nums">
                {isInitialLoading
                  ? '—'
                  : stats?.highestScore !== null && stats?.highestScore !== undefined
                    ? `${formatScoreValue(stats.highestScore)}/${formatScoreValue(totalScore)}`
                    : '—'}
              </div>
              <div className="mt-0.5 text-[11px] text-slate-500">
                Trong nhóm lượt có điểm hợp lệ
              </div>
            </div>
          </div>
        </section>

        {/* Section 2: Student Attempts List */}
        <section className="space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Danh sách lượt làm bài</h3>
              <p className="text-xs text-slate-500">
                Mỗi dòng là một lượt làm bài, sắp xếp theo thời điểm bắt đầu mới nhất.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative flex-1 sm:flex-none sm:w-60">
                <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400">
                  <SearchMagnifierIcon size={15} />
                </span>
                <input
                  type="search"
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  placeholder="Tìm tên, username, email..."
                  aria-label="Tìm học viên theo tên, username hoặc email"
                  className="w-full h-9 pl-9 pr-3 rounded-xl border border-slate-200 bg-white text-xs text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/15"
                />
              </div>

              <select
                value={statusFilter}
                onChange={(e) =>
                  handleStatusChange(e.target.value as 'All' | AdminExamAttemptStatus)
                }
                aria-label="Lọc theo trạng thái lượt làm"
                className="h-9 px-3 rounded-xl border border-slate-200 bg-white text-xs font-medium text-slate-700 focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/15"
              >
                <option value="All">Tất cả trạng thái</option>
                <option value="Submitted">Đã nộp</option>
                <option value="In_Progress">Đang làm</option>
                <option value="Expired">Hết giờ</option>
              </select>

              <button
                type="button"
                onClick={handleRefresh}
                disabled={loading}
                title="Làm mới dữ liệu"
                aria-label="Làm mới danh sách lượt làm bài"
                className="h-9 px-3 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 inline-flex items-center gap-1.5"
              >
                <RefreshCircleIcon size={15} className={loading ? 'animate-spin' : ''} />
                <span className="hidden sm:inline">Làm mới</span>
              </button>
            </div>
          </div>

          {error && data && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs text-rose-800">
              <span>{error}</span>
              <button
                type="button"
                onClick={handleRefresh}
                className="font-semibold underline hover:no-underline"
              >
                Thử lại
              </button>
            </div>
          )}

          {isInitialLoading ? (
            <div className="rounded-2xl border border-slate-200 bg-white py-12 flex flex-col items-center justify-center gap-2 text-slate-500">
              <Loader2 size={24} className="animate-spin text-primary" aria-hidden="true" />
              <span className="text-xs font-medium">Đang tải dữ liệu lượt làm bài...</span>
            </div>
          ) : attempts.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50/60 py-10 px-4 text-center space-y-2">
              <Users size={26} className="mx-auto text-slate-300" aria-hidden="true" />
              <p className="text-sm font-semibold text-slate-700">
                {hasFiltersActive
                  ? 'Không tìm thấy lượt làm bài nào khớp với bộ lọc.'
                  : 'Chưa có học viên nào làm đề thi này.'}
              </p>
              {hasFiltersActive && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchInput('');
                    setDebouncedSearch('');
                    setStatusFilter('All');
                    setPage(1);
                  }}
                  className="text-xs font-semibold text-primary hover:underline"
                >
                  Xóa bộ lọc để xem tất cả
                </button>
              )}
            </div>
          ) : (
            <div className={`relative transition-opacity ${loading ? 'opacity-60' : 'opacity-100'}`}>
              <div
                tabIndex={0}
                role="region"
                aria-labelledby={tableCaptionId}
                className="qc-eqv-table-wrap"
              >
                <table className="qc-eqv-table">
                  <caption id={tableCaptionId} className="sr-only">
                    Danh sách các lượt làm bài của học viên cho đề thi {displayTitle}
                  </caption>
                  <thead>
                    <tr>
                      <th scope="col">Học viên</th>
                      <th scope="col">Trạng thái</th>
                      <th scope="col">Kết quả</th>
                      <th scope="col">Bắt đầu</th>
                      <th scope="col">Thời điểm kết thúc</th>
                      <th scope="col">Thời lượng</th>
                      <th scope="col">Thoát</th>
                      <th scope="col">Đợt giao</th>
                    </tr>
                  </thead>
                  <tbody>
                    {attempts.map((attempt) => {
                      const statusMeta = ATTEMPT_STATUS_META[attempt.status];
                      const durationSeconds = resolveDurationSeconds(attempt, data?.serverTime);
                      const studentName =
                        attempt.fullName?.trim() ||
                        attempt.username?.trim() ||
                        `Học viên #${attempt.userId}`;
                      const secondaryIdentity = [
                        attempt.username ? `@${attempt.username}` : null,
                        attempt.email || null,
                      ]
                        .filter(Boolean)
                        .join(' · ');

                      return (
                        <tr key={attempt.resultId}>
                          <th scope="row">
                            <div className="text-slate-900 font-semibold leading-snug break-words">
                              {studentName}
                            </div>
                            {secondaryIdentity && (
                              <div className="text-[11px] font-normal text-slate-500 mt-0.5 break-all">
                                {secondaryIdentity}
                              </div>
                            )}
                          </th>

                          <td data-label="Trạng thái" className="whitespace-nowrap">
                            <Badge variant={statusMeta.variant} dot>
                              {statusMeta.label}
                            </Badge>
                          </td>

                          <td data-label="Kết quả" className="whitespace-nowrap tabular-nums">
                            {attempt.status === 'In_Progress' ? (
                              <span className="text-slate-400">—</span>
                            ) : attempt.score !== null && attempt.score !== undefined ? (
                              <div>
                                <div className="font-bold text-slate-900">
                                  {formatScoreValue(attempt.score)}
                                  {attempt.maxScore !== null && attempt.maxScore !== undefined
                                    ? ` / ${formatScoreValue(attempt.maxScore)}`
                                    : ''}
                                </div>
                                {(attempt.correctAnswers !== null &&
                                  attempt.correctAnswers !== undefined &&
                                  attempt.totalQuestions) ||
                                (attempt.percentage !== null && attempt.percentage !== undefined) ? (
                                  <div className="text-[11px] text-slate-500 mt-0.5">
                                    {attempt.correctAnswers !== null &&
                                    attempt.correctAnswers !== undefined &&
                                    attempt.totalQuestions
                                      ? `${attempt.correctAnswers}/${attempt.totalQuestions} câu`
                                      : ''}
                                    {attempt.correctAnswers !== null &&
                                    attempt.correctAnswers !== undefined &&
                                    attempt.totalQuestions &&
                                    attempt.percentage !== null &&
                                    attempt.percentage !== undefined
                                      ? ' · '
                                      : ''}
                                    {attempt.percentage !== null && attempt.percentage !== undefined
                                      ? `${formatScoreValue(attempt.percentage)}%`
                                      : ''}
                                  </div>
                                ) : null}
                              </div>
                            ) : (
                              <span className="text-xs text-slate-400 italic">Chưa có điểm</span>
                            )}
                          </td>

                          <td
                            data-label="Bắt đầu"
                            className="whitespace-nowrap text-slate-700 tabular-nums"
                          >
                            {formatVietnamDateTime(attempt.startedAt)}
                          </td>

                          <td
                            data-label="Thời điểm kết thúc"
                            className="whitespace-nowrap tabular-nums"
                          >
                            {attempt.endedReason === 'Submitted' && attempt.endedAt ? (
                              <div className="space-y-0.5">
                                <span className="inline-block text-[10px] font-bold uppercase tracking-wide text-emerald-700 bg-emerald-50 border border-emerald-200 rounded px-1.5 py-0.25">
                                  Đã nộp
                                </span>
                                <div className="text-slate-700">
                                  {formatVietnamDateTime(attempt.endedAt)}
                                </div>
                              </div>
                            ) : attempt.endedReason === 'Expired' && attempt.endedAt ? (
                              <div className="space-y-0.5">
                                <span className="inline-block text-[10px] font-bold uppercase tracking-wide text-rose-700 bg-rose-50 border border-rose-200 rounded px-1.5 py-0.25">
                                  Hết giờ
                                </span>
                                <div className="text-slate-700">
                                  {formatVietnamDateTime(attempt.endedAt)}
                                </div>
                              </div>
                            ) : (
                              <span className="text-slate-400">—</span>
                            )}
                          </td>

                          <td data-label="Thời lượng" className="whitespace-nowrap tabular-nums">
                            {durationSeconds === null ? (
                              <span className="text-slate-400">—</span>
                            ) : attempt.status === 'In_Progress' ? (
                              <div className="space-y-0.5">
                                <span className="inline-block text-[10px] font-semibold text-amber-800 bg-amber-50 border border-amber-200 rounded px-1.5 py-0.25">
                                  Đang làm (tạm tính)
                                </span>
                                <div className="text-slate-700 font-medium">
                                  ~{formatDurationMinutesSeconds(durationSeconds)}
                                </div>
                              </div>
                            ) : (
                              <span className="text-slate-700 font-medium">
                                {formatDurationMinutesSeconds(durationSeconds)}
                              </span>
                            )}
                          </td>

                          <td data-label="Thoát" className="whitespace-nowrap tabular-nums">
                            {attempt.exitCount > 0 ? (
                              <span
                                title={`Rời/thoát màn hình ${attempt.exitCount} lần`}
                                className="inline-flex items-center gap-1 rounded-full bg-amber-50 border border-amber-200 px-2 py-0.5 text-[11px] font-bold text-amber-800"
                              >
                                <AlertTriangle size={11} aria-hidden="true" />
                                {attempt.exitCount}
                              </span>
                            ) : (
                              <span className="text-slate-400">0</span>
                            )}
                          </td>

                          <td data-label="Đợt giao">
                            {attempt.assignments.length === 0 ? (
                              <span className="text-slate-400">—</span>
                            ) : (
                              <div className="flex flex-wrap gap-1 max-w-[200px] justify-end sm:justify-start">
                                {attempt.assignments.map((asg) => (
                                  <span
                                    key={asg.assignmentId}
                                    title={asg.title}
                                    className="inline-block rounded-md border border-indigo-200 bg-indigo-50 px-2 py-0.5 text-[11px] font-medium text-indigo-800 truncate max-w-[180px]"
                                  >
                                    {asg.title}
                                  </span>
                                ))}
                              </div>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Pagination Footer */}
              {pagination && pagination.totalCount > 0 && (
                <div className="mt-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-xs text-slate-600">
                  <span className="font-medium tabular-nums">{pageRangeLabel}</span>
                  {pagination.totalPages > 1 && (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setPage((p) => Math.max(1, p - 1))}
                        disabled={pagination.page <= 1 || loading}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-45 disabled:cursor-not-allowed"
                      >
                        <ChevronLeft size={14} aria-hidden="true" />
                        Trước
                      </button>
                      <span className="px-2 font-bold text-slate-700 tabular-nums">
                        Trang {pagination.page} / {pagination.totalPages}
                      </span>
                      <button
                        type="button"
                        onClick={() => setPage((p) => Math.min(pagination.totalPages, p + 1))}
                        disabled={pagination.page >= pagination.totalPages || loading}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-45 disabled:cursor-not-allowed"
                      >
                        Sau
                        <ChevronRight size={14} aria-hidden="true" />
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </section>
      </div>
    </Modal>
  );
};

const ExamQuickViewModal: React.FC<ExamQuickViewModalProps> = ({ exam, onClose }) => {
  if (!exam) return null;
  return <ExamQuickViewModalBody key={exam.examId} exam={exam} onClose={onClose} />;
};

export default ExamQuickViewModal;
