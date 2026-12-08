import React, { useCallback, useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  examResultsApi,
  getAttemptStatusBadge,
  resolveAttemptMetrics,
} from '../../api/services';
import { getImageUrl } from '../../utils/imageUrl';
import UserLayout from '../../layouts/UserLayout';
import { Badge } from '../../components/ui';
import {
  CheckCircle2,
  XCircle,
  MinusCircle,
  Trophy,
  Clock,
  ArrowLeft,
  AlertCircle,
  Bot,
  RefreshCw,
} from 'lucide-react';

interface ExamResultData {
  resultInfo: {
    resultId?: number;
    examTitle: string;
    score: number;
    maxScore: number;
    percentage?: number | null;
    passed?: boolean | null;
    scoringVersion?: string | null;
    snapshotVersion?: number | null;
    totalQuestions?: number;
    correctAnswers?: number;
    startTime?: string | null;
    submitTime: string | null;
    status?: string;
  };
  summary: {
    totalQuestions?: number;
    correct: number;
    wrong: number;
    blank?: number;
    totalAnswered?: number;
  };
  answers: {
    questionId: number;
    questionOrder?: number;
    content: string;
    optionA?: string | null;
    optionB?: string | null;
    optionC?: string | null;
    optionD?: string | null;
    isCorrect: boolean;
    correctOption: string;
    selectedOption: string | null;
    explanation?: string | null;
    imageUrl?: string | null;
    [key: string]: string | number | boolean | null | undefined;
  }[];
}

const ExamResult: React.FC = () => {
  const { resultId } = useParams<{ resultId: string }>();
  const navigate = useNavigate();
  const [result, setResult] = useState<ExamResultData | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  const fetchResult = useCallback(
    async (isMounted?: () => boolean) => {
      try {
        const res = await examResultsApi.getResult(Number(resultId));
        if (isMounted && !isMounted()) return;
        setResult(res.data ?? null);
        setLoadError('');
      } catch (e: unknown) {
        console.error(e);
        if (isMounted && !isMounted()) return;
        const err = e as { response?: { status?: number; data?: { code?: string; message?: string } } };
        const status = err.response?.status;
        const code = err.response?.data?.code;
        if (status === 409 && code === 'EXAM_IN_PROGRESS') {
          setLoadError('Bài thi vẫn đang làm dở và chưa được nộp. Vui lòng hoàn thành bài thi trước khi xem kết quả.');
        } else if (status === 404) {
          setLoadError('Không tìm thấy kết quả bài thi.');
        } else {
          setLoadError('Không thể tải kết quả bài thi. Vui lòng thử lại.');
        }
      } finally {
        if (!isMounted || isMounted()) setLoading(false);
      }
    },
    [resultId]
  );

  useEffect(() => {
    let active = true;
    const run = async () => {
      await fetchResult(() => active);
    };
    void run();
    return () => {
      active = false;
    };
  }, [fetchResult]);

  const handleRetry = () => {
    setLoading(true);
    setLoadError('');
    void fetchResult();
  };

  if (loading) {
    return (
      <UserLayout>
        <div className="flex flex-col items-center justify-center py-20 gap-3 text-slate-600" role="status">
          <RefreshCw size={22} className="animate-spin text-primary" aria-hidden="true" />
          <span className="text-sm font-medium">Đang tải kết quả bài thi...</span>
        </div>
      </UserLayout>
    );
  }

  if (loadError) {
    return (
      <UserLayout>
        <div className="max-w-xl mx-auto py-12">
          <div
            role="alert"
            className="flex flex-col items-center text-center gap-3 rounded-2xl border border-red-200 bg-red-50 p-6 text-red-800"
          >
            <AlertCircle size={28} className="text-red-600" aria-hidden="true" />
            <p className="text-sm font-semibold">{loadError}</p>
            <div className="flex flex-wrap justify-center gap-2.5 mt-1">
              <button
                type="button"
                onClick={handleRetry}
                className="inline-flex items-center gap-1.5 rounded-xl bg-red-600 px-4 py-2 text-xs font-semibold text-white hover:bg-red-700 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500"
              >
                <RefreshCw size={14} aria-hidden="true" /> Thử lại
              </button>
              <button
                type="button"
                onClick={() => navigate('/user/history')}
                className="inline-flex items-center gap-1.5 rounded-xl border border-red-200 bg-white px-4 py-2 text-xs font-semibold text-red-700 hover:bg-red-100 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500"
              >
                <ArrowLeft size={14} aria-hidden="true" /> Quay lại lịch sử
              </button>
            </div>
          </div>
        </div>
      </UserLayout>
    );
  }

  if (!result) {
    return (
      <UserLayout>
        <div className="max-w-xl mx-auto py-16 text-center bg-surface-card border border-surface-border rounded-2xl p-8">
          <p className="text-sm font-semibold text-slate-700 mb-4">Không tìm thấy kết quả bài thi.</p>
          <button
            type="button"
            onClick={() => navigate('/user/history')}
            className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-white hover:bg-primary-dark transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
          >
            <ArrowLeft size={14} aria-hidden="true" /> Quay lại lịch sử
          </button>
        </div>
      </UserLayout>
    );
  }

  const { resultInfo, summary, answers } = result;
  const { percentage: pct, passed } = resolveAttemptMetrics(resultInfo);
  const statusBadge = resultInfo.status ? getAttemptStatusBadge(resultInfo.status) : null;
  const blankCount = summary.blank ?? 0;

  return (
    <UserLayout>
      <div className="max-w-3xl mx-auto flex flex-col gap-6">
        <div className="flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => navigate('/user/history')}
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-600 hover:text-primary transition-colors rounded-lg px-2 py-1 -ml-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
          >
            <ArrowLeft size={15} aria-hidden="true" /> Quay lại lịch sử
          </button>
        </div>

        {/* Score card */}
        <section
          aria-label="Tổng kết điểm bài thi"
          className="bg-surface-card border border-surface-border rounded-2xl p-6 sm:p-10 flex flex-col items-center gap-3 text-center shadow-sm"
        >
          <div
            className={`w-16 h-16 sm:w-20 sm:h-20 rounded-full flex items-center justify-center ${
              passed === null
                ? 'bg-slate-100 text-slate-600'
                : passed
                  ? 'bg-emerald-50 text-emerald-600'
                  : 'bg-red-50 text-red-600'
            }`}
          >
            <Trophy size={34} aria-hidden="true" />
          </div>
          <h1 className="text-lg sm:text-xl font-extrabold text-slate-900 break-words">
            {resultInfo.examTitle}
          </h1>
          <div
            className={`text-4xl sm:text-5xl font-black ${
              passed === null ? 'text-slate-800' : passed ? 'text-primary' : 'text-red-600'
            }`}
          >
            {resultInfo.score}/{resultInfo.maxScore}
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2">
            {passed !== null && pct !== null ? (
              <Badge status={passed ? 'Passed' : 'Failed'} size="md">
                {passed ? 'Đạt' : 'Chưa đạt'} ({pct}%)
              </Badge>
            ) : (
              <Badge variant="neutral" size="md">
                Chưa có tỷ lệ đạt
              </Badge>
            )}
            {(statusBadge === 'Submitted' || statusBadge === 'Expired') && (
              <Badge status={statusBadge} size="md" dot />
            )}
          </div>
          <div className="flex flex-wrap items-center justify-center gap-4 sm:gap-6 mt-2 text-sm text-slate-600">
            <div className="flex items-center gap-1.5 font-medium">
              <CheckCircle2 size={16} className="text-emerald-600" aria-hidden="true" />
              <span>{summary.correct} Đúng</span>
            </div>
            <div className="flex items-center gap-1.5 font-medium">
              <XCircle size={16} className="text-red-500" aria-hidden="true" />
              <span>{summary.wrong} Sai</span>
            </div>
            <div className="flex items-center gap-1.5 font-medium">
              <MinusCircle size={16} className="text-slate-500" aria-hidden="true" />
              <span>{blankCount} Bỏ trống</span>
            </div>
            <div className="flex items-center gap-1.5 font-medium">
              <Clock size={16} className="text-slate-500" aria-hidden="true" />
              <span>
                {resultInfo.submitTime
                  ? new Date(resultInfo.submitTime).toLocaleDateString('vi-VN')
                  : '-'}
              </span>
            </div>
          </div>
        </section>

        {/* Answer review */}
        <section aria-label="Chi tiết câu trả lời" className="flex flex-col gap-4">
          <h2 className="text-lg font-extrabold text-slate-900">Xem lại bài làm</h2>
          {answers.length === 0 ? (
            <div className="bg-surface-card border border-surface-border rounded-2xl p-8 text-center text-sm text-slate-600">
              Không có dữ liệu chi tiết câu trả lời.
            </div>
          ) : (
            <div className="flex flex-col gap-4">
              {answers.map((a, idx) => {
                const isBlank = !a.selectedOption || String(a.selectedOption).trim() === '';
                const imgSrc = a.imageUrl ? getImageUrl(String(a.imageUrl)) : null;

                return (
                  <article
                    key={a.questionId}
                    className={`bg-surface-card rounded-2xl border p-4 sm:p-5 border-surface-border border-l-4 ${
                      a.isCorrect
                        ? 'border-l-emerald-500'
                        : isBlank
                          ? 'border-l-slate-300'
                          : 'border-l-red-500'
                    }`}
                  >
                    <div className="flex items-start gap-3 mb-4">
                      <span className="w-7 h-7 rounded-full bg-surface-muted border border-surface-border flex items-center justify-center text-xs font-bold text-slate-700 shrink-0">
                        {a.questionOrder ?? idx + 1}
                      </span>
                      <p className="flex-1 text-sm font-semibold text-slate-900 leading-relaxed break-words">
                        {a.content}
                      </p>
                      {a.isCorrect ? (
                        <Badge variant="success">Đúng</Badge>
                      ) : isBlank ? (
                        <Badge variant="neutral">Chưa trả lời</Badge>
                      ) : (
                        <Badge variant="danger">Sai</Badge>
                      )}
                    </div>
                    {imgSrc && (
                      <img
                        src={imgSrc}
                        alt={`Hình minh họa câu ${a.questionOrder ?? idx + 1}`}
                        className="mb-4 max-h-64 rounded-xl border border-surface-border object-contain bg-slate-50"
                      />
                    )}
                    <div className="flex flex-col gap-2">
                      {(['A', 'B', 'C', 'D'] as const).map((opt) => {
                        const val = a[`option${opt}`];
                        if (val === null || val === undefined || String(val).trim() === '') {
                          return null;
                        }
                        const isSelected = a.selectedOption === opt;
                        const isCorrectOpt = a.correctOption === opt;
                        return (
                          <div
                            key={opt}
                            className={`flex flex-wrap sm:flex-nowrap items-center gap-2.5 sm:gap-3 px-3.5 sm:px-4 py-2.5 rounded-xl border text-sm ${
                              isCorrectOpt
                                ? 'border-emerald-400 bg-emerald-50 text-emerald-900 font-semibold'
                                : isSelected && !isCorrectOpt
                                  ? 'border-red-300 bg-red-50 text-red-800'
                                  : 'border-surface-border text-slate-700'
                            }`}
                          >
                            <span className="w-6 h-6 rounded-full border border-surface-border flex items-center justify-center text-xs font-bold bg-surface-card shrink-0">
                              {opt}
                            </span>
                            <span className="flex-1 min-w-0 break-words">{String(val)}</span>
                            {isCorrectOpt && (
                              <span className="text-[11px] font-bold bg-emerald-600 text-white px-2.5 py-0.5 rounded-full shrink-0">
                                Đáp án đúng
                              </span>
                            )}
                            {isSelected && !isCorrectOpt && (
                              <span className="text-[11px] font-bold bg-red-600 text-white px-2.5 py-0.5 rounded-full shrink-0">
                                Bạn chọn
                              </span>
                            )}
                          </div>
                        );
                      })}
                    </div>
                    {a.explanation && String(a.explanation).trim() !== '' && (
                      <div className="mt-3 rounded-xl bg-slate-50 border border-surface-border px-3.5 py-2.5 text-xs text-slate-700 leading-relaxed">
                        <span className="font-bold text-slate-800">Giải thích: </span>
                        {a.explanation}
                      </div>
                    )}
                    <div className="mt-3 flex justify-end">
                      <button
                        type="button"
                        onClick={() => {
                          const order = a.questionOrder ?? idx + 1;
                          window.dispatchEvent(
                            new CustomEvent('quizchat:open-tutor', {
                              detail: {
                                resultId: resultInfo.resultId ?? Number(resultId),
                                questionOrder: order,
                                questionId: a.questionId,
                                prompt: `Giải thích chi tiết giúp mình câu số ${order} trong bài thi này.`,
                                autoSend: true,
                              },
                            })
                          );
                        }}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-primary/25 bg-primary-light/60 hover:bg-primary-light px-3 py-1.5 text-xs font-semibold text-primary-dark transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
                      >
                        <Bot size={14} aria-hidden="true" />
                        Hỏi Gia sư AI về câu này
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </UserLayout>
  );
};

export default ExamResult;
