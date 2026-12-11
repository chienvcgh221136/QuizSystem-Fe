import React, { useCallback, useEffect, useId, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  examResultsApi,
  getAttemptStatusBadge,
  isCompletedAttemptStatus,
  resolveAttemptMetrics,
} from '../../api/services';
import UserLayout from '../../layouts/UserLayout';
import { Badge } from '../../components/ui';
import {
  CheckCircle2,
  Clock,
  ChevronRight,
  AlertCircle,
  RefreshCw,
  XCircle,
  Search,
  Award,
  BarChart3,
  FileCheck2,
  RotateCcw,
  Sparkles,
  ArrowUpDown,
  X,
  Calendar,
} from 'lucide-react';
import './History.css';

interface HistoryItem {
  resultId: number;
  examId: number;
  title: string;
  category: string;
  status: string;
  score: number;
  maxScore: number;
  percentage?: number | null;
  passed?: boolean | null;
  scoringVersion?: string | null;
  snapshotVersion?: number | null;
  correctAnswers?: number;
  totalQuestions?: number;
  startTime: string;
  submitTime: string | null;
}

type StatusFilter = 'all' | 'passed' | 'failed';
type SortMode = 'newest' | 'score_desc' | 'score_asc';

const formatDuration = (startTime: string, submitTime: string) => {
  const diffSec = Math.max(
    1,
    Math.round((new Date(submitTime).getTime() - new Date(startTime).getTime()) / 1000)
  );
  if (diffSec < 60) {
    return `${diffSec} giây`;
  }
  const mins = Math.floor(diffSec / 60);
  const secs = diffSec % 60;
  if (mins < 60) {
    return secs > 0 ? `${mins} phút ${secs} giây` : `${mins} phút`;
  }
  const hrs = Math.floor(mins / 60);
  const remMins = mins % 60;
  return remMins > 0 ? `${hrs} giờ ${remMins} phút` : `${hrs} giờ`;
};

const getRateTone = (value: number | null) => {
  if (value === null) {
    return {
      text: 'text-slate-900',
      bar: 'bg-slate-300',
      iconBox: 'bg-slate-100 text-slate-500',
    };
  }
  if (value >= 80) {
    return {
      text: 'text-emerald-700',
      bar: 'bg-emerald-500',
      iconBox: 'bg-emerald-50 text-emerald-700',
    };
  }
  if (value >= 50) {
    return {
      text: 'text-sky-700',
      bar: 'bg-sky-500',
      iconBox: 'bg-sky-50 text-sky-700',
    };
  }
  return {
    text: 'text-amber-700',
    bar: 'bg-amber-500',
    iconBox: 'bg-amber-50 text-amber-700',
  };
};

const toDateKey = (dateStr: string) => {
  const d = new Date(dateStr);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')}`;
};

const formatDateHeader = (dateStr: string) => {
  const d = new Date(dateStr);
  const now = new Date();
  const todayKey = toDateKey(now.toISOString());
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  const yesterdayKey = toDateKey(yesterday.toISOString());
  const key = toDateKey(dateStr);
  const formatted = d.toLocaleDateString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
  if (key === todayKey) return `Hôm nay · ${formatted}`;
  if (key === yesterdayKey) return `Hôm qua · ${formatted}`;
  return formatted;
};

const HistoryPage: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [search, setSearch] = useState(() => searchParams.get('q') ?? '');
  const searchInputId = useId();
  const sortSelectId = useId();
  const navigate = useNavigate();

  const rawStatus = searchParams.get('status');
  const statusFilter: StatusFilter =
    rawStatus === 'passed' || rawStatus === 'failed' ? rawStatus : 'all';
  const selectedCategory = searchParams.get('cat') ?? '';
  const rawSort = searchParams.get('sort');
  const sortBy: SortMode =
    rawSort === 'score_desc' || rawSort === 'score_asc' ? rawSort : 'newest';

  const updateFilterParam = useCallback(
    (key: string, value: string) => {
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          if (!value) next.delete(key);
          else next.set(key, value);
          return next;
        },
        { replace: true }
      );
    },
    [setSearchParams]
  );

  const fetchHistory = useCallback(async (isMounted?: () => boolean) => {
    try {
      const res = await examResultsApi.getHistory();
      if (isMounted && !isMounted()) return;
      setHistory(Array.isArray(res.data) ? res.data : []);
      setLoadError('');
    } catch (e) {
      console.error(e);
      if (isMounted && !isMounted()) return;
      setLoadError('Không thể tải lịch sử làm bài. Vui lòng thử lại.');
    } finally {
      if (!isMounted || isMounted()) setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    const run = async () => {
      await fetchHistory(() => active);
    };
    void run();
    return () => {
      active = false;
    };
  }, [fetchHistory]);

  const handleRetry = () => {
    setLoading(true);
    setLoadError('');
    void fetchHistory();
  };

  const handleAskAiForResult = (item: HistoryItem) => {
    window.dispatchEvent(
      new CustomEvent('quizchat:open-tutor', {
        detail: {
          prompt: `Phân tích giúp mình bài "${item.title}" (mình đạt ${item.score}/${item.maxScore}) và gợi ý cách cải thiện nhé.`,
          resultId: item.resultId,
          autoSend: true,
        },
      })
    );
  };

  const stats = useMemo(() => {
    const completed = history.filter((h) => isCompletedAttemptStatus(h.status));
    const inProgressCount = history.filter((h) => h.status === 'In_Progress').length;
    const metricsList = completed.map((h) => resolveAttemptMetrics(h));
    const graded = metricsList.filter((m) => m.passed !== null);
    const passedCount = graded.filter((m) => m.passed === true).length;
    const failedCount = graded.filter((m) => m.passed === false).length;
    const passRate = graded.length > 0 ? Math.round((passedCount / graded.length) * 100) : null;
    const scored = metricsList
      .map((m) => m.percentage)
      .filter((p): p is number => p !== null);
    const avgPct =
      scored.length > 0
        ? Math.round(scored.reduce((acc, p) => acc + p, 0) / scored.length)
        : null;
    return {
      totalAttempts: history.length,
      completedCount: completed.length,
      inProgressCount,
      passedCount,
      failedCount,
      passRate,
      avgPct,
      scoredCount: scored.length,
    };
  }, [history]);

  const categories = useMemo(
    () => Array.from(new Set(history.map((h) => h.category).filter(Boolean))),
    [history]
  );

  // Đánh dấu bài đạt điểm cao nhất cho các đề thi có từ 2 lượt hoàn thành trở lên
  const bestResultByExam = useMemo(() => {
    const countMap = new Map<number, number>();
    const bestMap = new Map<number, { resultId: number; pct: number }>();

    for (const item of history) {
      if (!isCompletedAttemptStatus(item.status)) continue;
      countMap.set(item.examId, (countMap.get(item.examId) ?? 0) + 1);
      const { percentage } = resolveAttemptMetrics(item);
      const pct =
        percentage ?? (item.maxScore > 0 ? (item.score / item.maxScore) * 100 : 0);
      const current = bestMap.get(item.examId);
      if (!current || pct > current.pct) {
        bestMap.set(item.examId, { resultId: item.resultId, pct });
      }
    }

    const bestIds = new Set<number>();
    bestMap.forEach((val, examId) => {
      if ((countMap.get(examId) ?? 0) > 1) {
        bestIds.add(val.resultId);
      }
    });
    return bestIds;
  }, [history]);

  const matchesSearchAndCategory = useCallback(
    (item: HistoryItem) => {
      const q = search.trim().toLowerCase();
      if (q) {
        const matchTitle = item.title.toLowerCase().includes(q);
        const matchCat = (item.category || '').toLowerCase().includes(q);
        if (!matchTitle && !matchCat) return false;
      }
      if (selectedCategory && item.category !== selectedCategory) return false;
      return true;
    },
    [search, selectedCategory]
  );

  const matchesStatus = useCallback((item: HistoryItem, filter: StatusFilter) => {
    if (filter === 'all') return true;
    if (!isCompletedAttemptStatus(item.status)) return false;
    const { passed } = resolveAttemptMetrics(item);
    return filter === 'passed' ? passed === true : passed === false;
  }, []);

  const statusCounts = useMemo(() => {
    const scoped = history.filter(matchesSearchAndCategory);
    let passed = 0;
    let failed = 0;
    for (const item of scoped) {
      if (!isCompletedAttemptStatus(item.status)) continue;
      const metrics = resolveAttemptMetrics(item);
      if (metrics.passed === true) passed += 1;
      else if (metrics.passed === false) failed += 1;
    }
    return { all: scoped.length, passed, failed };
  }, [history, matchesSearchAndCategory]);

  const categoryCounts = useMemo(() => {
    const counts = new Map<string, number>();
    const scoped = history.filter(
      (item) =>
        (!search.trim() ||
          item.title.toLowerCase().includes(search.trim().toLowerCase()) ||
          (item.category || '').toLowerCase().includes(search.trim().toLowerCase())) &&
        matchesStatus(item, statusFilter)
    );
    for (const item of scoped) {
      if (item.category) {
        counts.set(item.category, (counts.get(item.category) ?? 0) + 1);
      }
    }
    return { total: scoped.length, map: counts };
  }, [history, search, matchesStatus, statusFilter]);

  const filteredHistory = useMemo(() => {
    const list = history.filter(
      (item) => matchesSearchAndCategory(item) && matchesStatus(item, statusFilter)
    );
    if (sortBy === 'newest') return list;

    const getPct = (item: HistoryItem) => {
      if (!isCompletedAttemptStatus(item.status)) return -1;
      const { percentage } = resolveAttemptMetrics(item);
      if (percentage !== null) return percentage;
      return item.maxScore > 0 ? (item.score / item.maxScore) * 100 : 0;
    };

    return [...list].sort((a, b) =>
      sortBy === 'score_desc' ? getPct(b) - getPct(a) : getPct(a) - getPct(b)
    );
  }, [history, matchesSearchAndCategory, matchesStatus, statusFilter, sortBy]);

  const groupedByDate = useMemo(() => {
    if (sortBy !== 'newest') return null;
    const groups: { dateKey: string; label: string; items: HistoryItem[] }[] = [];
    const map = new Map<string, HistoryItem[]>();
    for (const item of filteredHistory) {
      const refDate = item.submitTime || item.startTime;
      const key = toDateKey(refDate);
      let arr = map.get(key);
      if (!arr) {
        arr = [];
        map.set(key, arr);
        groups.push({ dateKey: key, label: formatDateHeader(refDate), items: arr });
      }
      arr.push(item);
    }
    return groups;
  }, [filteredHistory, sortBy]);

  const hasActiveFilter = Boolean(
    search.trim() || statusFilter !== 'all' || selectedCategory || sortBy !== 'newest'
  );

  const handleClearFilters = () => {
    setSearch('');
    setSearchParams({}, { replace: true });
  };

  const passRateTone = getRateTone(stats.passRate);
  const avgPctTone = getRateTone(stats.avgPct);

  const renderHistoryRow = (item: HistoryItem) => {
    const isCompleted = isCompletedAttemptStatus(item.status);
    const isInProgress = item.status === 'In_Progress';
    const { percentage: pct, passed } = resolveAttemptMetrics(item);
    const statusBadge = getAttemptStatusBadge(item.status);
    const isBest = bestResultByExam.has(item.resultId);

    const scorePct = isCompleted
      ? Math.min(
          100,
          Math.max(
            0,
            Math.round(
              pct ?? (item.maxScore > 0 ? (item.score / item.maxScore) * 100 : 0)
            )
          )
        )
      : 0;

    const scoreTextClass = !isCompleted
      ? 'text-slate-900'
      : passed === true
        ? 'text-emerald-700'
        : passed === false
          ? 'text-red-600'
          : 'text-slate-800';

    const scoreBarClass =
      passed === true
        ? 'bg-emerald-500'
        : passed === false
          ? 'bg-red-500'
          : 'bg-slate-400';

    const iconWrapClass = !isCompleted
      ? 'bg-amber-50 text-amber-700'
      : passed === true
        ? 'bg-emerald-50 text-emerald-700'
        : passed === false
          ? 'bg-red-50 text-red-600'
          : 'bg-slate-100 text-slate-600';

    const rowSummary = (
      <>
        <div className="flex items-start sm:items-center gap-3.5 flex-1 min-w-0">
          <div
            className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${iconWrapClass}`}
          >
            {!isCompleted || passed === null ? (
              <Clock size={20} aria-hidden="true" />
            ) : passed ? (
              <CheckCircle2 size={20} aria-hidden="true" />
            ) : (
              <XCircle size={20} aria-hidden="true" />
            )}
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm font-bold text-slate-900 break-words">{item.title}</span>
              {isBest && (
                <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-[10.5px] font-bold">
                  Điểm cao nhất
                </span>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 mt-1 text-xs text-slate-600">
              <span className="font-semibold text-primary-dark">{item.category || 'Chung'}</span>
              <span className="text-slate-300" aria-hidden="true">
                ·
              </span>
              <span className="inline-flex items-center gap-1">
                <Clock size={12} className="text-slate-500 shrink-0" aria-hidden="true" />
                {isCompleted && item.submitTime && item.startTime ? (
                  <span>
                    {formatDuration(item.startTime, item.submitTime)} ·{' '}
                    {new Date(item.startTime).toLocaleTimeString('vi-VN', {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}{' '}
                    -{' '}
                    {new Date(item.submitTime).toLocaleTimeString('vi-VN', {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                    {sortBy !== 'newest' &&
                      ` · ${new Date(item.submitTime).toLocaleDateString('vi-VN')}`}
                  </span>
                ) : (
                  <span>
                    Bắt đầu:{' '}
                    {new Date(item.startTime).toLocaleTimeString('vi-VN', {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}{' '}
                    · {new Date(item.startTime).toLocaleDateString('vi-VN')}
                  </span>
                )}
              </span>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between sm:justify-end gap-3 pl-[54px] sm:pl-0 shrink-0">
          <div className="sm:text-right min-w-[116px]">
            <div className={`text-base font-extrabold tabular-nums ${scoreTextClass}`}>
              {item.score ?? '--'}/{item.maxScore ?? '--'}
            </div>
            {isCompleted && (
              <div className="h-1.5 w-24 sm:ml-auto rounded-full bg-slate-100 overflow-hidden my-1">
                <div
                  className={`h-full rounded-full ${scoreBarClass}`}
                  style={{ width: scorePct > 0 ? `${Math.max(scorePct, 4)}%` : '0%' }}
                />
              </div>
            )}
            <div className="mt-0.5 flex flex-wrap items-center gap-1.5 sm:justify-end">
              {item.status !== 'Submitted' && <Badge status={statusBadge} size="sm" dot />}
              {isCompleted &&
                (passed !== null ? (
                  <Badge status={passed ? 'Passed' : 'Failed'} size="sm">
                    {passed ? 'Đạt' : 'Chưa đạt'}
                    {pct !== null ? ` (${pct}%)` : ''}
                  </Badge>
                ) : (
                  <Badge variant="neutral" size="sm">
                    Thiếu dữ liệu
                  </Badge>
                ))}
            </div>
          </div>
        </div>
      </>
    );

    if (isCompleted) {
      return (
        <div
          key={item.resultId}
          className="qc-history-row px-4 sm:px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <button
            type="button"
            onClick={() => navigate(`/user/result/${item.resultId}`)}
            className="flex-1 min-w-0 text-left flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-4 rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
          >
            {rowSummary}
          </button>

          <div className="flex items-center justify-end gap-2 pl-[54px] sm:pl-0 shrink-0">
            {passed === false && (
              <button
                type="button"
                onClick={() => handleAskAiForResult(item)}
                title="Nhờ Gia sư AI phân tích bài thi này"
                className="qc-history-action inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-teal-50 hover:bg-teal-100 text-teal-800 border border-teal-200 text-xs font-bold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500/40"
              >
                <Sparkles size={13} aria-hidden="true" />
                <span>Hỏi AI</span>
              </button>
            )}
            <button
              type="button"
              aria-label={`Xem kết quả ${item.title}`}
              onClick={() => navigate(`/user/result/${item.resultId}`)}
              className="qc-history-action w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-primary hover:bg-primary-light/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
            >
              <ChevronRight size={16} aria-hidden="true" />
            </button>
          </div>
        </div>
      );
    }

    if (isInProgress) {
      return (
        <div
          key={item.resultId}
          className="px-4 sm:px-5 py-4 bg-amber-50/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <div className="flex-1 min-w-0 flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-4">
            {rowSummary}
          </div>
          <button
            type="button"
            onClick={() => navigate(`/user/exam/${item.resultId}/${item.examId}`)}
            className="qc-history-action self-end sm:self-center shrink-0 px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500/40"
          >
            Tiếp tục làm bài
          </button>
        </div>
      );
    }

    return (
      <div
        key={item.resultId}
        className="px-4 sm:px-5 py-4 bg-slate-50/40 flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-4"
      >
        {rowSummary}
      </div>
    );
  };

  return (
    <UserLayout>
      <div className="flex flex-col gap-5 sm:gap-6">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">Kết quả của tôi</h1>
          <p className="text-sm text-slate-600 mt-1">
            Theo dõi quá trình làm bài và xem lại kết quả chi tiết.
          </p>
        </div>

        {/* Summary Stats */}
        {!loading && !loadError && history.length > 0 && (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="qc-history-kpi bg-surface-card border border-surface-border rounded-2xl p-4 flex flex-col gap-2.5 shadow-sm">
              <div className="flex items-center gap-3.5">
                <div className="w-11 h-11 rounded-xl bg-primary-light text-primary flex items-center justify-center shrink-0">
                  <FileCheck2 size={20} aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-slate-500">Tổng lượt làm bài</div>
                  <div className="text-xl font-extrabold text-slate-900 tabular-nums">
                    {stats.totalAttempts}
                  </div>
                </div>
              </div>
              <div className="text-[11.5px] font-medium text-slate-500">
                {stats.completedCount} bài đã nộp
                {stats.inProgressCount > 0 ? ` · ${stats.inProgressCount} đang làm` : ''}
              </div>
            </div>

            <div className="qc-history-kpi bg-surface-card border border-surface-border rounded-2xl p-4 flex flex-col gap-2.5 shadow-sm">
              <div className="flex items-center gap-3.5">
                <div
                  className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 ${passRateTone.iconBox}`}
                >
                  <Award size={20} aria-hidden="true" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-semibold text-slate-500">Tỷ lệ đạt</div>
                  <div className={`text-xl font-extrabold tabular-nums ${passRateTone.text}`}>
                    {stats.passRate !== null ? `${stats.passRate}%` : '--'}
                  </div>
                </div>
              </div>
              <div>
                <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden mb-1.5">
                  <div
                    className={`h-full rounded-full transition-all duration-500 ${passRateTone.bar}`}
                    style={{ width: stats.passRate !== null ? `${stats.passRate}%` : '0%' }}
                  />
                </div>
                <div className="text-[11.5px] font-medium text-slate-500">
                  {stats.passedCount} đạt · {stats.failedCount} chưa đạt
                </div>
              </div>
            </div>

            <div className="qc-history-kpi bg-surface-card border border-surface-border rounded-2xl p-4 flex flex-col gap-2.5 shadow-sm">
              <div className="flex items-center gap-3.5">
                <div
                  className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 ${avgPctTone.iconBox}`}
                >
                  <BarChart3 size={20} aria-hidden="true" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-semibold text-slate-500">Điểm trung bình</div>
                  <div className={`text-xl font-extrabold tabular-nums ${avgPctTone.text}`}>
                    {stats.avgPct !== null ? `${stats.avgPct}%` : '--'}
                  </div>
                </div>
              </div>
              <div>
                <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden mb-1.5">
                  <div
                    className={`h-full rounded-full transition-all duration-500 ${avgPctTone.bar}`}
                    style={{ width: stats.avgPct !== null ? `${stats.avgPct}%` : '0%' }}
                  />
                </div>
                <div className="text-[11.5px] font-medium text-slate-500">
                  {stats.scoredCount > 0
                    ? `Tính trên ${stats.scoredCount} bài có điểm`
                    : 'Chưa có dữ liệu điểm'}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Search, Sort & Filters */}
        {!loading && !loadError && history.length > 0 && (
          <div className="bg-surface-card border border-surface-border rounded-2xl p-4 shadow-sm flex flex-col gap-3">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 flex-1">
                <div className="relative flex-1 max-w-sm">
                  <label htmlFor={searchInputId} className="sr-only">
                    Tìm kiếm lịch sử theo tên đề thi hoặc chủ đề
                  </label>
                  <Search
                    size={16}
                    aria-hidden="true"
                    className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
                  />
                  <input
                    id={searchInputId}
                    type="text"
                    value={search}
                    onChange={(e) => {
                      const val = e.target.value;
                      setSearch(val);
                      updateFilterParam('q', val.trim());
                    }}
                    placeholder="Tìm theo tên đề thi, chủ đề..."
                    className="w-full h-10 pl-9 pr-9 rounded-xl border border-surface-border bg-white text-sm text-slate-900 placeholder:text-slate-400 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
                  />
                  {search && (
                    <button
                      type="button"
                      aria-label="Xóa từ khóa tìm kiếm"
                      onClick={() => {
                        setSearch('');
                        updateFilterParam('q', '');
                      }}
                      className="absolute right-2 top-1/2 -translate-y-1/2 w-6 h-6 rounded-full flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors"
                    >
                      <X size={14} aria-hidden="true" />
                    </button>
                  )}
                </div>

                <div className="relative self-start sm:self-auto">
                  <label htmlFor={sortSelectId} className="sr-only">
                    Sắp xếp lịch sử làm bài
                  </label>
                  <ArrowUpDown
                    size={14}
                    aria-hidden="true"
                    className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500 pointer-events-none"
                  />
                  <select
                    id={sortSelectId}
                    value={sortBy}
                    onChange={(e) =>
                      updateFilterParam('sort', e.target.value === 'newest' ? '' : e.target.value)
                    }
                    className="h-10 pl-8 pr-8 bg-surface-card border border-surface-border rounded-xl text-xs font-semibold text-slate-700 focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none cursor-pointer"
                  >
                    <option value="newest">Mới nhất</option>
                    <option value="score_desc">Điểm cao nhất</option>
                    <option value="score_asc">Điểm thấp nhất</option>
                  </select>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    { key: 'all', label: 'Tất cả', count: statusCounts.all },
                    { key: 'passed', label: 'Đạt', count: statusCounts.passed },
                    { key: 'failed', label: 'Chưa đạt', count: statusCounts.failed },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => updateFilterParam('status', opt.key === 'all' ? '' : opt.key)}
                    className={`qc-history-chip px-3 py-1.5 rounded-full text-xs font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 ${
                      statusFilter === opt.key
                        ? 'bg-primary text-white shadow-sm shadow-primary/25'
                        : 'bg-surface-muted text-slate-600 hover:bg-primary-light/70 hover:text-primary-dark'
                    }`}
                  >
                    {opt.label} ({opt.count})
                  </button>
                ))}
                {categories.length <= 1 && hasActiveFilter && (
                  <button
                    type="button"
                    onClick={handleClearFilters}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline px-2 py-1"
                  >
                    <RotateCcw size={13} aria-hidden="true" />
                    Xóa bộ lọc
                  </button>
                )}
              </div>
            </div>

            {categories.length > 1 && (
              <div className="flex flex-wrap items-center gap-1.5 pt-2.5 border-t border-slate-100">
                <span className="text-xs font-bold text-slate-500 uppercase tracking-wider mr-1">
                  Chủ đề:
                </span>
                <button
                  type="button"
                  onClick={() => updateFilterParam('cat', '')}
                  className={`qc-history-chip px-3 py-1 rounded-full text-xs font-semibold ${
                    selectedCategory === ''
                      ? 'bg-primary text-white shadow-sm shadow-primary/25'
                      : 'bg-surface-muted text-slate-600 hover:bg-primary-light/70 hover:text-primary-dark'
                  }`}
                >
                  Tất cả ({categoryCounts.total})
                </button>
                {categories.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() =>
                      updateFilterParam('cat', selectedCategory === cat ? '' : cat)
                    }
                    className={`qc-history-chip px-3 py-1 rounded-full text-xs font-semibold ${
                      selectedCategory === cat
                        ? 'bg-primary text-white shadow-sm shadow-primary/25'
                        : 'bg-surface-muted text-slate-600 hover:bg-primary-light/70 hover:text-primary-dark'
                    }`}
                  >
                    {cat} ({categoryCounts.map.get(cat) ?? 0})
                  </button>
                ))}

                {hasActiveFilter && (
                  <button
                    type="button"
                    onClick={handleClearFilters}
                    className="ml-auto inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline px-2 py-1"
                  >
                    <RotateCcw size={13} aria-hidden="true" />
                    Xóa bộ lọc
                  </button>
                )}
              </div>
            )}
          </div>
        )}

        {loadError && (
          <div
            role="alert"
            className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700"
          >
            <div className="flex items-start gap-2.5">
              <AlertCircle size={18} className="mt-0.5 shrink-0" aria-hidden="true" />
              <span>{loadError}</span>
            </div>
            <button
              type="button"
              onClick={handleRetry}
              className="inline-flex items-center gap-1.5 self-start sm:self-auto rounded-lg bg-red-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-700 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500"
            >
              <RefreshCw size={13} aria-hidden="true" />
              Thử lại
            </button>
          </div>
        )}

        {loading ? (
          <div className="flex flex-col gap-2.5">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-20 rounded-xl bg-slate-200/70 animate-pulse" />
            ))}
          </div>
        ) : loadError ? null : history.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 px-4 gap-3 bg-surface-card border border-dashed border-surface-border rounded-2xl text-center">
            <CheckCircle2 size={42} className="text-slate-300" aria-hidden="true" />
            <p className="text-sm font-semibold text-slate-700">Bạn chưa thực hiện bài thi nào.</p>
            <button
              type="button"
              onClick={() => navigate('/user/exams')}
              className="mt-1 px-4 py-2 rounded-xl bg-primary hover:bg-primary-dark text-white text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
            >
              Khám phá đề thi ngay
            </button>
          </div>
        ) : filteredHistory.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-14 px-4 gap-3 bg-surface-card border border-dashed border-surface-border rounded-2xl text-center">
            <Search size={36} className="text-slate-300" aria-hidden="true" />
            <p className="text-sm font-semibold text-slate-700">
              Không tìm thấy kết quả nào khớp bộ lọc.
            </p>
            {hasActiveFilter && (
              <button
                type="button"
                onClick={handleClearFilters}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-primary hover:bg-primary-dark text-white text-xs font-semibold transition-colors"
              >
                <RotateCcw size={13} aria-hidden="true" /> Xóa bộ lọc
              </button>
            )}
          </div>
        ) : groupedByDate ? (
          <div className="flex flex-col gap-5">
            {groupedByDate.map((group) => (
              <section key={group.dateKey} className="flex flex-col gap-2">
                <div className="flex items-center gap-2 px-1 text-xs font-bold text-slate-500">
                  <Calendar size={13} className="text-slate-400" aria-hidden="true" />
                  <span>{group.label}</span>
                  <span className="text-slate-400 font-semibold">({group.items.length})</span>
                </div>
                <div className="bg-surface-card border border-surface-border rounded-2xl overflow-hidden divide-y divide-surface-border shadow-sm">
                  {group.items.map(renderHistoryRow)}
                </div>
              </section>
            ))}
          </div>
        ) : (
          <div className="bg-surface-card border border-surface-border rounded-2xl overflow-hidden divide-y divide-surface-border shadow-sm">
            {filteredHistory.map(renderHistoryRow)}
          </div>
        )}
      </div>
    </UserLayout>
  );
};

export default HistoryPage;
