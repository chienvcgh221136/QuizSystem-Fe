import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  examResultsApi,
  getAttemptStatusBadge,
  isCompletedAttemptStatus,
  resolveAttemptMetrics,
} from '../../api/services';
import UserLayout from '../../layouts/UserLayout';
import { Badge } from '../../components/ui';
import { CheckCircle2, Clock, ChevronRight, AlertCircle, RefreshCw, XCircle } from 'lucide-react';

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

const HistoryPage: React.FC = () => {
  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const navigate = useNavigate();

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

  return (
    <UserLayout>
      <div className="flex flex-col gap-6">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">Kết quả của tôi</h1>
          <p className="text-sm text-slate-600 mt-1">
            Theo dõi quá trình làm bài và xem lại kết quả chi tiết.
          </p>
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
        ) : (
          <div className="bg-surface-card border border-surface-border rounded-2xl overflow-hidden divide-y divide-surface-border shadow-sm">
            {history.map((item) => {
              const isCompleted = isCompletedAttemptStatus(item.status);
              const { percentage: pct, passed } = resolveAttemptMetrics(item);
              const statusBadge = getAttemptStatusBadge(item.status);

              const content = (
                <div className="flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-4 w-full">
                  <div className="flex items-start sm:items-center gap-3.5 flex-1 min-w-0">
                    <div
                      className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                        !isCompleted
                          ? 'bg-amber-50 text-amber-700'
                          : passed === true
                            ? 'bg-emerald-50 text-emerald-700'
                            : passed === false
                              ? 'bg-red-50 text-red-600'
                              : 'bg-slate-100 text-slate-600'
                      }`}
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
                      <div className="text-sm font-bold text-slate-900 break-words">{item.title}</div>
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-1 text-xs text-slate-600">
                        <span className="font-medium text-primary-dark">{item.category || 'Chung'}</span>
                        <span className="flex items-center gap-1">
                          <Clock size={12} className="text-slate-500 shrink-0" aria-hidden="true" />
                          {isCompleted && item.submitTime && item.startTime ? (
                            <span>
                              {Math.round(
                                (new Date(item.submitTime).getTime() - new Date(item.startTime).getTime()) / 60000
                              )}{' '}
                              phút ·{' '}
                              {new Date(item.startTime).toLocaleTimeString('vi-VN', {
                                hour: '2-digit',
                                minute: '2-digit',
                              })}{' '}
                              -{' '}
                              {new Date(item.submitTime).toLocaleTimeString('vi-VN', {
                                hour: '2-digit',
                                minute: '2-digit',
                              })}{' '}
                              · {new Date(item.submitTime).toLocaleDateString('vi-VN')}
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
                    <div className="sm:text-right">
                      <div className="text-base font-extrabold text-slate-900">
                        {item.score ?? '--'}/{item.maxScore ?? '--'}
                      </div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-1.5 sm:justify-end">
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
                    {isCompleted && (
                      <ChevronRight size={16} className="text-slate-400 shrink-0" aria-hidden="true" />
                    )}
                  </div>
                </div>
              );

              const isInProgress = item.status === 'In_Progress';

              return isCompleted ? (
                <button
                  key={item.resultId}
                  type="button"
                  onClick={() => navigate(`/user/result/${item.resultId}`)}
                  className="w-full text-left px-4 sm:px-5 py-4 hover:bg-slate-50 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary/40"
                >
                  {content}
                </button>
              ) : isInProgress ? (
                <div
                  key={item.resultId}
                  className="px-4 sm:px-5 py-4 bg-amber-50/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="flex-1 min-w-0">{content}</div>
                  <button
                    type="button"
                    onClick={() => navigate(`/user/exam/${item.resultId}/${item.examId}`)}
                    className="self-end sm:self-center shrink-0 px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500/40"
                  >
                    Tiếp tục làm bài
                  </button>
                </div>
              ) : (
                <div key={item.resultId} className="px-4 sm:px-5 py-4 bg-slate-50/40">
                  {content}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </UserLayout>
  );
};

export default HistoryPage;
