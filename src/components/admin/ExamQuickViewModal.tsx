import React, { useCallback, useEffect, useId, useMemo, useState } from 'react';
import axios from 'axios';
import {
  AlertCircle,
  AlertTriangle,
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  ArrowUpDown,
  Award,
  CalendarClock,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  FileText,
  Globe,
  HelpCircle,
  Layers,
  Loader2,
  Lock,
  Pencil,
  Tag,
  TrendingUp,
  Users,
} from 'lucide-react';
import {
  examsApi,
  type AdminExamAttemptStatus,
  type AdminExamItem,
  type AdminExamOverviewAttempt,
  type AdminExamOverviewResponse,
  type AdminExamOverviewSortBy,
  type AdminExamOverviewSortDir,
} from '../../api/services';
import {
  Badge,
  GliderTabs,
  Modal,
  RefreshCircleIcon,
  SearchMagnifierIcon,
  type GliderTabItem,
} from '../ui';
import { formatDurationMinutesSeconds, formatVietnamDateTime } from '../../utils/examTime';
import { AttemptDetailPanel, ExamQuestionsQuickTab } from './ExamQuickViewSubPanels';
import './ExamQuickViewModal.css';

interface ExamQuickViewModalProps {
  exam: AdminExamItem | null;
  onClose: () => void;
  onEdit?: (exam: AdminExamItem) => void;
  onManageQuestions?: (exam: AdminExamItem) => void;
  onAssign?: (exam: AdminExamItem) => void;
}

type QuickViewTab = 'attempts' | 'questions' | 'assignments';

const DEFAULT_PAGE_SIZE = 20;
const VN_OFFSET_MS = 7 * 60 * 60 * 1000;

const stripCreatedByAI = (title?: string | null): string =>
  (title || '').replace(/\s*\(Created by AI\)\s*$/i, '').trim() || 'Đề thi không tên';

const formatScoreValue = (value?: number | null): string => {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—';
  return Number.isInteger(value) ? String(value) : value.toFixed(2).replace(/\.?0+$/, '');
};

const getLevelBadgeStyle = (level?: string | null): string => {
  switch (level) {
    case 'Dễ':
    case 'Sơ cấp':
      return 'bg-emerald-50 text-emerald-800 border-emerald-200';
    case 'Khó':
    case 'Cao cấp':
      return 'bg-rose-50 text-rose-800 border-rose-200';
    default:
      return 'bg-amber-50 text-amber-800 border-amber-200';
  }
};

const toVietnamParts = (
  iso?: string | null
): { date: string; time: string; timeSec: string } | null => {
  if (!iso) return null;
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return null;
  const d = new Date(ms + VN_OFFSET_MS);
  const dd = String(d.getUTCDate()).padStart(2, '0');
  const mm = String(d.getUTCMonth() + 1).padStart(2, '0');
  const yyyy = d.getUTCFullYear();
  const hh = String(d.getUTCHours()).padStart(2, '0');
  const min = String(d.getUTCMinutes()).padStart(2, '0');
  const sec = String(d.getUTCSeconds()).padStart(2, '0');
  return {
    date: `${dd}/${mm}/${yyyy}`,
    time: `${hh}:${min}`,
    timeSec: `${hh}:${min}:${sec}`,
  };
};

const formatAttemptTimeWindow = (
  startedAt?: string | null,
  endedAt?: string | null,
  status?: AdminExamAttemptStatus
): { primary: string; secondary: string | null } => {
  const start = toVietnamParts(startedAt);
  if (!start) return { primary: '—', secondary: null };

  if (status === 'In_Progress' || !endedAt) {
    return { primary: `${start.time} → ...`, secondary: start.date };
  }

  const end = toVietnamParts(endedAt);
  if (!end) {
    return { primary: start.time, secondary: start.date };
  }

  if (start.date === end.date) {
    return { primary: `${start.time} → ${end.time}`, secondary: start.date };
  }

  return {
    primary: `${start.date} ${start.time}`,
    secondary: `→ ${end.date} ${end.time}`,
  };
};

const getScoreTone = (pct: number | null): { text: string; bar: string } => {
  if (pct === null) return { text: 'text-slate-900', bar: 'bg-slate-400' };
  if (pct >= 80) return { text: 'text-emerald-700', bar: 'bg-emerald-500' };
  if (pct >= 50) return { text: 'text-sky-800', bar: 'bg-sky-500' };
  return { text: 'text-rose-700', bar: 'bg-rose-500' };
};

const slugifyFilename = (value: string): string =>
  value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .toLowerCase()
    .slice(0, 48) || 'de-thi';

const ATTEMPT_STATUS_META: Record<
  AdminExamAttemptStatus,
  { label: string; variant: 'success' | 'warning' | 'danger'; dotClass: string }
> = {
  Submitted: { label: 'Đã nộp', variant: 'success', dotClass: 'bg-emerald-500' },
  In_Progress: { label: 'Đang làm', variant: 'warning', dotClass: 'bg-amber-500' },
  Expired: { label: 'Hết giờ', variant: 'danger', dotClass: 'bg-rose-500' },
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
  onEdit?: (exam: AdminExamItem) => void;
  onManageQuestions?: (exam: AdminExamItem) => void;
  onAssign?: (exam: AdminExamItem) => void;
}

const ExamQuickViewModalBody: React.FC<ExamQuickViewModalBodyProps> = ({
  exam,
  onClose,
  onEdit,
  onManageQuestions,
  onAssign,
}) => {
  const tableCaptionId = useId();
  const examId = exam.examId;

  const [data, setData] = useState<AdminExamOverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<QuickViewTab>('attempts');
  const [selectedAttempt, setSelectedAttempt] = useState<AdminExamOverviewAttempt | null>(null);

  const [page, setPage] = useState(1);
  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'All' | AdminExamAttemptStatus>('All');
  const [sortBy, setSortBy] = useState<AdminExamOverviewSortBy>('startedAt');
  const [sortDir, setSortDir] = useState<AdminExamOverviewSortDir>('desc');
  const [reloadNonce, setReloadNonce] = useState(0);

  const [exportingExcel, setExportingExcel] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);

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
            sortBy,
            sortDir,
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
  }, [examId, page, debouncedSearch, statusFilter, sortBy, sortDir, reloadNonce]);

  const handleRefresh = useCallback(() => {
    setReloadNonce((n) => n + 1);
  }, []);

  const handleStatusChange = useCallback((nextStatus: 'All' | AdminExamAttemptStatus) => {
    setStatusFilter(nextStatus);
    setPage(1);
  }, []);

  const handleSortToggle = useCallback(
    (column: AdminExamOverviewSortBy) => {
      setPage(1);
      if (sortBy === column) {
        setSortDir((prev) => (prev === 'desc' ? 'asc' : 'desc'));
      } else {
        setSortBy(column);
        setSortDir('desc');
      }
    },
    [sortBy]
  );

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
  const timeLimitMinutes = resolvedExam?.timeLimit ?? exam?.timeLimit ?? 0;
  const timeLimitSeconds = timeLimitMinutes * 60;
  const questionCount = resolvedExam?.questionCount ?? exam?.questionCount ?? 0;
  const createdBy = resolvedExam?.createdBy || exam?.createdBy || '—';
  const createdAt = resolvedExam?.createdAt ?? exam?.createdAt;
  const approvedAt = resolvedExam?.approvedAt || exam?.approvedAt;
  const approvedByName = resolvedExam?.approvedByName || exam?.approvedByName;

  const stats = data?.stats;
  const assignmentsSummary = data?.assignmentsSummary;
  const attempts = data?.attempts ?? [];
  const pagination = data?.pagination;

  const isInitialLoading = loading && !data;
  const hasFiltersActive = Boolean(debouncedSearch) || statusFilter !== 'All';
  const hasAssignmentsSection =
    displayAccessMode === 'Assigned' || (assignmentsSummary?.items.length ?? 0) > 0;
  const showAssignmentsColumn =
    hasAssignmentsSection || attempts.some((attempt) => attempt.assignments.length > 0);
  const serverTimeParts = useMemo(() => toVietnamParts(data?.serverTime), [data?.serverTime]);

  const tabItems = useMemo<GliderTabItem<QuickViewTab>[]>(() => {
    const items: GliderTabItem<QuickViewTab>[] = [
      {
        id: 'attempts',
        label: 'Lượt làm bài',
        count: isInitialLoading ? '—' : stats?.totalAttempts ?? 0,
        icon: <Users size={14} />,
        tone: 'primary',
      },
      {
        id: 'questions',
        label: 'Câu hỏi',
        count: questionCount,
        icon: <HelpCircle size={14} />,
        tone: 'blue',
      },
    ];
    if (hasAssignmentsSection) {
      items.push({
        id: 'assignments',
        label: 'Đợt giao',
        count: assignmentsSummary?.items.length ?? 0,
        icon: <CalendarClock size={14} />,
        tone: 'slate',
      });
    }
    return items;
  }, [
    isInitialLoading,
    stats?.totalAttempts,
    questionCount,
    hasAssignmentsSection,
    assignmentsSummary?.items.length,
  ]);

  const effectiveTab: QuickViewTab =
    activeTab === 'assignments' && !hasAssignmentsSection ? 'attempts' : activeTab;

  const statusFilterOptions = useMemo<
    Array<{
      value: 'All' | AdminExamAttemptStatus;
      label: string;
      count?: number;
      dotClass?: string;
    }>
  >(
    () => [
      { value: 'All', label: 'Tất cả', count: stats?.totalAttempts },
      {
        value: 'Submitted',
        label: ATTEMPT_STATUS_META.Submitted.label,
        count: stats?.submittedCount,
        dotClass: ATTEMPT_STATUS_META.Submitted.dotClass,
      },
      {
        value: 'In_Progress',
        label: ATTEMPT_STATUS_META.In_Progress.label,
        count: stats?.inProgressCount,
        dotClass: ATTEMPT_STATUS_META.In_Progress.dotClass,
      },
      {
        value: 'Expired',
        label: ATTEMPT_STATUS_META.Expired.label,
        count: stats?.expiredCount,
        dotClass: ATTEMPT_STATUS_META.Expired.dotClass,
      },
    ],
    [stats]
  );

  const pageRangeLabel = useMemo(() => {
    if (!pagination || pagination.totalCount === 0) return '0 lượt làm';
    const start = (pagination.page - 1) * pagination.pageSize + 1;
    const end = Math.min(pagination.totalCount, pagination.page * pagination.pageSize);
    return `Hiển thị ${start}–${end} trên ${pagination.totalCount} lượt`;
  }, [pagination]);

  const scoreDist = stats?.scoreDistribution;
  const distTotal = scoreDist
    ? scoreDist.lowCount + scoreDist.mediumCount + scoreDist.highCount
    : 0;

  const handleExportExcel = useCallback(async () => {
    if (exportingExcel) return;
    setExportingExcel(true);
    setExportError(null);
    try {
      const res = await examsApi.exportAdminOverviewAttempts(examId, {
        search: debouncedSearch || undefined,
        status: statusFilter,
        sortBy,
        sortDir,
      });

      const blob = new Blob([res.data], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `bang-diem-${examId}-${slugifyFilename(displayTitle)}.xlsx`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    } catch {
      setExportError('Không thể xuất file Excel bảng điểm. Vui lòng thử lại.');
    } finally {
      setExportingExcel(false);
    }
  }, [exportingExcel, examId, debouncedSearch, statusFilter, sortBy, sortDir, displayTitle]);

  const renderSortIcon = (column: AdminExamOverviewSortBy) => {
    if (sortBy !== column) {
      return <ArrowUpDown size={12} className="text-slate-400" aria-hidden="true" />;
    }
    return sortDir === 'asc' ? (
      <ArrowUp size={12} className="text-primary" aria-hidden="true" />
    ) : (
      <ArrowDown size={12} className="text-primary" aria-hidden="true" />
    );
  };

  const getAriaSort = (
    column: AdminExamOverviewSortBy
  ): 'ascending' | 'descending' | 'none' => {
    if (sortBy !== column) return 'none';
    return sortDir === 'asc' ? 'ascending' : 'descending';
  };

  const canEdit = Boolean(onEdit) && displayStatus !== 'Archived';
  const canManageQuestions = Boolean(onManageQuestions) && displayStatus !== 'Archived';
  const canAssign = Boolean(onAssign) && displayStatus === 'Published';
  const canExportExcel = (stats?.totalAttempts ?? 0) > 0;

  return (
    <Modal
      isOpen
      onClose={onClose}
      size="5xl"
      title={
        <span className="flex items-center gap-2 min-w-0">
          <span className="truncate">{displayTitle}</span>
          <Badge status={displayStatus} dot />
        </span>
      }
      subtitle={
        <span className="inline-flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500">
          <span>
            Tạo bởi <strong className="font-semibold text-slate-700">{createdBy}</strong>
            {' · '}
            <span className="tabular-nums">{formatVietnamDateTime(createdAt)}</span>
          </span>
          {approvedAt && (
            <>
              <span aria-hidden="true" className="text-slate-300">
                •
              </span>
              <span className="text-emerald-700">
                Duyệt{approvedByName ? ` bởi ${approvedByName}` : ''}:{' '}
                <span className="font-semibold tabular-nums">
                  {formatVietnamDateTime(approvedAt)}
                </span>
              </span>
            </>
          )}
        </span>
      }
      headerIcon={<FileText size={20} className="text-primary" aria-hidden="true" />}
      footer={
        <div className="flex flex-wrap items-center justify-between gap-2 w-full">
          <div className="flex flex-wrap items-center gap-2">
            {selectedAttempt ? (
              <button
                type="button"
                onClick={() => setSelectedAttempt(null)}
                className="h-9 px-3.5 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 inline-flex items-center gap-1.5 transition-colors"
              >
                <ArrowLeft size={14} aria-hidden="true" />
                <span>Quay lại danh sách</span>
              </button>
            ) : (
              <>
                {canEdit && (
                  <button
                    type="button"
                    onClick={() => onEdit?.(exam)}
                    className="h-9 px-3.5 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 inline-flex items-center gap-1.5 transition-colors"
                  >
                    <Pencil size={13} aria-hidden="true" />
                    <span>Chỉnh sửa đề</span>
                  </button>
                )}
                {canAssign && (
                  <button
                    type="button"
                    onClick={() => onAssign?.(exam)}
                    className="h-9 px-3.5 rounded-xl border border-indigo-200 bg-indigo-50/70 text-xs font-semibold text-indigo-800 hover:bg-indigo-100/70 inline-flex items-center gap-1.5 transition-colors"
                  >
                    <CalendarClock size={14} aria-hidden="true" />
                    <span>Quản lý đợt giao</span>
                  </button>
                )}
                {canExportExcel && (
                  <button
                    type="button"
                    onClick={() => void handleExportExcel()}
                    disabled={exportingExcel}
                    className="h-9 px-3.5 rounded-xl border border-emerald-200 bg-emerald-50/70 text-xs font-semibold text-emerald-800 hover:bg-emerald-100/70 disabled:opacity-50 inline-flex items-center gap-1.5 transition-colors"
                  >
                    {exportingExcel ? (
                      <Loader2 size={14} className="animate-spin" aria-hidden="true" />
                    ) : (
                      <Download size={14} aria-hidden="true" />
                    )}
                    <span>{exportingExcel ? 'Đang xuất...' : 'Xuất Excel bảng điểm'}</span>
                  </button>
                )}
              </>
            )}
          </div>

          <button
            type="button"
            onClick={onClose}
            className="h-9 px-4 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors"
          >
            Đóng
          </button>
        </div>
      }
    >
      {selectedAttempt ? (
        <AttemptDetailPanel
          attempt={selectedAttempt}
          durationSeconds={resolveDurationSeconds(selectedAttempt, data?.serverTime)}
          onBack={() => setSelectedAttempt(null)}
        />
      ) : (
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

          {exportError && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs text-rose-800">
              <span>{exportError}</span>
              <button
                type="button"
                onClick={() => setExportError(null)}
                className="font-semibold underline hover:no-underline"
              >
                Ẩn
              </button>
            </div>
          )}

          {/* Section 1: Exam metadata + KPI stats + Pass rate / Score distribution */}
          <section className="rounded-2xl border border-slate-200/90 bg-slate-50/70 p-4 space-y-3.5">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-slate-600">
              <span
                className={`px-2.5 py-0.5 rounded-full border text-[11px] font-bold ${getLevelBadgeStyle(
                  resolvedExam?.level ?? exam?.level
                )}`}
              >
                {resolvedExam?.level || exam?.level || 'Trung bình'}
              </span>
              <span className="inline-flex items-center gap-1.5 font-medium text-slate-700">
                {displayAccessMode === 'Assigned' ? (
                  <Lock size={13} className="text-slate-400" aria-hidden="true" />
                ) : (
                  <Globe size={13} className="text-slate-400" aria-hidden="true" />
                )}
                {displayAccessMode === 'Assigned' ? 'Chỉ định' : 'Công khai'}
              </span>
              <span aria-hidden="true" className="text-slate-300">
                ·
              </span>
              <span className="inline-flex items-center gap-1.5 font-medium text-slate-700">
                <Tag size={13} className="text-slate-400" aria-hidden="true" />
                {resolvedExam?.category || exam?.category || 'Chung'}
              </span>
              <span aria-hidden="true" className="text-slate-300">
                ·
              </span>
              <span className="inline-flex items-center gap-1.5 font-medium text-slate-700 tabular-nums">
                <HelpCircle size={13} className="text-slate-400" aria-hidden="true" />
                {questionCount} câu hỏi
              </span>
              <span aria-hidden="true" className="text-slate-300">
                ·
              </span>
              <span className="inline-flex items-center gap-1.5 font-medium text-slate-700 tabular-nums">
                <Clock size={13} className="text-slate-400" aria-hidden="true" />
                {timeLimitMinutes} phút
              </span>
              <span aria-hidden="true" className="text-slate-300">
                ·
              </span>
              <span className="inline-flex items-center gap-1.5 font-medium text-slate-700 tabular-nums">
                <Award size={13} className="text-slate-400" aria-hidden="true" />
                Thang {formatScoreValue(totalScore)} điểm
              </span>
            </div>

            {(resolvedExam?.description ?? exam?.description) && (
              <p className="text-xs text-slate-600 leading-relaxed max-w-[75ch]">
                {resolvedExam?.description ?? exam?.description}
              </p>
            )}

            {/* 4 KPI Stat Tiles */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 pt-0.5">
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
                      ({stats.scoredAttemptCount} lượt)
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

            {/* Pass Rate & Score Distribution Bar */}
            {stats && stats.scoredAttemptCount > 0 && distTotal > 0 && scoreDist && (
              <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 pt-1 border-t border-slate-200/70 text-xs">
                <div className="flex items-center gap-1.5 shrink-0 tabular-nums">
                  <span className="font-semibold text-slate-600">Tỷ lệ đạt (≥50%):</span>
                  <span
                    className={`font-bold ${
                      (stats.passRate ?? 0) >= 70
                        ? 'text-emerald-700'
                        : (stats.passRate ?? 0) >= 50
                          ? 'text-sky-800'
                          : 'text-rose-700'
                    }`}
                  >
                    {stats.passRate !== null && stats.passRate !== undefined
                      ? `${formatScoreValue(stats.passRate)}%`
                      : '—'}
                  </span>
                  <span className="text-slate-500">
                    ({stats.passedCount ?? 0}/{distTotal})
                  </span>
                </div>

                <div
                  className="flex-1 h-2 rounded-full bg-slate-200/80 overflow-hidden flex min-w-[120px]"
                  role="img"
                  aria-label={`Phổ điểm: dưới 50% có ${scoreDist.lowCount} lượt, 50 đến 79% có ${scoreDist.mediumCount} lượt, từ 80% trở lên có ${scoreDist.highCount} lượt`}
                >
                  {scoreDist.lowCount > 0 && (
                    <div
                      title={`< 50%: ${scoreDist.lowCount} lượt`}
                      className="h-full bg-rose-500"
                      style={{ width: `${(scoreDist.lowCount / distTotal) * 100}%` }}
                    />
                  )}
                  {scoreDist.mediumCount > 0 && (
                    <div
                      title={`50–79%: ${scoreDist.mediumCount} lượt`}
                      className="h-full bg-sky-500"
                      style={{ width: `${(scoreDist.mediumCount / distTotal) * 100}%` }}
                    />
                  )}
                  {scoreDist.highCount > 0 && (
                    <div
                      title={`≥ 80%: ${scoreDist.highCount} lượt`}
                      className="h-full bg-emerald-500"
                      style={{ width: `${(scoreDist.highCount / distTotal) * 100}%` }}
                    />
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-600 shrink-0 tabular-nums">
                  <span className="inline-flex items-center gap-1">
                    <span className="w-2 h-2 rounded-full bg-rose-500" aria-hidden="true" />
                    &lt;50%: <strong>{scoreDist.lowCount}</strong>
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <span className="w-2 h-2 rounded-full bg-sky-500" aria-hidden="true" />
                    50–79%: <strong>{scoreDist.mediumCount}</strong>
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <span className="w-2 h-2 rounded-full bg-emerald-500" aria-hidden="true" />
                    ≥80%: <strong>{scoreDist.highCount}</strong>
                  </span>
                </div>
              </div>
            )}
          </section>

          {/* Section 2: Tabbed Detail Area */}
          <section className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <GliderTabs
                items={tabItems}
                value={effectiveTab}
                onChange={setActiveTab}
                ariaLabel="Chuyển mục thông tin đề thi"
                size="sm"
              />

              {effectiveTab === 'attempts' && (
                <div className="flex items-center gap-2.5">
                  <span
                    title={
                      data?.serverTime
                        ? `Mốc máy chủ: ${formatVietnamDateTime(data.serverTime, true)} (GMT+7)`
                        : 'Múi giờ hiển thị: GMT+7'
                    }
                    className="text-[11px] text-slate-500 tabular-nums"
                  >
                    {serverTimeParts ? `Cập nhật ${serverTimeParts.timeSec}` : 'GMT+7'}
                  </span>

                  <button
                    type="button"
                    onClick={handleRefresh}
                    disabled={loading}
                    title="Làm mới dữ liệu"
                    aria-label="Làm mới danh sách lượt làm bài"
                    className="h-8 px-2.5 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 inline-flex items-center gap-1.5 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/30"
                  >
                    <RefreshCircleIcon size={14} className={loading ? 'animate-spin' : ''} />
                    <span className="hidden sm:inline">Làm mới</span>
                  </button>
                </div>
              )}
            </div>

            {effectiveTab === 'attempts' && (
              <div className="space-y-3">
                {/* Filter pills + Search bar */}
                <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-2.5">
                  <div
                    role="group"
                    aria-label="Lọc theo trạng thái lượt làm"
                    className="inline-flex flex-wrap items-center gap-1 rounded-xl bg-slate-100/90 p-1 self-start"
                  >
                    {statusFilterOptions.map((opt) => {
                      const isActive = statusFilter === opt.value;
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          aria-pressed={isActive}
                          onClick={() => handleStatusChange(opt.value)}
                          className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/35 ${
                            isActive
                              ? 'bg-white text-slate-900 shadow-sm ring-1 ring-slate-200/80'
                              : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
                          }`}
                        >
                          {opt.dotClass && (
                            <span
                              className={`w-1.5 h-1.5 rounded-full shrink-0 ${opt.dotClass}`}
                              aria-hidden="true"
                            />
                          )}
                          <span>{opt.label}</span>
                          {opt.count !== undefined && (
                            <span
                              className={`tabular-nums rounded-md px-1.5 py-0.5 text-[11px] font-bold leading-none ${
                                isActive
                                  ? 'bg-slate-100 text-slate-800'
                                  : 'bg-slate-200/70 text-slate-600'
                              }`}
                            >
                              {opt.count}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>

                  <div className="relative w-full md:w-64">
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
                  <div
                    className={`relative transition-opacity ${loading ? 'opacity-60' : 'opacity-100'}`}
                  >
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
                            <th scope="col" aria-sort={getAriaSort('score')}>
                              <button
                                type="button"
                                onClick={() => handleSortToggle('score')}
                                className={`qc-eqv-sort-btn ${sortBy === 'score' ? 'is-active' : ''}`}
                              >
                                <span>Kết quả</span>
                                {renderSortIcon('score')}
                              </button>
                            </th>
                            <th scope="col" aria-sort={getAriaSort('startedAt')}>
                              <button
                                type="button"
                                onClick={() => handleSortToggle('startedAt')}
                                className={`qc-eqv-sort-btn ${sortBy === 'startedAt' ? 'is-active' : ''}`}
                              >
                                <span>Thời gian</span>
                                {renderSortIcon('startedAt')}
                              </button>
                            </th>
                            <th scope="col" aria-sort={getAriaSort('duration')}>
                              <button
                                type="button"
                                onClick={() => handleSortToggle('duration')}
                                className={`qc-eqv-sort-btn ${sortBy === 'duration' ? 'is-active' : ''}`}
                              >
                                <span>Thời lượng</span>
                                {renderSortIcon('duration')}
                              </button>
                            </th>
                            <th scope="col" aria-sort={getAriaSort('exitCount')}>
                              <button
                                type="button"
                                onClick={() => handleSortToggle('exitCount')}
                                className={`qc-eqv-sort-btn ${sortBy === 'exitCount' ? 'is-active' : ''}`}
                              >
                                <span>Thoát</span>
                                {renderSortIcon('exitCount')}
                              </button>
                            </th>
                            {showAssignmentsColumn && <th scope="col">Đợt giao</th>}
                            <th scope="col" className="text-right">
                              <span className="sr-only">Chi tiết</span>
                            </th>
                          </tr>
                        </thead>
                        <tbody>
                          {attempts.map((attempt) => {
                            const statusMeta = ATTEMPT_STATUS_META[attempt.status];
                            const durationSeconds = resolveDurationSeconds(
                              attempt,
                              data?.serverTime
                            );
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

                            const scorePct =
                              attempt.percentage !== null &&
                              attempt.percentage !== undefined &&
                              Number.isFinite(attempt.percentage)
                                ? attempt.percentage
                                : attempt.score !== null &&
                                    attempt.score !== undefined &&
                                    attempt.maxScore !== null &&
                                    attempt.maxScore !== undefined &&
                                    attempt.maxScore > 0
                                  ? (attempt.score / attempt.maxScore) * 100
                                  : null;
                            const scoreTone = getScoreTone(scorePct);
                            const timeWindow = formatAttemptTimeWindow(
                              attempt.startedAt,
                              attempt.endedAt,
                              attempt.status
                            );
                            const isFastSubmit =
                              attempt.status === 'Submitted' &&
                              durationSeconds !== null &&
                              timeLimitSeconds >= 300 &&
                              durationSeconds <
                                Math.min(60, Math.round(timeLimitSeconds * 0.1));
                            const exitTitle =
                              attempt.exitCount > 0
                                ? `Rời/thoát màn hình ${attempt.exitCount} lần${
                                    isFastSubmit ? ' · Nộp bài rất nhanh' : ''
                                  }`
                                : undefined;
                            const canInspect = attempt.status !== 'In_Progress';

                            return (
                              <tr
                                key={attempt.resultId}
                                className={canInspect ? 'is-clickable' : undefined}
                                onClick={
                                  canInspect ? () => setSelectedAttempt(attempt) : undefined
                                }
                              >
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
                                    <div className="min-w-[128px] max-w-[160px] ml-auto sm:ml-0">
                                      <div className="flex items-baseline justify-between gap-2">
                                        <span className={`font-bold ${scoreTone.text}`}>
                                          {formatScoreValue(attempt.score)}
                                          {attempt.maxScore !== null &&
                                            attempt.maxScore !== undefined && (
                                              <span className="font-normal text-slate-400">
                                                {' '}
                                                / {formatScoreValue(attempt.maxScore)}
                                              </span>
                                            )}
                                        </span>
                                        {scorePct !== null && (
                                          <span className="text-[11px] font-semibold text-slate-500">
                                            {formatScoreValue(scorePct)}%
                                          </span>
                                        )}
                                      </div>
                                      {scorePct !== null && (
                                        <div
                                          className="mt-1 h-1.5 w-full rounded-full bg-slate-100 overflow-hidden"
                                          aria-hidden="true"
                                        >
                                          <div
                                            className={`h-full rounded-full ${scoreTone.bar}`}
                                            style={{
                                              width: `${Math.max(0, Math.min(100, scorePct))}%`,
                                            }}
                                          />
                                        </div>
                                      )}
                                      {attempt.correctAnswers !== null &&
                                        attempt.correctAnswers !== undefined &&
                                        attempt.totalQuestions && (
                                          <div className="text-[11px] text-slate-500 mt-1">
                                            {attempt.correctAnswers}/{attempt.totalQuestions} câu
                                            đúng
                                          </div>
                                        )}
                                    </div>
                                  ) : (
                                    <span className="text-xs text-slate-400 italic">
                                      Chưa có điểm
                                    </span>
                                  )}
                                </td>

                                <td
                                  data-label="Thời gian"
                                  title={
                                    attempt.endedAt
                                      ? `Bắt đầu: ${formatVietnamDateTime(attempt.startedAt)} · Kết thúc: ${formatVietnamDateTime(attempt.endedAt)}`
                                      : `Bắt đầu: ${formatVietnamDateTime(attempt.startedAt)}`
                                  }
                                  className="whitespace-nowrap tabular-nums"
                                >
                                  <div className="font-medium text-slate-800">
                                    {timeWindow.primary}
                                  </div>
                                  {timeWindow.secondary && (
                                    <div className="text-[11px] text-slate-500 mt-0.5">
                                      {timeWindow.secondary}
                                    </div>
                                  )}
                                </td>

                                <td
                                  data-label="Thời lượng"
                                  className="whitespace-nowrap tabular-nums"
                                >
                                  {durationSeconds === null ? (
                                    <span className="text-slate-400">—</span>
                                  ) : attempt.status === 'In_Progress' ? (
                                    <div className="space-y-0.5">
                                      <span className="inline-block text-[10px] font-semibold text-amber-800 bg-amber-50 border border-amber-200 rounded px-1.5 py-0.5 leading-none">
                                        Tạm tính
                                      </span>
                                      <div className="text-slate-700 font-medium">
                                        ~{formatDurationMinutesSeconds(durationSeconds)}
                                      </div>
                                    </div>
                                  ) : (
                                    <span
                                      title={
                                        isFastSubmit
                                          ? 'Thời gian làm bài rất ngắn so với thời lượng đề'
                                          : undefined
                                      }
                                      className={
                                        isFastSubmit
                                          ? 'font-semibold text-amber-700'
                                          : 'text-slate-700 font-medium'
                                      }
                                    >
                                      {formatDurationMinutesSeconds(durationSeconds)}
                                    </span>
                                  )}
                                </td>

                                <td data-label="Thoát" className="whitespace-nowrap tabular-nums">
                                  {attempt.exitCount > 0 ? (
                                    <span
                                      title={exitTitle}
                                      className="inline-flex items-center gap-1 rounded-full bg-amber-50 border border-amber-200 px-2 py-0.5 text-[11px] font-bold text-amber-800"
                                    >
                                      <AlertTriangle size={11} aria-hidden="true" />
                                      {attempt.exitCount}
                                    </span>
                                  ) : (
                                    <span className="text-slate-400">0</span>
                                  )}
                                </td>

                                {showAssignmentsColumn && (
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
                                )}

                                <td data-label="Chi tiết" className="whitespace-nowrap text-right">
                                  {canInspect ? (
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        setSelectedAttempt(attempt);
                                      }}
                                      aria-label={`Xem chi tiết bài làm của ${studentName}`}
                                      className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-primary hover:bg-primary-light/70 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/35"
                                    >
                                      <span>Xem bài</span>
                                      <ChevronRight size={13} aria-hidden="true" />
                                    </button>
                                  ) : (
                                    <span className="text-xs text-slate-400">—</span>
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
                        <span className="font-medium tabular-nums">
                          {pageRangeLabel} · Nhấn vào dòng đã nộp để xem chi tiết bài làm
                        </span>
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
                              onClick={() =>
                                setPage((p) => Math.min(pagination.totalPages, p + 1))
                              }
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
              </div>
            )}

            {effectiveTab === 'questions' && (
              <ExamQuestionsQuickTab
                examId={examId}
                canManageQuestions={canManageQuestions}
                onManageQuestions={
                  onManageQuestions ? () => onManageQuestions(exam) : undefined
                }
              />
            )}

            {effectiveTab === 'assignments' && assignmentsSummary && (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <Badge variant="success">Đang mở: {assignmentsSummary.openCount}</Badge>
                    <Badge variant="info">Sắp mở: {assignmentsSummary.upcomingCount}</Badge>
                    <Badge variant="neutral">Đã đóng: {assignmentsSummary.endedCount}</Badge>
                    {assignmentsSummary.cancelledCount > 0 && (
                      <Badge variant="danger">Đã hủy: {assignmentsSummary.cancelledCount}</Badge>
                    )}
                  </div>
                  {canAssign && (
                    <button
                      type="button"
                      onClick={() => onAssign?.(exam)}
                      className="h-8 px-3 rounded-xl border border-indigo-200 bg-indigo-50 text-indigo-800 text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-indigo-100/70 transition-colors"
                    >
                      <CalendarClock size={14} aria-hidden="true" />
                      <span>Quản lý đợt giao</span>
                    </button>
                  )}
                </div>

                {assignmentsSummary.items.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50/60 py-10 px-4 text-center space-y-1.5">
                    <CalendarClock
                      size={24}
                      className="mx-auto text-slate-300"
                      aria-hidden="true"
                    />
                    <p className="text-sm font-semibold text-slate-700">
                      Chưa có đợt giao đề nào được tạo.
                    </p>
                  </div>
                ) : (
                  <div className="qc-eqv-scroll-list space-y-2 pr-0.5">
                    {assignmentsSummary.items.map((asg) => {
                      const meta = SCHEDULE_STATUS_META[asg.scheduleStatus];
                      return (
                        <div
                          key={asg.assignmentId}
                          className="rounded-xl border border-slate-200 bg-white px-3.5 py-3 flex flex-wrap items-center justify-between gap-2.5"
                        >
                          <div className="min-w-0">
                            <div className="text-xs font-bold text-slate-900 truncate">
                              {asg.title}
                            </div>
                            <div className="mt-0.5 text-[11px] text-slate-500 tabular-nums">
                              Mở: {formatVietnamDateTime(asg.openAt)} · Hạn nộp:{' '}
                              {formatVietnamDateTime(asg.dueAt)}
                            </div>
                          </div>
                          <Badge variant={meta.variant} dot>
                            {meta.label}
                          </Badge>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </section>
        </div>
      )}
    </Modal>
  );
};

const ExamQuickViewModal: React.FC<ExamQuickViewModalProps> = ({
  exam,
  onClose,
  onEdit,
  onManageQuestions,
  onAssign,
}) => {
  if (!exam) return null;
  return (
    <ExamQuickViewModalBody
      key={exam.examId}
      exam={exam}
      onClose={onClose}
      onEdit={onEdit}
      onManageQuestions={onManageQuestions}
      onAssign={onAssign}
    />
  );
};

export default ExamQuickViewModal;
