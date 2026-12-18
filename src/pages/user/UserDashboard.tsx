import React, { useCallback, useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/auth-context';
import {
  examsApi,
  examResultsApi,
  getAttemptStatusBadge,
  isCompletedAttemptStatus,
  resolveAttemptMetrics,
  type UserExamItem,
} from '../../api/services';
import UserLayout from '../../layouts/UserLayout';
import { Badge, BreathingHeadline, Toast } from '../../components/ui';
import {
  Clock,
  FileText,
  ChevronLeft,
  ChevronRight,
  CheckCircle2,
  XCircle,
  AlertCircle,
  RefreshCw,
  Award,
  ArrowRight,
  Sparkles,
  Play,
  RotateCcw,
  CalendarClock,
  HelpCircle,
} from 'lucide-react';
import { formatVietnamDateTime } from '../../utils/examTime';
import './UserDashboard.css';

type Exam = UserExamItem;

interface HistoryItem {
  resultId: number;
  examId: number;
  title: string;
  category: string;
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
  status: string;
}

type ExamQuickFilter = 'all' | 'not_started' | 'needs_review';

const getGreetingPrefix = () => {
  const hour = new Date().getHours();
  if (hour >= 5 && hour < 12) return 'Chào buổi sáng';
  if (hour >= 12 && hour < 18) return 'Chào buổi chiều';
  return 'Chào buổi tối';
};

const getAttemptScoreStyle = (pct: number | null, passed: boolean | null) => {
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
    text: 'text-slate-700',
    bar: 'bg-slate-400',
  };
};

const getScoreTone = (score: number | null) => {
  if (score === null) {
    return {
      textClass: 'text-white/75',
      badgeClass: 'bg-white/10 text-white/80 border-white/15',
      stroke: 'rgba(255, 255, 255, 0.35)',
      label: 'Chưa có điểm',
    };
  }
  if (score >= 80) {
    return {
      textClass: 'text-emerald-300',
      badgeClass: 'bg-emerald-400/15 text-emerald-200 border-emerald-300/25',
      stroke: '#34d399',
      label: 'Xuất sắc',
    };
  }
  if (score >= 50) {
    return {
      textClass: 'text-sky-300',
      badgeClass: 'bg-sky-400/15 text-sky-200 border-sky-300/25',
      stroke: '#38bdf8',
      label: 'Khá ổn',
    };
  }
  return {
    textClass: 'text-amber-300',
    badgeClass: 'bg-amber-400/15 text-amber-200 border-amber-300/25',
    stroke: '#fbbf24',
    label: 'Cần ôn thêm',
  };
};

const useCountUp = (target: number, enabled: boolean, duration = 680) => {
  const [value, setValue] = useState(0);
  const prefersReducedMotion =
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  useEffect(() => {
    if (!enabled || prefersReducedMotion || target === 0) return;
    let rafId = 0;
    const start = performance.now();

    const tick = (now: number) => {
      const progress = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      setValue(Math.round(target * eased));
      if (progress < 1) {
        rafId = window.requestAnimationFrame(tick);
      }
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [target, enabled, duration, prefersReducedMotion]);

  if (!enabled || prefersReducedMotion || target === 0) return target;
  return value;
};

const UserDashboard: React.FC = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [exams, setExams] = useState<Exam[]>([]);
  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [unmasteredWrongCount, setUnmasteredWrongCount] = useState<number | null>(null);
  const [examFilter, setExamFilter] = useState<ExamQuickFilter>('all');
  const [scrollEdges, setScrollEdges] = useState({ left: false, right: false });
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [toast, setToast] = useState<{ message: string; variant: 'error' | 'info' } | null>(null);
  const [morphingExamId, setMorphingExamId] = useState<number | null>(null);
  const carouselRef = useRef<HTMLDivElement>(null);
  const prevBtnRef = useRef<HTMLButtonElement>(null);
  const nextBtnRef = useRef<HTMLButtonElement>(null);
  const lastNavDirectionRef = useRef<'prev' | 'next' | null>(null);
  const heroRef = useRef<HTMLElement>(null);

  const loadDashboard = useCallback(async (isMounted?: () => boolean) => {
    try {
      const [examsRes, historyRes, wrongRes] = await Promise.all([
        examsApi.getAll(),
        examResultsApi.getHistory(),
        examResultsApi.getWrongQuestions({ page: 1, pageSize: 1 }).catch(() => null),
      ]);
      if (isMounted && !isMounted()) return;
      const sorted = (examsRes.data as Exam[]).sort(
        (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      );
      setExams(sorted);
      setHistory(Array.isArray(historyRes.data) ? historyRes.data : []);
      const wrongCount = wrongRes?.data?.unmasteredCount;
      if (typeof wrongCount === 'number' && Number.isFinite(wrongCount)) {
        setUnmasteredWrongCount(Math.max(0, wrongCount));
      }
      setLoadError('');
    } catch (e) {
      console.error(e);
      if (isMounted && !isMounted()) return;
      setLoadError('Không thể tải dữ liệu bảng điều khiển. Vui lòng thử lại.');
    } finally {
      if (!isMounted || isMounted()) setLoading(false);
    }
  }, []);

  useEffect(() => {
    const handleWrongCountUpdated = (event: Event) => {
      const detail = (event as CustomEvent<{ unmasteredCount?: number }>).detail;
      if (typeof detail?.unmasteredCount === 'number' && Number.isFinite(detail.unmasteredCount)) {
        setUnmasteredWrongCount(Math.max(0, detail.unmasteredCount));
      }
    };
    window.addEventListener('quizchat:wrong-count-updated', handleWrongCountUpdated);
    return () => {
      window.removeEventListener('quizchat:wrong-count-updated', handleWrongCountUpdated);
    };
  }, []);

  useEffect(() => {
    let active = true;
    const run = async () => {
      await loadDashboard(() => active);
    };
    void run();
    return () => {
      active = false;
    };
  }, [loadDashboard]);

  const handleRetry = () => {
    setLoading(true);
    setLoadError('');
    void loadDashboard();
  };

  const navigateWithCardMorph = useCallback(
    (examId: number, to: string) => {
      const reduceMotion =
        typeof window.matchMedia === 'function' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      const docWithTransition = document as Document & {
        startViewTransition?: (cb: () => void) => { finished?: Promise<void> };
      };

      if (!reduceMotion && typeof docWithTransition.startViewTransition === 'function') {
        flushSync(() => setMorphingExamId(examId));
        try {
          const transition = docWithTransition.startViewTransition(() => {
            flushSync(() => {
              setMorphingExamId(null);
              navigate(to);
            });
          });
          void transition?.finished?.catch(() => undefined);
          return;
        } catch {
          setMorphingExamId(null);
        }
      }
      navigate(to);
    },
    [navigate]
  );

  const handleStart = (exam: Exam) => {
    const attempt = attemptByExamId.get(exam.examId);
    const attemptStatus = exam.attemptStatus ?? attempt?.status ?? null;
    const resultId = exam.resultId ?? attempt?.resultId ?? null;

    // Quy tắc 6.1: luôn ưu tiên attemptStatus trước availabilityStatus
    if (attemptStatus === 'In_Progress' && resultId) {
      navigateWithCardMorph(exam.examId, `/user/exam/${resultId}/${exam.examId}`);
      return;
    }
    if (isCompletedAttemptStatus(attemptStatus) && resultId) {
      navigate(`/user/result/${resultId}`);
      return;
    }
    navigateWithCardMorph(exam.examId, `/user/exams/${exam.examId}`);
  };

  const completedItems = history.filter((h) => isCompletedAttemptStatus(h.status));
  const availableExamIds = new Set(exams.map((e) => e.examId));
  const completedExamCount = new Set(
    completedItems.filter((h) => availableExamIds.has(h.examId)).map((h) => h.examId)
  ).size;
  const remainingExamCount = Math.max(0, exams.length - completedExamCount);
  const inProgressAttempt = history.find((h) => h.status === 'In_Progress') ?? null;

  const scoredPercentages = completedItems
    .map((h) => resolveAttemptMetrics(h).percentage)
    .filter((pct): pct is number => pct !== null);
  const avgScore =
    scoredPercentages.length > 0
      ? Math.round(
          scoredPercentages.reduce((acc, pct) => acc + pct, 0) /
            scoredPercentages.length
        )
      : null;
  const passedCount = completedItems.filter(
    (h) => resolveAttemptMetrics(h).passed === true
  ).length;
  const recentHistory = history.slice(0, 5);
  const progressWidth = exams.length
    ? Math.min(100, Math.round((completedExamCount / exams.length) * 100))
    : 0;

  const scoreTone = getScoreTone(avgScore);
  const animatedCompletedExams = useCountUp(completedExamCount, !loading);
  const animatedAvgScore = useCountUp(avgScore ?? 0, !loading && avgScore !== null);
  const animatedTotalAttempts = useCountUp(completedItems.length, !loading);

  const ringRadius = 24;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset =
    !loading && avgScore !== null
      ? ringCircumference * (1 - Math.min(100, Math.max(0, avgScore)) / 100)
      : ringCircumference;

  const handleStatsPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== 'mouse') return;
    const rect = e.currentTarget.getBoundingClientRect();
    e.currentTarget.style.setProperty('--mx', `${e.clientX - rect.left}px`);
    e.currentTarget.style.setProperty('--my', `${e.clientY - rect.top}px`);
  };

  const handleOpenAiWeaknessReview = () => {
    window.dispatchEvent(
      new CustomEvent('quizchat:open-tutor', {
        detail: {
          prompt: 'Phân tích điểm yếu của mình',
          autoSend: true,
        },
      })
    );
  };

  const handleAskAiForAttempt = (title: string, attempt: HistoryItem) => {
    window.dispatchEvent(
      new CustomEvent('quizchat:open-tutor', {
        detail: {
          prompt: `Phân tích giúp mình bài "${title}" (mình đạt ${attempt.score}/${attempt.maxScore}) và gợi ý cách cải thiện nhé.`,
          resultId: attempt.resultId,
          autoSend: true,
        },
      })
    );
  };

  const attemptByExamId = new Map<number, HistoryItem>();
  for (const h of history) {
    if (!attemptByExamId.has(h.examId)) {
      attemptByExamId.set(h.examId, h);
    }
  }

  const notStartedExamsCount = exams.filter((e) => {
    const attempt = attemptByExamId.get(e.examId);
    return !isCompletedAttemptStatus(attempt?.status);
  }).length;

  const needsReviewExamsCount = exams.filter((e) => {
    const attempt = attemptByExamId.get(e.examId);
    if (!attempt || !isCompletedAttemptStatus(attempt.status)) return false;
    const { percentage, passed } = resolveAttemptMetrics(attempt);
    return passed === false || (percentage !== null && percentage < 50);
  }).length;

  const filteredExams = exams.filter((e) => {
    if (examFilter === 'all') return true;
    const attempt = attemptByExamId.get(e.examId);
    const isCompleted = isCompletedAttemptStatus(attempt?.status);
    if (examFilter === 'not_started') return !isCompleted;
    if (!isCompleted || !attempt) return false;
    const { percentage, passed } = resolveAttemptMetrics(attempt);
    return passed === false || (percentage !== null && percentage < 50);
  });

  const syncCarouselEdges = useCallback(() => {
    const el = carouselRef.current;
    if (!el) {
      setScrollEdges({ left: false, right: false });
      return;
    }
    const maxScroll = Math.max(0, el.scrollWidth - el.clientWidth);
    const nextEdges = {
      left: el.scrollLeft > 8,
      right: maxScroll > 8 && el.scrollLeft < maxScroll - 8,
    };
    setScrollEdges(nextEdges);

    // Chuyển focus sang nút đối diện nếu nút vừa bấm bị disabled ở mép carousel
    const activeEl = document.activeElement;
    if (lastNavDirectionRef.current === 'prev' && !nextEdges.left && activeEl === prevBtnRef.current) {
      lastNavDirectionRef.current = null;
      if (nextEdges.right) nextBtnRef.current?.focus();
    } else if (
      lastNavDirectionRef.current === 'next' &&
      !nextEdges.right &&
      activeEl === nextBtnRef.current
    ) {
      lastNavDirectionRef.current = null;
      if (nextEdges.left) prevBtnRef.current?.focus();
    }
  }, []);

  useEffect(() => {
    const raf = window.requestAnimationFrame(syncCarouselEdges);
    const el = carouselRef.current;
    const observer =
      el && typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(() => syncCarouselEdges())
        : null;
    if (el && observer) observer.observe(el);
    window.addEventListener('resize', syncCarouselEdges);
    return () => {
      window.cancelAnimationFrame(raf);
      observer?.disconnect();
      window.removeEventListener('resize', syncCarouselEdges);
    };
  }, [syncCarouselEdges, filteredExams.length, loading]);

  const scrollCarousel = (direction: 'prev' | 'next') => {
    const el = carouselRef.current;
    if (!el) return;
    lastNavDirectionRef.current = direction;
    const distance = Math.max(280, Math.round(el.clientWidth * 0.75));
    const reduceMotion =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    el.scrollBy({
      left: direction === 'next' ? distance : -distance,
      behavior: reduceMotion ? 'auto' : 'smooth',
    });
  };

  const renderExamCard = (exam: Exam, key: string, slideIndex: number, totalSlides: number) => {
    const attempt = attemptByExamId.get(exam.examId);
    const resolvedStatus = exam.attemptStatus ?? attempt?.status ?? null;
    const isCompleted = isCompletedAttemptStatus(resolvedStatus);
    const isInProgress = resolvedStatus === 'In_Progress';
    const { percentage: pct, passed } = resolveAttemptMetrics(attempt);
    const statusBadge = getAttemptStatusBadge(resolvedStatus);
    const availability = exam.availabilityStatus || 'Open';
    const isAssignedExam = exam.accessMode === 'Assigned';
    const scorePct =
      attempt && isCompleted
        ? Math.min(
            100,
            Math.max(
              0,
              Math.round(pct ?? (attempt.maxScore > 0 ? (attempt.score / attempt.maxScore) * 100 : 0))
            )
          )
        : 0;
    const scoreStyle = getAttemptScoreStyle(pct, passed);

    const iconBoxClass = isCompleted
      ? passed === false
        ? 'bg-red-50 text-red-600'
        : 'bg-emerald-50 text-emerald-700'
      : isInProgress
        ? 'bg-amber-50 text-amber-700'
        : isAssignedExam && availability === 'Overdue'
          ? 'bg-red-50 text-red-600'
          : 'bg-primary-light text-primary';

    return (
      <article
        key={key}
        role="group"
        aria-roledescription="slide"
        aria-label={`${slideIndex + 1} / ${totalSlides}: ${exam.title}`}
        style={
          morphingExamId === exam.examId
            ? { viewTransitionName: 'exam-card-morph' }
            : undefined
        }
        className="w-[272px] sm:w-[288px] lg:w-[296px] shrink-0 snap-start bg-surface-card border border-surface-border rounded-[14px] p-5 flex flex-col gap-3 hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-md transition-all"
      >
        <div className="flex items-center justify-between gap-2">
          <div className={`w-10 h-10 rounded-lg flex items-center justify-center shrink-0 ${iconBoxClass}`}>
            <FileText size={20} aria-hidden="true" />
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
              Đang làm bài
            </Badge>
          ) : isAssignedExam && (availability === 'Upcoming' || availability === 'Overdue') ? (
            <Badge status={availability as 'Upcoming' | 'Overdue'} dot />
          ) : (
            <Badge status="NotStarted" />
          )}
        </div>

        <div className="flex-1 flex flex-col">
          <div className="flex flex-wrap items-center gap-1.5 mb-2">
            <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-surface-muted text-slate-600 text-[11px] font-semibold truncate max-w-[160px]">
              {exam.category || 'Chung'}
            </span>
            {isAssignedExam && <Badge status="Assigned" />}
          </div>

          <h3 className="text-sm font-bold text-slate-900 leading-snug line-clamp-2 min-h-[2.5rem]">
            {exam.title}
          </h3>

          {isCompleted && attempt ? (
            <div className="mt-3 pt-1">
              <div className="flex items-center justify-between text-xs font-bold mb-1">
                <span className={scoreStyle.text}>
                  Điểm gần nhất: {attempt.score}/{attempt.maxScore}
                </span>
                <span className={`tabular-nums ${scoreStyle.text}`}>{scorePct}%</span>
              </div>
              <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-500 ${scoreStyle.bar}`}
                  style={{ width: scorePct > 0 ? `${Math.max(scorePct, 4)}%` : '0%' }}
                />
              </div>
            </div>
          ) : exam.description ? (
            <p className="mt-2 text-xs text-slate-500 line-clamp-2 leading-relaxed min-h-[2.25rem]">
              {exam.description}
            </p>
          ) : (
            <p className="mt-2 text-xs text-slate-400 leading-relaxed min-h-[2.25rem]">
              {isInProgress
                ? 'Bạn đang làm dở bài thi này, nhấn tiếp tục để hoàn thành.'
                : 'Nhấn bắt đầu để xem hướng dẫn chi tiết và làm bài.'}
            </p>
          )}

          <div className="mt-auto pt-3 border-t border-slate-100 flex flex-col gap-1.5 text-xs text-slate-600">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 font-medium">
              <span className="inline-flex items-center gap-1">
                <Clock size={12} className="shrink-0 text-slate-500" aria-hidden="true" />
                <span>{exam.timeLimit} phút</span>
              </span>
              {exam.level && (
                <>
                  <span className="text-slate-300" aria-hidden="true">
                    ·
                  </span>
                  <span>{exam.level}</span>
                </>
              )}
              {typeof exam.questionCount === 'number' && exam.questionCount > 0 && (
                <>
                  <span className="text-slate-300" aria-hidden="true">
                    ·
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <HelpCircle size={11} className="shrink-0 text-slate-400" aria-hidden="true" />
                    <span>{exam.questionCount} câu</span>
                  </span>
                </>
              )}
            </div>

            {isAssignedExam && !isCompleted && !isInProgress && (exam.dueAt || exam.openAt) && (
              <div className="flex items-center gap-1.5 text-[11px]">
                <CalendarClock size={12} className="shrink-0 text-slate-500" aria-hidden="true" />
                {availability === 'Upcoming' && exam.openAt ? (
                  <span className="text-blue-700 font-semibold truncate">
                    Mở đề: {formatVietnamDateTime(exam.openAt)}
                  </span>
                ) : (
                  <span
                    className={`truncate ${
                      availability === 'Overdue' ? 'text-red-600 font-semibold' : 'text-slate-600'
                    }`}
                  >
                    Hạn nộp: {exam.dueAt ? formatVietnamDateTime(exam.dueAt) : 'Không giới hạn'}
                  </span>
                )}
              </div>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2 mt-1">
          <button
            type="button"
            onClick={() => handleStart(exam)}
            className={`qc-dash-card-btn exam-carousel-action flex-1 min-h-10 px-3 py-2 text-xs sm:text-sm font-semibold rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 disabled:opacity-60 ${
              isCompleted
                ? 'bg-white border border-surface-border text-slate-800 hover:border-primary/40 hover:bg-primary-light/50 hover:text-primary-dark shadow-sm'
                : isInProgress
                  ? 'bg-amber-600 hover:bg-amber-700 text-white shadow-sm'
                  : availability === 'Overdue'
                    ? 'bg-red-50 hover:bg-red-100 text-red-700 border border-red-200'
                    : 'bg-[#15803d] hover:bg-[#166534] text-white shadow-sm'
            }`}
          >
            {isCompleted
              ? 'Xem kết quả'
              : isInProgress
                ? 'Tiếp tục'
                : availability === 'Upcoming'
                  ? 'Xem lịch mở'
                  : availability === 'Overdue'
                    ? 'Quá hạn'
                    : 'Bắt đầu làm bài'}
          </button>

          {isCompleted && attempt && passed === false && (
            <button
              type="button"
              onClick={() => handleAskAiForAttempt(exam.title, attempt)}
              title="Nhờ Gia sư AI phân tích bài thi này"
              className="qc-dash-card-btn min-h-10 px-3 py-2 rounded-xl bg-teal-50 hover:bg-teal-100 text-teal-800 border border-teal-200 text-xs font-bold inline-flex items-center gap-1.5 shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500/40"
            >
              <Sparkles size={13} aria-hidden="true" />
              <span>Hỏi AI</span>
            </button>
          )}
        </div>
      </article>
    );
  };

  const displayName = user?.fullName?.split(' ').pop() ?? user?.username ?? 'bạn';
  const hasWrongQuestions = (unmasteredWrongCount ?? 0) > 0;
  const needsImprovement = (avgScore !== null && avgScore < 50) || hasWrongQuestions;

  const heroSubtitle = loading
    ? 'Đang tổng hợp dữ liệu học tập của bạn...'
    : inProgressAttempt
      ? `Bạn đang làm dở "${inProgressAttempt.title}" · còn ${remainingExamCount} đề chưa hoàn thành.`
      : exams.length === 0
        ? 'Hiện chưa có đề thi nào sẵn sàng cho bạn.'
        : remainingExamCount > 0
          ? `Hiện có ${exams.length} đề sẵn sàng (${remainingExamCount} đề chưa làm)${
              hasWrongQuestions ? ` và ${unmasteredWrongCount} câu sai cần ôn lại` : ''
            }.`
          : hasWrongQuestions
            ? `Bạn đã thử cả ${exams.length} đề — ôn lại ${unmasteredWrongCount} câu sai để kéo điểm trung bình vượt 50% nhé!`
            : needsImprovement
              ? `Bạn đã hoàn thành toàn bộ ${exams.length} đề — cùng AI phân tích các câu chưa đạt để cải thiện điểm số nhé!`
              : `Tuyệt vời! Bạn đã hoàn thành toàn bộ ${exams.length} đề thi hiện có với phong độ ổn định.`;

  return (
    <UserLayout>
      <div className="flex flex-col gap-6">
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

        {/* Hero Banner (compact with merged greeting + contextual CTA) */}
        <section
          ref={heroRef}
          aria-label="Tổng quan tiến độ học tập"
          className="qc-dash-hero rounded-2xl p-5 sm:p-7 flex flex-col lg:flex-row lg:items-center gap-6 lg:gap-8 shadow-lg"
        >
          <div aria-hidden="true" className="qc-dash-grid" />
          <div aria-hidden="true" className="qc-dash-orb" />

          <div className="flex-1 text-white relative z-10 min-w-0">
            <div className="inline-flex items-center gap-1.5 text-[11px] font-bold tracking-widest bg-white/15 px-3 py-1 rounded-full mb-2.5 uppercase border border-white/15">
              Theo dõi học tập
            </div>
            <BreathingHeadline
              as="h1"
              text={`${getGreetingPrefix()}, ${displayName}.`}
              containerRef={heroRef}
              className="text-2xl sm:text-[28px] leading-tight tracking-tight mb-2"
            />
            <p className="text-white/85 text-sm leading-relaxed mb-4 max-w-xl">
              {heroSubtitle}
            </p>
            <div className="flex flex-wrap items-center gap-2.5 sm:gap-3">
              {inProgressAttempt ? (
                <button
                  type="button"
                  onClick={() =>
                    navigate(`/user/exam/${inProgressAttempt.resultId}/${inProgressAttempt.examId}`)
                  }
                  className="qc-dash-cta-primary inline-flex items-center gap-2 px-5 py-2.5 bg-white text-primary text-sm font-bold rounded-xl shadow-md hover:shadow-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-sidebar"
                >
                  <Play size={14} fill="currentColor" aria-hidden="true" />
                  <span>Tiếp tục bài thi</span>
                  <ArrowRight size={15} className="qc-dash-cta-arrow" aria-hidden="true" />
                </button>
              ) : remainingExamCount > 0 ? (
                <button
                  type="button"
                  onClick={() => navigate('/user/exams?status=not_started')}
                  className="qc-dash-cta-primary inline-flex items-center gap-2 px-5 py-2.5 bg-white text-primary text-sm font-bold rounded-xl shadow-md hover:shadow-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-sidebar"
                >
                  <span>Làm đề tiếp theo</span>
                  <ArrowRight size={15} className="qc-dash-cta-arrow" aria-hidden="true" />
                </button>
              ) : hasWrongQuestions ? (
                <button
                  type="button"
                  onClick={() => navigate('/user/wrong-questions')}
                  className="qc-dash-cta-primary inline-flex items-center gap-2 px-5 py-2.5 bg-white text-primary text-sm font-bold rounded-xl shadow-md hover:shadow-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-sidebar"
                >
                  <RotateCcw size={15} aria-hidden="true" />
                  <span>Ôn tập {unmasteredWrongCount} câu sai</span>
                  <ArrowRight size={15} className="qc-dash-cta-arrow" aria-hidden="true" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => navigate('/user/exams')}
                  className="qc-dash-cta-primary inline-flex items-center gap-2 px-5 py-2.5 bg-white text-primary text-sm font-bold rounded-xl shadow-md hover:shadow-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-sidebar"
                >
                  <span>Khám phá đề thi</span>
                  <ArrowRight size={15} className="qc-dash-cta-arrow" aria-hidden="true" />
                </button>
              )}

              <button
                type="button"
                onClick={() => navigate('/user/history')}
                className="qc-dash-cta-secondary px-4 sm:px-5 py-2.5 bg-white/10 hover:bg-white/20 text-white border border-white/20 text-sm font-semibold rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
              >
                Lịch sử làm bài
              </button>

              {avgScore !== null && avgScore < 70 ? (
                <button
                  type="button"
                  onClick={handleOpenAiWeaknessReview}
                  className="qc-dash-cta-secondary inline-flex items-center gap-1.5 px-4 py-2.5 bg-emerald-300/15 hover:bg-emerald-300/25 text-emerald-100 border border-emerald-200/30 text-sm font-semibold rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                >
                  <Sparkles size={15} aria-hidden="true" />
                  <span>Phân tích cùng AI</span>
                </button>
              ) : completedItems.length > 0 && remainingExamCount > 0 ? (
                <button
                  type="button"
                  onClick={() => navigate('/user/wrong-questions')}
                  className="qc-dash-cta-secondary px-4 py-2.5 bg-white/10 hover:bg-white/20 text-white border border-white/20 text-sm font-semibold rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                >
                  Ôn tập câu sai
                </button>
              ) : null}
            </div>
          </div>

          <div
            onPointerMove={handleStatsPointerMove}
            className="qc-dash-stats bg-black/25 backdrop-blur-md rounded-2xl p-4 sm:p-5 w-full lg:w-80 shrink-0 relative z-10 text-white border border-white/15"
          >
            <div className="flex items-center justify-between gap-2 mb-3 relative z-10">
              <span className="text-[11px] font-bold tracking-widest text-white/80 uppercase">
                Thống kê thực tế
              </span>
              {avgScore !== null && (
                <span
                  className={`text-[10.5px] font-bold px-2 py-0.5 rounded-full border ${scoreTone.badgeClass}`}
                >
                  {scoreTone.label}
                </span>
              )}
            </div>

            <div className="flex justify-between text-xs mb-1.5 relative z-10">
              <span className="text-white/85 font-medium">Đề đã hoàn thành</span>
              <span className="font-bold tabular-nums">
                {animatedCompletedExams} / {exams.length} đề
              </span>
            </div>
            <div className="h-2 bg-white/15 rounded-full mb-3.5 overflow-hidden relative z-10">
              <div
                className="qc-dash-bar-fill h-full bg-emerald-400 rounded-full"
                style={{ width: `${progressWidth}%` }}
              />
            </div>

            <div className="flex items-center gap-3.5 mb-3 relative z-10">
              <div className="relative w-14 h-14 shrink-0 grid place-items-center">
                <svg viewBox="0 0 60 60" className="w-14 h-14 -rotate-90" aria-hidden="true">
                  <circle
                    cx="30"
                    cy="30"
                    r={ringRadius}
                    fill="none"
                    stroke="rgba(255, 255, 255, 0.16)"
                    strokeWidth="5"
                  />
                  <circle
                    cx="30"
                    cy="30"
                    r={ringRadius}
                    fill="none"
                    stroke={scoreTone.stroke}
                    strokeWidth="5"
                    strokeLinecap="round"
                    strokeDasharray={ringCircumference}
                    strokeDashoffset={ringOffset}
                    className="qc-dash-ring-progress"
                  />
                </svg>
                <span className={`absolute text-xs font-extrabold tabular-nums ${scoreTone.textClass}`}>
                  {avgScore !== null ? `${animatedAvgScore}%` : '--'}
                </span>
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-xs text-white/85 font-medium">Điểm trung bình</div>
                <div className="text-[11px] text-white/65 mt-0.5 truncate">
                  {scoredPercentages.length > 0
                    ? `Tính trên ${scoredPercentages.length} bài đã có điểm`
                    : 'Hoàn thành bài thi để xem điểm'}
                </div>
              </div>
            </div>

            <div className="flex flex-col gap-2 relative z-10">
              <div className="bg-white/10 rounded-xl px-3.5 py-2 flex items-center justify-between gap-2 border border-white/10">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-7 h-7 rounded-lg bg-emerald-400/20 flex items-center justify-center shrink-0">
                    <Award size={15} className="text-emerald-300" aria-hidden="true" />
                  </div>
                  <div className="flex flex-col min-w-0">
                    <span className="text-[11px] text-white/75 font-medium">Tổng lượt đã nộp</span>
                    <span className="text-sm font-extrabold tabular-nums leading-tight">
                      {animatedTotalAttempts} lượt
                    </span>
                  </div>
                </div>
                {completedItems.length > 0 && (
                  <span className="text-[11px] font-bold text-emerald-200 bg-emerald-400/15 border border-emerald-300/20 px-2 py-0.5 rounded-lg shrink-0 tabular-nums">
                    {passedCount} đạt
                  </span>
                )}
              </div>

              {hasWrongQuestions && (
                <button
                  type="button"
                  onClick={() => navigate('/user/wrong-questions')}
                  className="qc-dash-wrong-pill w-full bg-amber-400/15 hover:bg-amber-400/25 border border-amber-300/30 rounded-xl px-3.5 py-2 flex items-center justify-between gap-2 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300"
                >
                  <span className="inline-flex items-center gap-2 text-xs font-bold text-amber-200">
                    <span className="w-2 h-2 rounded-full bg-amber-300 shrink-0" aria-hidden="true" />
                    <span>{unmasteredWrongCount} câu sai cần ôn</span>
                  </span>
                  <span className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-100 shrink-0">
                    Ôn ngay <ArrowRight size={12} aria-hidden="true" />
                  </span>
                </button>
              )}
            </div>
          </div>
        </section>

        {/* Exams carousel */}
        <section
          aria-roledescription="carousel"
          aria-label="Đề thi sẵn có"
          className="flex flex-col gap-3.5"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2 sm:gap-3">
              <h2 className="text-lg font-bold text-slate-900">Đề thi sẵn có</h2>
              {!loading && exams.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Lọc nhanh đề thi">
                  {(
                    [
                      { key: 'all', label: `Tất cả (${exams.length})` },
                      { key: 'not_started', label: `Chưa làm (${notStartedExamsCount})` },
                      { key: 'needs_review', label: `Cần cải thiện (${needsReviewExamsCount})` },
                    ] as const
                  ).map((chip) => (
                    <button
                      key={chip.key}
                      type="button"
                      onClick={() => setExamFilter(chip.key)}
                      aria-pressed={examFilter === chip.key}
                      className={`qc-dash-chip px-2.5 py-1 rounded-full text-xs font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 ${
                        examFilter === chip.key
                          ? 'bg-primary text-white shadow-sm shadow-primary/25'
                          : 'bg-surface-muted text-slate-600 hover:bg-primary-light/70 hover:text-primary-dark'
                      }`}
                    >
                      {chip.label}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="flex items-center gap-2 ml-auto">
              <button
                type="button"
                onClick={() => navigate('/user/exams')}
                className="flex items-center gap-1 text-sm text-primary font-semibold hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 rounded-lg px-2 py-1"
              >
                Xem tất cả <ChevronRight size={15} aria-hidden="true" />
              </button>
            </div>
          </div>

          {loading ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {[1, 2, 3, 4].map((i) => (
                <div key={i} className="h-48 rounded-xl bg-slate-200/70 animate-pulse" />
              ))}
            </div>
          ) : exams.length === 0 ? (
            <div className="bg-surface-card border border-dashed border-surface-border rounded-2xl py-12 px-4 text-center">
              <FileText size={32} className="mx-auto text-slate-400 mb-2.5" aria-hidden="true" />
              <p className="text-sm font-semibold text-slate-700">Hiện chưa có đề thi nào sẵn có.</p>
              <p className="text-xs text-slate-500 mt-1">Vui lòng quay lại sau khi quản trị viên đăng đề thi mới.</p>
            </div>
          ) : filteredExams.length === 0 ? (
            <div className="bg-surface-card border border-dashed border-surface-border rounded-2xl py-10 px-4 text-center flex flex-col items-center gap-2.5">
              <CheckCircle2 size={30} className="text-primary/70" aria-hidden="true" />
              <p className="text-sm font-semibold text-slate-700">
                {examFilter === 'not_started'
                  ? 'Bạn đã thử toàn bộ các đề thi hiện có!'
                  : 'Tuyệt vời! Bạn không có đề nào dưới 50%.'}
              </p>
              <div className="flex flex-wrap justify-center gap-2 mt-1">
                <button
                  type="button"
                  onClick={() => setExamFilter('all')}
                  className="qc-dash-chip px-3.5 py-1.5 rounded-xl bg-primary-light text-primary-dark text-xs font-bold hover:bg-primary-light/80"
                >
                  Xem tất cả đề thi
                </button>
                {hasWrongQuestions && (
                  <button
                    type="button"
                    onClick={() => navigate('/user/wrong-questions')}
                    className="qc-dash-chip px-3.5 py-1.5 rounded-xl bg-primary text-white text-xs font-bold hover:bg-primary-dark"
                  >
                    Ôn tập {unmasteredWrongCount} câu sai
                  </button>
                )}
              </div>
            </div>
          ) : (
            <div
              className="qc-dash-carousel-wrap"
              data-fade-left={scrollEdges.left ? 'true' : 'false'}
              data-fade-right={scrollEdges.right ? 'true' : 'false'}
            >
              {(scrollEdges.left || scrollEdges.right) && (
                <div className="qc-dash-carousel-controls pointer-events-none absolute inset-y-0 left-1 right-1 sm:-left-3.5 sm:-right-3.5 z-20 flex items-center justify-between pb-2">
                  <button
                    ref={prevBtnRef}
                    type="button"
                    disabled={!scrollEdges.left}
                    onClick={() => scrollCarousel('prev')}
                    aria-label="Xem các đề trước"
                    className="qc-dash-carousel-nav pointer-events-auto w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-slate-800/75 hover:bg-slate-900/90 text-white border border-white/25 shadow-lg backdrop-blur-sm flex items-center justify-center disabled:opacity-30 disabled:pointer-events-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
                  >
                    <ChevronLeft size={18} aria-hidden="true" />
                  </button>
                  <button
                    ref={nextBtnRef}
                    type="button"
                    disabled={!scrollEdges.right}
                    onClick={() => scrollCarousel('next')}
                    aria-label="Xem các đề tiếp theo"
                    className="qc-dash-carousel-nav pointer-events-auto w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-slate-800/75 hover:bg-slate-900/90 text-white border border-white/25 shadow-lg backdrop-blur-sm flex items-center justify-center disabled:opacity-30 disabled:pointer-events-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
                  >
                    <ChevronRight size={18} aria-hidden="true" />
                  </button>
                </div>
              )}

              <div
                ref={carouselRef}
                role="group"
                aria-label="Danh sách đề thi"
                onScroll={syncCarouselEdges}
                className="qc-dash-carousel flex items-stretch gap-4 overflow-x-auto snap-x snap-mandatory pb-2"
              >
                {filteredExams.map((exam, idx) =>
                  renderExamCard(exam, `exam-${exam.examId}`, idx, filteredExams.length)
                )}
              </div>
            </div>
          )}
        </section>

        {/* Recent results */}
        {recentHistory.length > 0 && (
          <section aria-label="Kết quả gần đây" className="flex flex-col gap-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-lg font-bold text-slate-900">Kết quả gần đây</h2>
              <button
                type="button"
                onClick={() => navigate('/user/history')}
                className="flex items-center gap-1 text-sm text-primary font-semibold hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 rounded-lg px-2 py-1"
              >
                Xem toàn bộ lịch sử <ChevronRight size={15} aria-hidden="true" />
              </button>
            </div>
            <div className="bg-surface-card border border-surface-border rounded-xl overflow-hidden divide-y divide-surface-border shadow-sm">
              {recentHistory.map((item) => {
                const isCompleted = isCompletedAttemptStatus(item.status);
                const { percentage: pct, passed } = resolveAttemptMetrics(item);
                const statusBadge = getAttemptStatusBadge(item.status);
                const scoreStyle = getAttemptScoreStyle(pct, passed);
                const scorePct = isCompleted
                  ? Math.min(
                      100,
                      Math.max(
                        0,
                        Math.round(pct ?? (item.maxScore > 0 ? (item.score / item.maxScore) * 100 : 0))
                      )
                    )
                  : 0;

                const iconWrapClass = !isCompleted || passed === null
                  ? item.status === 'Expired'
                    ? 'bg-red-50 text-red-600'
                    : 'bg-amber-50 text-amber-600'
                  : passed
                    ? 'bg-emerald-50 text-emerald-600'
                    : 'bg-red-50 text-red-600';

                return (
                  <div
                    key={item.resultId}
                    className="qc-dash-recent-row flex items-center gap-2 sm:gap-3 px-4 sm:px-5 py-3"
                  >
                    <button
                      type="button"
                      onClick={() =>
                        isCompleted
                          ? navigate(`/user/result/${item.resultId}`)
                          : navigate(`/user/exam/${item.resultId}/${item.examId}`)
                      }
                      className="flex-1 min-w-0 text-left flex items-center gap-3.5 rounded-xl py-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
                    >
                      <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${iconWrapClass}`}>
                        {!isCompleted || passed === null ? (
                          <Clock size={17} aria-hidden="true" />
                        ) : passed ? (
                          <CheckCircle2 size={17} aria-hidden="true" />
                        ) : (
                          <XCircle size={17} aria-hidden="true" />
                        )}
                      </div>

                      <div className="flex-1 min-w-0">
                        <div className="text-sm font-semibold text-slate-900 truncate">{item.title}</div>
                        <div className="text-xs text-slate-500 mt-0.5 flex items-center gap-1.5">
                          <span>
                            {item.submitTime
                              ? new Date(item.submitTime).toLocaleDateString('vi-VN')
                              : item.status === 'Expired'
                                ? 'Hết giờ'
                                : 'Đang làm...'}
                          </span>
                          {item.category && (
                            <>
                              <span className="text-slate-300" aria-hidden="true">·</span>
                              <span className="truncate font-medium text-slate-600">{item.category}</span>
                            </>
                          )}
                        </div>
                      </div>

                      <div className="text-right shrink-0 min-w-[96px]">
                        <div className={`text-sm sm:text-base font-extrabold tabular-nums ${isCompleted ? scoreStyle.text : 'text-slate-800'}`}>
                          {item.score ?? '--'}/{item.maxScore}
                        </div>
                        {isCompleted && (
                          <div className="h-[3px] w-20 ml-auto rounded-full bg-slate-100 overflow-hidden my-1">
                            <div
                              className={`h-full rounded-full ${scoreStyle.bar}`}
                              style={{ width: scorePct > 0 ? `${Math.max(scorePct, 4)}%` : '0%' }}
                            />
                          </div>
                        )}
                        <div className="mt-0.5 flex flex-wrap items-center gap-1.5 justify-end">
                          {item.status !== 'Submitted' && (
                            <Badge status={statusBadge} size="sm" dot />
                          )}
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
                    </button>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {isCompleted && passed === false && (
                        <button
                          type="button"
                          onClick={() => handleAskAiForAttempt(item.title, item)}
                          title="Nhờ Gia sư AI phân tích bài thi này"
                          className="qc-dash-recent-ai qc-dash-card-btn inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-teal-50 hover:bg-teal-100 text-teal-800 border border-teal-200 text-xs font-bold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500/40"
                        >
                          <Sparkles size={12} aria-hidden="true" />
                          <span className="hidden sm:inline">Hỏi AI</span>
                        </button>
                      )}
                      <button
                        type="button"
                        aria-label={`Xem chi tiết ${item.title}`}
                        onClick={() =>
                          isCompleted
                            ? navigate(`/user/result/${item.resultId}`)
                            : navigate(`/user/exam/${item.resultId}/${item.examId}`)
                        }
                        className="w-7 h-7 rounded-lg flex items-center justify-center text-slate-400 hover:text-primary hover:bg-primary-light/60 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
                      >
                        <ChevronRight size={16} aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}
      </div>
    </UserLayout>
  );
};

export default UserDashboard;
