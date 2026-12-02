import React, { useCallback, useEffect, useId, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  examsApi,
  examResultsApi,
  getAttemptStatusBadge,
  isCompletedAttemptStatus,
  resolveAttemptMetrics,
} from '../../api/services';
import UserLayout from '../../layouts/UserLayout';
import { Badge, Toast } from '../../components/ui';
import { Clock, FileText, Search, LayoutGrid, CheckCircle2, AlertCircle, RefreshCw } from 'lucide-react';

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

const AllExams: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const [exams, setExams] = useState<Exam[]>([]);
  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [search, setSearch] = useState('');
  const [startingId, setStartingId] = useState<number | null>(null);
  const [toast, setToast] = useState<{ message: string; variant: 'error' | 'info' } | null>(null);
  const searchInputId = useId();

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
      const params = new URLSearchParams(location.search);
      const examId = params.get('examId');
      if (examId) {
        const timer = setTimeout(() => {
          const element = document.getElementById(`exam-${examId}`);
          if (element) {
            element.scrollIntoView({ behavior: 'smooth', block: 'center' });
          }
        }, 300);
        return () => clearTimeout(timer);
      }
    }
  }, [loading, exams, location.search]);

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

  const categories = Array.from(new Set(exams.map((e) => e.category)));

  const filteredExams = exams.filter(
    (e) =>
      e.title.toLowerCase().includes(search.toLowerCase()) ||
      (e.category || '').toLowerCase().includes(search.toLowerCase())
  );

  return (
    <UserLayout>
      <div className="flex flex-col gap-6 sm:gap-8">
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
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div>
            <h1 className="text-2xl font-extrabold text-slate-900">Tất cả đề thi</h1>
            <p className="text-sm text-slate-600 mt-1">
              Khám phá và tham gia các bài thi theo từng chủ đề.
            </p>
          </div>

          <div className="relative w-full md:w-80">
            <label htmlFor={searchInputId} className="sr-only">
              Tìm kiếm đề thi theo tên hoặc chủ đề
            </label>
            <Search
              size={18}
              aria-hidden="true"
              className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500 pointer-events-none"
            />
            <input
              id={searchInputId}
              type="text"
              placeholder="Tìm kiếm đề thi..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-10 pr-4 py-2.5 bg-surface-card border border-surface-border rounded-xl text-sm text-slate-900 placeholder:text-slate-400 focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none transition-all shadow-sm"
            />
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

        {loading ? (
          <div className="flex flex-col gap-10">
            {[1, 2].map((i) => (
              <div key={i} className="flex flex-col gap-4">
                <div className="h-6 w-32 bg-slate-200 rounded animate-pulse" />
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  {[1, 2, 3, 4].map((j) => (
                    <div key={j} className="h-48 bg-slate-200/70 rounded-2xl animate-pulse" />
                  ))}
                </div>
              </div>
            ))}
          </div>
        ) : loadError ? null : filteredExams.length === 0 ? (
          <div className="text-center py-16 px-4 bg-surface-card rounded-2xl border border-dashed border-surface-border">
            <LayoutGrid size={42} className="mx-auto text-slate-300 mb-3" aria-hidden="true" />
            <p className="text-slate-700 font-semibold text-sm">
              {exams.length === 0
                ? 'Hiện chưa có đề thi nào được mở.'
                : 'Không tìm thấy đề thi nào phù hợp.'}
            </p>
          </div>
        ) : (
          <div className="flex flex-col gap-10">
            {categories.map((cat) => {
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

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5">
                    {catExams.map((exam) => {
                      const attempt = history.find((h) => h.examId === exam.examId);
                      const isCompleted = isCompletedAttemptStatus(attempt?.status);
                      const isInProgress = attempt?.status === 'In_Progress';
                      const isStarting = startingId === exam.examId;
                      const { passed } = resolveAttemptMetrics(attempt);
                      const statusBadge = getAttemptStatusBadge(attempt?.status);

                      return (
                        <article
                          key={exam.examId}
                          id={`exam-${exam.examId}`}
                          className="bg-surface-card border border-surface-border rounded-2xl p-5 flex flex-col gap-4 hover:shadow-md hover:border-primary/30 transition-all shadow-sm"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div
                              className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 ${
                                isCompleted
                                  ? 'bg-emerald-50 text-emerald-700'
                                  : isInProgress
                                    ? 'bg-amber-50 text-amber-700'
                                    : 'bg-primary-light text-primary'
                              }`}
                            >
                              <FileText size={22} aria-hidden="true" />
                            </div>
                            {isCompleted ? (
                              <div className="flex flex-wrap items-center justify-end gap-1.5">
                                <Badge status={statusBadge} dot />
                                {passed !== null ? (
                                  <Badge
                                    status={passed ? 'Passed' : 'Failed'}
                                    icon={<CheckCircle2 size={11} />}
                                  />
                                ) : (
                                  <Badge variant="neutral">Thiếu dữ liệu</Badge>
                                )}
                              </div>
                            ) : isInProgress ? (
                              <Badge status="In_Progress" dot>
                                Đang thi
                              </Badge>
                            ) : (
                              <Badge status="NotStarted">Chưa làm</Badge>
                            )}
                          </div>

                          <div className="flex-1">
                            <h3 className="text-sm font-extrabold text-slate-900 leading-snug line-clamp-2 mb-2">
                              {exam.title}
                            </h3>
                            <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-slate-600">
                              <span className="inline-flex items-center gap-1">
                                <Clock size={12} aria-hidden="true" /> {exam.timeLimit} phút
                              </span>
                              <span className="text-slate-300" aria-hidden="true">|</span>
                              <span>{exam.level}</span>
                            </div>
                            {isCompleted && attempt && (
                              <p className="text-xs font-bold text-primary mt-2">
                                Điểm gần nhất: {attempt.score}/{attempt.maxScore}
                              </p>
                            )}
                          </div>

                          <button
                            type="button"
                            disabled={isStarting}
                            onClick={() =>
                              isCompleted && attempt
                                ? navigate(`/user/result/${attempt.resultId}`)
                                : void handleStart(exam.examId)
                            }
                            className={`w-full py-2.5 text-xs font-bold rounded-xl transition-colors uppercase tracking-wider focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 disabled:opacity-60 ${
                              isCompleted
                                ? 'bg-surface-muted text-slate-700 hover:bg-slate-200'
                                : isInProgress
                                  ? 'bg-amber-600 text-white hover:bg-amber-700'
                                  : 'bg-primary text-white hover:bg-primary-dark'
                            }`}
                          >
                            {isStarting
                              ? 'Đang mở...'
                              : isCompleted
                                ? 'Xem kết quả'
                                : isInProgress
                                  ? 'Tiếp tục'
                                  : 'Bắt đầu'}
                          </button>
                        </article>
                      );
                    })}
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
