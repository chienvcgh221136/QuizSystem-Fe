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
import {
  computeClockOffsetMs,
  formatCountdown,
  formatVietnamDateTime,
  getServerNowMs,
} from '../../utils/examTime';
import UserLayout from '../../layouts/UserLayout';
import { Badge, Toast } from '../../components/ui';
import {
  Clock,
  FileText,
  CalendarClock,
  Search,
  LayoutGrid,
  Layers,
  CheckCircle2,
  XCircle,
  AlertCircle,
  RefreshCw,
  RotateCcw,
  Sparkles,
  Play,
  X,
  ArrowUpDown,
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
  const autoTabResolvedRef = useRef(false);
  const initialSearchParamsRef = useRef(searchParams);
  const searchInputId = useId();
  const sortSelectId = useId();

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

  const handleClearFilters = () => {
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

    const iconBoxClass = isCompleted
      ? passed === false
        ? 'bg-red-50 text-red-600'
        : 'bg-emerald-50 text-emerald-700'
      : isInProgress
        ? 'bg-amber-50 text-amber-700'
        : isAssignedExam && availability === 'Overdue'
          ? 'bg-red-50 text-red-600'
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
          ) : isAssignedExam ? (
            <Badge
              status={(availability as 'Open' | 'Upcoming' | 'Overdue' | 'Cancelled') || 'Open'}
              dot
            />
          ) : (
            <Badge status="NotStarted">Chưa làm</Badge>
          )}
        </div>

        {/* Title & Metadata */}
        <div className="flex-1 flex flex-col">
          <div className="flex flex-wrap items-center gap-1.5 mb-2">
            {showCategoryChip && exam.category && (
              <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-surface-muted text-slate-600 text-[11px] font-semibold">
                {exam.category}
              </span>
            )}
            {exam.accessMode === 'Assigned' && activeTab === 'all' && <Badge status="Assigned" />}
          </div>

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

          {isAssignedExam && (activeTab === 'assigned' || (!isCompleted && !isInProgress && (exam.openAt || exam.dueAt))) && (
            <div className="mt-2.5 pt-2 border-t border-slate-100 text-xs text-slate-600 flex flex-col gap-1">
              <div>
                Mở đề:{' '}
                <strong className="text-slate-800">
                  {exam.openAt ? formatVietnamDateTime(exam.openAt) : 'Mở ngay'}
                </strong>
              </div>
              <div>
                Hạn nộp:{' '}
                <strong
                  className={
                    availability === 'Overdue' && !isCompleted && !isInProgress
                      ? 'text-red-600'
                      : 'text-slate-800'
                  }
                >
                  {exam.dueAt ? formatVietnamDateTime(exam.dueAt) : 'Không giới hạn'}
                </strong>
              </div>
              {upcomingSeconds > 0 && (
                <div className="text-blue-700 font-bold tabular-nums mt-0.5">
                  Mở sau: {formatCountdown(upcomingSeconds)}
                </div>
              )}
            </div>
          )}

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
          ) : exam.description && activeTab === 'all' ? (
            <p className="mt-auto pt-3 text-xs text-slate-500 line-clamp-2 leading-relaxed">
              {exam.description}
            </p>
          ) : null}
        </div>

        {/* Actions */}
        <div className="flex items-center gap-2 pt-1">
          <button
            type="button"
            onClick={() => handleStart(exam)}
            className={`qc-exams-action flex-1 min-h-10 px-3 py-2 text-xs sm:text-[13px] font-bold rounded-xl inline-flex items-center justify-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 disabled:opacity-60 ${
              isCompleted
                ? 'bg-surface-muted hover:bg-primary-light hover:text-primary-dark text-slate-700 border border-surface-border/80'
                : isInProgress
                  ? 'bg-amber-600 text-white hover:bg-amber-700 shadow-sm'
                  : isAssignedExam && availability === 'Overdue'
                    ? 'bg-red-50 text-red-700 hover:bg-red-100 border border-red-200'
                    : isAssignedExam && availability === 'Upcoming'
                      ? 'bg-blue-50 text-blue-700 hover:bg-blue-100 border border-blue-200'
                      : 'bg-primary text-white hover:bg-primary-dark shadow-sm shadow-primary/20'
            }`}
          >
            {isCompleted ? (
              'Xem kết quả'
            ) : isInProgress ? (
              <>
                <Play size={13} fill="currentColor" aria-hidden="true" />
                Tiếp tục làm bài
              </>
            ) : isAssignedExam && availability === 'Upcoming' ? (
              'Xem lịch mở đề'
            ) : isAssignedExam && availability === 'Overdue' ? (
              'Xem chi tiết (Quá hạn)'
            ) : (
              'Xem thông tin & Làm bài'
            )}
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

        {/* Header + Primary Tabs + Search */}
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <h1 className="text-2xl font-extrabold text-slate-900">Đề thi</h1>
            <p className="text-sm text-slate-600 mt-1">
              {activeTab === 'assigned'
                ? 'Theo dõi các bài thi được giao cho bạn hoặc nhóm của bạn kèm giờ mở đề và hạn nộp.'
                : 'Khám phá và tham gia tất cả bài thi bạn có quyền truy cập theo từng chủ đề.'}
            </p>
            {!loading && !loadError && sourceExams.length > 0 && (
              <div className="flex flex-wrap items-center gap-2 mt-3">
                <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-surface-card border border-surface-border text-xs font-semibold text-slate-700">
                  {overviewStats.total} đề {activeTab === 'assigned' ? 'được giao' : 'sẵn có'}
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
                placeholder={activeTab === 'assigned' ? 'Tìm đề được giao...' : 'Tìm kiếm đề thi...'}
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
            {!loading && !loadError && sourceExams.length > 1 && (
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

            {/* View Mode Toggle (chỉ hiện trên tab Tất cả khi có nhiều chủ đề) */}
            {activeTab === 'all' && !loading && !loadError && categories.length > 1 && (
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

            <button
              type="button"
              onClick={handleRetry}
              className="h-10 px-3 rounded-xl bg-surface-card border border-surface-border text-slate-700 hover:bg-surface-muted inline-flex items-center justify-center shrink-0"
              title="Làm mới danh sách"
              aria-label="Làm mới danh sách"
            >
              <RefreshCw size={15} className={loading ? 'animate-spin' : ''} aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Primary Tabs: Được giao vs Tất cả đề */}
        <div
          role="tablist"
          aria-label="Phân loại danh sách đề thi"
          className="inline-flex items-center gap-1 p-1.5 rounded-2xl bg-surface-card border border-surface-border shadow-sm self-start"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'assigned'}
            onClick={() => handleSelectTab('assigned')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all ${
              activeTab === 'assigned'
                ? 'bg-primary text-white shadow-sm shadow-primary/25'
                : 'text-slate-600 hover:text-slate-900 hover:bg-surface-muted'
            }`}
          >
            <CalendarClock size={15} aria-hidden="true" />
            <span>Được giao</span>
            <span
              className={`px-2 py-0.5 rounded-full text-[11px] font-extrabold tabular-nums ${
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

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'all'}
            onClick={() => handleSelectTab('all')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all ${
              activeTab === 'all'
                ? 'bg-primary text-white shadow-sm shadow-primary/25'
                : 'text-slate-600 hover:text-slate-900 hover:bg-surface-muted'
            }`}
          >
            <FileText size={15} aria-hidden="true" />
            <span>Tất cả đề</span>
            <span
              className={`px-2 py-0.5 rounded-full text-[11px] font-extrabold tabular-nums ${
                activeTab === 'all'
                  ? 'bg-white/20 text-white'
                  : 'bg-slate-100 text-slate-600'
              }`}
            >
              {exams.length}
            </span>
          </button>
        </div>

        {/* Unified Filter Chips */}
        {!loading && !loadError && sourceExams.length > 0 && (
          <div className="bg-surface-card border border-surface-border rounded-2xl p-4 shadow-sm flex flex-col gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-bold text-slate-500 uppercase tracking-wider mr-1">
                {activeTab === 'assigned' ? 'Lịch thi:' : 'Trạng thái:'}
              </span>

              {activeTab === 'assigned'
                ? (
                    [
                      { key: 'all', label: 'Tất cả', count: assignedScheduleCounts.all },
                      { key: 'open', label: 'Đang mở', count: assignedScheduleCounts.open },
                      { key: 'upcoming', label: 'Sắp mở', count: assignedScheduleCounts.upcoming },
                      { key: 'overdue', label: 'Quá hạn', count: assignedScheduleCounts.overdue },
                      { key: 'completed', label: 'Đã hoàn thành', count: assignedScheduleCounts.completed },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.key}
                      type="button"
                      onClick={() => updateFilterParam('schedule', opt.key === 'all' ? '' : opt.key)}
                      className={`qc-exams-chip px-3 py-1.5 rounded-full text-xs font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 ${
                        scheduleFilter === opt.key
                          ? 'bg-primary text-white shadow-sm shadow-primary/25'
                          : 'bg-surface-muted text-slate-600 hover:bg-primary-light/70 hover:text-primary-dark'
                      }`}
                    >
                      {opt.label} ({opt.count})
                    </button>
                  ))
                : (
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
            {activeTab === 'assigned' ? (
              <CalendarClock size={42} className="mx-auto text-slate-300 mb-3" aria-hidden="true" />
            ) : (
              <LayoutGrid size={42} className="mx-auto text-slate-300 mb-3" aria-hidden="true" />
            )}
            <p className="text-slate-700 font-semibold text-sm">
              {sourceExams.length === 0
                ? activeTab === 'assigned'
                  ? 'Bạn chưa có đề thi nào được giao.'
                  : 'Hiện chưa có đề thi nào được mở.'
                : 'Không tìm thấy đề thi nào phù hợp với bộ lọc hiện tại.'}
            </p>
            {activeTab === 'assigned' && sourceExams.length === 0 && exams.length > 0 && (
              <button
                type="button"
                onClick={() => handleSelectTab('all')}
                className="mt-3 inline-flex items-center gap-1.5 rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-white hover:bg-primary-dark transition-colors"
              >
                <FileText size={13} aria-hidden="true" />
                Xem tất cả đề công khai ({exams.length})
              </button>
            )}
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
        ) : activeTab === 'assigned' || viewMode === 'grid' ? (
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
