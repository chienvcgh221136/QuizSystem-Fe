import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/auth-context';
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
  ChevronRight,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  Award,
} from 'lucide-react';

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

const UserDashboard: React.FC = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [exams, setExams] = useState<Exam[]>([]);
  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [startingId, setStartingId] = useState<number | null>(null);
  const [toast, setToast] = useState<{ message: string; variant: 'error' | 'info' } | null>(null);

  const loadDashboard = useCallback(async (isMounted?: () => boolean) => {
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
      setLoadError('Không thể tải dữ liệu bảng điều khiển. Vui lòng thử lại.');
    } finally {
      if (!isMounted || isMounted()) setLoading(false);
    }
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

  const completedItems = history.filter((h) => isCompletedAttemptStatus(h.status));
  const completedExamCount = new Set(completedItems.map((h) => h.examId)).size;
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
  const recentHistory = history.slice(0, 5);
  const progressWidth = exams.length
    ? Math.min(100, Math.round((completedExamCount / exams.length) * 100))
    : 0;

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

        {/* Header */}
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900">
              Chào mừng quay trở lại, {user?.fullName?.split(' ').pop() ?? user?.username}.
            </h1>
            <p className="text-slate-600 text-sm mt-1">
              {loading
                ? 'Đang kiểm tra danh sách đề thi...'
                : `Hiện có ${exams.length} đề thi sẵn sàng cho bạn.`}
            </p>
          </div>
        </div>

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

        {/* Hero Banner */}
        <section
          aria-label="Tổng quan tiến độ học tập"
          className="bg-gradient-to-r from-sidebar to-primary rounded-2xl p-6 sm:p-8 flex flex-col lg:flex-row lg:items-center gap-6 lg:gap-10 relative overflow-hidden shadow-lg"
        >
          <div
            aria-hidden="true"
            className="absolute w-72 h-72 rounded-full bg-white/5 right-10 -top-24 pointer-events-none"
          />
          <div className="flex-1 text-white relative z-10">
            <div className="inline-flex items-center gap-1.5 text-[11px] font-bold tracking-widest bg-white/15 px-3 py-1 rounded-full mb-3 uppercase">
              Theo dõi học tập
            </div>
            <h2 className="text-xl sm:text-2xl font-black leading-tight mb-2">
              Chinh phục mục tiêu với lộ trình ôn luyện hiệu quả
            </h2>
            <p className="text-white/85 text-sm leading-relaxed mb-5 max-w-lg">
              Lựa chọn đề thi phù hợp theo chủ đề, hoàn thành bài thi đúng thời gian và xem giải thích chi tiết sau khi nộp bài.
            </p>
            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => navigate('/user/exams')}
                className="px-5 py-2.5 bg-white text-primary text-sm font-bold rounded-xl hover:shadow-lg hover:-translate-y-0.5 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-sidebar"
              >
                Khám phá đề thi
              </button>
              <button
                type="button"
                onClick={() => navigate('/user/history')}
                className="px-5 py-2.5 bg-white/10 hover:bg-white/20 text-white border border-white/20 text-sm font-semibold rounded-xl transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
              >
                Lịch sử làm bài
              </button>
            </div>
          </div>

          <div className="bg-black/25 backdrop-blur-md rounded-2xl p-5 w-full lg:w-72 shrink-0 relative z-10 text-white border border-white/15">
            <div className="text-[11px] font-bold tracking-widest text-white/80 mb-3.5 uppercase">
              Thống kê thực tế
            </div>
            <div className="flex justify-between text-xs mb-2">
              <span className="text-white/85 font-medium">Đề đã hoàn thành</span>
              <span className="font-bold">
                {completedExamCount} / {exams.length} đề
              </span>
            </div>
            <div className="h-2 bg-white/15 rounded-full mb-4 overflow-hidden">
              <div
                className="h-full bg-emerald-400 rounded-full transition-all duration-700"
                style={{ width: `${progressWidth}%` }}
              />
            </div>
            <div className="flex justify-between text-xs mb-3.5">
              <span className="text-white/85 font-medium">Điểm trung bình</span>
              <span className="font-bold text-emerald-300">
                {avgScore !== null ? `${avgScore}%` : '--'}
              </span>
            </div>
            <div className="bg-white/10 rounded-xl px-3.5 py-2.5 flex items-center justify-between border border-white/10">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-emerald-400/20 flex items-center justify-center shrink-0">
                  <Award size={16} className="text-emerald-300" aria-hidden="true" />
                </div>
                <div className="flex flex-col">
                  <span className="text-[11px] text-white/75 font-medium">Tổng lượt đã nộp</span>
                  <span className="text-sm font-extrabold">{completedItems.length} lượt</span>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Exams grid */}
        <section aria-label="Đề thi sẵn có" className="flex flex-col gap-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-lg font-bold text-slate-900">Đề thi sẵn có</h2>
            <button
              type="button"
              onClick={() => navigate('/user/exams')}
              className="flex items-center gap-1 text-sm text-primary font-semibold hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 rounded-lg px-2 py-1"
            >
              Xem tất cả <ChevronRight size={15} aria-hidden="true" />
            </button>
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
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {exams.slice(0, 4).map((exam) => {
                const attempt = history.find((h) => h.examId === exam.examId);
                const isCompleted = isCompletedAttemptStatus(attempt?.status);
                const isInProgress = attempt?.status === 'In_Progress';
                const isStarting = startingId === exam.examId;
                const statusBadge = getAttemptStatusBadge(attempt?.status);

                return (
                  <article
                    key={exam.examId}
                    className="bg-surface-card border border-surface-border rounded-xl p-4 flex flex-col gap-3 hover:shadow-md hover:border-primary/30 transition-all"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div
                        className={`w-10 h-10 rounded-lg flex items-center justify-center shrink-0 ${
                          isCompleted
                            ? 'bg-emerald-50 text-emerald-700'
                            : isInProgress
                              ? 'bg-amber-50 text-amber-700'
                              : 'bg-primary-light text-primary'
                        }`}
                      >
                        <FileText size={20} aria-hidden="true" />
                      </div>
                      {isCompleted ? (
                        <Badge status={statusBadge} icon={<CheckCircle2 size={11} />} />
                      ) : isInProgress ? (
                        <Badge status="In_Progress" dot>
                          Đang làm bài
                        </Badge>
                      ) : (
                        <Badge status="NotStarted" />
                      )}
                    </div>

                    <div>
                      <h3 className="text-sm font-bold text-slate-900 leading-snug line-clamp-2">
                        {exam.title}
                      </h3>
                      {isCompleted && attempt && (
                        <p className="text-xs font-bold text-primary mt-1">
                          Điểm gần nhất: {attempt.score}/{attempt.maxScore}
                        </p>
                      )}
                    </div>

                    <div className="flex flex-col gap-1 mt-auto text-xs text-slate-600">
                      <span className="flex items-center gap-1.5">
                        <FileText size={12} className="shrink-0 text-slate-500" aria-hidden="true" />
                        <span className="truncate">{exam.category || 'Chung'}</span>
                      </span>
                      <span className="flex items-center gap-1.5">
                        <Clock size={12} className="shrink-0 text-slate-500" aria-hidden="true" />
                        <span>{exam.timeLimit} phút</span>
                      </span>
                    </div>

                    <button
                      type="button"
                      disabled={isStarting}
                      onClick={() =>
                        isCompleted && attempt
                          ? navigate(`/user/result/${attempt.resultId}`)
                          : void handleStart(exam.examId)
                      }
                      className={`w-full py-2.5 text-sm font-semibold rounded-xl mt-1 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 disabled:opacity-60 ${
                        isCompleted
                          ? 'bg-surface-muted text-slate-700 hover:bg-slate-200'
                          : isInProgress
                            ? 'bg-amber-600 hover:bg-amber-700 text-white'
                            : 'bg-primary hover:bg-primary-dark text-white'
                      }`}
                    >
                      {isStarting
                        ? 'Đang mở...'
                        : isCompleted
                          ? 'Xem kết quả'
                          : isInProgress
                            ? 'Tiếp tục'
                            : 'Bắt đầu làm bài'}
                    </button>
                  </article>
                );
              })}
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
            <div className="bg-surface-card border border-surface-border rounded-xl overflow-hidden divide-y divide-surface-border">
              {recentHistory.map((item) => {
                const isCompleted = isCompletedAttemptStatus(item.status);
                const { percentage: pct, passed } = resolveAttemptMetrics(item);
                const statusBadge = getAttemptStatusBadge(item.status);
                return (
                  <button
                    key={item.resultId}
                    type="button"
                    onClick={() =>
                      isCompleted
                        ? navigate(`/user/result/${item.resultId}`)
                        : navigate(`/user/exam/${item.resultId}/${item.examId}`)
                    }
                    className="w-full text-left flex items-center gap-3.5 px-4 sm:px-5 py-3.5 hover:bg-slate-50 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary/40"
                  >
                    <CheckCircle2
                      size={18}
                      className={`shrink-0 ${
                        item.status === 'Submitted'
                          ? 'text-emerald-600'
                          : item.status === 'Expired'
                            ? 'text-red-500'
                            : 'text-amber-600'
                      }`}
                      aria-hidden="true"
                    />
                    <div className="flex-1 min-w-0">
                      <div className="text-sm font-semibold text-slate-900 truncate">{item.title}</div>
                      <div className="text-xs text-slate-500 mt-0.5">
                        {item.submitTime
                          ? new Date(item.submitTime).toLocaleDateString('vi-VN')
                          : item.status === 'Expired'
                            ? 'Hết giờ'
                            : 'Đang làm...'}
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="text-sm sm:text-base font-bold text-slate-900">
                        {item.score ?? '--'}/{item.maxScore}
                      </div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-1.5 justify-end">
                        <Badge status={statusBadge} size="sm" dot />
                        {isCompleted && (
                          passed !== null ? (
                            <Badge status={passed ? 'Passed' : 'Failed'} size="sm">
                              {passed ? 'Đạt' : 'Chưa đạt'}
                              {pct !== null ? ` (${pct}%)` : ''}
                            </Badge>
                          ) : (
                            <Badge variant="neutral" size="sm">
                              Thiếu dữ liệu
                            </Badge>
                          )
                        )}
                      </div>
                    </div>
                    <ChevronRight size={16} className="text-slate-400 shrink-0" aria-hidden="true" />
                  </button>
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
