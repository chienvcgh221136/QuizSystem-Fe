import React, { useCallback, useEffect, useId, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  examResultsApi,
  getActiveExamResumePath,
  isClientCancelError,
  parseStudentAiAccessError,
  type AvailableExamFilter,
  type StudentAiAccessErrorInfo,
  type WrongQuestionItem,
} from '../../api/services';
import UserLayout from '../../layouts/UserLayout';
import {
  Badge,
  MarkdownRenderer,
  QuestionContentRenderer,
  RefreshCircleIcon,
  SearchMagnifierIcon,
  Toast,
  type ToastData,
} from '../../components/ui';
import { getImageUrl } from '../../utils/imageUrl';
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  BookOpen,
  Bot,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  EyeOff,
  Filter,
  HelpCircle,
  Layers,
  Maximize2,
  MessageSquarePlus,
  RefreshCw,
  RotateCcw,
  Sparkles,
  X,
  XCircle,
} from 'lucide-react';

const PAGE_SIZE = 10;

const OPTION_KEYS = ['A', 'B', 'C', 'D'] as const;
type OptionKey = (typeof OPTION_KEYS)[number];

interface ApiErrorShape {
  response?: {
    status?: number;
    headers?: Record<string, string | undefined>;
    data?: {
      message?: string;
      code?: string;
      retryAfterSeconds?: number;
    };
  };
}

const getOptionText = (item: WrongQuestionItem, key: OptionKey): string | null | undefined => {
  switch (key) {
    case 'A':
      return item.optionA;
    case 'B':
      return item.optionB;
    case 'C':
      return item.optionC;
    case 'D':
      return item.optionD;
  }
};

const formatDateTime = (value?: string | null): string => {
  if (!value) return '';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
};

const WrongQuestions: React.FC = () => {
  const navigate = useNavigate();
  const baseId = useId();
  const searchInputId = `${baseId}-search`;
  const examSelectId = `${baseId}-exam`;
  const categorySelectId = `${baseId}-category`;

  const [items, setItems] = useState<WrongQuestionItem[]>([]);
  const [page, setPage] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const [totalAllWrongCount, setTotalAllWrongCount] = useState(0);
  const [unmasteredCount, setUnmasteredCount] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  const [availableExams, setAvailableExams] = useState<AvailableExamFilter[]>([]);
  const [availableCategories, setAvailableCategories] = useState<string[]>([]);

  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [selectedExamId, setSelectedExamId] = useState<string>('');
  const [selectedCategory, setSelectedCategory] = useState<string>('');

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [selectedOptions, setSelectedOptions] = useState<Record<number, OptionKey>>({});
  const [practicingId, setPracticingId] = useState<number | null>(null);
  const [dismissingId, setDismissingId] = useState<number | null>(null);
  const [wrongFeedback, setWrongFeedback] = useState<Record<number, string>>({});
  const [cardErrors, setCardErrors] = useState<Record<number, string>>({});
  const [askingAiIds, setAskingAiIds] = useState<Record<number, boolean>>({});
  const [aiPanelOpen, setAiPanelOpen] = useState<Record<number, boolean>>({});
  const [aiResponses, setAiResponses] = useState<
    Record<
      number,
      { mode: string; answer: string; isTruncated?: boolean; finishReason?: string | null }
    >
  >({});
  const [aiErrors, setAiErrors] = useState<Record<number, StudentAiAccessErrorInfo>>({});
  const [sessionDismissedCount, setSessionDismissedCount] = useState(0);
  const [viewMode, setViewMode] = useState<'list' | 'focus'>('list');
  const [focusIndex, setFocusIndex] = useState(0);
  const [bulkDismissing, setBulkDismissing] = useState(false);
  const [toast, setToast] = useState<ToastData | null>(null);

  const fetchSeqRef = useRef(0);
  const askingAiRef = useRef<Set<number>>(new Set());

  // Debounce search (~300ms) và reset page = 1 khi từ khóa thay đổi
  useEffect(() => {
    if (searchInput === debouncedSearch) return;
    const timer = window.setTimeout(() => {
      setLoading(true);
      setDebouncedSearch(searchInput);
      setPage(1);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [searchInput, debouncedSearch]);

  const fetchWrongQuestions = useCallback(
    async (targetPage: number, isMounted?: () => boolean) => {
      const requestSeq = ++fetchSeqRef.current;
      try {
        const parsedExamId = selectedExamId ? Number(selectedExamId) : undefined;
        const res = await examResultsApi.getWrongQuestions({
          page: targetPage,
          pageSize: PAGE_SIZE,
          search: debouncedSearch.trim() || undefined,
          examId: parsedExamId && Number.isFinite(parsedExamId) ? parsedExamId : undefined,
          category: selectedCategory || undefined,
        });

        if ((isMounted && !isMounted()) || requestSeq !== fetchSeqRef.current) return;

        const data = res.data;
        setItems(Array.isArray(data?.items) ? data.items : []);
        setTotalCount(data?.totalCount ?? 0);
        setTotalAllWrongCount(data?.totalAllWrongCount ?? 0);
        setUnmasteredCount(data?.unmasteredCount ?? 0);
        setFocusIndex(0);
        window.dispatchEvent(
          new CustomEvent('quizchat:wrong-count-updated', {
            detail: { unmasteredCount: data?.unmasteredCount ?? 0 },
          })
        );
        setTotalPages(data?.totalPages ?? 0);
        setAvailableExams(Array.isArray(data?.availableExams) ? data.availableExams : []);
        setAvailableCategories(Array.isArray(data?.availableCategories) ? data.availableCategories : []);
        setLoadError('');
      } catch (e) {
        console.error(e);
        if ((isMounted && !isMounted()) || requestSeq !== fetchSeqRef.current) return;
        setLoadError('Không thể tải danh sách câu hỏi làm sai. Vui lòng thử lại.');
      } finally {
        if ((!isMounted || isMounted()) && requestSeq === fetchSeqRef.current) {
          setLoading(false);
        }
      }
    },
    [debouncedSearch, selectedExamId, selectedCategory]
  );

  useEffect(() => {
    let active = true;
    const run = async () => {
      await fetchWrongQuestions(page, () => active);
    };
    void run();
    return () => {
      active = false;
    };
  }, [fetchWrongQuestions, page]);

  const reloadCurrentPage = useCallback(
    async (targetPage: number) => {
      setLoading(true);
      await fetchWrongQuestions(targetPage);
    },
    [fetchWrongQuestions]
  );

  const handleExamFilterChange = (value: string) => {
    setLoading(true);
    setSelectedExamId(value);
    setPage(1);
  };

  const handleCategoryFilterChange = (value: string) => {
    setLoading(true);
    setSelectedCategory(value);
    setPage(1);
  };

  const handleClearFilters = () => {
    setLoading(true);
    setSearchInput('');
    setDebouncedSearch('');
    setSelectedExamId('');
    setSelectedCategory('');
    setPage(1);
  };

  const handleSelectOption = (questionId: number, option: OptionKey) => {
    setSelectedOptions((prev) => ({ ...prev, [questionId]: option }));
    setWrongFeedback((prev) => {
      if (!prev[questionId]) return prev;
      const next = { ...prev };
      delete next[questionId];
      return next;
    });
    setCardErrors((prev) => {
      if (!prev[questionId]) return prev;
      const next = { ...prev };
      delete next[questionId];
      return next;
    });
  };

  const handleCheckAnswer = async (item: WrongQuestionItem) => {
    const chosen = selectedOptions[item.questionId];
    if (!chosen || practicingId !== null || dismissingId !== null || item.mastered) return;

    setPracticingId(item.questionId);
    setCardErrors((prev) => {
      if (!prev[item.questionId]) return prev;
      const next = { ...prev };
      delete next[item.questionId];
      return next;
    });

    try {
      const res = await examResultsApi.practiceWrongQuestion(item.questionId, chosen);
      const result = res.data;

      if (result.isCorrect) {
        setItems((prev) =>
          prev.map((q) =>
            q.questionId === item.questionId
              ? {
                ...q,
                mastered: true,
                masteredOption: result.selectedOption,
                explanation: result.explanation ?? null,
                attemptCount: result.attemptCount,
              }
              : q
          )
        );
        setUnmasteredCount((prev) => {
          const next = Math.max(0, prev - 1);
          window.dispatchEvent(
            new CustomEvent('quizchat:wrong-count-updated', { detail: { unmasteredCount: next } })
          );
          return next;
        });
        setWrongFeedback((prev) => {
          if (!prev[item.questionId]) return prev;
          const next = { ...prev };
          delete next[item.questionId];
          return next;
        });
      } else {
        setItems((prev) =>
          prev.map((q) =>
            q.questionId === item.questionId ? { ...q, attemptCount: result.attemptCount } : q
          )
        );
        setWrongFeedback((prev) => ({
          ...prev,
          [item.questionId]: 'Chưa chính xác. Hãy kiểm tra lại và chọn đáp án khác nhé!',
        }));
      }
    } catch (e: unknown) {
      const err = e as ApiErrorShape;
      const status = err.response?.status;
      const code = err.response?.data?.code;
      const serverMsg = err.response?.data?.message;

      if (status === 409 && code === 'QUESTION_ALREADY_MASTERED') {
        setToast({
          variant: 'info',
          message: 'Câu hỏi này đã được trả lời đúng trước đó. Đang đồng bộ lại danh sách...',
          duration: 4000,
        });
        await reloadCurrentPage(page);
      } else if (
        status === 409 &&
        (code === 'QUESTION_SOURCE_UNAVAILABLE' || code === 'QUESTION_DATA_INVALID')
      ) {
        setToast({
          variant: 'warning',
          message: serverMsg || 'Dữ liệu câu hỏi đã thay đổi. Đang đồng bộ lại danh sách...',
          duration: 5000,
        });
        await reloadCurrentPage(page);
      } else if (status === 404 && code === 'WRONG_QUESTION_NOT_FOUND') {
        setToast({
          variant: 'info',
          message: serverMsg || 'Câu hỏi không còn trong danh sách cần ôn. Đang tải lại...',
          duration: 4000,
        });
        await reloadCurrentPage(page);
      } else {
        const msg =
          serverMsg || 'Không thể kiểm tra đáp án lúc này do lỗi kết nối hoặc hệ thống. Vui lòng thử lại.';
        setCardErrors((prev) => ({ ...prev, [item.questionId]: msg }));
        setToast({ variant: 'error', message: msg, duration: 5000 });
      }
    } finally {
      setPracticingId(null);
    }
  };

  const handleDismiss = async (item: WrongQuestionItem) => {
    if (!item.mastered || dismissingId !== null || practicingId !== null) return;

    setDismissingId(item.questionId);
    setCardErrors((prev) => {
      if (!prev[item.questionId]) return prev;
      const next = { ...prev };
      delete next[item.questionId];
      return next;
    });

    try {
      await examResultsApi.dismissWrongQuestion(item.questionId);

      setSessionDismissedCount((prev) => prev + 1);
      setSelectedOptions((prev) => {
        if (!prev[item.questionId]) return prev;
        const next = { ...prev };
        delete next[item.questionId];
        return next;
      });
      setAiResponses((prev) => {
        if (!prev[item.questionId]) return prev;
        const next = { ...prev };
        delete next[item.questionId];
        return next;
      });
      setAiErrors((prev) => {
        if (!prev[item.questionId]) return prev;
        const next = { ...prev };
        delete next[item.questionId];
        return next;
      });
      setAiPanelOpen((prev) => {
        if (!(item.questionId in prev)) return prev;
        const next = { ...prev };
        delete next[item.questionId];
        return next;
      });

      const remaining = items.filter((q) => q.questionId !== item.questionId);
      setItems(remaining);
      setTotalAllWrongCount((prev) => Math.max(0, prev - 1));
      setTotalCount((prev) => Math.max(0, prev - 1));

      if (remaining.length === 0) {
        if (page > 1) {
          setLoading(true);
          setPage(Math.max(1, page - 1));
        } else {
          await reloadCurrentPage(1);
        }
      }
    } catch (e: unknown) {
      const err = e as ApiErrorShape;
      const status = err.response?.status;
      const code = err.response?.data?.code;
      const serverMsg = err.response?.data?.message;

      if (status === 409 && code === 'QUESTION_NOT_MASTERED') {
        setToast({
          variant: 'warning',
          message: serverMsg || 'Câu hỏi chưa ở trạng thái đã trả lời đúng. Đang đồng bộ lại...',
          duration: 4500,
        });
        await reloadCurrentPage(page);
      } else if (status === 404 && code === 'WRONG_QUESTION_NOT_FOUND') {
        setToast({
          variant: 'info',
          message: serverMsg || 'Câu hỏi không còn trong danh sách. Đang tải lại...',
          duration: 4000,
        });
        await reloadCurrentPage(page);
      } else {
        const msg =
          serverMsg || 'Không thể ẩn câu hỏi lúc này do lỗi kết nối hoặc hệ thống. Vui lòng thử lại.';
        setCardErrors((prev) => ({ ...prev, [item.questionId]: msg }));
        setToast({ variant: 'error', message: msg, duration: 5000 });
      }
    } finally {
      setDismissingId(null);
    }
  };

  const handleAskAi = async (item: WrongQuestionItem, forceRefresh = false) => {
    const targetQuestionId = item.questionId;
    if (practicingId === targetQuestionId || dismissingId === targetQuestionId) return;

    if (askingAiRef.current.has(targetQuestionId)) {
      setAiPanelOpen((prev) => ({ ...prev, [targetQuestionId]: true }));
      return;
    }

    const expectedMode = item.mastered ? 'explain' : 'hint';
    const existingAi = aiResponses[targetQuestionId];
    if (
      !forceRefresh &&
      existingAi?.mode === expectedMode &&
      !existingAi?.isTruncated &&
      !aiPanelOpen[targetQuestionId]
    ) {
      setAiPanelOpen((prev) => ({ ...prev, [targetQuestionId]: true }));
      return;
    }

    askingAiRef.current.add(targetQuestionId);
    setAskingAiIds((prev) => ({ ...prev, [targetQuestionId]: true }));
    setAiPanelOpen((prev) => ({ ...prev, [targetQuestionId]: true }));
    setAiErrors((prev) => {
      if (!prev[targetQuestionId]) return prev;
      const next = { ...prev };
      delete next[targetQuestionId];
      return next;
    });

    try {
      const res = await examResultsApi.askWrongQuestionAi(targetQuestionId);
      const data = res.data;
      if (!data?.answer || !data.answer.trim()) {
        setAiErrors((prev) => ({
          ...prev,
          [targetQuestionId]: {
            message: 'Gia sư AI chưa trả về nội dung hợp lệ. Vui lòng thử lại.',
          },
        }));
        return;
      }

      setAiResponses((prev) => ({
        ...prev,
        [targetQuestionId]: {
          mode: data.mode,
          answer: data.answer,
          isTruncated: Boolean(data.isTruncated),
          finishReason: data.finishReason ?? null,
        },
      }));
    } catch (e: unknown) {
      if (isClientCancelError(e)) {
        return;
      }

      const parsed = parseStudentAiAccessError(e);
      const status = parsed.status;
      const code = parsed.code;

      if (
        status === 404 ||
        (status === 409 &&
          (code === 'QUESTION_SOURCE_UNAVAILABLE' || code === 'QUESTION_DATA_INVALID'))
      ) {
        setToast({
          variant: status === 404 ? 'info' : 'warning',
          message: parsed.message || 'Dữ liệu câu hỏi đã thay đổi. Đang đồng bộ lại danh sách...',
          duration: 4500,
        });
        await reloadCurrentPage(page);
      } else {
        setAiErrors((prev) => ({
          ...prev,
          [targetQuestionId]: parsed,
        }));
      }
    } finally {
      askingAiRef.current.delete(targetQuestionId);
      setAskingAiIds((prev) => {
        if (!prev[targetQuestionId]) return prev;
        const next = { ...prev };
        delete next[targetQuestionId];
        return next;
      });
    }
  };

  const handleCloseAiPanel = (targetQuestionId: number) => {
    setAiPanelOpen((prev) => ({ ...prev, [targetQuestionId]: false }));
  };

  const handleContinueInTutor = (item: WrongQuestionItem, presetPrompt?: string) => {
    const latestResultId = item.sourceExams[0]?.resultId;
    const defaultPrompt = item.mastered
      ? `Mình muốn hỏi thêm về câu hỏi này (môn ${item.category}): cho mình thêm 1 ví dụ tương tự để nhớ sâu hơn.`
      : `Mình đang làm câu hỏi này (môn ${item.category}) nhưng vẫn chưa chắc hướng làm. Gợi ý thêm giúp mình bước tư duy tiếp theo (đừng lộ đáp án nhé).`;

    window.dispatchEvent(
      new CustomEvent('quizchat:open-tutor', {
        detail: {
          prompt: presetPrompt ?? defaultPrompt,
          resultId: latestResultId,
          questionId: item.questionId,
          autoSend: false,
        },
      })
    );
  };

  const masteredOnPage = items.filter((q) => q.mastered);

  const handleBulkDismissMastered = async () => {
    if (masteredOnPage.length === 0 || bulkDismissing || practicingId !== null || dismissingId !== null) {
      return;
    }
    setBulkDismissing(true);
    let dismissedOk = 0;
    const dismissedIds = new Set<number>();

    for (const item of masteredOnPage) {
      try {
        await examResultsApi.dismissWrongQuestion(item.questionId);
        dismissedIds.add(item.questionId);
        dismissedOk += 1;
      } catch {
        // Bỏ qua câu lỗi, tiếp tục các câu còn lại
      }
    }

    if (dismissedOk > 0) {
      setSessionDismissedCount((prev) => prev + dismissedOk);
      const remaining = items.filter((q) => !dismissedIds.has(q.questionId));
      setItems(remaining);
      setFocusIndex((prev) => Math.min(prev, Math.max(0, remaining.length - 1)));
      setTotalAllWrongCount((prev) => Math.max(0, prev - dismissedOk));
      setTotalCount((prev) => Math.max(0, prev - dismissedOk));
      setToast({
        variant: 'success',
        message: `Đã ẩn ${dismissedOk} câu hỏi đã trả lời đúng.`,
        duration: 3500,
      });

      if (remaining.length === 0) {
        if (page > 1) {
          setLoading(true);
          setPage(Math.max(1, page - 1));
        } else {
          await reloadCurrentPage(1);
        }
      }
    } else {
      setToast({
        variant: 'error',
        message: 'Không thể ẩn các câu đã đúng lúc này. Vui lòng thử lại.',
        duration: 4000,
      });
    }
    setBulkDismissing(false);
  };

  const pendingDismissCount = Math.max(0, totalAllWrongCount - unmasteredCount);
  const hasActiveFilter = Boolean(searchInput.trim() || selectedExamId || selectedCategory);
  const safeFocusIndex = Math.min(focusIndex, Math.max(0, items.length - 1));
  const displayedItems =
    viewMode === 'focus' && items.length > 0 ? [items[safeFocusIndex]] : items;

  return (
    <UserLayout>
      <div className="flex flex-col gap-6">
        {/* Header + Stats */}
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div>
            <h1 className="text-2xl font-extrabold text-slate-900">Ôn tập câu hỏi làm sai</h1>
            <p className="text-sm text-slate-600 mt-1" aria-live="polite">
              <span>
                Còn <strong className="text-slate-900">{unmasteredCount}</strong> câu chưa trả lời đúng
              </span>
              {pendingDismissCount > 0 && (
                <span className="text-emerald-700 font-medium">
                  {' '}
                  · {pendingDismissCount} câu vừa đúng đang chờ xác nhận ẩn
                </span>
              )}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {items.length > 1 && (
              <div
                role="group"
                aria-label="Chế độ ôn tập"
                className="inline-flex items-center p-1 rounded-xl bg-surface-muted border border-surface-border"
              >
                <button
                  type="button"
                  onClick={() => setViewMode('list')}
                  aria-pressed={viewMode === 'list'}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${viewMode === 'list'
                    ? 'bg-surface-card text-primary shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                    }`}
                >
                  <Layers size={14} aria-hidden="true" />
                  Danh sách
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('focus')}
                  aria-pressed={viewMode === 'focus'}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${viewMode === 'focus'
                    ? 'bg-surface-card text-primary shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                    }`}
                >
                  <Maximize2 size={14} aria-hidden="true" />
                  Từng câu
                </button>
              </div>
            )}

            {masteredOnPage.length > 0 && (
              <button
                type="button"
                onClick={() => void handleBulkDismissMastered()}
                disabled={bulkDismissing || loading}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 px-3.5 py-2 text-xs font-semibold text-white shadow-sm transition-colors disabled:opacity-50"
              >
                {bulkDismissing ? (
                  <RefreshCw size={14} className="animate-spin" aria-hidden="true" />
                ) : (
                  <EyeOff size={14} aria-hidden="true" />
                )}
                Ẩn câu đã đúng ({masteredOnPage.length})
              </button>
            )}

            <div className="inline-flex items-center gap-2 rounded-xl border border-surface-border bg-surface-card px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-sm">
              <EyeOff size={15} className="text-primary" aria-hidden="true" />
              <span>
                Đã ẩn trong phiên: <strong className="text-slate-900">{sessionDismissedCount}</strong>
              </span>
            </div>
            <button
              type="button"
              onClick={() => void reloadCurrentPage(page)}
              disabled={loading}
              className="inline-flex items-center gap-1.5 rounded-xl border border-surface-border bg-surface-card px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 hover:text-primary transition-colors disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
            >
              <RefreshCircleIcon size={17} spinning={loading} />
              Làm mới
            </button>
          </div>
        </div>

        {/* Search & Filter Controls */}
        <search aria-label="Tìm kiếm và lọc câu hỏi làm sai">
          <div className="bg-surface-card border border-surface-border rounded-2xl p-4 shadow-sm">
            <div className="grid grid-cols-1 md:grid-cols-12 gap-3.5 items-end">
              <div className="md:col-span-5 flex flex-col gap-1.5">
                <label htmlFor={searchInputId} className="text-xs font-semibold text-slate-700">
                  Tìm kiếm nội dung câu hỏi
                </label>
                <div className="relative">
                  <SearchMagnifierIcon
                    size={18}
                    className="absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                  />
                  <input
                    id={searchInputId}
                    type="search"
                    value={searchInput}
                    onChange={(e) => setSearchInput(e.target.value)}
                    placeholder="Nhập từ khóa câu hỏi, đáp án hoặc đề thi..."
                    autoCorrect="off"
                    autoCapitalize="none"
                    spellCheck={false}
                    className="w-full min-h-[44px] rounded-xl border border-surface-border bg-white pl-10 pr-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-primary focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/30"
                  />
                </div>
              </div>

              <div className="md:col-span-4 flex flex-col gap-1.5">
                <label htmlFor={examSelectId} className="text-xs font-semibold text-slate-700">
                  Lọc theo đề thi
                </label>
                <div className="relative">
                  <Filter
                    size={15}
                    className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
                    aria-hidden="true"
                  />
                  <select
                    id={examSelectId}
                    value={selectedExamId}
                    onChange={(e) => handleExamFilterChange(e.target.value)}
                    className="w-full min-h-[44px] rounded-xl border border-surface-border bg-white pl-10 pr-8 py-2 text-sm text-slate-900 focus:border-primary focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/30"
                  >
                    <option value="">Tất cả đề thi</option>
                    {availableExams.map((ex) => (
                      <option key={ex.examId} value={String(ex.examId)}>
                        {ex.title}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="md:col-span-3 flex flex-col gap-1.5">
                <label htmlFor={categorySelectId} className="text-xs font-semibold text-slate-700">
                  Lọc theo danh mục
                </label>
                <select
                  id={categorySelectId}
                  value={selectedCategory}
                  onChange={(e) => handleCategoryFilterChange(e.target.value)}
                  className="w-full min-h-[44px] rounded-xl border border-surface-border bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-primary focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/30"
                >
                  <option value="">Tất cả danh mục</option>
                  {availableCategories.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {hasActiveFilter && (
              <div className="mt-3 pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
                <span>
                  Tìm thấy <strong className="text-slate-900">{totalCount}</strong> câu phù hợp bộ lọc
                </span>
                <button
                  type="button"
                  onClick={handleClearFilters}
                  className="inline-flex items-center gap-1 font-semibold text-primary hover:text-primary-dark focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 rounded px-1.5 py-0.5"
                >
                  <RotateCcw size={13} aria-hidden="true" />
                  Xóa bộ lọc
                </button>
              </div>
            )}
          </div>
        </search>

        {/* Load Error Banner */}
        {loadError && (
          <div
            role="alert"
            className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-800"
          >
            <div className="flex items-start gap-2.5">
              <AlertCircle size={18} className="mt-0.5 shrink-0 text-red-600" aria-hidden="true" />
              <span>{loadError}</span>
            </div>
            <button
              type="button"
              onClick={() => void reloadCurrentPage(page)}
              className="inline-flex items-center gap-1.5 self-start sm:self-auto rounded-xl bg-red-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-red-700 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500"
            >
              <RefreshCw size={13} aria-hidden="true" />
              Thử lại
            </button>
          </div>
        )}

        {/* Content States */}
        {loading ? (
          <div className="flex flex-col gap-4" aria-label="Đang tải danh sách câu hỏi">
            {[1, 2, 3].map((idx) => (
              <div
                key={idx}
                className="h-56 rounded-2xl bg-slate-200/70 animate-pulse border border-surface-border"
              />
            ))}
          </div>
        ) : loadError && items.length === 0 ? null : items.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 px-4 gap-3 bg-surface-card border border-dashed border-surface-border rounded-2xl text-center">
            <Sparkles size={42} className="text-primary/60" aria-hidden="true" />
            <h2 className="text-base font-bold text-slate-900">
              {hasActiveFilter
                ? 'Không có câu hỏi nào khớp bộ lọc hiện tại'
                : 'Bạn không còn câu hỏi làm sai nào cần ôn tập'}
            </h2>
            <p className="text-sm text-slate-600 max-w-md">
              {hasActiveFilter
                ? 'Hãy thử thay đổi từ khóa tìm kiếm hoặc xóa bộ lọc đề thi / danh mục.'
                : 'Tuyệt vời! Khi bạn làm bài thi mới và có câu trả lời sai hoặc bỏ trống, chúng sẽ tự động xuất hiện tại đây.'}
            </p>
            <div className="flex flex-wrap justify-center gap-2.5 mt-1">
              {hasActiveFilter ? (
                <button
                  type="button"
                  onClick={handleClearFilters}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-white hover:bg-primary-dark transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
                >
                  <RotateCcw size={14} aria-hidden="true" />
                  Xóa bộ lọc
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => navigate('/user/exams')}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-white hover:bg-primary-dark transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
                >
                  <BookOpen size={14} aria-hidden="true" />
                  Làm đề thi mới
                </button>
              )}
            </div>
          </div>
        ) : (
          <div className="flex flex-col gap-5">
            {viewMode === 'focus' && items.length > 0 && (
              <div className="bg-surface-card border border-surface-border rounded-2xl px-4 py-3 flex flex-wrap items-center justify-between gap-3 shadow-sm">
                <div className="flex items-center gap-3 flex-1 min-w-[200px]">
                  <span className="text-xs font-bold text-slate-700 whitespace-nowrap">
                    Câu {safeFocusIndex + 1} / {items.length}
                  </span>
                  <div className="flex-1 h-2 bg-slate-100 rounded-full overflow-hidden max-w-xs">
                    <div
                      className="h-full bg-primary rounded-full transition-all duration-300"
                      style={{
                        width: `${Math.round(((safeFocusIndex + 1) / items.length) * 100)}%`,
                      }}
                    />
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={safeFocusIndex === 0}
                    onClick={() => setFocusIndex((i) => Math.max(0, i - 1))}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-surface-border bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                  >
                    <ChevronLeft size={14} aria-hidden="true" /> Trước
                  </button>
                  <button
                    type="button"
                    disabled={safeFocusIndex >= items.length - 1}
                    onClick={() => setFocusIndex((i) => Math.min(items.length - 1, i + 1))}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-primary text-white text-xs font-semibold hover:bg-primary-dark disabled:opacity-40"
                  >
                    Tiếp <ChevronRight size={14} aria-hidden="true" />
                  </button>
                </div>
              </div>
            )}
            {displayedItems.map((item, index) => {
              const isMastered = item.mastered;
              const isPracticing = practicingId === item.questionId;
              const isDismissing = dismissingId === item.questionId;
              const isAskingAi = Boolean(askingAiIds[item.questionId]);
              const isAiPanelOpen = Boolean(aiPanelOpen[item.questionId]);
              const aiResponse = aiResponses[item.questionId];
              const aiError = aiErrors[item.questionId];
              const aiErrorResumePath =
                aiError?.code === 'EXAM_IN_PROGRESS'
                  ? getActiveExamResumePath(aiError.resultId, aiError.examId)
                  : null;
              const hideAiRetry =
                aiError?.code === 'EXAM_IN_PROGRESS' ||
                aiError?.code === 'ACCOUNT_INACTIVE';
              const chosenOption = isMastered
                ? ((item.masteredOption?.trim().toUpperCase() as OptionKey | undefined) ?? undefined)
                : selectedOptions[item.questionId];
              const imageUrl = getImageUrl(item.imageUrl);
              const wrongMsg = wrongFeedback[item.questionId];
              const errorMsg = cardErrors[item.questionId];
              const actualIdx = viewMode === 'focus' ? safeFocusIndex : index;
              const displayIndex = (page - 1) * PAGE_SIZE + actualIdx + 1;

              const availableOptions = OPTION_KEYS.filter((key) => {
                if (key === 'A' || key === 'B') return true;
                const txt = getOptionText(item, key);
                return typeof txt === 'string' && txt.trim().length > 0;
              });

              return (
                <article
                  key={item.questionId}
                  aria-labelledby={`question-title-${item.questionId}`}
                  className={`bg-surface-card rounded-2xl border p-5 sm:p-6 shadow-sm transition-colors ${isMastered
                    ? 'border-emerald-300 ring-1 ring-emerald-200/70'
                    : 'border-surface-border'
                    }`}
                >
                  {/* Card Meta Header */}
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-bold text-slate-700">
                        Câu #{displayIndex}
                      </span>
                      <Badge variant="primary" size="sm">
                        {item.category}
                      </Badge>
                      {item.level && (
                        <Badge variant="neutral" size="sm">
                          {item.level}
                        </Badge>
                      )}
                      {isMastered && (
                        <Badge variant="success" size="sm" icon={<CheckCircle2 size={12} />}>
                          Đã trả lời đúng
                        </Badge>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500 font-medium">
                      <span>Đã thử: {item.attemptCount} lần</span>
                      {item.latestMissedAt && (
                        <span>Sai gần nhất: {formatDateTime(item.latestMissedAt)}</span>
                      )}
                    </div>
                  </div>

                  {/* Source Exams Chips */}
                  {item.sourceExams.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5 mb-4">
                      <span className="text-xs font-medium text-slate-500 mr-1">Nguồn đề thi:</span>
                      {item.sourceExams.map((se) => (
                        <span
                          key={se.resultId}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-surface-border bg-surface-bg px-2.5 py-1 text-xs text-slate-700"
                        >
                          <span className="font-medium max-w-[240px] truncate">{se.examTitle}</span>
                          <Badge
                            variant={se.missedType === 'Blank' ? 'warning' : 'danger'}
                            size="sm"
                          >
                            {se.missedType === 'Blank' ? 'Bỏ trống' : 'Sai'}
                          </Badge>
                        </span>
                      ))}
                    </div>
                  )}

                  {/* Question Content */}
                  <div
                    id={`question-title-${item.questionId}`}
                    role="heading"
                    aria-level={2}
                    className="text-base font-bold text-slate-900 leading-relaxed break-words mb-4"
                  >
                    <QuestionContentRenderer content={item.content} variant="block" />
                  </div>

                  {imageUrl && (
                    <div className="mb-4">
                      <img
                        src={imageUrl}
                        alt={`Hình minh họa cho câu hỏi ${displayIndex}`}
                        className="max-h-72 rounded-xl border border-surface-border object-contain bg-slate-50"
                      />
                    </div>
                  )}

                  {/* Answer Form */}
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      void handleCheckAnswer(item);
                    }}
                  >
                    <fieldset disabled={isMastered || isPracticing || isDismissing}>
                      <legend className="sr-only">
                        Chọn đáp án đúng cho câu hỏi {displayIndex}
                      </legend>

                      <div className="grid grid-cols-1 gap-2.5">
                        {availableOptions.map((optKey) => {
                          const optionText = getOptionText(item, optKey) ?? '';
                          const inputId = `${baseId}-q-${item.questionId}-opt-${optKey}`;
                          const isSelected = chosenOption === optKey;
                          const isMasteredSelected = isMastered && isSelected;

                          return (
                            <label
                              key={optKey}
                              htmlFor={inputId}
                              className={`flex items-start gap-3 rounded-xl border px-4 py-3 min-h-[48px] transition-colors ${isMastered
                                ? isMasteredSelected
                                  ? 'border-emerald-500 bg-emerald-50 text-emerald-950 cursor-default'
                                  : 'border-slate-200 bg-slate-50/70 text-slate-600 cursor-default'
                                : isSelected
                                  ? 'border-primary bg-primary-light/60 text-slate-900 cursor-pointer'
                                  : 'border-surface-border bg-white hover:bg-slate-50 text-slate-800 cursor-pointer'
                                }`}
                            >
                              <input
                                id={inputId}
                                type="radio"
                                name={`question-${item.questionId}`}
                                value={optKey}
                                checked={isSelected}
                                onChange={() => handleSelectOption(item.questionId, optKey)}
                                className="mt-1 h-4 w-4 shrink-0 accent-[#1B8F3D] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
                              />
                              <span className="text-sm leading-relaxed break-words flex-1 min-w-0">
                                <strong className="font-bold mr-1.5">{optKey}.</strong>
                                <QuestionContentRenderer content={optionText} variant="inline" />
                              </span>
                            </label>
                          );
                        })}
                      </div>
                    </fieldset>

                    {/* Feedback Banners */}
                    {wrongMsg && !isMastered && (
                      <div
                        role="alert"
                        className="mt-4 flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
                      >
                        <XCircle size={18} className="mt-0.5 shrink-0 text-red-600" aria-hidden="true" />
                        <span className="font-medium">{wrongMsg}</span>
                      </div>
                    )}

                    {errorMsg && (
                      <div
                        role="alert"
                        className="mt-4 flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
                      >
                        <AlertCircle size={18} className="mt-0.5 shrink-0 text-red-600" aria-hidden="true" />
                        <span className="font-medium">{errorMsg}</span>
                      </div>
                    )}

                    {isMastered && (
                      <div
                        role="status"
                        aria-live="polite"
                        className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-emerald-950"
                      >
                        <div className="flex items-center gap-2 font-bold text-sm text-emerald-800">
                          <CheckCircle2 size={18} className="shrink-0 text-emerald-700" aria-hidden="true" />
                          <span>Chính xác!</span>
                        </div>
                        {item.explanation ? (
                          <div className="mt-2 flex items-start gap-2 text-sm leading-relaxed text-emerald-900">
                            <HelpCircle
                              size={16}
                              className="mt-0.5 shrink-0 text-emerald-700"
                              aria-hidden="true"
                            />
                            <div className="min-w-0 flex-1 break-words space-y-1">
                              <div className="font-semibold">Giải thích:</div>
                              <QuestionContentRenderer content={item.explanation} variant="block" />
                            </div>
                          </div>
                        ) : (
                          <p className="mt-1.5 text-xs text-emerald-800">
                            Bạn đã nắm được câu hỏi này. Bấm nút bên dưới để ẩn khỏi danh sách ôn tập.
                          </p>
                        )}
                      </div>
                    )}

                    {/* Action Row */}
                    <div className="mt-4 flex flex-wrap items-center justify-end gap-3">
                      <button
                        type="button"
                        onClick={() => void handleAskAi(item)}
                        disabled={isPracticing || isDismissing}
                        aria-expanded={isAiPanelOpen}
                        aria-label={isMastered ? 'Hỏi thêm AI' : 'Gợi ý AI'}
                        title={isMastered ? 'Hỏi thêm AI' : 'Gợi ý AI'}
                        className={`group relative flex items-center justify-start h-[45px] border-0 cursor-pointer overflow-hidden transition-all duration-300 shadow-[2px_2px_10px_rgba(0,0,0,0.2)] bg-primary hover:bg-primary-dark text-white active:translate-x-[2px] active:translate-y-[2px] disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:w-[45px] disabled:hover:rounded-full disabled:hover:bg-primary disabled:active:translate-x-0 disabled:active:translate-y-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50 focus-visible:ring-offset-2 ${isAiPanelOpen || isAskingAi
                          ? 'w-[156px] rounded-[40px]'
                          : 'w-[45px] rounded-full hover:w-[156px] hover:rounded-[40px] focus-visible:w-[156px] focus-visible:rounded-[40px]'
                          }`}
                      >
                        <span
                          className={`flex items-center justify-center text-white transition-all duration-300 ${isAiPanelOpen || isAskingAi
                            ? 'w-[44px] pl-3.5'
                            : 'w-full group-hover:w-[44px] group-hover:pl-3.5 group-focus-visible:w-[44px] group-focus-visible:pl-3.5 group-disabled:w-full group-disabled:pl-0'
                            }`}
                        >
                          {isAskingAi ? (
                            <RefreshCw size={17} className="animate-spin shrink-0" aria-hidden="true" />
                          ) : (
                            <Bot size={18} className="shrink-0" aria-hidden="true" />
                          )}
                        </span>
                        <span
                          className={`absolute right-0 text-white text-sm font-semibold whitespace-nowrap overflow-hidden text-center transition-all duration-300 ${isAiPanelOpen || isAskingAi
                            ? 'w-[112px] pr-3.5 opacity-100'
                            : 'w-0 opacity-0 group-hover:w-[112px] group-hover:pr-3.5 group-hover:opacity-100 group-focus-visible:w-[112px] group-focus-visible:pr-3.5 group-focus-visible:opacity-100 group-disabled:w-0 group-disabled:pr-0 group-disabled:opacity-0'
                            }`}
                        >
                          {isMastered ? 'Hỏi thêm AI' : 'Gợi ý AI'}
                        </span>
                      </button>

                      {!isMastered ? (
                        <button
                          type="submit"
                          disabled={!selectedOptions[item.questionId] || isPracticing || dismissingId !== null}
                          className="inline-flex items-center justify-center gap-2 min-h-[44px] rounded-xl bg-primary px-5 py-2.5 text-sm font-semibold text-white hover:bg-primary-dark transition-colors disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
                        >
                          {isPracticing && (
                            <RefreshCw size={15} className="animate-spin" aria-hidden="true" />
                          )}
                          Kiểm tra
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => void handleDismiss(item)}
                          disabled={isDismissing || practicingId !== null}
                          className="inline-flex items-center justify-center gap-2 min-h-[44px] rounded-xl bg-emerald-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-emerald-800 transition-colors disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600/50"
                        >
                          {isDismissing ? (
                            <RefreshCw size={15} className="animate-spin" aria-hidden="true" />
                          ) : (
                            <EyeOff size={15} aria-hidden="true" />
                          )}
                          Tiếp tục / Ẩn câu này
                        </button>
                      )}
                    </div>

                    {/* 1-Click AI Panel */}
                    {isAiPanelOpen && (
                      <div className="mt-4 rounded-xl border border-indigo-200 bg-indigo-50/50 p-4 text-slate-800 min-w-0 max-w-full overflow-hidden">
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex items-center gap-2">
                            <Bot size={16} className="shrink-0 text-indigo-700" aria-hidden="true" />
                            {isAskingAi ? (
                              <span className="text-xs font-semibold text-indigo-800">
                                Gia sư AI đang phân tích câu hỏi...
                              </span>
                            ) : aiError ? (
                              <span className="text-xs font-semibold text-red-700">
                                Không thể nhận phản hồi từ gia sư AI
                              </span>
                            ) : aiResponse ? (
                              <Badge variant="primary" size="sm">
                                {aiResponse.mode === 'explain'
                                  ? 'Giải thích chi tiết (AI)'
                                  : 'Gợi ý tư duy (AI)'}
                              </Badge>
                            ) : null}
                          </div>

                          <button
                            type="button"
                            onClick={() => handleCloseAiPanel(item.questionId)}
                            aria-label="Đóng khung gia sư AI"
                            className="inline-flex items-center justify-center rounded-lg p-1 text-slate-500 hover:bg-indigo-100 hover:text-slate-800 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40"
                          >
                            <X size={16} aria-hidden="true" />
                          </button>
                        </div>

                        {isAskingAi ? (
                          <div className="mt-2.5 flex items-center gap-2 text-sm text-indigo-900">
                            <RefreshCw size={15} className="animate-spin shrink-0 text-indigo-600" aria-hidden="true" />
                            <span>Đang tạo {isMastered ? 'giải thích chi tiết' : 'gợi ý tư duy'}...</span>
                          </div>
                        ) : aiError ? (
                          <div
                            role="alert"
                            className="mt-2.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-sm text-red-800"
                          >
                            <div className="flex items-start gap-2">
                              <AlertCircle size={16} className="mt-0.5 shrink-0 text-red-600" aria-hidden="true" />
                              <span>{aiError.message}</span>
                            </div>
                            <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto shrink-0">
                              {aiErrorResumePath && (
                                <button
                                  type="button"
                                  onClick={() => navigate(aiErrorResumePath)}
                                  className="inline-flex items-center gap-1.5 rounded-lg bg-primary hover:bg-primary-dark px-3 py-1.5 text-xs font-semibold text-white transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50"
                                >
                                  <span>Quay lại bài thi</span>
                                  <ArrowRight size={12} aria-hidden="true" />
                                </button>
                              )}
                              {!hideAiRetry && (
                                <button
                                  type="button"
                                  onClick={() => void handleAskAi(item, true)}
                                  className="inline-flex items-center gap-1.5 rounded-lg bg-red-600 hover:bg-red-700 px-3 py-1.5 text-xs font-semibold text-white transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500"
                                >
                                  <RefreshCw size={12} aria-hidden="true" />
                                  Thử lại
                                </button>
                              )}
                            </div>
                          </div>
                        ) : aiResponse ? (
                          <div className="mt-2.5 space-y-2.5 min-w-0">
                            <div className="text-sm leading-relaxed text-slate-800 min-w-0">
                              <MarkdownRenderer content={aiResponse.answer} />
                            </div>
                            {aiResponse.isTruncated && (
                              <div
                                role="status"
                                className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900"
                              >
                                <div className="flex items-start gap-2">
                                  <AlertTriangle size={15} className="mt-0.5 shrink-0 text-amber-700" aria-hidden="true" />
                                  <span>
                                    Phản hồi của AI bị cắt ngắn do chạm giới hạn độ dài hoặc gián đoạn giữa chừng. Nội dung phía trên có thể chưa đầy đủ.
                                  </span>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => void handleAskAi(item, true)}
                                  className="inline-flex items-center gap-1.5 self-start sm:self-auto shrink-0 rounded-lg bg-amber-600 hover:bg-amber-700 px-2.5 py-1 text-xs font-semibold text-white transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600/50"
                                >
                                  <RefreshCw size={12} aria-hidden="true" />
                                  Tạo lại
                                </button>
                              </div>
                            )}

                            {/* Hỏi tiếp đa lượt với Gia sư AI (không dùng xếp hàng) */}
                            <div className="pt-2.5 border-t border-indigo-200/70 flex flex-wrap items-center justify-between gap-2">
                              <span className="text-[11.5px] font-medium text-indigo-800/80">
                                Muốn trao đổi sâu hơn về câu này?
                              </span>
                              <div className="flex flex-wrap items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleContinueInTutor(
                                      item,
                                      item.mastered
                                        ? `Cho mình 1 ví dụ tương tự câu hỏi này (môn ${item.category}) để luyện thêm.`
                                        : `Giải thích giúp mình kiến thức nền cần nhớ để tự suy luận câu này (đừng lộ đáp án).`
                                    )
                                  }
                                  className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 bg-white hover:bg-indigo-100/70 px-2.5 py-1.5 text-[11.5px] font-semibold text-indigo-700 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40"
                                >
                                  <span>{item.mastered ? 'Ví dụ tương tự' : 'Ôn kiến thức nền'}</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleContinueInTutor(item)}
                                  className="inline-flex items-center gap-1.5 rounded-lg bg-primary hover:bg-primary-dark px-3 py-1.5 text-[11.5px] font-semibold text-white transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
                                >
                                  <MessageSquarePlus size={13} aria-hidden="true" />
                                  <span>Hỏi tiếp với Gia sư AI</span>
                                </button>
                              </div>
                            </div>
                          </div>
                        ) : null}
                      </div>
                    )}
                  </form>
                </article>
              );
            })}
          </div>
        )}

        {/* Pagination */}
        {totalPages > 1 && (
          <nav
            aria-label="Phân trang câu hỏi làm sai"
            className="flex flex-wrap items-center justify-between gap-3 bg-surface-card border border-surface-border rounded-2xl px-4 py-3 shadow-sm"
          >
            <div className="text-xs font-medium text-slate-600">
              Trang <strong className="text-slate-900">{page}</strong> /{' '}
              <strong className="text-slate-900">{totalPages}</strong> · Tổng{' '}
              <strong className="text-slate-900">{totalCount}</strong> câu
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setLoading(true);
                  setPage((p) => Math.max(1, p - 1));
                }}
                disabled={page <= 1 || loading}
                className="inline-flex items-center gap-1 min-h-[40px] rounded-xl border border-surface-border bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
              >
                <ChevronLeft size={15} aria-hidden="true" />
                Trước
              </button>

              <button
                type="button"
                onClick={() => {
                  setLoading(true);
                  setPage((p) => Math.min(totalPages, p + 1));
                }}
                disabled={page >= totalPages || loading}
                className="inline-flex items-center gap-1 min-h-[40px] rounded-xl border border-surface-border bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
              >
                Sau
                <ChevronRight size={15} aria-hidden="true" />
              </button>
            </div>
          </nav>
        )}
      </div>

      {toast && (
        <div className="fixed bottom-5 right-5 z-50 max-w-sm w-full px-4 sm:px-0 pointer-events-none">
          <Toast
            variant={toast.variant}
            message={toast.message}
            duration={toast.duration}
            onClose={() => setToast(null)}
          />
        </div>
      )}
    </UserLayout>
  );
};

export default WrongQuestions;
