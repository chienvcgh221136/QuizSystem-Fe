import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import AdminLayout from '../../layouts/AdminLayout';
import {
  adminApi,
  examsApi,
  getAttemptStatusBadge,
  isCompletedAttemptStatus,
  resolveAttemptMetrics,
  type AdminActivityParams,
  type AdminActivityTimeRange,
} from '../../api/services';
import {
  Badge,
  CalendarClockFlatIcon,
  CountUp,
  ExamPaperIcon,
  GliderTabs,
  QuestionBankCylinderIcon,
  RefreshCircleIcon,
  StatsChartTrendIcon,
  UserChatAvatarIcon,
} from '../../components/ui';
import { stripCreatedByAI } from '../../utils/strings';
import {
  Database,
  AlertCircle,
  RefreshCw,
  Sparkles,
  Clock,
  ArrowUpRight,
  ChevronRight,
  CheckCircle2,
  XCircle,
  PlusCircle,
  UserPlus,
  Archive,
  Bot,
  Layers,
  RotateCcw,
} from 'lucide-react';
import './AdminDashboard.css';

interface StatsData {
  totalUsers: number;
  totalExams: number;
  totalQuestions: number;
  avgScore: number;
  completedAttempts?: number;
  passRate?: number;
}

interface RecentActivity {
  userName: string;
  initials: string;
  examTitle: string;
  status: string;
  time: string;
  score?: number | null;
  maxScore: number;
  percentage?: number | null;
  passed?: boolean | null;
}

interface ExamInventorySummary {
  publishedCount: number;
  draftCount: number;
  archivedCount: number;
  aiActiveCount: number;
  adminActiveCount: number;
}

type ActivityFilter = 'all' | 'passed' | 'failed' | 'in_progress';

const VN_OFFSET_MS = 7 * 60 * 60 * 1000;

const TIME_RANGE_OPTIONS: ReadonlyArray<{ id: AdminActivityTimeRange; label: string }> = [
  { id: 'all', label: 'Tất cả' },
  { id: 'today', label: 'Hôm nay' },
  { id: '7d', label: '7 ngày qua' },
  { id: '30d', label: '30 ngày qua' },
  { id: 'this_month', label: 'Tháng này' },
  { id: 'custom', label: 'Tùy chọn' },
];

const getVietnamDateInput = (offsetDays = 0): string => {
  const vn = new Date(Date.now() + VN_OFFSET_MS + offsetDays * 86400000);
  const yyyy = vn.getUTCFullYear();
  const mm = String(vn.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(vn.getUTCDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
};

const formatDateInputLabel = (dateStr: string): string => {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr);
  if (!match) return dateStr;
  return `${match[3]}/${match[2]}/${match[1]}`;
};

const buildActivityParams = (
  range: AdminActivityTimeRange,
  fromDate: string,
  toDate: string
): AdminActivityParams | undefined => {
  if (range === 'all') return undefined;
  if (range === 'custom') {
    return {
      range: 'custom',
      ...(fromDate ? { fromDate } : {}),
      ...(toDate ? { toDate } : {}),
      limit: 50,
    };
  }
  return { range, limit: 50 };
};

const getScoreTone = (pct: number | null, passed: boolean | null) => {
  if (passed === false || (pct !== null && pct < 50)) {
    return {
      text: 'text-red-600',
      bar: 'bg-red-500',
    };
  }
  if (pct !== null && pct >= 80) {
    return {
      text: 'text-emerald-700',
      bar: 'bg-emerald-500',
    };
  }
  if (pct !== null && pct >= 50) {
    return {
      text: 'text-sky-700',
      bar: 'bg-sky-500',
    };
  }
  if (passed === true) {
    return {
      text: 'text-emerald-700',
      bar: 'bg-emerald-500',
    };
  }
  return {
    text: 'text-slate-600',
    bar: 'bg-slate-300',
  };
};

const getPassRateTone = (passRate: number | null | undefined) => {
  if (passRate == null) {
    return {
      bar: 'bg-slate-300',
      pill: 'bg-slate-100 text-slate-600',
    };
  }
  if (passRate >= 70) {
    return {
      bar: 'bg-emerald-500',
      pill: 'bg-emerald-50 text-emerald-700',
    };
  }
  if (passRate >= 50) {
    return {
      bar: 'bg-sky-500',
      pill: 'bg-sky-50 text-sky-700',
    };
  }
  return {
    bar: 'bg-amber-500',
    pill: 'bg-amber-50 text-amber-800',
  };
};

const AdminDashboard: React.FC = () => {
  const navigate = useNavigate();
  const [statsData, setStatsData] = useState<StatsData | null>(null);
  const [activity, setActivity] = useState<RecentActivity[]>([]);
  const [examInventory, setExamInventory] = useState<ExamInventorySummary | null>(null);
  const [activityFilter, setActivityFilter] = useState<ActivityFilter>('all');
  const [timeRange, setTimeRange] = useState<AdminActivityTimeRange>('all');
  const [customFromDate, setCustomFromDate] = useState('');
  const [customToDate, setCustomToDate] = useState('');
  const [appliedCustomFrom, setAppliedCustomFrom] = useState('');
  const [appliedCustomTo, setAppliedCustomTo] = useState('');
  const [customDateError, setCustomDateError] = useState('');
  const [activityLoading, setActivityLoading] = useState(false);
  const [activityError, setActivityError] = useState('');
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  const activityHeadingId = useId();
  const fromDateInputId = useId();
  const toDateInputId = useId();
  const activityRequestIdRef = useRef(0);
  const activeActivityParamsRef = useRef<AdminActivityParams | undefined>(undefined);

  const fetchActivityOnly = useCallback(async (params?: AdminActivityParams) => {
    const reqId = ++activityRequestIdRef.current;
    activeActivityParamsRef.current = params;
    setActivityLoading(true);
    setActivityError('');
    try {
      const activityRes = await adminApi.getRecentActivity(params);
      if (reqId !== activityRequestIdRef.current) return;
      setActivity(Array.isArray(activityRes.data) ? activityRes.data : []);
      setLastUpdated(new Date());
    } catch (err: unknown) {
      if (reqId !== activityRequestIdRef.current) return;
      const apiMsg =
        typeof err === 'object' &&
        err !== null &&
        'response' in err &&
        typeof (err as { response?: { data?: { message?: unknown } } }).response?.data?.message ===
          'string'
          ? ((err as { response?: { data?: { message?: string } } }).response?.data?.message ?? '')
          : '';
      setActivityError(
        apiMsg || 'Không thể tải danh sách hoạt động theo khoảng thời gian đã chọn. Vui lòng thử lại.'
      );
    } finally {
      if (reqId === activityRequestIdRef.current) {
        setActivityLoading(false);
      }
    }
  }, []);

  const fetchDashboard = useCallback(async (isMounted?: () => boolean) => {
    const reqId = ++activityRequestIdRef.current;
    try {
      const [statsRes, activityRes, baseExamsRes, draftExamsRes, publishedExamsRes] =
        await Promise.all([
          adminApi.getStats(),
          adminApi.getRecentActivity(activeActivityParamsRef.current),
          examsApi.getAdminList({ page: 1, pageSize: 1, scope: 'active', source: 'admin' }).catch(() => null),
          examsApi
            .getAdminList({ page: 1, pageSize: 1, scope: 'active', status: 'Draft', source: 'all' })
            .catch(() => null),
          examsApi
            .getAdminList({ page: 1, pageSize: 1, scope: 'active', status: 'Published', source: 'all' })
            .catch(() => null),
        ]);

      if (isMounted && !isMounted()) return;

      const stats = statsRes.data ?? null;
      setStatsData(stats);
      if (reqId === activityRequestIdRef.current) {
        setActivity(Array.isArray(activityRes.data) ? activityRes.data : []);
        setActivityError('');
      }
      setLastUpdated(new Date());
      setLoadError('');

      if (baseExamsRes?.data?.counts || draftExamsRes?.data || publishedExamsRes?.data) {
        const counts = baseExamsRes?.data?.counts;
        const adminActiveCount = counts?.activeAdmin ?? 0;
        const aiActiveCount = counts?.activeAi ?? 0;
        const archivedCount = counts?.archived ?? 0;
        const publishedCount = publishedExamsRes?.data?.totalCount ?? stats?.totalExams ?? 0;
        const draftCount =
          draftExamsRes?.data?.totalCount ??
          Math.max(0, adminActiveCount + aiActiveCount - publishedCount);

        setExamInventory({
          publishedCount,
          draftCount,
          archivedCount,
          aiActiveCount,
          adminActiveCount,
        });
      } else {
        setExamInventory(null);
      }
    } catch {
      if (isMounted && !isMounted()) return;
      setLoadError('Không thể tải dữ liệu tổng quan hệ thống. Vui lòng thử lại.');
    } finally {
      if (!isMounted || isMounted()) {
        setLoading(false);
        if (reqId === activityRequestIdRef.current) {
          setActivityLoading(false);
        }
      }
    }
  }, []);

  useEffect(() => {
    let active = true;
    const load = async () => {
      await fetchDashboard(() => active);
    };
    void load();
    return () => {
      active = false;
    };
  }, [fetchDashboard]);

  const handleRetry = () => {
    setLoading(true);
    setLoadError('');
    setActivityError('');
    void fetchDashboard();
  };

  const handleSelectTimeRange = (nextRange: AdminActivityTimeRange) => {
    setCustomDateError('');
    setTimeRange(nextRange);

    if (nextRange === 'custom') {
      if (!customFromDate && !customToDate) {
        const defaultFrom = getVietnamDateInput(-6);
        const defaultTo = getVietnamDateInput(0);
        setCustomFromDate(defaultFrom);
        setCustomToDate(defaultTo);
        setAppliedCustomFrom(defaultFrom);
        setAppliedCustomTo(defaultTo);
        void fetchActivityOnly(buildActivityParams('custom', defaultFrom, defaultTo));
        return;
      }

      const targetFrom = appliedCustomFrom || customFromDate;
      const targetTo = appliedCustomTo || customToDate;
      if (targetFrom && targetTo && targetFrom > targetTo) {
        setCustomDateError('Ngày bắt đầu không được lớn hơn ngày kết thúc.');
        return;
      }
      setAppliedCustomFrom(targetFrom);
      setAppliedCustomTo(targetTo);
      void fetchActivityOnly(buildActivityParams('custom', targetFrom, targetTo));
      return;
    }

    void fetchActivityOnly(buildActivityParams(nextRange, '', ''));
  };

  const handleApplyCustomRange = (e: React.FormEvent) => {
    e.preventDefault();
    if (!customFromDate && !customToDate) {
      setCustomDateError('Vui lòng chọn ít nhất ngày bắt đầu hoặc ngày kết thúc.');
      return;
    }
    if (customFromDate && customToDate && customFromDate > customToDate) {
      setCustomDateError('Ngày bắt đầu không được lớn hơn ngày kết thúc.');
      return;
    }
    setCustomDateError('');
    setAppliedCustomFrom(customFromDate);
    setAppliedCustomTo(customToDate);
    void fetchActivityOnly(buildActivityParams('custom', customFromDate, customToDate));
  };

  const handleResetTimeFilter = () => {
    setTimeRange('all');
    setCustomDateError('');
    void fetchActivityOnly(undefined);
  };

  const formatTime = (timeStr: string) => {
    const d = new Date(timeStr);
    if (Number.isNaN(d.getTime())) return '--';
    const now = new Date();
    const diff = Math.floor((now.getTime() - d.getTime()) / 60000);
    if (diff < 1) return 'Vừa xong';
    if (diff < 60) return `${diff} phút trước`;
    if (diff < 1440) return `${Math.floor(diff / 60)} giờ trước`;
    return d.toLocaleDateString('vi-VN');
  };

  const formatFullDateTime = (timeStr: string) => {
    const d = new Date(timeStr);
    if (Number.isNaN(d.getTime())) return '';
    return d.toLocaleString('vi-VN', {
      hour: '2-digit',
      minute: '2-digit',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    });
  };

  const renderStatusBadge = (status: string) => {
    const mapped = getAttemptStatusBadge(status);
    if (mapped === 'Submitted' || mapped === 'In_Progress' || mapped === 'Expired') {
      return <Badge status={mapped} dot />;
    }
    return <Badge variant="neutral">{status}</Badge>;
  };

  const activityCounts = useMemo(() => {
    let passed = 0;
    let failed = 0;
    let inProgress = 0;
    for (const row of activity) {
      if (!isCompletedAttemptStatus(row.status)) {
        inProgress += 1;
        continue;
      }
      const metrics = resolveAttemptMetrics(row);
      if (metrics.passed === true) passed += 1;
      else if (metrics.passed === false) failed += 1;
    }
    return {
      all: activity.length,
      passed,
      failed,
      inProgress,
    };
  }, [activity]);

  const filteredActivity = useMemo(() => {
    if (activityFilter === 'all') return activity;
    return activity.filter((row) => {
      const completed = isCompletedAttemptStatus(row.status);
      if (activityFilter === 'in_progress') return !completed;
      if (!completed) return false;
      const metrics = resolveAttemptMetrics(row);
      if (activityFilter === 'passed') return metrics.passed === true;
      if (activityFilter === 'failed') return metrics.passed === false;
      return true;
    });
  }, [activity, activityFilter]);

  const scrollToActivity = () => {
    const el = document.getElementById('recent-activity');
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const passRateTone = getPassRateTone(statsData?.passRate);
  const totalExamPortfolio = examInventory
    ? examInventory.publishedCount + examInventory.draftCount + examInventory.archivedCount
    : 0;

  const publishedShare =
    totalExamPortfolio > 0 && examInventory
      ? Math.round((examInventory.publishedCount / totalExamPortfolio) * 100)
      : 0;
  const draftShare =
    totalExamPortfolio > 0 && examInventory
      ? Math.round((examInventory.draftCount / totalExamPortfolio) * 100)
      : 0;
  const archivedShare =
    totalExamPortfolio > 0 ? Math.max(0, 100 - publishedShare - draftShare) : 0;

  const filterOptions: Array<{ id: ActivityFilter; label: string; count: number }> = [
    { id: 'all', label: 'Tất cả', count: activityCounts.all },
    { id: 'passed', label: 'Đạt', count: activityCounts.passed },
    { id: 'failed', label: 'Chưa đạt', count: activityCounts.failed },
    { id: 'in_progress', label: 'Đang làm', count: activityCounts.inProgress },
  ];

  const todayVnDate = getVietnamDateInput(0);

  const activeTimeRangeLabel = useMemo(() => {
    switch (timeRange) {
      case 'today':
        return 'Hôm nay';
      case '7d':
        return '7 ngày qua';
      case '30d':
        return '30 ngày qua';
      case 'this_month':
        return 'Tháng này';
      case 'custom':
        if (appliedCustomFrom && appliedCustomTo) {
          return `${formatDateInputLabel(appliedCustomFrom)} – ${formatDateInputLabel(appliedCustomTo)}`;
        }
        if (appliedCustomFrom) {
          return `Từ ${formatDateInputLabel(appliedCustomFrom)}`;
        }
        if (appliedCustomTo) {
          return `Đến ${formatDateInputLabel(appliedCustomTo)}`;
        }
        return 'Tùy chọn';
      default:
        return null;
    }
  }, [timeRange, appliedCustomFrom, appliedCustomTo]);

  return (
    <AdminLayout>
      <div className="flex flex-col gap-5 sm:gap-6">
        {/* Workspace Command Header */}
        <section className="qc-adm-hero rounded-2xl p-5 sm:p-6 text-white shadow-sm">
          <div className="qc-adm-hero-grid" aria-hidden="true" />
          <div className="qc-adm-hero-orb" aria-hidden="true" />

          <div className="relative z-10 flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
            <div className="min-w-0">
              <div className="inline-flex items-center gap-2 rounded-full bg-white/15 px-3 py-1 text-[11px] font-semibold text-emerald-100 backdrop-blur-sm">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-300" aria-hidden="true" />
                <span>
                  {lastUpdated
                    ? `Cập nhật lúc ${lastUpdated.toLocaleTimeString('vi-VN', {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}`
                    : 'Đang đồng bộ số liệu...'}
                </span>
              </div>
              <h1 className="mt-2.5 text-xl sm:text-2xl font-extrabold tracking-tight text-white">
                Tổng quan vận hành
              </h1>
              <p className="mt-1 text-xs sm:text-sm text-emerald-100/90 max-w-2xl leading-relaxed">
                {loading
                  ? 'Đang tổng hợp tình hình tài khoản, kho đề thi và kết quả làm bài mới nhất.'
                  : examInventory && examInventory.draftCount > 0
                    ? `Hiện có ${examInventory.publishedCount} đề thi đang mở và ${examInventory.draftCount} bản nháp đang chờ rà soát phát hành.`
                    : `Hệ thống hiện có ${statsData?.totalExams ?? 0} đề thi đang mở và ${statsData?.totalQuestions ?? 0} câu hỏi sẵn sàng sử dụng.`}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={handleRetry}
                disabled={loading}
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-white/25 bg-white/10 px-3.5 py-2 text-xs font-semibold text-white backdrop-blur-sm transition-colors hover:bg-white/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/80 disabled:cursor-not-allowed disabled:opacity-60"
              >
                <RefreshCircleIcon size={17} spinning={loading} />
                Làm mới
              </button>
              <button
                type="button"
                onClick={() => navigate('/admin/chatbot')}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-white px-4 py-2 text-xs font-bold text-primary-dark shadow-sm transition-transform hover:-translate-y-0.5 hover:bg-emerald-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-primary-dark"
              >
                <Sparkles size={14} aria-hidden="true" />
                Soạn đề bằng AI
              </button>
            </div>
          </div>
        </section>

        {loadError && (
          <div
            role="alert"
            className="flex flex-col gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700 sm:flex-row sm:items-center sm:justify-between"
          >
            <div className="flex items-start gap-2.5">
              <AlertCircle size={18} className="mt-0.5 flex-shrink-0" aria-hidden="true" />
              <span>{loadError}</span>
            </div>
            <button
              type="button"
              onClick={handleRetry}
              className="inline-flex items-center justify-center gap-1.5 self-start rounded-lg bg-red-600 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-red-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500 focus-visible:ring-offset-2 sm:self-auto"
            >
              <RefreshCw size={13} aria-hidden="true" />
              Thử lại
            </button>
          </div>
        )}

        {/* Interactive KPI Cards */}
        <section aria-label="Thống kê hệ thống" className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {/* Card 1: Users */}
          <button
            type="button"
            onClick={() => navigate('/admin/users')}
            className="qc-adm-kpi group text-left flex flex-col justify-between rounded-2xl border border-surface-border bg-surface-card p-4 shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-50 border border-slate-200/80">
                <UserChatAvatarIcon size={28} />
              </div>
              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-400 group-hover:text-primary transition-colors">
                Quản lý
                <ArrowUpRight size={13} aria-hidden="true" />
              </span>
            </div>
            <div className="mt-3">
              <div className="text-[11px] font-bold tracking-wide text-slate-500 uppercase">
                Tổng người dùng
              </div>
              <div className="mt-1 text-2xl font-extrabold text-slate-900 tabular-nums">
                {loading ? (
                  '...'
                ) : statsData?.totalUsers != null ? (
                  <CountUp value={statsData.totalUsers} duration={800} delay={0} />
                ) : (
                  '--'
                )}
              </div>
              <div className="mt-1 text-xs text-slate-500">Tài khoản trong hệ thống</div>
            </div>
          </button>

          {/* Card 2: Published Exams */}
          <button
            type="button"
            onClick={() => navigate('/admin/exams')}
            className="qc-adm-kpi group text-left flex flex-col justify-between rounded-2xl border border-surface-border bg-surface-card p-4 shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-50 border border-slate-200/80">
                <ExamPaperIcon size={28} />
              </div>
              {examInventory && examInventory.draftCount > 0 ? (
                <span className="inline-flex items-center rounded-full bg-amber-50 border border-amber-200 px-2 py-0.5 text-[11px] font-bold text-amber-800">
                  {examInventory.draftCount} bản nháp
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-400 group-hover:text-primary transition-colors">
                  Kho đề
                  <ArrowUpRight size={13} aria-hidden="true" />
                </span>
              )}
            </div>
            <div className="mt-3">
              <div className="text-[11px] font-bold tracking-wide text-slate-500 uppercase">
                Đề thi đang mở
              </div>
              <div className="mt-1 text-2xl font-extrabold text-slate-900 tabular-nums">
                {loading ? (
                  '...'
                ) : statsData?.totalExams != null ? (
                  <CountUp value={statsData.totalExams} duration={800} delay={80} />
                ) : (
                  '--'
                )}
              </div>
              <div className="mt-1 text-xs text-slate-500">
                {examInventory
                  ? `${examInventory.adminActiveCount + examInventory.aiActiveCount} đề hoạt động · ${examInventory.archivedCount} lưu trữ`
                  : 'Đề thi đã phát hành'}
              </div>
            </div>
          </button>

          {/* Card 3: Question Bank */}
          <button
            type="button"
            onClick={() => navigate('/admin/questions')}
            className="qc-adm-kpi group text-left flex flex-col justify-between rounded-2xl border border-surface-border bg-surface-card p-4 shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-50 border border-slate-200/80">
                <QuestionBankCylinderIcon size={28} />
              </div>
              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-400 group-hover:text-primary transition-colors">
                Ngân hàng
                <ArrowUpRight size={13} aria-hidden="true" />
              </span>
            </div>
            <div className="mt-3">
              <div className="text-[11px] font-bold tracking-wide text-slate-500 uppercase">
                Ngân hàng câu hỏi
              </div>
              <div className="mt-1 text-2xl font-extrabold text-slate-900 tabular-nums">
                {loading ? (
                  '...'
                ) : statsData?.totalQuestions != null ? (
                  <CountUp value={statsData.totalQuestions} duration={900} delay={160} />
                ) : (
                  '--'
                )}
              </div>
              <div className="mt-1 text-xs text-slate-500">Câu hỏi đang lưu trong kho</div>
            </div>
          </button>

          {/* Card 4: Exam Quality / Pass Rate */}
          <button
            type="button"
            onClick={scrollToActivity}
            className="qc-adm-kpi group text-left flex flex-col justify-between rounded-2xl border border-surface-border bg-surface-card p-4 shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-50 border border-slate-200/80">
                <StatsChartTrendIcon size={28} />
              </div>
              {!loading && statsData?.passRate != null && (
                <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-bold ${passRateTone.pill}`}>
                  {statsData.passRate}% đạt
                </span>
              )}
            </div>
            <div className="mt-3">
              <div className="text-[11px] font-bold tracking-wide text-slate-500 uppercase">
                Điểm trung bình
              </div>
              <div className="mt-1 flex items-baseline gap-2">
                <span className="text-2xl font-extrabold text-slate-900 tabular-nums">
                  {loading ? (
                    '...'
                  ) : statsData?.avgScore != null ? (
                    <CountUp
                      value={statsData.avgScore}
                      suffix="%"
                      duration={950}
                      delay={240}
                      formatValue={(num) =>
                        Number.isInteger(statsData.avgScore)
                          ? String(Math.round(num))
                          : num.toFixed(1)
                      }
                    />
                  ) : (
                    '--'
                  )}
                </span>
                {!loading && statsData?.completedAttempts != null && (
                  <span className="text-xs font-medium text-slate-500 tabular-nums">
                    ({statsData.completedAttempts.toLocaleString('vi-VN')} lượt)
                  </span>
                )}
              </div>
              <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-100" aria-hidden="true">
                <div
                  className={`qc-adm-bar-fill h-full rounded-full ${passRateTone.bar}`}
                  style={{
                    width: loading ? '0%' : `${Math.min(100, Math.max(0, statsData?.passRate ?? 0))}%`,
                  }}
                />
              </div>
            </div>
          </button>
        </section>

        <div className="grid grid-cols-1 gap-5 lg:grid-cols-[1fr_340px]">
          {/* Activity section */}
          <section
            id="recent-activity"
            aria-labelledby={activityHeadingId}
            className="min-w-0 rounded-2xl border border-surface-border bg-surface-card p-5 shadow-sm"
          >
            <div className="mb-3.5 flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0 flex-1 basis-[240px]">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 id={activityHeadingId} className="text-[15px] font-bold text-slate-900">
                    Hoạt động làm bài gần đây
                  </h2>
                  {activeTimeRangeLabel && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-primary-light px-2.5 py-0.5 text-[11px] font-bold text-primary-dark">
                      <CalendarClockFlatIcon size={14} />
                      {activeTimeRangeLabel}
                    </span>
                  )}
                </div>
                <p className="text-xs text-slate-500 mt-0.5">
                  Theo dõi nhanh trạng thái nộp bài, điểm số và kết quả đạt/chưa đạt của học viên.
                </p>
              </div>

              {!loading && !loadError && !activityError && activity.length > 0 && (
                <GliderTabs<ActivityFilter>
                  ariaLabel="Lọc hoạt động gần đây theo kết quả"
                  size="sm"
                  className="!pb-0.5 shrink-0 max-w-full"
                  value={activityFilter}
                  onChange={(next) => setActivityFilter(next)}
                  items={filterOptions.map((opt) => ({
                    id: opt.id,
                    label: opt.label,
                    count: opt.count,
                    tone:
                      opt.id === 'failed'
                        ? 'rose'
                        : opt.id === 'in_progress'
                          ? 'amber'
                          : 'primary',
                  }))}
                />
              )}
            </div>

            {/* Time Filter Bar */}
            {!loadError && (
              <div className="mb-4 flex flex-col gap-2.5 rounded-xl border border-slate-200/80 bg-slate-50/70 p-2.5 sm:p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div
                    role="group"
                    aria-label="Lọc hoạt động làm bài theo thời gian"
                    className="flex flex-wrap items-center gap-1.5"
                  >
                    <span className="inline-flex items-center gap-1.5 pr-1 text-[11px] font-bold text-slate-500 uppercase tracking-wide">
                      <CalendarClockFlatIcon size={17} />
                      Thời gian
                    </span>
                    {TIME_RANGE_OPTIONS.map((option) => {
                      const isActive = timeRange === option.id;
                      return (
                        <button
                          key={option.id}
                          type="button"
                          aria-pressed={isActive}
                          disabled={loading}
                          onClick={() => handleSelectTimeRange(option.id)}
                          className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:cursor-not-allowed disabled:opacity-60 ${
                            isActive
                              ? 'bg-primary text-white shadow-sm'
                              : 'bg-white text-slate-600 border border-slate-200/90 hover:border-primary/40 hover:text-primary'
                          }`}
                        >
                          {option.label}
                        </button>
                      );
                    })}
                  </div>

                  {!loading && (
                    <div className="flex items-center gap-2 text-[11px] font-medium text-slate-500">
                      {activityLoading ? (
                        <span className="inline-flex items-center gap-1.5 text-primary font-semibold">
                          <RefreshCw size={12} className="animate-spin" aria-hidden="true" />
                          Đang lọc...
                        </span>
                      ) : (
                        <span className="tabular-nums">
                          {timeRange === 'all'
                            ? `${activity.length} lượt gần nhất`
                            : `${activity.length} lượt trong kỳ`}
                        </span>
                      )}
                    </div>
                  )}
                </div>

                {timeRange === 'custom' && (
                  <form
                    onSubmit={handleApplyCustomRange}
                    className="flex flex-col gap-2.5 border-t border-slate-200/80 pt-2.5 sm:flex-row sm:flex-wrap sm:items-end"
                  >
                    <div className="flex flex-col gap-1">
                      <label
                        htmlFor={fromDateInputId}
                        className="text-[11px] font-semibold text-slate-600"
                      >
                        Từ ngày
                      </label>
                      <input
                        id={fromDateInputId}
                        type="date"
                        value={customFromDate}
                        max={customToDate || todayVnDate}
                        onChange={(e) => {
                          setCustomFromDate(e.target.value);
                          if (customDateError) setCustomDateError('');
                        }}
                        className="qc-adm-date-input h-8 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-800 shadow-sm focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
                      />
                    </div>

                    <div className="flex flex-col gap-1">
                      <label
                        htmlFor={toDateInputId}
                        className="text-[11px] font-semibold text-slate-600"
                      >
                        Đến ngày
                      </label>
                      <input
                        id={toDateInputId}
                        type="date"
                        value={customToDate}
                        min={customFromDate || undefined}
                        max={todayVnDate}
                        onChange={(e) => {
                          setCustomToDate(e.target.value);
                          if (customDateError) setCustomDateError('');
                        }}
                        className="qc-adm-date-input h-8 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-800 shadow-sm focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
                      />
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="submit"
                        disabled={activityLoading}
                        className="inline-flex h-8 items-center justify-center rounded-lg bg-primary px-3 text-xs font-bold text-white shadow-sm transition-colors hover:bg-primary-dark focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-1 disabled:cursor-not-allowed disabled:opacity-60"
                      >
                        Áp dụng
                      </button>
                      <button
                        type="button"
                        onClick={handleResetTimeFilter}
                        disabled={activityLoading}
                        className="inline-flex h-8 items-center justify-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:cursor-not-allowed disabled:opacity-60"
                      >
                        <RotateCcw size={12} aria-hidden="true" />
                        Đặt lại
                      </button>
                    </div>

                    {customDateError && (
                      <p role="alert" className="w-full text-xs font-medium text-red-600">
                        {customDateError}
                      </p>
                    )}
                  </form>
                )}
              </div>
            )}

            {loading || activityLoading ? (
              <div className="flex flex-col items-center justify-center gap-2 py-12 text-slate-500" role="status">
                <RefreshCw size={20} className="animate-spin text-primary" aria-hidden="true" />
                <span className="text-xs font-medium">
                  {loading ? 'Đang tải dữ liệu hoạt động...' : 'Đang lọc hoạt động theo thời gian...'}
                </span>
              </div>
            ) : loadError ? (
              <div className="py-10 text-center text-xs text-slate-600">
                Không thể hiển thị danh sách hoạt động do lỗi tải dữ liệu.
              </div>
            ) : activityError ? (
              <div
                role="alert"
                className="flex flex-col items-center justify-center gap-2.5 rounded-xl border border-red-200 bg-red-50/70 px-4 py-8 text-center text-xs text-red-700"
              >
                <AlertCircle size={20} aria-hidden="true" />
                <p className="font-semibold">{activityError}</p>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void fetchActivityOnly(activeActivityParamsRef.current)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500"
                  >
                    <RefreshCw size={12} aria-hidden="true" />
                    Thử lại
                  </button>
                  {timeRange !== 'all' && (
                    <button
                      type="button"
                      onClick={handleResetTimeFilter}
                      className="rounded-lg border border-red-200 bg-white px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500"
                    >
                      Xem tất cả
                    </button>
                  )}
                </div>
              </div>
            ) : activity.length === 0 ? (
              <div className="flex flex-col items-center justify-center gap-1.5 py-12 text-center">
                <Clock size={22} className="text-slate-400" aria-hidden="true" />
                <p className="text-sm font-semibold text-slate-700">
                  {timeRange === 'all'
                    ? 'Chưa có hoạt động nào gần đây'
                    : 'Không có hoạt động làm bài trong khoảng thời gian này'}
                </p>
                <p className="text-xs text-slate-500">
                  {timeRange === 'all'
                    ? 'Các lượt làm bài thi mới nhất của học viên sẽ xuất hiện tại đây.'
                    : `Không ghi nhận lượt làm bài nào trong khoảng "${activeTimeRangeLabel}".`}
                </p>
                {timeRange !== 'all' && (
                  <button
                    type="button"
                    onClick={handleResetTimeFilter}
                    className="mt-1.5 inline-flex items-center gap-1 text-xs font-bold text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded"
                  >
                    <RotateCcw size={12} aria-hidden="true" />
                    Xem tất cả hoạt động gần nhất
                  </button>
                )}
              </div>
            ) : filteredActivity.length === 0 ? (
              <div className="flex flex-col items-center justify-center gap-2 py-10 text-center">
                <p className="text-sm font-semibold text-slate-700">
                  Không có lượt làm bài nào khớp bộ lọc đang chọn
                </p>
                <button
                  type="button"
                  onClick={() => setActivityFilter('all')}
                  className="text-xs font-bold text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded"
                >
                  Xem tất cả {activity.length} lượt{activeTimeRangeLabel ? ` (${activeTimeRangeLabel})` : ' gần nhất'}
                </button>
              </div>
            ) : (
              <>
                {/* Mobile cards */}
                <div className="flex flex-col gap-3 md:hidden">
                  {filteredActivity.map((row, i) => {
                    const { percentage: pct, passed } = resolveAttemptMetrics(row);
                    const completed = isCompletedAttemptStatus(row.status);
                    const tone = getScoreTone(pct, passed);
                    const cleanTitle = stripCreatedByAI(row.examTitle);
                    return (
                      <div
                        key={`${row.userName}-${row.examTitle}-${row.time}-${i}`}
                        className="rounded-xl border border-surface-border bg-slate-50/70 p-3.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              navigate(`/admin/users?search=${encodeURIComponent(row.userName)}`)
                            }
                            className="flex min-w-0 items-center gap-2.5 text-left hover:text-primary transition-colors"
                          >
                            <span className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full bg-primary text-xs font-bold text-white">
                              {row.initials}
                            </span>
                            <span className="truncate text-sm font-semibold text-slate-900">
                              {row.userName}
                            </span>
                          </button>
                          <div className="flex items-center gap-1.5 shrink-0">
                            {completed && passed !== null && (
                              <Badge status={passed ? 'Passed' : 'Failed'} size="sm" />
                            )}
                            {renderStatusBadge(row.status)}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            navigate(`/admin/exams?search=${encodeURIComponent(cleanTitle)}`)
                          }
                          className="mt-2.5 block text-left text-xs font-semibold text-slate-700 hover:text-primary transition-colors"
                        >
                          {cleanTitle}
                        </button>
                        <div className="mt-2.5 flex items-center justify-between gap-3 text-xs">
                          <div className="flex items-center gap-2 min-w-0">
                            <span className={`font-bold tabular-nums ${tone.text}`}>
                              {row.score != null
                                ? `${row.score}/${row.maxScore}${pct !== null ? ` (${pct}%)` : ''}`
                                : 'Chưa có điểm'}
                            </span>
                          </div>
                          <span className="text-slate-500 shrink-0">{formatTime(row.time)}</span>
                        </div>
                        {pct !== null && (
                          <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
                            <div
                              className={`qc-adm-bar-fill h-full rounded-full ${tone.bar}`}
                              style={{ width: `${Math.min(100, Math.max(0, pct))}%` }}
                            />
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>

                {/* Desktop & Tablet table */}
                <div
                  tabIndex={0}
                  role="region"
                  aria-labelledby={activityHeadingId}
                  className="qc-adm-table-wrap hidden md:block"
                >
                  <table className="w-full min-w-[600px] text-sm">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50/70">
                        <th
                          scope="col"
                          className="px-3 py-2.5 text-left text-[11px] font-bold tracking-wide text-slate-600 uppercase rounded-tl-lg"
                        >
                          Học viên
                        </th>
                        <th
                          scope="col"
                          className="px-3 py-2.5 text-left text-[11px] font-bold tracking-wide text-slate-600 uppercase"
                        >
                          Đề thi
                        </th>
                        <th
                          scope="col"
                          className="px-3 py-2.5 text-left text-[11px] font-bold tracking-wide text-slate-600 uppercase"
                        >
                          Điểm & Kết quả
                        </th>
                        <th
                          scope="col"
                          className="px-3 py-2.5 text-left text-[11px] font-bold tracking-wide text-slate-600 uppercase"
                        >
                          Trạng thái
                        </th>
                        <th
                          scope="col"
                          className="px-3 py-2.5 text-right text-[11px] font-bold tracking-wide text-slate-600 uppercase rounded-tr-lg"
                        >
                          Thời gian
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredActivity.map((row, i) => {
                        const { percentage: pct, passed } = resolveAttemptMetrics(row);
                        const completed = isCompletedAttemptStatus(row.status);
                        const tone = getScoreTone(pct, passed);
                        const cleanTitle = stripCreatedByAI(row.examTitle);
                        return (
                          <tr
                            key={`${row.userName}-${row.examTitle}-${row.time}-${i}`}
                            className="border-b border-slate-100 transition-colors last:border-0 hover:bg-slate-50/90"
                          >
                            <td className="px-3 py-3">
                              <button
                                type="button"
                                onClick={() =>
                                  navigate(`/admin/users?search=${encodeURIComponent(row.userName)}`)
                                }
                                title={`Tìm học viên ${row.userName}`}
                                className="group flex items-center gap-2.5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded-lg"
                              >
                                <span className="flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-full bg-primary-light text-[11px] font-bold text-primary-dark">
                                  {row.initials}
                                </span>
                                <span className="text-[13px] font-semibold text-slate-900 group-hover:text-primary transition-colors">
                                  {row.userName}
                                </span>
                              </button>
                            </td>
                            <td className="px-3 py-3 max-w-[230px]">
                              <button
                                type="button"
                                onClick={() =>
                                  navigate(`/admin/exams?search=${encodeURIComponent(cleanTitle)}`)
                                }
                                title={cleanTitle}
                                className="block max-w-full truncate text-left text-[13px] font-medium text-slate-700 hover:text-primary transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded"
                              >
                                {cleanTitle}
                              </button>
                            </td>
                            <td className="px-3 py-3">
                              {row.score != null ? (
                                <div className="min-w-[140px]">
                                  <div className="flex items-center gap-2 whitespace-nowrap">
                                    <span className={`text-[13px] font-bold tabular-nums ${tone.text}`}>
                                      {row.score}/{row.maxScore}
                                      {pct !== null ? ` (${pct}%)` : ''}
                                    </span>
                                    {completed && passed !== null && (
                                      <span
                                        className={`inline-flex items-center gap-0.5 text-[11px] font-bold ${
                                          passed ? 'text-emerald-700' : 'text-red-600'
                                        }`}
                                      >
                                        {passed ? (
                                          <CheckCircle2 size={12} aria-hidden="true" />
                                        ) : (
                                          <XCircle size={12} aria-hidden="true" />
                                        )}
                                        {passed ? 'Đạt' : 'Chưa đạt'}
                                      </span>
                                    )}
                                  </div>
                                  {pct !== null && (
                                    <div
                                      className="mt-1.5 h-1.5 w-28 overflow-hidden rounded-full bg-slate-100"
                                      aria-hidden="true"
                                    >
                                      <div
                                        className={`qc-adm-bar-fill h-full rounded-full ${tone.bar}`}
                                        style={{ width: `${Math.min(100, Math.max(0, pct))}%` }}
                                      />
                                    </div>
                                  )}
                                </div>
                              ) : (
                                <span className="text-xs font-medium text-slate-400">Chưa chấm</span>
                              )}
                            </td>
                            <td className="px-3 py-3">{renderStatusBadge(row.status)}</td>
                            <td
                              className="px-3 py-3 text-right text-xs font-medium text-slate-500 whitespace-nowrap"
                              title={formatFullDateTime(row.time)}
                            >
                              {formatTime(row.time)}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </section>

          {/* Right column */}
          <aside className="flex flex-col gap-4" aria-label="Tình hình kho đề và tác vụ nhanh">
            {/* Exam Portfolio Breakdown */}
            <div className="rounded-2xl border border-surface-border bg-surface-card p-5 shadow-sm">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Layers size={16} className="text-primary" aria-hidden="true" />
                  <h2 className="text-sm font-bold text-slate-900">Tình hình kho đề thi</h2>
                </div>
                <button
                  type="button"
                  onClick={() => navigate('/admin/exams')}
                  className="text-xs font-semibold text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded"
                >
                  Xem tất cả
                </button>
              </div>

              {loading ? (
                <div className="py-6 text-center text-xs text-slate-500">Đang tổng hợp kho đề...</div>
              ) : examInventory ? (
                <div className="mt-4">
                  {/* Stacked proportional bar */}
                  <div
                    className="flex h-2.5 w-full overflow-hidden rounded-full bg-slate-100"
                    aria-hidden="true"
                  >
                    {publishedShare > 0 && (
                      <div
                        className="bg-emerald-500 transition-all duration-500"
                        style={{ width: `${publishedShare}%` }}
                      />
                    )}
                    {draftShare > 0 && (
                      <div
                        className="bg-amber-400 transition-all duration-500"
                        style={{ width: `${draftShare}%` }}
                      />
                    )}
                    {archivedShare > 0 && (
                      <div
                        className="bg-slate-300 transition-all duration-500"
                        style={{ width: `${archivedShare}%` }}
                      />
                    )}
                  </div>

                  <div className="mt-4 flex flex-col gap-2">
                    <button
                      type="button"
                      onClick={() => navigate('/admin/exams?status=Published')}
                      className="flex items-center justify-between rounded-xl px-3 py-2 text-left text-xs transition-colors hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                    >
                      <span className="flex items-center gap-2 font-semibold text-slate-700">
                        <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" aria-hidden="true" />
                        Đang phát hành
                      </span>
                      <span className="inline-flex items-center gap-1 font-bold text-slate-900 tabular-nums">
                        {examInventory.publishedCount}
                        <ChevronRight size={14} className="text-slate-400" aria-hidden="true" />
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => navigate('/admin/exams?status=Draft')}
                      className={`flex items-center justify-between rounded-xl px-3 py-2 text-left text-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                        examInventory.draftCount > 0
                          ? 'bg-amber-50/70 hover:bg-amber-50'
                          : 'hover:bg-slate-50'
                      }`}
                    >
                      <span className="flex items-center gap-2 font-semibold text-slate-700">
                        <span className="h-2.5 w-2.5 rounded-full bg-amber-400" aria-hidden="true" />
                        Bản nháp chờ duyệt
                      </span>
                      <span className="inline-flex items-center gap-1 font-bold text-amber-800 tabular-nums">
                        {examInventory.draftCount}
                        <ChevronRight size={14} className="text-amber-500" aria-hidden="true" />
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => navigate('/admin/exams?tab=ai')}
                      className="flex items-center justify-between rounded-xl px-3 py-2 text-left text-xs transition-colors hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                    >
                      <span className="flex items-center gap-2 font-semibold text-slate-700">
                        <Bot size={14} className="text-teal-600" aria-hidden="true" />
                        Tạo bởi Trợ lý AI
                      </span>
                      <span className="inline-flex items-center gap-1 font-bold text-slate-900 tabular-nums">
                        {examInventory.aiActiveCount}
                        <ChevronRight size={14} className="text-slate-400" aria-hidden="true" />
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => navigate('/admin/exams?scope=archived')}
                      className="flex items-center justify-between rounded-xl px-3 py-2 text-left text-xs transition-colors hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                    >
                      <span className="flex items-center gap-2 font-semibold text-slate-700">
                        <Archive size={14} className="text-slate-500" aria-hidden="true" />
                        Kho lưu trữ
                      </span>
                      <span className="inline-flex items-center gap-1 font-bold text-slate-700 tabular-nums">
                        {examInventory.archivedCount}
                        <ChevronRight size={14} className="text-slate-400" aria-hidden="true" />
                      </span>
                    </button>
                  </div>
                </div>
              ) : (
                <div className="mt-3 rounded-xl border border-dashed border-slate-200 bg-slate-50 p-3.5 text-xs text-slate-600">
                  Không tải được phân bổ chi tiết kho đề thi.
                </div>
              )}
            </div>

            {/* Quick Actions */}
            <div className="rounded-2xl border border-surface-border bg-surface-card p-5 shadow-sm">
              <h2 className="text-sm font-bold text-slate-900">Tác vụ nhanh</h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Đi thẳng vào các thao tác quản trị thường dùng nhất.
              </p>
              <div className="mt-3.5 grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => navigate('/admin/exams?action=create')}
                  className="flex flex-col items-start gap-2 rounded-xl border border-surface-border bg-surface-bg/70 p-3 text-left transition-colors hover:border-primary/40 hover:bg-primary-light/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                >
                  <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary-light text-primary">
                    <PlusCircle size={16} aria-hidden="true" />
                  </span>
                  <span className="text-xs font-bold text-slate-800 leading-snug">
                    Tạo đề thi mới
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => navigate('/admin/chatbot')}
                  className="flex flex-col items-start gap-2 rounded-xl border border-surface-border bg-surface-bg/70 p-3 text-left transition-colors hover:border-teal-300 hover:bg-teal-50/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                >
                  <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-teal-50 text-teal-700">
                    <Sparkles size={16} aria-hidden="true" />
                  </span>
                  <span className="text-xs font-bold text-slate-800 leading-snug">
                    Soạn đề với AI
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => navigate('/admin/questions?action=create')}
                  className="flex flex-col items-start gap-2 rounded-xl border border-surface-border bg-surface-bg/70 p-3 text-left transition-colors hover:border-purple-300 hover:bg-purple-50/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                >
                  <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-purple-50 text-purple-600">
                    <Database size={16} aria-hidden="true" />
                  </span>
                  <span className="text-xs font-bold text-slate-800 leading-snug">
                    Thêm câu hỏi
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => navigate('/admin/users?action=import')}
                  className="flex flex-col items-start gap-2 rounded-xl border border-surface-border bg-surface-bg/70 p-3 text-left transition-colors hover:border-blue-300 hover:bg-blue-50/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                >
                  <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-50 text-blue-600">
                    <UserPlus size={16} aria-hidden="true" />
                  </span>
                  <span className="text-xs font-bold text-slate-800 leading-snug">
                    Nhập học viên
                  </span>
                </button>
              </div>
            </div>
          </aside>
        </div>
      </div>
    </AdminLayout>
  );
};

export default AdminDashboard;
