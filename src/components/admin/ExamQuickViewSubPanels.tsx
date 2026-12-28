import React, { useEffect, useMemo, useState } from 'react';
import axios from 'axios';
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Eye,
  EyeOff,
  HelpCircle,
  ListChecks,
  Loader2,
  MinusCircle,
  XCircle,
} from 'lucide-react';
import {
  examResultsApi,
  examsApi,
  type AdminExamOverviewAttempt,
} from '../../api/services';
import { Badge, QuestionContentRenderer, SearchMagnifierIcon } from '../ui';
import { formatDurationMinutesSeconds, formatVietnamDateTime } from '../../utils/examTime';
import { getImageUrl } from '../../utils/imageUrl';

/* ─── Shared question option helper ─────────────────────────────── */

const OPTION_KEYS = ['A', 'B', 'C', 'D'] as const;

interface ExamQuestionPreviewItem {
  questionId: number;
  content: string;
  category?: string | null;
  level?: string | null;
  optionA?: string | null;
  optionB?: string | null;
  optionC?: string | null;
  optionD?: string | null;
  correctOption?: string | null;
  explanation?: string | null;
  orderIndex?: number | null;
  imageUrl?: string | null;
}

const getOptionValue = (
  item: {
    optionA?: string | null;
    optionB?: string | null;
    optionC?: string | null;
    optionD?: string | null;
  },
  key: (typeof OPTION_KEYS)[number]
): string | null => {
  switch (key) {
    case 'A':
      return item.optionA ?? null;
    case 'B':
      return item.optionB ?? null;
    case 'C':
      return item.optionC ?? null;
    case 'D':
      return item.optionD ?? null;
  }
};

const getLevelChipClass = (level?: string | null): string => {
  switch (level) {
    case 'Dễ':
    case 'Sơ cấp':
      return 'bg-emerald-50 text-emerald-800 border-emerald-200';
    case 'Khó':
    case 'Cao cấp':
      return 'bg-rose-50 text-rose-800 border-rose-200';
    default:
      return 'bg-amber-50 text-amber-800 border-amber-200';
  }
};

/* ─── Tab: Questions Preview ────────────────────────────────────── */

interface ExamQuestionsQuickTabProps {
  examId: number;
  canManageQuestions: boolean;
  onManageQuestions?: () => void;
}

export const ExamQuestionsQuickTab: React.FC<ExamQuestionsQuickTabProps> = ({
  examId,
  canManageQuestions,
  onManageQuestions,
}) => {
  const [questions, setQuestions] = useState<ExamQuestionPreviewItem[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [showAnswers, setShowAnswers] = useState(true);
  const [reloadNonce, setReloadNonce] = useState(0);

  useEffect(() => {
    let active = true;

    const loadQuestions = async () => {
      setLoading(true);
      setError(null);
      try {
        const res = await examsApi.getFull(examId);
        if (!active) return;
        const payload = res.data as {
          questions?: ExamQuestionPreviewItem[];
          Questions?: ExamQuestionPreviewItem[];
        };
        const list = payload?.questions ?? payload?.Questions ?? [];
        setQuestions(Array.isArray(list) ? list : []);
      } catch (err: unknown) {
        if (!active || axios.isCancel(err)) return;
        const axiosErr = err as { response?: { data?: { message?: string } } };
        setError(
          axiosErr?.response?.data?.message || 'Không thể tải danh sách câu hỏi của đề thi.'
        );
      } finally {
        if (active) setLoading(false);
      }
    };

    void loadQuestions();

    return () => {
      active = false;
    };
  }, [examId, reloadNonce]);

  const filteredQuestions = useMemo(() => {
    if (!questions) return [];
    const q = search.trim().toLowerCase();
    if (!q) return questions;
    return questions.filter((item) => {
      const haystacks = [
        item.content,
        item.optionA,
        item.optionB,
        item.optionC,
        item.optionD,
        item.level,
        item.category,
      ];
      return haystacks.some((text) => (text || '').toLowerCase().includes(q));
    });
  }, [questions, search]);

  if (loading && !questions) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white py-12 flex flex-col items-center justify-center gap-2 text-slate-500">
        <Loader2 size={22} className="animate-spin text-primary" aria-hidden="true" />
        <span className="text-xs font-medium">Đang tải danh sách câu hỏi...</span>
      </div>
    );
  }

  if (error && !questions) {
    return (
      <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3.5 flex flex-wrap items-center justify-between gap-3 text-xs text-rose-800">
        <div className="flex items-center gap-2">
          <AlertCircle size={16} className="text-rose-600 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
        <button
          type="button"
          onClick={() => setReloadNonce((n) => n + 1)}
          className="px-3 py-1.5 rounded-lg bg-white border border-rose-200 font-semibold text-rose-700 hover:bg-rose-100/60"
        >
          Thử lại
        </button>
      </div>
    );
  }

  const totalCount = questions?.length ?? 0;

  return (
    <div className="space-y-3">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        <div className="relative flex-1 sm:max-w-xs">
          <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400">
            <SearchMagnifierIcon size={15} />
          </span>
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Tìm nội dung câu hỏi, đáp án..."
            aria-label="Tìm câu hỏi trong đề thi"
            className="w-full h-9 pl-9 pr-3 rounded-xl border border-slate-200 bg-white text-xs text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/15"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            aria-pressed={showAnswers}
            onClick={() => setShowAnswers((prev) => !prev)}
            className={`h-9 px-3 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${
              showAnswers
                ? 'border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100/70'
                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            {showAnswers ? (
              <Eye size={14} aria-hidden="true" />
            ) : (
              <EyeOff size={14} aria-hidden="true" />
            )}
            <span>{showAnswers ? 'Đang hiện đáp án' : 'Hiện đáp án'}</span>
          </button>

          {canManageQuestions && onManageQuestions && (
            <button
              type="button"
              onClick={onManageQuestions}
              className="h-9 px-3 rounded-xl border border-primary/25 bg-primary-light text-primary-dark text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-primary/15 transition-colors"
            >
              <ListChecks size={14} aria-hidden="true" />
              <span>Quản lý câu hỏi</span>
            </button>
          )}
        </div>
      </div>

      {totalCount === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50/60 py-10 px-4 text-center space-y-1.5">
          <HelpCircle size={24} className="mx-auto text-slate-300" aria-hidden="true" />
          <p className="text-sm font-semibold text-slate-700">Đề thi chưa có câu hỏi nào.</p>
        </div>
      ) : filteredQuestions.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50/60 py-8 px-4 text-center space-y-2">
          <p className="text-xs font-semibold text-slate-600">
            Không có câu hỏi nào khớp với &ldquo;{search.trim()}&rdquo;.
          </p>
          <button
            type="button"
            onClick={() => setSearch('')}
            className="text-xs font-semibold text-primary hover:underline"
          >
            Xóa từ khóa tìm kiếm
          </button>
        </div>
      ) : (
        <div className="qc-eqv-scroll-list space-y-2.5 pr-0.5">
          {filteredQuestions.map((q, idx) => {
            const correctKey = (q.correctOption || '').trim().toUpperCase();
            const imageSrc = q.imageUrl ? getImageUrl(q.imageUrl) : null;
            return (
              <article
                key={q.questionId}
                className="rounded-xl border border-slate-200 bg-white p-3.5 space-y-2.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="inline-flex items-center justify-center rounded-lg bg-slate-100 px-2 py-0.5 text-[11px] font-bold text-slate-700 tabular-nums">
                      Câu {idx + 1}
                    </span>
                    {q.level && (
                      <span
                        className={`px-2 py-0.5 rounded-full border text-[10px] font-bold ${getLevelChipClass(
                          q.level
                        )}`}
                      >
                        {q.level}
                      </span>
                    )}
                    {q.category && (
                      <span className="text-[11px] font-medium text-slate-500">{q.category}</span>
                    )}
                  </div>
                  {showAnswers && correctKey && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-[11px] font-bold text-emerald-800">
                      <CheckCircle2 size={11} aria-hidden="true" />
                      Đáp án {correctKey}
                    </span>
                  )}
                </div>

                <div className="text-xs text-slate-800 leading-relaxed">
                  <QuestionContentRenderer content={q.content} variant="block" />
                </div>

                {imageSrc && (
                  <img
                    src={imageSrc}
                    alt={`Hình minh họa câu ${idx + 1}`}
                    loading="lazy"
                    className="max-h-40 rounded-lg border border-slate-200 object-contain bg-slate-50"
                  />
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                  {OPTION_KEYS.map((key) => {
                    const text = getOptionValue(q, key);
                    if (!text) return null;
                    const isCorrect = showAnswers && correctKey === key;
                    return (
                      <div
                        key={key}
                        className={`rounded-lg border px-2.5 py-1.5 text-xs flex items-start gap-2 ${
                          isCorrect
                            ? 'border-emerald-200 bg-emerald-50/70 text-emerald-950'
                            : 'border-slate-200/80 bg-slate-50/60 text-slate-700'
                        }`}
                      >
                        <span
                          className={`inline-flex items-center justify-center w-5 h-5 rounded-md text-[11px] font-bold shrink-0 mt-0.5 ${
                            isCorrect
                              ? 'bg-emerald-600 text-white'
                              : 'bg-white border border-slate-200 text-slate-600'
                          }`}
                        >
                          {key}
                        </span>
                        <div className="min-w-0 flex-1 leading-snug">
                          <QuestionContentRenderer content={text} variant="inline" />
                        </div>
                      </div>
                    );
                  })}
                </div>

                {showAnswers && q.explanation && (
                  <div className="rounded-lg bg-slate-50 border border-slate-200/80 px-3 py-2 text-[11px] text-slate-600 leading-relaxed">
                    <span className="font-semibold text-slate-700">Giải thích: </span>
                    <QuestionContentRenderer
                      content={q.explanation}
                      variant="block"
                      className="mt-0.5"
                    />
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}

      {totalCount > 0 && (
        <div className="text-xs font-medium text-slate-500 tabular-nums">
          Hiển thị {filteredQuestions.length} / {totalCount} câu hỏi
        </div>
      )}
    </div>
  );
};

/* ─── Drill-down: Student Attempt Detail Panel ──────────────────── */

interface AttemptResultDetailPayload {
  resultInfo: {
    resultId?: number;
    examTitle?: string;
    score?: number | null;
    maxScore?: number | null;
    percentage?: number | null;
    passed?: boolean | null;
    totalQuestions?: number;
    correctAnswers?: number;
    startTime?: string | null;
    submitTime?: string | null;
    status?: string;
    exitCount?: number;
  };
  summary: {
    totalQuestions?: number;
    correct: number;
    wrong: number;
    blank?: number;
    totalAnswered?: number;
  };
  answers: Array<{
    questionId: number;
    questionOrder?: number;
    content: string;
    optionA?: string | null;
    optionB?: string | null;
    optionC?: string | null;
    optionD?: string | null;
    selectedOption?: string | null;
    correctOption?: string | null;
    isCorrect: boolean;
    explanation?: string | null;
    imageUrl?: string | null;
  }>;
}

interface AttemptDetailPanelProps {
  attempt: AdminExamOverviewAttempt;
  durationSeconds: number | null;
  onBack: () => void;
}

const formatScore = (value?: number | null): string => {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—';
  return Number.isInteger(value) ? String(value) : value.toFixed(2).replace(/\.?0+$/, '');
};

export const AttemptDetailPanel: React.FC<AttemptDetailPanelProps> = ({
  attempt,
  durationSeconds,
  onBack,
}) => {
  const [detail, setDetail] = useState<AttemptResultDetailPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [answerFilter, setAnswerFilter] = useState<'all' | 'wrong' | 'blank' | 'correct'>('all');
  const [reloadNonce, setReloadNonce] = useState(0);

  useEffect(() => {
    let active = true;

    const loadDetail = async () => {
      setLoading(true);
      setError(null);
      setAnswerFilter('all');
      try {
        const res = await examResultsApi.getResult(attempt.resultId);
        if (!active) return;
        setDetail((res.data as AttemptResultDetailPayload) ?? null);
      } catch (err: unknown) {
        if (!active || axios.isCancel(err)) return;
        const axiosErr = err as { response?: { data?: { message?: string } } };
        setError(
          axiosErr?.response?.data?.message || 'Không thể tải chi tiết bài làm của học viên.'
        );
      } finally {
        if (active) setLoading(false);
      }
    };

    void loadDetail();

    return () => {
      active = false;
    };
  }, [attempt.resultId, reloadNonce]);

  const studentName =
    attempt.fullName?.trim() || attempt.username?.trim() || `Học viên #${attempt.userId}`;
  const secondaryIdentity = [
    attempt.username ? `@${attempt.username}` : null,
    attempt.email || null,
  ]
    .filter(Boolean)
    .join(' · ');

  const answers = useMemo(() => detail?.answers ?? [], [detail?.answers]);
  const summary = detail?.summary;

  const counts = useMemo(() => {
    if (summary) {
      return {
        all: answers.length,
        correct: summary.correct,
        wrong: summary.wrong,
        blank: summary.blank ?? answers.filter((a) => !a.selectedOption).length,
      };
    }
    const blank = answers.filter((a) => !a.selectedOption).length;
    const correct = answers.filter((a) => a.isCorrect).length;
    const wrong = Math.max(0, answers.length - correct - blank);
    return { all: answers.length, correct, wrong, blank };
  }, [answers, summary]);

  const filteredAnswers = useMemo(() => {
    if (answerFilter === 'all') return answers;
    if (answerFilter === 'correct') return answers.filter((a) => a.isCorrect);
    if (answerFilter === 'blank') return answers.filter((a) => !a.selectedOption);
    return answers.filter((a) => Boolean(a.selectedOption) && !a.isCorrect);
  }, [answers, answerFilter]);

  return (
    <div className="space-y-4">
      {/* Sticky-feel header strip with Back button */}
      <div className="rounded-2xl border border-slate-200 bg-slate-50/80 p-3.5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/30"
          >
            <ArrowLeft size={14} aria-hidden="true" />
            <span>Quay lại danh sách lượt làm bài</span>
          </button>

          <div className="flex items-center gap-2 text-xs text-slate-500 tabular-nums">
            <Badge
              variant={attempt.status === 'Expired' ? 'danger' : 'success'}
              dot
            >
              {attempt.status === 'Expired' ? 'Hết giờ' : 'Đã nộp'}
            </Badge>
            {attempt.exitCount > 0 && (
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 border border-amber-200 px-2 py-0.5 text-[11px] font-bold text-amber-800">
                <AlertTriangle size={11} aria-hidden="true" />
                Thoát {attempt.exitCount} lần
              </span>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-0.5">
          <div className="min-w-0">
            <div className="text-sm font-bold text-slate-900">{studentName}</div>
            {secondaryIdentity && (
              <div className="text-xs text-slate-500 break-all">{secondaryIdentity}</div>
            )}
            <div className="text-[11px] text-slate-500 mt-1 tabular-nums">
              Bắt đầu: {formatVietnamDateTime(attempt.startedAt)}
              {attempt.endedAt ? ` · Kết thúc: ${formatVietnamDateTime(attempt.endedAt)}` : ''}
              {durationSeconds !== null
                ? ` · Thời lượng: ${formatDurationMinutesSeconds(durationSeconds)}`
                : ''}
            </div>
          </div>

          <div className="flex items-baseline gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2 tabular-nums">
            <span className="text-xl font-extrabold text-slate-900">
              {formatScore(attempt.score)}
              {attempt.maxScore !== null && attempt.maxScore !== undefined && (
                <span className="text-sm font-normal text-slate-400">
                  {' '}
                  / {formatScore(attempt.maxScore)}
                </span>
              )}
            </span>
            {attempt.percentage !== null && attempt.percentage !== undefined && (
              <span className="text-xs font-semibold text-slate-500">
                ({formatScore(attempt.percentage)}%)
              </span>
            )}
          </div>
        </div>
      </div>

      {loading ? (
        <div className="rounded-2xl border border-slate-200 bg-white py-12 flex flex-col items-center justify-center gap-2 text-slate-500">
          <Loader2 size={22} className="animate-spin text-primary" aria-hidden="true" />
          <span className="text-xs font-medium">Đang tải chi tiết câu trả lời...</span>
        </div>
      ) : error ? (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3.5 flex flex-wrap items-center justify-between gap-3 text-xs text-rose-800">
          <div className="flex items-center gap-2">
            <AlertCircle size={16} className="text-rose-600 shrink-0" aria-hidden="true" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={() => setReloadNonce((n) => n + 1)}
            className="px-3 py-1.5 rounded-lg bg-white border border-rose-200 font-semibold text-rose-700 hover:bg-rose-100/60"
          >
            Thử lại
          </button>
        </div>
      ) : (
        <div className="space-y-3">
          {/* Answer filter pills */}
          <div
            role="group"
            aria-label="Lọc câu trả lời của học viên"
            className="inline-flex flex-wrap items-center gap-1 rounded-xl bg-slate-100/90 p-1"
          >
            {(
              [
                { id: 'all', label: 'Tất cả', count: counts.all },
                { id: 'wrong', label: 'Làm sai', count: counts.wrong, dot: 'bg-rose-500' },
                { id: 'blank', label: 'Bỏ trống', count: counts.blank, dot: 'bg-slate-400' },
                { id: 'correct', label: 'Làm đúng', count: counts.correct, dot: 'bg-emerald-500' },
              ] as const
            ).map((opt) => {
              const active = answerFilter === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setAnswerFilter(opt.id)}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-all ${
                    active
                      ? 'bg-white text-slate-900 shadow-sm ring-1 ring-slate-200/80'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
                  }`}
                >
                  {'dot' in opt && (
                    <span className={`w-1.5 h-1.5 rounded-full ${opt.dot}`} aria-hidden="true" />
                  )}
                  <span>{opt.label}</span>
                  <span
                    className={`tabular-nums rounded-md px-1.5 py-0.5 text-[11px] font-bold leading-none ${
                      active ? 'bg-slate-100 text-slate-800' : 'bg-slate-200/70 text-slate-600'
                    }`}
                  >
                    {opt.count}
                  </span>
                </button>
              );
            })}
          </div>

          {filteredAnswers.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50/60 py-8 text-center text-xs font-medium text-slate-600">
              Không có câu hỏi nào thuộc nhóm lọc này.
            </div>
          ) : (
            <div className="qc-eqv-scroll-list space-y-2.5 pr-0.5">
              {filteredAnswers.map((ans, idx) => {
                const selectedKey = (ans.selectedOption || '').trim().toUpperCase() || null;
                const correctKey = (ans.correctOption || '').trim().toUpperCase() || null;
                const isBlank = !selectedKey;
                const orderNum = ans.questionOrder ?? idx + 1;
                const imageSrc = ans.imageUrl ? getImageUrl(ans.imageUrl) : null;

                return (
                  <article
                    key={`${ans.questionId}-${orderNum}`}
                    className="rounded-xl border border-slate-200 bg-white p-3.5 space-y-2.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="inline-flex items-center justify-center rounded-lg bg-slate-100 px-2 py-0.5 text-[11px] font-bold text-slate-700 tabular-nums">
                        Câu {orderNum}
                      </span>
                      {ans.isCorrect ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-[11px] font-bold text-emerald-800">
                          <CheckCircle2 size={12} aria-hidden="true" />
                          Đúng ({selectedKey})
                        </span>
                      ) : isBlank ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 border border-slate-200 px-2 py-0.5 text-[11px] font-semibold text-slate-600">
                          <MinusCircle size={12} aria-hidden="true" />
                          Bỏ trống · Đáp án {correctKey ?? '—'}
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 border border-rose-200 px-2 py-0.5 text-[11px] font-bold text-rose-800">
                          <XCircle size={12} aria-hidden="true" />
                          Chọn {selectedKey} · Đáp án {correctKey ?? '—'}
                        </span>
                      )}
                    </div>

                    <div className="text-xs text-slate-800 leading-relaxed">
                      <QuestionContentRenderer content={ans.content} variant="block" />
                    </div>

                    {imageSrc && (
                      <img
                        src={imageSrc}
                        alt={`Hình minh họa câu ${orderNum}`}
                        loading="lazy"
                        className="max-h-36 rounded-lg border border-slate-200 object-contain bg-slate-50"
                      />
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                      {OPTION_KEYS.map((key) => {
                        const text = getOptionValue(ans, key);
                        if (!text) return null;
                        const isSelected = selectedKey === key;
                        const isCorrect = correctKey === key;

                        let cardClass = 'border-slate-200/80 bg-slate-50/50 text-slate-700';
                        let badgeClass = 'bg-white border border-slate-200 text-slate-600';
                        if (isCorrect) {
                          cardClass = 'border-emerald-200 bg-emerald-50/75 text-emerald-950';
                          badgeClass = 'bg-emerald-600 text-white';
                        } else if (isSelected && !ans.isCorrect) {
                          cardClass = 'border-rose-200 bg-rose-50/75 text-rose-950';
                          badgeClass = 'bg-rose-600 text-white';
                        }

                        return (
                          <div
                            key={key}
                            className={`rounded-lg border px-2.5 py-1.5 text-xs flex items-start gap-2 ${cardClass}`}
                          >
                            <span
                              className={`inline-flex items-center justify-center w-5 h-5 rounded-md text-[11px] font-bold shrink-0 mt-0.5 ${badgeClass}`}
                            >
                              {key}
                            </span>
                            <div className="min-w-0 flex-1 leading-snug">
                              <QuestionContentRenderer content={text} variant="inline" />
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    {ans.explanation && (
                      <div className="rounded-lg bg-slate-50 border border-slate-200/80 px-3 py-2 text-[11px] text-slate-600 leading-relaxed">
                        <span className="font-semibold text-slate-700">Giải thích: </span>
                        <QuestionContentRenderer
                          content={ans.explanation}
                          variant="block"
                          className="mt-0.5"
                        />
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
