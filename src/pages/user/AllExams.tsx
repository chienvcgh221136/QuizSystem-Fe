import React, { useCallback, useEffect, useId, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  examsApi,
  examResultsApi,
  getAttemptStatusBadge,
  isCompletedAttemptStatus,
  resolveAttemptMetrics,
} from '../../api/services';
import UserLayout from '../../layouts/UserLayout';
import { Badge, Toast } from '../../components/ui';
import {
  Clock,
  FileText,
  Search,
  LayoutGrid,
  Layers,
  CheckCircle2,
  XCircle,
  AlertCircle,
  RefreshCw,
  RotateCcw,
  Sparkles,
  X,
  ArrowUpDown,
} from 'lucide-react';
import './AllExams.css';

interface Exam {
  examId: number;
  title: string;
  description: string;
  category: string;
  level: string;
  timeLimit: number;
  totalScore: number;
  status: string;
  createdAt: string;
}

interface HistoryItem {
  resultId: number;
  examId: number;
  status: string;
  score: number;
  maxScore: number;
  percentage?: number | null;
  passed?: boolean | null;
  scoringVersion?: string | null;
}

type StatusFilter = 'all' | 'not_started' | 'completed';
type SortMode = 'newest' | 'score_asc' | 'duration_asc';
type ViewMode = 'grid' | 'grouped';

const AllExams: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const [exams, setExams] = useState<Exam[]>([]);
  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [search, setSearch] = useState(() => searchParams.get('q') ?? '');
  const [highlightedExamId, setHighlightedExamId] = useState<number | null>(null);
  const [startingId, setStartingId] = useState<number | null>(null);
  const [toast, setToast] = useState<{ message: string; variant: 'error' | 'info' } | null>(null);
  const searchInputId = useId();
  const sortSelectId = useId();

  const rawStatus = searchParams.get('status');
  const statusFilter: StatusFilter =
    rawStatus === 'not_started' || rawStatus === 'completed' ? rawStatus : 'all';
  const selectedCategory = searchParams.get('cat') ?? '';
  const selectedLevel = searchParams.get('level') ?? '';
  const rawSort = searchParams.get('sort');
  const sortBy: SortMode =
    rawSort === 'score_asc' || rawSort === 'duration_asc' ? rawSort : 'newest';
  const viewMode: ViewMode = searchParams.get('view') === 'grouped' ? 'grouped' : 'grid';

  const updateFilterParam = useCallback(
    (key: string, value: string) => {
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          if (!value) {
            next.delete(key);
          } else {
            next.set(key, value);
          }
          return next;
        },
        { replace: true }
      );
    },
    [setSearchParams]
  );

  const fetchData = useCallback(async (isMounted?: () => boolean) => {
    try {
      const [examsRes, historyRes] = await Promise.all([
        examsApi.getAll(),
        examResultsApi.getHistory(),
      ]);
      if (isMounted && !isMounted()) return;
      const sorted = (examsRes.data as Exam[]).sort(
        (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      );
      setExams(sorted);
      setHistory(Array.isArray(historyRes.data) ? historyRes.data : []);
      setLoadError('');
    } catch (e) {
      console.error(e);
      if (isMounted && !isMounted()) return;
      setLoadError('Không thể tải danh sách đề thi. Vui lòng thử lại.');
    } finally {
      if (!isMounted || isMounted()) setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    const run = async () => {
      await fetchData(() => active);
    };
    void run();
    return () => {
      active = false;
    };
  }, [fetchData]);

  useEffect(() => {
    if (!loading && exams.length > 0) {
      const examIdParam = searchParams.get('examId');
      if (examIdParam) {
        const parsedId = Number(examIdParam);
        const timer = setTimeout(() => {
          const element = document.getElementById(`exam-${examIdParam}`);
          if (element) {
            element.scrollIntoView({ behavior: 'smooth', block: 'center' });
            if (Number.isFinite(parsedId)) {
              setHighlightedExamId(parsedId);
            }
          }
        }, 300);
        return () => clearTimeout(timer);
      }
    }
  }, [loading, exams, searchParams]);

  useEffect(() => {
    if (highlightedExamId === null) return;
    const clearTimer = setTimeout(() => setHighlightedExamId(null), 3000);
    return () => clearTimeout(clearTimer);
  }, [highlightedExamId]);

  const handleRetry = () => {
    setLoading(true);
    setLoadError('');
    void fetchData();
  };

  const handleStart = async (examId: number) => {
    if (startingId !== null) return;
    setStartingId(examId);
    try {
      const res = await examResultsApi.start(examId);
      navigate(`/user/exam/${res.data.resultId}/${examId}`);
    } catch (e: unknown) {
      const err = e as {
        response?: { data?: { resultId?: number; code?: string; message?: string } };
      };
      if (err.response?.data?.resultId) {
        if (err.response.data.code === 'EXAM_ALREADY_ATTEMPTED') {
          navigate(`/user/result/${err.response.data.resultId}`);
        } else {
          navigate(`/user/exam/${err.response.data.resultId}/${examId}`);
        }
      } else {
        setToast({
          variant: 'error',
          message: err.response?.data?.message || 'Không thể bắt đầu bài thi. Vui lòng thử lại.',
        });
      }
    } finally {
      setStartingId(null);
    }
  };

  const handleAskAiForExam = (exam: Exam, attempt: HistoryItem) => {
    window.dispatchEvent(
      new CustomEvent('quizchat:open-tutor', {
        detail: {
          prompt: `Phân tích giúp mình bài "${exam.title}" (mình đạt ${attempt.score}/${attempt.maxScore}) và gợi ý cách cải thiện nhé.`,
          resultId: attempt.resultId,
          autoSend: true,
        },
      })
    );
  };

  const categories = useMemo(
    () => Array.from(new Set(exams.map((e) => e.category).filter(Boolean))),
    [exams]
  );
  const levels = useMemo(
    () => Array.from(new Set(exams.map((e) => e.level).filter(Boolean))),
    [exams]
  );

  const attemptByExamId = useMemo(() => {
    const map = new Map<number, HistoryItem>();
    for (const h of history) {
      if (!map.has(h.examId)) {
        map.set(h.examId, h);
      }
    }
    return map;
  }, [history]);

  const overviewStats = useMemo(() => {
    let passedCount = 0;
    let failedCount = 0;
    let pendingCount = 0;
    for (const exam of exams) {
      const attempt = attemptByExamId.get(exam.examId);
      if (attempt && isCompletedAttemptStatus(attempt.status)) {
        const { passed } = resolveAttemptMetrics(attempt);
        if (passed === true) passedCount += 1;
        else if (passed === false) failedCount += 1;
      } else {
        pendingCount += 1;
      }
    }
    return {
      total: exams.length,
      passedCount,
      failedCount,
      pendingCount,
    };
  }, [exams, attemptByExamId]);

  const matchesSearchAndLevel = useCallback(
    (e: Exam) => {
      const q = search.trim().toLowerCase();
      if (q) {
        const matchesTitle = e.title.toLowerCase().includes(q);
        const matchesCat = (e.category || '').toLowerCase().includes(q);
        if (!matchesTitle && !matchesCat) return false;
      }
      if (selectedLevel && e.level !== selectedLevel) return false;
      return true;
    },
    [search, selectedLevel]
  );

  const matchesStatus = useCallback(
    (e: Exam, filter: StatusFilter) => {
      if (filter === 'all') return true;
      const attempt = attemptByExamId.get(e.examId);
      const isCompleted = isCompletedAttemptStatus(attempt?.status);
      return filter === 'completed' ? isCompleted : !isCompleted;
    },
    [attemptByExamId]
  );

  const statusCounts = useMemo(() => {
    const scoped = exams.filter(
      (e) => matchesSearchAndLevel(e) && (!selectedCategory || e.category === selectedCategory)
    );
    let completed = 0;
    let notStarted = 0;
    for (const e of scoped) {
      const attempt = attemptByExamId.get(e.examId);
      if (isCompletedAttemptStatus(attempt?.status)) completed += 1;
      else notStarted += 1;
    }
    return {
      all: scoped.length,
      not_started: notStarted,
      completed,
    };
  }, [exams, matchesSearchAndLevel, selectedCategory, attemptByExamId]);

  const categoryCounts = useMemo(() => {
    const counts = new Map<string, number>();
    const scoped = exams.filter(
      (e) => matchesSearchAndLevel(e) && matchesStatus(e, statusFilter)
    );
    for (const e of scoped) {
      if (e.category) {
        counts.set(e.category, (counts.get(e.category) ?? 0) + 1);
      }
    }
    return { total: scoped.length, map: counts };
  }, [exams, matchesSearchAndLevel, matchesStatus, statusFilter]);

  const filteredExams = useMemo(() => {
    const list = exams.filter(
      (e) =>
        matchesSearchAndLevel(e) &&
        (!selectedCategory || e.category === selectedCategory) &&
        matchesStatus(e, statusFilter)
    );

    if (sortBy === 'duration_asc') {
      return [...list].sort((a, b) => a.timeLimit - b.timeLimit);
    }

    if (sortBy === 'score_asc') {
      const getSortWeight = (exam: Exam) => {
        const attempt = attemptByExamId.get(exam.examId);
        if (!attempt || !isCompletedAttemptStatus(attempt.status)) {
          return 1000 + (attempt?.status === 'In_Progress' ? -1 : 0);
        }
        const { percentage } = resolveAttemptMetrics(attempt);
        if (percentage !== null) return percentage;
        return attempt.maxScore > 0 ? (attempt.score / attempt.maxScore) * 100 : 0;
      };
      return [...list].sort((a, b) => getSortWeight(a) - getSortWeight(b));
    }

    return list;
  }, [exams, matchesSearchAndLevel, selectedCategory, matchesStatus, statusFilter, sortBy, attemptByExamId]);

  const hasActiveFilter = Boolean(
    search.trim() || statusFilter !== 'all' || selectedCategory || selectedLevel || sortBy !== 'newest'
  );

  const handleClearFilters = () => {
    setSearch('');
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams();
        const examId = prev.get('examId');
        const view = prev.get('view');
        if (examId) next.set('examId', examId);
        if (view) next.set('view', view);
        return next;
      },
      { replace: true }
    );
  };

  const displayCategories = useMemo(
    () => Array.from(new Set(filteredExams.map((e) => e.category))),
    [filteredExams]
  );

  const renderExamCard = (exam: Exam, showCategoryChip: boolean) => {
    const attempt = attemptByExamId.get(exam.examId);
    const isCompleted = isCompletedAttemptStatus(attempt?.status);
    const isInProgress = attempt?.status === 'In_Progress';
    const isStarting = startingId === exam.examId;
    const isHighlighted = highlightedExamId === exam.examId;
    const { percentage: pct, passed } = resolveAttemptMetrics(attempt);
    const statusBadge = getAttemptStatusBadge(attempt?.status);

    const scorePct =
      attempt && isCompleted
        ? Math.min(
            100,
            Math.max(
              0,
              Math.round(
                pct ?? (attempt.maxScore > 0 ? (attempt.score / attempt.maxScore) * 100 : 0)
              )
            )
          )
        : 0;

    const iconBoxClass = isCompleted
      ? passed === false
        ? 'bg-red-50 text-red-600'
        : 'bg-emerald-50 text-emerald-700'
      : isInProgress
        ? 'bg-amber-50 text-amber-700'
        : 'bg-primary-light text-primary';

    const scoreTextClass =
      passed === true
        ? 'text-emerald-700'
        : passed === false
          ? 'text-red-600'
          : 'text-slate-700';

    const scoreBarClass =
      passed === true
        ? 'bg-emerald-500'
        : passed === false
          ? 'bg-red-500'
          : 'bg-slate-400';

    return (
      <article
        key={exam.examId}
        id={`exam-${exam.examId}`}
        className={`qc-exams-card bg-surface-card border rounded-2xl p-5 flex flex-col gap-3.5 shadow-sm ${
          isHighlighted
            ? 'border-primary ring-2 ring-primary ring-offset-2 bg-primary-light/15 animate-pulse'
            : 'border-surface-border'
        }`}
      >
        {/* Top Icon + Single-line Status Badge */}
        <div className="flex items-center justify-between gap-2">
          <div className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 ${iconBoxClass}`}>
            <FileText size={21} aria-hidden="true" />
          </div>

          {isCompleted ? (
            passed === true ? (
              <Badge status="Passed" icon={<CheckCircle2 size={11} />} />
            ) : passed === false ? (
              <Badge status="Failed" icon={<XCircle size={11} />} />
            ) : (
              <Badge status={statusBadge} dot />
            )
          ) : isInProgress ? (
            <Badge status="In_Progress" dot>
              Đang thi
            </Badge>
          ) : (
            <Badge status="NotStarted">Chưa làm</Badge>
          )}
        </div>

        {/* Title & Metadata */}
        <div className="flex-1 flex flex-col">
          {showCategoryChip && exam.category && (
            <span className="self-start inline-flex items-center px-2 py-0.5 rounded-md bg-surface-muted text-slate-600 text-[11px] font-semibold mb-2">
              {exam.category}
            </span>
          )}

          <h3 className="text-[15px] font-extrabold text-slate-900 leading-snug line-clamp-2 min-h-[2.6rem]">
            {exam.title}
          </h3>

          <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-slate-500 mt-2">
            <span className="inline-flex items-center gap-1">
              <Clock size={12} aria-hidden="true" /> {exam.timeLimit} phút
            </span>
            <span className="text-slate-300" aria-hidden="true">
              ·
            </span>
            <span>{exam.level}</span>
          </div>

          {isCompleted && attempt ? (
            <div className="mt-auto pt-3.5">
              <div className="flex items-center justify-between text-xs font-bold mb-1.5">
                <span className={scoreTextClass}>
                  Điểm gần nhất: {attempt.score}/{attempt.maxScore}
                </span>
                <span className={`tabular-nums ${scoreTextClass}`}>{scorePct}%</span>
              </div>
              <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-500 ${scoreBarClass}`}
                  style={{ width: scorePct > 0 ? `${Math.max(scorePct, 4)}%` : '0%' }}
                />
              </div>
            </div>
          ) : exam.description ? (
            <p className="mt-auto pt-3 text-xs text-slate-500 line-clamp-2 leading-relaxed">
              {exam.description}
            </p>
          ) : null}
        </div>

        {/* Actions */}
        <div className="flex items-center gap-2 pt-1">
          <button
            type="button"
            disabled={isStarting}
            onClick={() =>
              isCompleted && attempt
                ? navigate(`/user/result/${attempt.resultId}`)
                : void handleStart(exam.examId)
            }
            className={`qc-exams-action flex-1 min-h-10 px-3 py-2 text-xs sm:text-[13px] font-bold rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 disabled:opacity-60 ${
              isCompleted
                ? 'bg-surface-muted hover:bg-primary-light hover:text-primary-dark text-slate-700 border border-surface-border/80'
                : isInProgress
                  ? 'bg-amber-600 text-white hover:bg-amber-700 shadow-sm'
                  : 'bg-primary text-white hover:bg-primary-dark shadow-sm shadow-primary/20'
            }`}
          >
            {isStarting
              ? 'Đang mở...'
              : isCompleted
                ? 'Xem kết quả'
                : isInProgress
                  ? 'Tiếp tục làm'
                  : 'Bắt đầu làm bài'}
          </button>

          {isCompleted && attempt && passed === false && (
            <button
              type="button"
              onClick={() => handleAskAiForExam(exam, attempt)}
              title="Nhờ Gia sư AI phân tích bài thi này"
              className="qc-exams-action min-h-10 px-3 py-2 rounded-xl bg-teal-50 hover:bg-teal-100 text-teal-800 border border-teal-200 text-xs font-bold inline-flex items-center gap-1.5 shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500/40"
            >
              <Sparkles size={13} aria-hidden="true" />
              <span>Hỏi AI</span>
            </button>
          )}
        </div>
      </article>
    );
  };

  return (
    <UserLayout>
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

        {/* Header + Summary Pills + Search */}
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <h1 className="text-2xl font-extrabold text-slate-900">Tất cả đề thi</h1>
            <p className="text-sm text-slate-600 mt-1">
              Khám phá và tham gia các bài thi theo từng chủ đề.
            </p>
            {!loading && !loadError && exams.length > 0 && (
              <div className="flex flex-wrap items-center gap-2 mt-3">
                <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-surface-card border border-surface-border text-xs font-semibold text-slate-700">
                  {overviewStats.total} đề sẵn có
                </span>
                {overviewStats.passedCount > 0 && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-700">
                    <CheckCircle2 size={12} aria-hidden="true" />
                    {overviewStats.passedCount} đạt
                  </span>
                )}
                {overviewStats.failedCount > 0 && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-red-50 border border-red-200 text-xs font-semibold text-red-700">
                    <XCircle size={12} aria-hidden="true" />
                    {overviewStats.failedCount} chưa đạt
                  </span>
                )}
                {overviewStats.pendingCount > 0 && (
                  <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-amber-50 border border-amber-200 text-xs font-semibold text-amber-800">
                    {overviewStats.pendingCount} chưa hoàn thành
                  </span>
                )}
              </div>
            )}
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
            {/* Search Box with Clear Button */}
            <div className="relative w-full sm:w-64">
              <label htmlFor={searchInputId} className="sr-only">
                Tìm kiếm đề thi theo tên hoặc chủ đề
              </label>
              <Search
                size={16}
                aria-hidden="true"
                className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500 pointer-events-none"
              />
              <input
                id={searchInputId}
                type="text"
                placeholder="Tìm kiếm đề thi..."
                value={search}
                onChange={(e) => {
                  const val = e.target.value;
                  setSearch(val);
                  updateFilterParam('q', val.trim());
                }}
                className="w-full h-10 pl-9 pr-9 bg-surface-card border border-surface-border rounded-xl text-sm text-slate-900 placeholder:text-slate-400 focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none transition-all shadow-sm"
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

            {/* Sort Selector */}
            {!loading && !loadError && exams.length > 1 && (
              <div className="relative">
                <label htmlFor={sortSelectId} className="sr-only">
                  Sắp xếp đề thi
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
                  className="h-10 pl-8 pr-8 bg-surface-card border border-surface-border rounded-xl text-xs font-semibold text-slate-700 focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none shadow-sm cursor-pointer"
                >
                  <option value="newest">Mới nhất</option>
                  <option value="score_asc">Điểm thấp trước</option>
                  <option value="duration_asc">Thời gian ngắn nhất</option>
                </select>
              </div>
            )}

            {/* View Mode Toggle */}
            {!loading && !loadError && categories.length > 1 && (
              <div
                role="group"
                aria-label="Chế độ hiển thị"
                className="inline-flex items-center p-1 rounded-xl bg-surface-card border border-surface-border shadow-sm self-start sm:self-auto"
              >
                <button
                  type="button"
                  onClick={() => updateFilterParam('view', '')}
                  aria-pressed={viewMode === 'grid'}
                  className={`inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg text-xs font-semibold transition-colors ${
                    viewMode === 'grid'
                      ? 'bg-primary text-white shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <LayoutGrid size={14} aria-hidden="true" />
                  <span>Lưới</span>
                </button>
                <button
                  type="button"
                  onClick={() => updateFilterParam('view', 'grouped')}
                  aria-pressed={viewMode === 'grouped'}
                  className={`inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg text-xs font-semibold transition-colors ${
                    viewMode === 'grouped'
                      ? 'bg-primary text-white shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Layers size={14} aria-hidden="true" />
                  <span>Chủ đề</span>
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Unified Filter Chips */}
        {!loading && !loadError && exams.length > 0 && (
          <div className="bg-surface-card border border-surface-border rounded-2xl p-4 shadow-sm flex flex-col gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-bold text-slate-500 uppercase tracking-wider mr-1">
                Trạng thái:
              </span>
              {(
                [
                  { key: 'all', label: 'Tất cả', count: statusCounts.all },
                  { key: 'not_started', label: 'Chưa làm', count: statusCounts.not_started },
                  { key: 'completed', label: 'Đã hoàn thành', count: statusCounts.completed },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => updateFilterParam('status', opt.key === 'all' ? '' : opt.key)}
                  className={`qc-exams-chip px-3 py-1.5 rounded-full text-xs font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 ${
                    statusFilter === opt.key
                      ? 'bg-primary text-white shadow-sm shadow-primary/25'
                      : 'bg-surface-muted text-slate-600 hover:bg-primary-light/70 hover:text-primary-dark'
                  }`}
                >
                  {opt.label} ({opt.count})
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

            {(categories.length > 1 || levels.length > 1) && (
              <div className="flex flex-wrap items-center gap-y-2 gap-x-4 pt-2.5 border-t border-slate-100">
                {categories.length > 1 && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-xs font-bold text-slate-500 uppercase tracking-wider mr-1">
                      Chủ đề:
                    </span>
                    <button
                      type="button"
                      onClick={() => updateFilterParam('cat', '')}
                      className={`qc-exams-chip px-3 py-1 rounded-full text-xs font-semibold ${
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
                        className={`qc-exams-chip px-3 py-1 rounded-full text-xs font-semibold ${
                          selectedCategory === cat
                            ? 'bg-primary text-white shadow-sm shadow-primary/25'
                            : 'bg-surface-muted text-slate-600 hover:bg-primary-light/70 hover:text-primary-dark'
                        }`}
                      >
                        {cat} ({categoryCounts.map.get(cat) ?? 0})
                      </button>
                    ))}
                  </div>
                )}

                {levels.length > 1 && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-xs font-bold text-slate-500 uppercase tracking-wider mr-1">
                      Độ khó:
                    </span>
                    <button
                      type="button"
                      onClick={() => updateFilterParam('level', '')}
                      className={`qc-exams-chip px-3 py-1 rounded-full text-xs font-semibold ${
                        selectedLevel === ''
                          ? 'bg-primary text-white shadow-sm shadow-primary/25'
                          : 'bg-surface-muted text-slate-600 hover:bg-primary-light/70 hover:text-primary-dark'
                      }`}
                    >
                      Tất cả
                    </button>
                    {levels.map((lvl) => (
                      <button
                        key={lvl}
                        type="button"
                        onClick={() =>
                          updateFilterParam('level', selectedLevel === lvl ? '' : lvl)
                        }
                        className={`qc-exams-chip px-3 py-1 rounded-full text-xs font-semibold ${
                          selectedLevel === lvl
                            ? 'bg-primary text-white shadow-sm shadow-primary/25'
                            : 'bg-surface-muted text-slate-600 hover:bg-primary-light/70 hover:text-primary-dark'
                        }`}
                      >
                        {lvl}
                      </button>
                    ))}
                  </div>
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
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 sm:gap-5">
            {[1, 2, 3, 4].map((j) => (
              <div
                key={j}
                className="bg-surface-card border border-surface-border rounded-2xl p-5 h-60 flex flex-col gap-4 animate-pulse"
              >
                <div className="flex items-center justify-between">
                  <div className="w-11 h-11 rounded-xl bg-slate-200" />
                  <div className="w-20 h-5 rounded-full bg-slate-200" />
                </div>
                <div className="w-16 h-4 rounded bg-slate-200" />
                <div className="w-4/5 h-5 rounded bg-slate-200" />
                <div className="w-1/2 h-3 rounded bg-slate-200 mt-auto" />
                <div className="w-full h-10 rounded-xl bg-slate-200" />
              </div>
            ))}
          </div>
        ) : loadError ? null : filteredExams.length === 0 ? (
          <div className="text-center py-16 px-4 bg-surface-card rounded-2xl border border-dashed border-surface-border">
            <LayoutGrid size={42} className="mx-auto text-slate-300 mb-3" aria-hidden="true" />
            <p className="text-slate-700 font-semibold text-sm">
              {exams.length === 0
                ? 'Hiện chưa có đề thi nào được mở.'
                : 'Không tìm thấy đề thi nào phù hợp với bộ lọc hiện tại.'}
            </p>
            {hasActiveFilter && (
              <button
                type="button"
                onClick={handleClearFilters}
                className="mt-3 inline-flex items-center gap-1.5 rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-white hover:bg-primary-dark transition-colors"
              >
                <RotateCcw size={13} aria-hidden="true" />
                Xóa bộ lọc
              </button>
            )}
          </div>
        ) : viewMode === 'grid' ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 sm:gap-5">
            {filteredExams.map((exam) => renderExamCard(exam, true))}
          </div>
        ) : (
          <div className="flex flex-col gap-9">
            {displayCategories.map((cat) => {
              const catExams = filteredExams.filter((e) => e.category === cat);
              if (catExams.length === 0) return null;

              return (
                <section key={cat} className="flex flex-col gap-4">
                  <div className="flex items-center gap-3">
                    <div className="h-7 w-1.5 bg-primary rounded-full" aria-hidden="true" />
                    <h2 className="text-lg sm:text-xl font-extrabold text-slate-900 tracking-tight">
                      {cat || 'Chung'}
                    </h2>
                    <Badge variant="primary">{catExams.length} bài</Badge>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 sm:gap-5">
                    {catExams.map((exam) => renderExamCard(exam, false))}
                  </div>
                </section>
              );
            })}
          </div>
        )}
      </div>
    </UserLayout>
  );
};

export default AllExams;
