import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  examsApi,
  examResultsApi,
  getAttemptStatusBadge,
  isCompletedAttemptStatus,
  resolveAttemptMetrics,
  type UserExamItem,
} from '../../api/services';
import { computeClockOffsetMs, getServerNowMs } from '../../utils/examTime';
import UserLayout from '../../layouts/UserLayout';
import { SearchableCategoryFilter, Toast } from '../../components/ui';
import { ExamCardSkeleton, SubjectIcon } from '../../components/user/available-exams';
import '../../components/user/available-exams/AvailableExamsSection.css';
import { ExamOverviewStrip, StudentExamGridCard } from '../../components/user/exams';
import {
  AlertCircle,
  ArrowDownWideNarrow,
  CalendarClock,
  ChevronDown,
  FileText,
  Layers,
  LayoutGrid,
  RefreshCw,
  RotateCcw,
  Search,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import './AllExams.css';

type Exam = UserExamItem;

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

type PrimaryTab = 'assigned' | 'all';
type StatusFilter = 'all' | 'not_started' | 'completed';
type AssignedScheduleFilter = 'all' | 'open' | 'upcoming' | 'overdue' | 'completed';
type SortMode = 'newest' | 'score_asc' | 'duration_asc';
type ViewMode = 'grid' | 'grouped';

const AllExams: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const [exams, setExams] = useState<Exam[]>([]);
  const [assignedExams, setAssignedExams] = useState<Exam[]>([]);
  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [search, setSearch] = useState(() => searchParams.get('q') ?? '');
  const [highlightedExamId, setHighlightedExamId] = useState<number | null>(null);
  const [toast, setToast] = useState<{ message: string; variant: 'error' | 'info' } | null>(null);
  const [clockOffsetMs, setClockOffsetMs] = useState(0);
  const [tickNowMs, setTickNowMs] = useState(() => Date.now());
  const [showAdvancedFilters, setShowAdvancedFilters] = useState(() => {
    const hasInitialAdvanced = Boolean(searchParams.get('cat') || searchParams.get('level'));
    if (hasInitialAdvanced) return true;
    if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
      return window.matchMedia('(min-width: 768px)').matches;
    }
    return true;
  });

  const autoTabResolvedRef = useRef(false);
  const initialSearchParamsRef = useRef(searchParams);
  const searchDebounceRef = useRef<number | null>(null);
  const searchInputId = useId();
  const sortSelectId = useId();
  const advancedFiltersId = useId();

  const rawTab = searchParams.get('tab');
  const activeTab: PrimaryTab = rawTab === 'assigned' ? 'assigned' : 'all';

  const rawStatus = searchParams.get('status');
  const statusFilter: StatusFilter =
    rawStatus === 'not_started' || rawStatus === 'completed' ? rawStatus : 'all';

  const rawSchedule = searchParams.get('schedule');
  const scheduleFilter: AssignedScheduleFilter =
    rawSchedule === 'open' ||
    rawSchedule === 'upcoming' ||
    rawSchedule === 'overdue' ||
    rawSchedule === 'completed'
      ? rawSchedule
      : 'all';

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

  const handleSearchChange = (val: string) => {
    setSearch(val);
    if (searchDebounceRef.current !== null) {
      window.clearTimeout(searchDebounceRef.current);
    }
    searchDebounceRef.current = window.setTimeout(() => {
      updateFilterParam('q', val.trim());
    }, 200);
  };

  useEffect(() => {
    return () => {
      if (searchDebounceRef.current !== null) {
        window.clearTimeout(searchDebounceRef.current);
      }
    };
  }, []);

  const handleSelectTab = useCallback(
    (nextTab: PrimaryTab) => {
      autoTabResolvedRef.current = true;
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          next.set('tab', nextTab);
          if (nextTab === 'assigned') {
            next.delete('status');
            next.delete('view');
          } else {
            next.delete('schedule');
          }
          return next;
        },
        { replace: true }
      );
    },
    [setSearchParams]
  );

  const fetchData = useCallback(
    async (isMounted?: () => boolean) => {
      try {
        const [examsRes, assignedRes, historyRes] = await Promise.all([
          examsApi.getAll(),
          examsApi.getAll({ assignedOnly: true }),
          examResultsApi.getHistory(),
        ]);
        if (isMounted && !isMounted()) return;

        const allList = (Array.isArray(examsRes.data) ? examsRes.data : []).sort(
          (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
        );
        const assignedList = (Array.isArray(assignedRes.data) ? assignedRes.data : []).sort(
          (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
        );
        const historyList: HistoryItem[] = Array.isArray(historyRes.data) ? historyRes.data : [];

        setExams(allList);
        setAssignedExams(assignedList);
        setHistory(historyList);
        setLoadError('');

        const firstServerTime =
          assignedList.find((e) => e.serverTime)?.serverTime ??
          allList.find((e) => e.serverTime)?.serverTime;
        if (firstServerTime) {
          const offset = computeClockOffsetMs(firstServerTime);
          setClockOffsetMs(offset);
          setTickNowMs(getServerNowMs(offset));
        }

        // Nếu người dùng vào /user/exams mặc định (không truyền query cụ thể) và có đề được giao chưa hoàn thành -> ưu tiên mở tab Được giao
        if (!autoTabResolvedRef.current) {
          autoTabResolvedRef.current = true;
          const initialParams = initialSearchParamsRef.current;
          const hasExplicitQuery =
            initialParams.has('tab') ||
            initialParams.has('examId') ||
            initialParams.has('status') ||
            initialParams.has('cat') ||
            initialParams.has('level') ||
            initialParams.has('q');

          if (!hasExplicitQuery && assignedList.length > 0) {
            const histMap = new Map<number, HistoryItem>();
            for (const h of historyList) {
              if (!histMap.has(h.examId)) histMap.set(h.examId, h);
            }
            const hasPendingAssigned = assignedList.some((e) => {
              const status = e.attemptStatus ?? histMap.get(e.examId)?.status ?? null;
              return !isCompletedAttemptStatus(status);
            });
            if (hasPendingAssigned) {
              setSearchParams(
                (prev) => {
                  if (prev.has('tab')) return prev;
                  const next = new URLSearchParams(prev);
                  next.set('tab', 'assigned');
                  return next;
                },
                { replace: true }
              );
            }
          }
        }
      } catch (e) {
        console.error(e);
        if (isMounted && !isMounted()) return;
        setLoadError('Không thể tải danh sách đề thi. Vui lòng thử lại.');
      } finally {
        if (!isMounted || isMounted()) setLoading(false);
      }
    },
    [setSearchParams]
  );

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
    const interval = window.setInterval(() => {
      setTickNowMs(getServerNowMs(clockOffsetMs));
    }, 1000);
    return () => window.clearInterval(interval);
  }, [clockOffsetMs]);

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

  const attemptByExamId = useMemo(() => {
    const map = new Map<number, HistoryItem>();
    for (const h of history) {
      if (!map.has(h.examId)) {
        map.set(h.examId, h);
      }
    }
    return map;
  }, [history]);

  const resolveExamState = useCallback(
    (exam: Exam) => {
      const attempt = attemptByExamId.get(exam.examId);
      const attemptStatus = exam.attemptStatus ?? attempt?.status ?? null;
      const resultId = exam.resultId ?? attempt?.resultId ?? null;
      const isInProgress = attemptStatus === 'In_Progress' && Boolean(resultId);
      const isCompleted = isCompletedAttemptStatus(attemptStatus) && Boolean(resultId);

      let availability = exam.availabilityStatus || 'Open';
      if (!isInProgress && !isCompleted) {
        if (availability === 'Upcoming' && exam.openAt) {
          const openMs = Date.parse(exam.openAt);
          if (Number.isFinite(openMs) && tickNowMs >= openMs) {
            availability = 'Open';
          }
        }
        if (availability === 'Open' && exam.dueAt) {
          const dueMs = Date.parse(exam.dueAt);
          if (Number.isFinite(dueMs) && tickNowMs >= dueMs) {
            availability = 'Overdue';
          }
        }
      }

      return { attempt, attemptStatus, resultId, isInProgress, isCompleted, availability };
    },
    [attemptByExamId, tickNowMs]
  );

  const handleStart = (exam: Exam) => {
    const { isInProgress, isCompleted, resultId } = resolveExamState(exam);

    // Quy tắc 6.1: luôn ưu tiên attemptStatus trước availabilityStatus
    if (isInProgress && resultId) {
      navigate(`/user/exam/${resultId}/${exam.examId}`);
      return;
    }
    if (isCompleted && resultId) {
      navigate(`/user/result/${resultId}`);
      return;
    }
    // Chưa có lượt thi -> chuyển sang trang thông tin & xác nhận trước khi làm bài
    navigate(`/user/exams/${exam.examId}`);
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

  const pendingAssignedCount = useMemo(() => {
    return assignedExams.filter((exam) => !resolveExamState(exam).isCompleted).length;
  }, [assignedExams, resolveExamState]);

  const sourceExams = activeTab === 'assigned' ? assignedExams : exams;

  const categories = useMemo(
    () => Array.from(new Set(sourceExams.map((e) => e.category).filter(Boolean))),
    [sourceExams]
  );
  const levels = useMemo(
    () => Array.from(new Set(sourceExams.map((e) => e.level).filter(Boolean))),
    [sourceExams]
  );

  const overviewStats = useMemo(() => {
    let passedCount = 0;
    let failedCount = 0;
    let pendingCount = 0;
    for (const exam of sourceExams) {
      const { attempt, isCompleted } = resolveExamState(exam);
      if (isCompleted && attempt) {
        const { passed } = resolveAttemptMetrics(attempt);
        if (passed === true) passedCount += 1;
        else if (passed === false) failedCount += 1;
      } else if (!isCompleted) {
        pendingCount += 1;
      }
    }
    return {
      total: sourceExams.length,
      passedCount,
      failedCount,
      pendingCount,
    };
  }, [sourceExams, resolveExamState]);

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

  const matchesAllTabStatus = useCallback(
    (e: Exam, filter: StatusFilter) => {
      if (filter === 'all') return true;
      const { isCompleted } = resolveExamState(e);
      return filter === 'completed' ? isCompleted : !isCompleted;
    },
    [resolveExamState]
  );

  const matchesAssignedSchedule = useCallback(
    (e: Exam, filter: AssignedScheduleFilter) => {
      if (filter === 'all') return true;
      const { isInProgress, isCompleted, availability } = resolveExamState(e);
      if (filter === 'completed') return isCompleted;
      if (isInProgress || isCompleted) return false;
      if (filter === 'open') return availability === 'Open';
      if (filter === 'upcoming') return availability === 'Upcoming';
      if (filter === 'overdue') return availability === 'Overdue';
      return true;
    },
    [resolveExamState]
  );

  const statusCounts = useMemo(() => {
    const scoped = exams.filter(
      (e) => matchesSearchAndLevel(e) && (!selectedCategory || e.category === selectedCategory)
    );
    let completed = 0;
    let notStarted = 0;
    for (const e of scoped) {
      if (resolveExamState(e).isCompleted) completed += 1;
      else notStarted += 1;
    }
    return {
      all: scoped.length,
      not_started: notStarted,
      completed,
    };
  }, [exams, matchesSearchAndLevel, selectedCategory, resolveExamState]);

  const assignedScheduleCounts = useMemo(() => {
    const scoped = assignedExams.filter(
      (e) => matchesSearchAndLevel(e) && (!selectedCategory || e.category === selectedCategory)
    );
    let open = 0;
    let upcoming = 0;
    let overdue = 0;
    let completed = 0;
    for (const e of scoped) {
      const { isInProgress, isCompleted, availability } = resolveExamState(e);
      if (isCompleted) {
        completed += 1;
      } else if (!isInProgress) {
        if (availability === 'Open') open += 1;
        else if (availability === 'Upcoming') upcoming += 1;
        else if (availability === 'Overdue') overdue += 1;
      }
    }
    return {
      all: scoped.length,
      open,
      upcoming,
      overdue,
      completed,
    };
  }, [assignedExams, matchesSearchAndLevel, selectedCategory, resolveExamState]);

  const categoryCounts = useMemo(() => {
    const counts = new Map<string, number>();
    const scoped = sourceExams.filter(
      (e) =>
        matchesSearchAndLevel(e) &&
        (activeTab === 'assigned'
          ? matchesAssignedSchedule(e, scheduleFilter)
          : matchesAllTabStatus(e, statusFilter))
    );
    for (const e of scoped) {
      if (e.category) {
        counts.set(e.category, (counts.get(e.category) ?? 0) + 1);
      }
    }
    return { total: scoped.length, map: counts };
  }, [
    sourceExams,
    matchesSearchAndLevel,
    activeTab,
    matchesAssignedSchedule,
    scheduleFilter,
    matchesAllTabStatus,
    statusFilter,
  ]);

  const filteredExams = useMemo(() => {
    const list = sourceExams.filter(
      (e) =>
        matchesSearchAndLevel(e) &&
        (!selectedCategory || e.category === selectedCategory) &&
        (activeTab === 'assigned'
          ? matchesAssignedSchedule(e, scheduleFilter)
          : matchesAllTabStatus(e, statusFilter))
    );

    if (sortBy === 'duration_asc') {
      return [...list].sort((a, b) => a.timeLimit - b.timeLimit);
    }

    if (sortBy === 'score_asc') {
      const getSortWeight = (exam: Exam) => {
        const { attempt, isCompleted, isInProgress } = resolveExamState(exam);
        if (!attempt || !isCompleted) {
          return 1000 + (isInProgress ? -1 : 0);
        }
        const { percentage } = resolveAttemptMetrics(attempt);
        if (percentage !== null) return percentage;
        return attempt.maxScore > 0 ? (attempt.score / attempt.maxScore) * 100 : 0;
      };
      return [...list].sort((a, b) => getSortWeight(a) - getSortWeight(b));
    }

    return list;
  }, [
    sourceExams,
    matchesSearchAndLevel,
    selectedCategory,
    activeTab,
    matchesAssignedSchedule,
    scheduleFilter,
    matchesAllTabStatus,
    statusFilter,
    sortBy,
    resolveExamState,
  ]);

  const hasActiveFilter = Boolean(
    search.trim() ||
      (activeTab === 'assigned' ? scheduleFilter !== 'all' : statusFilter !== 'all') ||
      selectedCategory ||
      selectedLevel ||
      sortBy !== 'newest'
  );

  const activeAdvancedCount = Number(Boolean(selectedCategory)) + Number(Boolean(selectedLevel));
  const hasAdvancedOptions = categories.length > 1 || levels.length > 1;

  const handleClearFilters = () => {
    if (searchDebounceRef.current !== null) {
      window.clearTimeout(searchDebounceRef.current);
    }
    setSearch('');
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams();
        const tab = prev.get('tab');
        const examId = prev.get('examId');
        const view = prev.get('view');
        if (tab) next.set('tab', tab);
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
    const { attempt, attemptStatus, isInProgress, isCompleted, availability } =
      resolveExamState(exam);
    const isHighlighted = highlightedExamId === exam.examId;
    const { percentage: pct, passed } = resolveAttemptMetrics(attempt);
    const statusBadge = getAttemptStatusBadge(attemptStatus);
    const isAssignedExam = exam.accessMode === 'Assigned' || activeTab === 'assigned';

    const upcomingSeconds =
      isAssignedExam && !isInProgress && !isCompleted && availability === 'Upcoming' && exam.openAt
        ? Math.max(0, Math.ceil((Date.parse(exam.openAt) - tickNowMs) / 1000))
        : 0;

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
      <StudentExamGridCard
        key={exam.examId}
        exam={exam}
        attempt={attempt}
        isCompleted={isCompleted}
        isInProgress={isInProgress}
        passed={passed}
        statusBadge={statusBadge}
        availability={availability}
        isAssignedExam={isAssignedExam}
        activeTab={activeTab}
        showCategoryChip={showCategoryChip}
        isHighlighted={isHighlighted}
        upcomingSeconds={upcomingSeconds}
        scorePct={scorePct}
        scoreTextClass={scoreTextClass}
        scoreBarClass={scoreBarClass}
        onStart={handleStart}
        onAskAi={attempt ? () => handleAskAiForExam(exam, attempt) : undefined}
      />
    );
  };

  return (
    <UserLayout>
      <div className="flex flex-col gap-5 pb-14 sm:pb-0">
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

        {/* 1. Header & Compact Overview */}
        <section
          aria-label="Tổng quan đề thi"
          className="qc-exams-header px-5 py-4 sm:px-6 sm:py-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4"
        >
          <div className="relative z-10 min-w-0">
            <h1 className="text-2xl sm:text-[26px] font-extrabold text-[#172033] tracking-[-0.025em] leading-tight">
              Đề thi
            </h1>
            <p className="text-xs sm:text-sm text-slate-600 mt-1 max-w-xl leading-relaxed">
              {activeTab === 'assigned'
                ? 'Theo dõi các bài thi được giao cho bạn hoặc nhóm của bạn kèm giờ mở đề và hạn nộp.'
                : 'Khám phá, luyện tập và theo dõi tiến độ học tập của bạn.'}
            </p>
          </div>

          {!loading && !loadError && (
            <div className="relative z-10 shrink-0">
              <ExamOverviewStrip
                total={overviewStats.total}
                passedCount={overviewStats.passedCount}
                failedCount={overviewStats.failedCount}
                pendingCount={overviewStats.pendingCount}
                isAssignedScope={activeTab === 'assigned'}
              />
            </div>
          )}
        </section>

        {/* 2. Exam Source Tabs (Scope Switcher: Tất cả đề vs Được giao) */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div
            role="tablist"
            aria-label="Phạm vi danh sách đề thi"
            className="inline-flex items-center gap-1 p-1 rounded-2xl bg-surface-card border border-surface-border shadow-sm"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'all'}
              onClick={() => handleSelectTab('all')}
              className={`qc-exams-tab inline-flex items-center gap-2 min-h-[38px] px-4 py-1.5 rounded-xl text-xs sm:text-[13px] font-bold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/45 ${
                activeTab === 'all'
                  ? 'bg-primary text-white shadow-sm shadow-primary/25'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100/80'
              }`}
            >
              <FileText size={15} aria-hidden="true" />
              <span>Tất cả đề</span>
              <span
                className={`inline-flex items-center justify-center min-w-[22px] h-5 px-1.5 rounded-full text-[11px] font-extrabold tabular-nums ${
                  activeTab === 'all'
                    ? 'bg-white/20 text-white'
                    : 'bg-slate-100 text-slate-600'
                }`}
              >
                {exams.length}
              </span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'assigned'}
              onClick={() => handleSelectTab('assigned')}
              className={`qc-exams-tab inline-flex items-center gap-2 min-h-[38px] px-4 py-1.5 rounded-xl text-xs sm:text-[13px] font-bold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/45 ${
                activeTab === 'assigned'
                  ? 'bg-primary text-white shadow-sm shadow-primary/25'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100/80'
              }`}
            >
              <CalendarClock size={15} aria-hidden="true" />
              <span>Được giao</span>
              <span
                className={`inline-flex items-center justify-center min-w-[22px] h-5 px-2 rounded-full text-[11px] font-extrabold tabular-nums ${
                  activeTab === 'assigned'
                    ? 'bg-white/20 text-white'
                    : pendingAssignedCount > 0
                      ? 'bg-amber-100 text-amber-800'
                      : 'bg-slate-100 text-slate-600'
                }`}
              >
                {pendingAssignedCount > 0 ? `${pendingAssignedCount} cần làm` : assignedExams.length}
              </span>
            </button>
          </div>

          {!loading && !loadError && sourceExams.length > 0 && (
            <p className="text-xs font-semibold text-slate-500 tabular-nums">
              Hiển thị <strong className="text-[#172033]">{filteredExams.length}</strong> /{' '}
              {sourceExams.length} đề thi
            </p>
          )}
        </div>

        {/* 3. Unified Toolbar & Filter Panel */}
        <div className="bg-surface-card border border-surface-border rounded-2xl p-3.5 sm:p-4 shadow-sm flex flex-col gap-3">
          {/* Toolbar Row: Search (largest) + Sort + View Mode + Refresh */}
          <div className="flex flex-col md:flex-row md:items-center gap-2.5">
            {/* Search */}
            <div className="relative flex-1 min-w-0">
              <label htmlFor={searchInputId} className="sr-only">
                Tìm kiếm đề thi theo tên hoặc chủ đề
              </label>
              <Search
                size={16}
                aria-hidden="true"
                className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
              />
              <input
                id={searchInputId}
                name="exam-search"
                type="text"
                placeholder={
                  activeTab === 'assigned'
                    ? 'Tìm đề thi được giao theo tên hoặc chủ đề...'
                    : 'Tìm kiếm đề thi theo tên hoặc môn học...'
                }
                value={search}
                onChange={(e) => handleSearchChange(e.target.value)}
                className="w-full h-10 pl-10 pr-9 bg-surface-bg border border-surface-border rounded-xl text-sm text-[#172033] placeholder:text-slate-400 focus:bg-white focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none transition-all"
              />
              {search && (
                <button
                  type="button"
                  aria-label="Xóa từ khóa tìm kiếm"
                  onClick={() => {
                    if (searchDebounceRef.current !== null) {
                      window.clearTimeout(searchDebounceRef.current);
                    }
                    setSearch('');
                    updateFilterParam('q', '');
                  }}
                  className="absolute right-2 top-1/2 -translate-y-1/2 w-6 h-6 rounded-full flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-slate-200/70 transition-colors"
                >
                  <X size={14} aria-hidden="true" />
                </button>
              )}
            </div>

            {/* Right Controls: Sort + View Mode + Refresh */}
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {!loading && !loadError && sourceExams.length > 1 && (
                <div className="relative flex-1 sm:flex-none min-w-[165px]">
                  <label htmlFor={sortSelectId} className="sr-only">
                    Sắp xếp đề thi
                  </label>
                  <ArrowDownWideNarrow
                    size={15}
                    aria-hidden="true"
                    className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500 pointer-events-none"
                  />
                  <select
                    id={sortSelectId}
                    name="exam-sort"
                    value={sortBy}
                    onChange={(e) =>
                      updateFilterParam('sort', e.target.value === 'newest' ? '' : e.target.value)
                    }
                    className="w-full h-10 pl-9 pr-8 bg-surface-bg hover:bg-white border border-surface-border rounded-xl text-xs font-semibold text-slate-700 focus:bg-white focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none cursor-pointer transition-colors"
                  >
                    <option value="newest">Mới nhất</option>
                    <option value="score_asc">Điểm thấp trước</option>
                    <option value="duration_asc">Thời gian ngắn nhất</option>
                  </select>
                </div>
              )}

              {/* View Mode Toggle (Grid vs Chủ đề) */}
              {activeTab === 'all' && !loading && !loadError && categories.length > 1 && (
                <div
                  role="group"
                  aria-label="Chế độ hiển thị"
                  className="inline-flex items-center p-1 rounded-xl bg-surface-bg border border-surface-border"
                >
                  <button
                    type="button"
                    onClick={() => updateFilterParam('view', '')}
                    aria-pressed={viewMode === 'grid'}
                    className={`qc-exams-tab inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg text-xs font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 ${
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
                    className={`qc-exams-tab inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg text-xs font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 ${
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

              {/* Refresh Secondary Button */}
              <button
                type="button"
                onClick={handleRetry}
                disabled={loading}
                className="qc-exams-action h-10 w-10 rounded-xl bg-surface-bg hover:bg-primary-light/60 hover:border-primary/40 hover:text-primary-dark border border-surface-border text-slate-600 inline-flex items-center justify-center shrink-0 disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
                title="Làm mới danh sách đề thi"
                aria-label="Làm mới danh sách đề thi"
              >
                <RefreshCw
                  size={15}
                  className={loading ? 'animate-spin text-primary' : ''}
                  aria-hidden="true"
                />
              </button>
            </div>
          </div>

          {/* Filter Panel: Status Pill Tabs + Collapsible Advanced Toggle + Clear Filters */}
          {!loading && !loadError && sourceExams.length > 0 && (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2.5 pt-3 border-t border-slate-100">
                <div
                  className="flex flex-wrap items-center gap-1.5"
                  role="group"
                  aria-label={activeTab === 'assigned' ? 'Lọc theo lịch thi' : 'Lọc theo trạng thái'}
                >
                  <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider mr-1">
                    {activeTab === 'assigned' ? 'Lịch thi:' : 'Trạng thái:'}
                  </span>

                  {activeTab === 'assigned'
                    ? (
                        [
                          { key: 'all', label: 'Tất cả', count: assignedScheduleCounts.all },
                          { key: 'open', label: 'Đang mở', count: assignedScheduleCounts.open },
                          { key: 'upcoming', label: 'Sắp mở', count: assignedScheduleCounts.upcoming },
                          { key: 'overdue', label: 'Quá hạn', count: assignedScheduleCounts.overdue },
                          {
                            key: 'completed',
                            label: 'Đã hoàn thành',
                            count: assignedScheduleCounts.completed,
                          },
                        ] as const
                      ).map((opt) => {
                        const isActive = scheduleFilter === opt.key;
                        return (
                          <button
                            key={opt.key}
                            type="button"
                            aria-pressed={isActive}
                            onClick={() =>
                              updateFilterParam('schedule', opt.key === 'all' ? '' : opt.key)
                            }
                            className={`qc-exams-chip inline-flex items-center gap-1.5 min-h-[32px] px-3 py-1 rounded-full text-xs font-semibold border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 ${
                              isActive
                                ? 'bg-primary text-white border-primary shadow-sm shadow-primary/20'
                                : 'bg-surface-bg text-slate-600 border-surface-border hover:border-primary/35 hover:text-primary-dark hover:bg-primary-light/40'
                            }`}
                          >
                            <span>{opt.label}</span>
                            <span
                              className={`inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded-full text-[10.5px] font-bold tabular-nums ${
                                isActive ? 'bg-white/20 text-white' : 'bg-slate-200/75 text-slate-600'
                              }`}
                            >
                              {opt.count}
                            </span>
                          </button>
                        );
                      })
                    : (
                        [
                          { key: 'all', label: 'Tất cả', count: statusCounts.all },
                          { key: 'not_started', label: 'Chưa làm', count: statusCounts.not_started },
                          { key: 'completed', label: 'Đã hoàn thành', count: statusCounts.completed },
                        ] as const
                      ).map((opt) => {
                        const isActive = statusFilter === opt.key;
                        return (
                          <button
                            key={opt.key}
                            type="button"
                            aria-pressed={isActive}
                            onClick={() =>
                              updateFilterParam('status', opt.key === 'all' ? '' : opt.key)
                            }
                            className={`qc-exams-chip inline-flex items-center gap-1.5 min-h-[32px] px-3 py-1 rounded-full text-xs font-semibold border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 ${
                              isActive
                                ? 'bg-primary text-white border-primary shadow-sm shadow-primary/20'
                                : 'bg-surface-bg text-slate-600 border-surface-border hover:border-primary/35 hover:text-primary-dark hover:bg-primary-light/40'
                            }`}
                          >
                            <span>{opt.label}</span>
                            <span
                              className={`inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded-full text-[10.5px] font-bold tabular-nums ${
                                isActive ? 'bg-white/20 text-white' : 'bg-slate-200/75 text-slate-600'
                              }`}
                            >
                              {opt.count}
                            </span>
                          </button>
                        );
                      })}
                </div>

                <div className="flex items-center gap-2 ml-auto">
                  {hasAdvancedOptions && (
                    <button
                      type="button"
                      aria-expanded={showAdvancedFilters}
                      aria-controls={advancedFiltersId}
                      onClick={() => setShowAdvancedFilters((prev) => !prev)}
                      className={`qc-exams-chip inline-flex items-center gap-1.5 min-h-[32px] px-3 py-1 rounded-xl border text-xs font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 ${
                        showAdvancedFilters || activeAdvancedCount > 0
                          ? 'bg-primary-light/70 text-primary-dark border-primary/30'
                          : 'bg-surface-bg text-slate-600 border-surface-border hover:border-primary/35 hover:text-primary-dark'
                      }`}
                    >
                      <SlidersHorizontal size={13} aria-hidden="true" />
                      <span>Bộ lọc</span>
                      {activeAdvancedCount > 0 && (
                        <span className="inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded-full bg-primary text-white text-[10.5px] font-bold tabular-nums">
                          {activeAdvancedCount}
                        </span>
                      )}
                      <ChevronDown
                        size={13}
                        aria-hidden="true"
                        className={`transition-transform duration-200 ${
                          showAdvancedFilters ? 'rotate-180' : ''
                        }`}
                      />
                    </button>
                  )}

                  {hasActiveFilter && (
                    <button
                      type="button"
                      onClick={handleClearFilters}
                      className="inline-flex items-center gap-1 min-h-[32px] px-2.5 py-1 rounded-xl text-xs font-semibold text-primary-dark hover:bg-primary-light/60 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
                    >
                      <RotateCcw size={13} aria-hidden="true" />
                      <span>Xóa bộ lọc</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Collapsible Advanced Filters: Chủ đề & Độ khó */}
              {hasAdvancedOptions && showAdvancedFilters && (
                <div
                  id={advancedFiltersId}
                  className="flex flex-wrap items-center gap-y-2.5 gap-x-5 pt-3 border-t border-slate-100"
                >
                  {categories.length > 1 && (
                    <SearchableCategoryFilter
                      key={activeTab}
                      categories={categories}
                      selectedCategory={selectedCategory}
                      totalCount={categoryCounts.total}
                      categoryCounts={categoryCounts.map}
                      onSelect={(cat) => updateFilterParam('cat', cat)}
                    />
                  )}

                  {levels.length > 1 && (
                    <div
                      className="flex flex-wrap items-center gap-1.5"
                      role="group"
                      aria-label="Lọc theo độ khó"
                    >
                      <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider mr-1">
                        Độ khó:
                      </span>
                      <button
                        type="button"
                        aria-pressed={selectedLevel === ''}
                        onClick={() => updateFilterParam('level', '')}
                        className={`qc-exams-chip min-h-[30px] px-3 py-1 rounded-full text-xs font-semibold border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 ${
                          selectedLevel === ''
                            ? 'bg-primary text-white border-primary shadow-sm shadow-primary/20'
                            : 'bg-surface-bg text-slate-600 border-surface-border hover:border-primary/35 hover:text-primary-dark hover:bg-primary-light/40'
                        }`}
                      >
                        Tất cả
                      </button>
                      {levels.map((lvl) => {
                        const isLevelActive = selectedLevel === lvl;
                        return (
                          <button
                            key={lvl}
                            type="button"
                            aria-pressed={isLevelActive}
                            onClick={() =>
                              updateFilterParam('level', isLevelActive ? '' : lvl)
                            }
                            className={`qc-exams-chip min-h-[30px] px-3 py-1 rounded-full text-xs font-semibold border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 ${
                              isLevelActive
                                ? 'bg-primary text-white border-primary shadow-sm shadow-primary/20'
                                : 'bg-surface-bg text-slate-600 border-surface-border hover:border-primary/35 hover:text-primary-dark hover:bg-primary-light/40'
                            }`}
                          >
                            {lvl}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </div>

        {/* 4. Error State */}
        {loadError && (
          <div
            role="alert"
            className="bg-surface-card border border-red-200/80 rounded-2xl py-10 px-5 text-center flex flex-col items-center gap-2.5 shadow-sm"
          >
            <div className="w-11 h-11 rounded-xl bg-red-50 text-red-600 flex items-center justify-center">
              <AlertCircle size={22} aria-hidden="true" />
            </div>
            <p className="text-sm sm:text-base font-bold text-[#172033]">
              Không thể tải danh sách đề thi
            </p>
            <p className="text-xs sm:text-sm text-slate-500 max-w-sm">{loadError}</p>
            <button
              type="button"
              onClick={handleRetry}
              className="qc-exams-action mt-1 inline-flex items-center gap-1.5 min-h-[40px] rounded-xl bg-primary px-4 py-2 text-xs sm:text-[13px] font-bold text-white hover:bg-primary-dark shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/45"
            >
              <RefreshCw size={14} aria-hidden="true" />
              <span>Thử lại</span>
            </button>
          </div>
        )}

        {/* 5. Content States: Loading Skeleton / Empty / Grid View / Topic View */}
        {loading ? (
          <ExamCardSkeleton count={6} />
        ) : loadError ? null : filteredExams.length === 0 ? (
          <div className="text-center py-14 px-5 bg-surface-card rounded-2xl border border-dashed border-surface-border flex flex-col items-center gap-2.5">
            <div className="w-12 h-12 rounded-2xl bg-slate-100 text-slate-400 flex items-center justify-center">
              {activeTab === 'assigned' ? (
                <CalendarClock size={24} aria-hidden="true" />
              ) : search.trim() ? (
                <Search size={24} aria-hidden="true" />
              ) : (
                <LayoutGrid size={24} aria-hidden="true" />
              )}
            </div>
            <p className="text-[#172033] font-bold text-sm sm:text-base">
              {sourceExams.length === 0
                ? activeTab === 'assigned'
                  ? 'Bạn chưa có đề thi nào được giao.'
                  : 'Hiện chưa có đề thi nào được mở.'
                : search.trim()
                  ? `Không tìm thấy đề thi nào khớp với "${search.trim()}".`
                  : 'Không tìm thấy đề thi nào phù hợp với bộ lọc hiện tại.'}
            </p>
            <p className="text-xs sm:text-sm text-slate-500 max-w-md">
              {sourceExams.length === 0
                ? activeTab === 'assigned'
                  ? 'Khi giảng viên hoặc quản trị viên giao đề cho bạn, đề sẽ xuất hiện tại đây.'
                  : 'Vui lòng quay lại sau khi có đề thi mới được phát hành.'
                : 'Thử thay đổi từ khóa tìm kiếm hoặc xóa bộ lọc để xem toàn bộ đề thi.'}
            </p>

            <div className="flex flex-wrap justify-center gap-2 mt-1.5">
              {activeTab === 'assigned' && sourceExams.length === 0 && exams.length > 0 && (
                <button
                  type="button"
                  onClick={() => handleSelectTab('all')}
                  className="qc-exams-action inline-flex items-center gap-1.5 min-h-[40px] rounded-xl bg-primary px-4 py-2 text-xs sm:text-[13px] font-semibold text-white hover:bg-primary-dark shadow-sm"
                >
                  <FileText size={14} aria-hidden="true" />
                  <span>Xem tất cả đề công khai ({exams.length})</span>
                </button>
              )}
              {hasActiveFilter && (
                <button
                  type="button"
                  onClick={handleClearFilters}
                  className="qc-exams-action inline-flex items-center gap-1.5 min-h-[40px] rounded-xl bg-primary px-4 py-2 text-xs sm:text-[13px] font-semibold text-white hover:bg-primary-dark shadow-sm"
                >
                  <RotateCcw size={14} aria-hidden="true" />
                  <span>Xóa bộ lọc</span>
                </button>
              )}
            </div>
          </div>
        ) : activeTab === 'assigned' || viewMode === 'grid' ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {filteredExams.map((exam) => renderExamCard(exam, true))}
          </div>
        ) : (
          <div className="flex flex-col gap-8">
            {displayCategories.map((cat) => {
              const catExams = filteredExams.filter((e) => e.category === cat);
              if (catExams.length === 0) return null;

              return (
                <section key={cat || 'default'} className="flex flex-col gap-4">
                  <div className="flex items-center gap-3">
                    <SubjectIcon
                      category={cat}
                      size={18}
                      className="!w-9 !h-9 !rounded-xl"
                    />
                    <div className="flex items-center gap-2.5 min-w-0">
                      <h2 className="text-base sm:text-lg font-extrabold text-[#172033] tracking-tight truncate">
                        {cat || 'Chung'}
                      </h2>
                      <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-surface-card border border-surface-border text-xs font-bold text-slate-600 tabular-nums shrink-0">
                        {catExams.length} đề
                      </span>
                    </div>
                    <div className="hidden sm:block flex-1 h-px bg-slate-200/75" aria-hidden="true" />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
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
