import React, { useEffect, useState, useRef, useCallback } from 'react';
import { useParams, useNavigate, useLocation } from 'react-router-dom';
import api from '../../api/client';
import { examResultsApi, type SaveAnswerPayload } from '../../api/services';
import { ConfirmDialog, QuestionContentRenderer, Toast } from '../../components/ui';
import {
  Clock,
  Send,
  ChevronLeft,
  ChevronRight,
  CheckCircle,
  Bookmark,
  AlertCircle,
  AlertTriangle,
  RefreshCw,
  Layers,
  Maximize2,
  X,
  ZoomIn,
} from 'lucide-react';
import { getImageUrl } from '../../utils/imageUrl';

interface Question {
  questionId: number;
  questionContent: string;
  optionA: string;
  optionB: string;
  optionC: string | null;
  optionD: string | null;
  questionOrder: number;
  imageUrl?: string | null;
}

interface ExamInfo {
  examId: number;
  title: string | null;
  description: string | null;
  category: string | null;
  timeLimit: number;
}

interface SavedAnswerItem {
  questionId: number;
  selectedOption: string | null;
}

type SaveStatus = 'idle' | 'saving' | 'saved' | 'error';
type FlushFailureReason = 'time_expired' | 'terminal' | 'network';

interface FlushResult {
  ok: boolean;
  reason?: FlushFailureReason;
}

const AUTOSAVE_DEBOUNCE_MS = 250;
const pendingExitTimers = new Map<number, number>();

const ExamTaking: React.FC = () => {
  const { resultId } = useParams<{ resultId: string; examId: string }>();
  const navigate = useNavigate();
  const location = useLocation();
  const [exam, setExam] = useState<ExamInfo | null>(null);
  const [questions, setQuestions] = useState<Question[]>([]);
  const [answers, setAnswers] = useState<Record<number, string>>({});
  const [flagged, setFlagged] = useState<Record<number, boolean>>({});
  const [timeLeft, setTimeLeft] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [showSubmitConfirm, setShowSubmitConfirm] = useState(false);
  const [tabLeaveWarningOpen, setTabLeaveWarningOpen] = useState(false);
  const [exitCount, setExitCount] = useState(0);
  const [forcedExitSubmitted, setForcedExitSubmitted] = useState(false);
  const [autoSubmitError, setAutoSubmitError] = useState('');
  const [sessionExpiredNotice, setSessionExpiredNotice] = useState(false);
  const [saveStatus, setSaveStatus] = useState<SaveStatus>('idle');
  const [saveErrorMessage, setSaveErrorMessage] = useState('');
  const [toast, setToast] = useState<{ message: string; variant: 'error' | 'warning' | 'info' } | null>(null);
  const [currentQ, setCurrentQ] = useState(0);
  const [viewMode, setViewMode] = useState<'all' | 'focus'>('all');
  const [gridFilter, setGridFilter] = useState<'all' | 'unanswered' | 'flagged'>('all');
  const [mobileGridOpen, setMobileGridOpen] = useState(false);
  const [lightboxImage, setLightboxImage] = useState<{ src: string; alt: string } | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const questionRefs = useRef<(HTMLElement | null)[]>([]);
  const answersRef = useRef(answers);
  const submittingRef = useRef(false);
  const exitInFlightRef = useRef(false);
  const lastExitSentAtRef = useRef(0);
  const beforeUnloadAtRef = useRef(0);
  const examLoadedRef = useRef(false);
  const [timeExpired, setTimeExpired] = useState(false);
  const timeExpiredRef = useRef(false);

  // Hàng đợi & coalescing cho Autosave
  const pendingChangesRef = useRef<Map<number, string | null>>(new Map());
  const failedChangesRef = useRef<Map<number, string | null>>(new Map());
  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const activeSavePromiseRef = useRef<Promise<FlushResult> | null>(null);
  const sessionBlockedRef = useRef(false);
  const blockReasonRef = useRef<FlushFailureReason | null>(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, []);

  useEffect(() => {
    answersRef.current = answers;
  }, [answers]);

  const endTimeRef = useRef<number>(0);

  const handleAutosaveApiError = useCallback((err: unknown): FlushFailureReason => {
    const apiErr = err as { response?: { status?: number; data?: { code?: string; message?: string } } };
    const status = apiErr.response?.status;
    const code = apiErr.response?.data?.code;
    const serverMsg = apiErr.response?.data?.message;

    if (status === 409) {
      sessionBlockedRef.current = true;
      if (code === 'EXAM_TIME_EXPIRED') {
        blockReasonRef.current = 'time_expired';
        if (timerRef.current) clearInterval(timerRef.current);
        if (mountedRef.current) {
          setTimeLeft(0);
          setSessionExpiredNotice(true);
          setSaveErrorMessage('Đã hết thời gian làm bài, không thể lưu thêm đáp án.');
          setToast({
            variant: 'warning',
            message: serverMsg || 'Đã hết thời gian làm bài. Không thể lưu thêm câu trả lời.',
          });
        }
        return 'time_expired';
      }

      blockReasonRef.current = 'terminal';
      if (code === 'EXAM_ALREADY_SUBMITTED' || code === 'EXAM_EXPIRED') {
        if (timerRef.current) clearInterval(timerRef.current);
        if (mountedRef.current) {
          setSaveErrorMessage(serverMsg || 'Phiên làm bài đã kết thúc.');
          setToast({
            variant: 'warning',
            message: serverMsg || 'Phiên làm bài đã kết thúc.',
          });
        }
        return 'terminal';
      }

      if (mountedRef.current) {
        setSaveErrorMessage(serverMsg || 'Phiên làm bài không hợp lệ.');
        setToast({
          variant: 'error',
          message: serverMsg || 'Phiên làm bài không hợp lệ.',
        });
      }
      return 'terminal';
    }

    if (mountedRef.current) {
      setSaveErrorMessage(serverMsg || 'Không thể lưu nháp do lỗi kết nối. Dữ liệu vẫn được giữ trên máy.');
    }
    return 'network';
  }, []);

  const drainSaveQueue = useCallback(async (): Promise<FlushResult> => {
    if (activeSavePromiseRef.current) {
      await activeSavePromiseRef.current;
    }

    const numericResultId = Number(resultId);
    if (!Number.isFinite(numericResultId) || numericResultId <= 0) {
      return { ok: false, reason: 'network' };
    }

    if (sessionBlockedRef.current) {
      return { ok: false, reason: blockReasonRef.current ?? 'terminal' };
    }

    if (pendingChangesRef.current.size === 0 && failedChangesRef.current.size === 0) {
      return { ok: true };
    }

    const run = async (): Promise<FlushResult> => {
      while (pendingChangesRef.current.size > 0 || failedChangesRef.current.size > 0) {
        if (sessionBlockedRef.current) {
          return { ok: false, reason: blockReasonRef.current ?? 'terminal' };
        }

        const batchMap = new Map<number, string | null>(failedChangesRef.current);
        failedChangesRef.current.clear();

        for (const [qId, opt] of pendingChangesRef.current.entries()) {
          batchMap.set(qId, opt);
        }
        pendingChangesRef.current.clear();

        const payload: SaveAnswerPayload[] = Array.from(batchMap.entries()).map(
          ([questionId, selectedOption]) => ({
            questionId,
            selectedOption,
          })
        );

        if (payload.length === 0) continue;

        if (mountedRef.current) {
          setSaveStatus('saving');
          setSaveErrorMessage('');
        }

        try {
          const res = await examResultsApi.saveAnswers(numericResultId, payload);
          if (typeof res.data?.remainingSeconds === 'number' && mountedRef.current) {
            const srvRemaining = Math.max(0, res.data.remainingSeconds);
            const localRemaining = Math.round((endTimeRef.current - Date.now()) / 1000);
            if (localRemaining > srvRemaining + 2) {
              endTimeRef.current = Date.now() + srvRemaining * 1000;
              setTimeLeft(srvRemaining);
            }
          }
        } catch (err) {
          for (const [qId, opt] of batchMap.entries()) {
            if (!pendingChangesRef.current.has(qId)) {
              failedChangesRef.current.set(qId, opt);
            }
          }
          if (mountedRef.current) {
            setSaveStatus('error');
          }
          const failureReason = handleAutosaveApiError(err);
          return { ok: false, reason: failureReason };
        }
      }

      if (mountedRef.current) {
        setSaveStatus('saved');
      }
      return { ok: true };
    };

    const promise = run().finally(() => {
      activeSavePromiseRef.current = null;
    });
    activeSavePromiseRef.current = promise;
    return promise;
  }, [resultId, handleAutosaveApiError]);

  const flushPendingAutosaves = useCallback(async (): Promise<FlushResult> => {
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }

    if (activeSavePromiseRef.current) {
      const firstResult = await activeSavePromiseRef.current;
      if (!firstResult.ok && pendingChangesRef.current.size === 0 && failedChangesRef.current.size === 0) {
        return firstResult;
      }
    }

    if (sessionBlockedRef.current) {
      return { ok: false, reason: blockReasonRef.current ?? 'terminal' };
    }

    if (pendingChangesRef.current.size === 0 && failedChangesRef.current.size === 0) {
      return { ok: true };
    }

    return drainSaveQueue();
  }, [drainSaveQueue]);

  const scheduleAutosave = useCallback(() => {
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
    }
    debounceTimerRef.current = setTimeout(() => {
      debounceTimerRef.current = null;
      void drainSaveQueue();
    }, AUTOSAVE_DEBOUNCE_MS);
  }, [drainSaveQueue]);

  const handleSelectOption = useCallback(
    (questionId: number, option: 'A' | 'B' | 'C' | 'D', questionIdx: number) => {
      if (submittingRef.current || timeExpired || sessionBlockedRef.current) return;

      setCurrentQ(questionIdx);

      const currentSelected = answersRef.current[questionId];
      const nextOption: string | null = currentSelected === option ? null : option;

      const nextAnswers = { ...answersRef.current };
      if (nextOption === null) {
        delete nextAnswers[questionId];
      } else {
        nextAnswers[questionId] = nextOption;
      }

      answersRef.current = nextAnswers;
      setAnswers(nextAnswers);

      pendingChangesRef.current.set(questionId, nextOption);
      if (failedChangesRef.current.has(questionId)) {
        failedChangesRef.current.delete(questionId);
      }

      setSaveStatus('saving');
      setSaveErrorMessage('');
      scheduleAutosave();
    },
    [timeExpired, scheduleAutosave]
  );

  const handleRetrySave = useCallback(() => {
    if (sessionBlockedRef.current) return;
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
    void drainSaveQueue();
  }, [drainSaveQueue]);

  // Auto-submit: không hỏi confirm, gọi khi hết giờ
  const autoSubmit = useCallback(async () => {
    if (submittingRef.current) return;
    submittingRef.current = true;
    setSubmitting(true);
    setShowSubmitConfirm(false);
    timeExpiredRef.current = true;
    setTimeExpired(true);
    setAutoSubmitError('');
    if (timerRef.current) clearInterval(timerRef.current);
    try {
      const flushResult = await flushPendingAutosaves();
      // Khi Autosave bị chặn vì EXAM_TIME_EXPIRED, SubmitExam hiện tại vẫn nhận In_Progress nên gửi full answersRef.current
      if (!flushResult.ok && flushResult.reason !== 'time_expired') {
        submittingRef.current = false;
        setSubmitting(false);
        setAutoSubmitError(
          flushResult.reason === 'terminal'
            ? 'Phiên làm bài đã kết thúc trên hệ thống, không thể nộp thêm.'
            : 'Không thể đồng bộ câu trả lời nháp trước khi tự động nộp bài. Vui lòng thử nộp lại.'
        );
        return;
      }

      const payload = sessionBlockedRef.current
        ? []
        : Object.entries(answersRef.current).map(([qId, opt]) => ({
            questionId: Number(qId),
            selectedOption: opt,
          }));
      await examResultsApi.submit(Number(resultId), payload);
      // Chờ 2 giây để user thấy overlay rồi redirect
      setTimeout(() => navigate(`/user/result/${resultId}`), 2000);
    } catch (e: unknown) {
      console.error(e);
      const err = e as { response?: { status?: number } };
      if (err.response?.status === 404 || err.response?.status === 409) {
        // Phiên thi có thể vừa được Worker chốt Expired -> chuyển thẳng sang kết quả
        navigate(`/user/result/${resultId}`, { replace: true });
        return;
      }
      submittingRef.current = false;
      setSubmitting(false);
      setAutoSubmitError('Không thể tự động nộp bài do lỗi kết nối. Vui lòng thử nộp lại.');
    }
  }, [resultId, navigate, flushPendingAutosaves]);

  // Mở hộp thoại xác nhận nộp bài thủ công
  const handleSubmitClick = useCallback(() => {
    if (submittingRef.current || timeExpired) return;
    setShowSubmitConfirm(true);
  }, [timeExpired]);

  // Thực hiện nộp bài sau khi xác nhận
  const confirmSubmit = useCallback(async () => {
    if (submittingRef.current) return;
    submittingRef.current = true;
    setSubmitting(true);
    try {
      const flushResult = await flushPendingAutosaves();
      if (!flushResult.ok && flushResult.reason !== 'time_expired') {
        submittingRef.current = false;
        setSubmitting(false);
        setShowSubmitConfirm(false);
        setToast({
          variant: 'error',
          message:
            flushResult.reason === 'terminal'
              ? 'Phiên làm bài đã kết thúc trên hệ thống, không thể nộp lại.'
              : 'Không thể đồng bộ toàn bộ câu trả lời nháp lên máy chủ. Đáp án của bạn vẫn được giữ, vui lòng thử lại.',
        });
        return;
      }

      const payload = sessionBlockedRef.current
        ? []
        : Object.entries(answersRef.current).map(([qId, opt]) => ({
            questionId: Number(qId),
            selectedOption: opt,
          }));
      await examResultsApi.submit(Number(resultId), payload);
      if (timerRef.current) clearInterval(timerRef.current);
      setShowSubmitConfirm(false);
      navigate(`/user/result/${resultId}`);
    } catch (e: unknown) {
      console.error(e);
      const err = e as { response?: { status?: number } };
      if (err.response?.status === 404 || err.response?.status === 409) {
        if (timerRef.current) clearInterval(timerRef.current);
        setShowSubmitConfirm(false);
        navigate(`/user/result/${resultId}`, { replace: true });
        return;
      }
      submittingRef.current = false;
      setSubmitting(false);
      setShowSubmitConfirm(false);
      setToast({
        variant: 'error',
        message: 'Không thể nộp bài lúc này. Câu trả lời của bạn vẫn được giữ, vui lòng thử lại.',
      });
    }
  }, [resultId, navigate, flushPendingAutosaves]);

  const loadExam = useCallback(
    async (isMounted?: () => boolean) => {
      const numericResultId = Number(resultId);
      if (!Number.isFinite(numericResultId) || numericResultId <= 0) {
        setLoadError('Mã phiên làm bài không hợp lệ.');
        setLoading(false);
        return;
      }

      try {
        sessionBlockedRef.current = false;
        blockReasonRef.current = null;
        timeExpiredRef.current = false;
        pendingChangesRef.current.clear();
        failedChangesRef.current.clear();

        const res = await examResultsApi.getSession(numericResultId);
        if (isMounted && !isMounted()) return;

        const data = res.data;
        setExam(data.examInfo ?? null);

        const loadedQuestions: Question[] = Array.isArray(data.questions)
          ? [...data.questions].sort((a: Question, b: Question) => (a.questionOrder ?? 0) - (b.questionOrder ?? 0))
          : [];
        setQuestions(loadedQuestions);

        const restoredAnswers: Record<number, string> = {};
        if (Array.isArray(data.savedAnswers)) {
          for (const item of data.savedAnswers as SavedAnswerItem[]) {
            if (item && typeof item.questionId === 'number' && typeof item.selectedOption === 'string') {
              const normalized = item.selectedOption.trim().toUpperCase();
              if (normalized === 'A' || normalized === 'B' || normalized === 'C' || normalized === 'D') {
                restoredAnswers[item.questionId] = normalized;
              }
            }
          }
        }
        answersRef.current = restoredAnswers;
        setAnswers(restoredAnswers);
        setSaveStatus(Object.keys(restoredAnswers).length > 0 ? 'saved' : 'idle');
        setSaveErrorMessage('');

        const serverExitCount = typeof data.exitCount === 'number' ? data.exitCount : 0;
        setExitCount(serverExitCount);

        const remaining = typeof data.remainingSeconds === 'number' ? Math.max(0, data.remainingSeconds) : 0;
        const isReadOnlySession = Boolean(data.isReadOnly) || Boolean(data.inGracePeriod) || remaining === 0;
        setTimeLeft(isReadOnlySession ? 0 : remaining);

        if (isReadOnlySession) {
          endTimeRef.current = 0;
          sessionBlockedRef.current = true;
          blockReasonRef.current = 'time_expired';
          setSessionExpiredNotice(true);
        } else {
          endTimeRef.current = Date.now() + remaining * 1000;
          setSessionExpiredNotice(false);
        }

        examLoadedRef.current = true;
        setLoadError('');

        if (serverExitCount >= 1) {
          const navState = location.state as { fromLoginRedirect?: boolean } | null;
          setToast({
            variant: 'warning',
            message: navState?.fromLoginRedirect
              ? 'Bạn đã thoát khỏi bài thi 1 lần trước đó. Vui lòng giữ nguyên trên tab thi — rời khỏi tab hoặc thoát thêm lần nữa sẽ bị cưỡng chế nộp bài!'
              : 'Cảnh báo: Bạn đã thoát bài thi 1 lần. Nếu rời tab hoặc thoát thêm lần nữa, hệ thống sẽ cưỡng chế nộp bài!',
          });
        }
      } catch (e: unknown) {
        console.error(e);
        if (isMounted && !isMounted()) return;
        const err = e as { response?: { status?: number; data?: { code?: string; message?: string } } };
        const status = err.response?.status;
        const code = err.response?.data?.code;
        const serverMsg = err.response?.data?.message;

        if (status === 409 && (code === 'EXAM_ALREADY_SUBMITTED' || code === 'EXAM_EXPIRED')) {
          navigate(`/user/result/${numericResultId}`, { replace: true });
          return;
        }

        setLoadError(serverMsg || 'Không thể tải phiên làm bài. Vui lòng kiểm tra kết nối và thử lại.');
      } finally {
        if (!isMounted || isMounted()) setLoading(false);
      }
    },
    [resultId, navigate, location.state]
  );

  useEffect(() => {
    let active = true;
    const run = async () => {
      await loadExam(() => active);
    };
    void run();
    return () => {
      active = false;
    };
  }, [loadExam]);

  const handleRetryLoad = () => {
    setLoading(true);
    setLoadError('');
    void loadExam();
  };

  // Ref để timer luôn gọi được autoSubmit mới nhất mà không cần restart effect
  const autoSubmitRef = useRef(autoSubmit);
  useEffect(() => {
    autoSubmitRef.current = autoSubmit;
  }, [autoSubmit]);

  const hasTime = timeLeft > 0;
  useEffect(() => {
    if (!hasTime) return;
    // Dùng Date.now() để tính thời gian còn lại — không bị ảnh hưởng bởi throttle của trình duyệt
    timerRef.current = setInterval(() => {
      const remaining = Math.round((endTimeRef.current - Date.now()) / 1000);
      if (remaining <= 0) {
        clearInterval(timerRef.current!);
        setTimeLeft(0);
        autoSubmitRef.current();
      } else {
        setTimeLeft(remaining);
      }
    }, 500); // 500ms để nhạy hơn khi quay lại tab
    return () => clearInterval(timerRef.current!);
  }, [hasTime]);

  // Sync ngay khi quay lại tab (visibilitychange)
  useEffect(() => {
    const handleVisibility = () => {
      if (
        document.visibilityState === 'visible' &&
        endTimeRef.current > 0 &&
        !sessionBlockedRef.current &&
        !submittingRef.current &&
        !timeExpiredRef.current
      ) {
        const remaining = Math.round((endTimeRef.current - Date.now()) / 1000);
        if (remaining <= 0) {
          setTimeLeft(0);
          autoSubmitRef.current();
        } else {
          setTimeLeft(remaining);
        }
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => document.removeEventListener('visibilitychange', handleVisibility);
  }, []);

  // Theo dõi rời khỏi tab / chuyển cửa sổ / đóng tab / tải lại trang / bấm Back
  useEffect(() => {
    const numericResultId = Number(resultId);
    if (!Number.isFinite(numericResultId) || numericResultId <= 0) return;

    // Nếu là remount (React StrictMode), hủy timer thoát pending
    const existingTimer = pendingExitTimers.get(numericResultId);
    if (existingTimer !== undefined) {
      window.clearTimeout(existingTimer);
      pendingExitTimers.delete(numericResultId);
    }

    let blurTimer: number | null = null;

    const canTrackExit = () =>
      examLoadedRef.current &&
      !loading &&
      !loadError &&
      !submittingRef.current &&
      !timeExpiredRef.current &&
      !sessionBlockedRef.current;

    const buildAnswersPayload = (): SaveAnswerPayload[] =>
      Object.entries(answersRef.current).map(([qId, opt]) => ({
        questionId: Number(qId),
        selectedOption: opt,
      }));

    const sendExitKeepalive = () => {
      if (!canTrackExit() || exitInFlightRef.current) return;
      const now = Date.now();
      if (now - lastExitSentAtRef.current < 1500) return;
      lastExitSentAtRef.current = now;

      const token = localStorage.getItem('token');
      if (!token) return;

      const baseURL = (api.defaults.baseURL || 'http://localhost:5288/api').replace(/\/$/, '');
      try {
        void fetch(`${baseURL}/ExamResults/${numericResultId}/exit`, {
          method: 'POST',
          keepalive: true,
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ answers: buildAnswersPayload() }),
        });
      } catch {
        // Bỏ qua lỗi mạng khi tab đang đóng
      }
    };

    const recordAsyncExit = async () => {
      if (!canTrackExit() || exitInFlightRef.current) return;
      const now = Date.now();
      if (now - lastExitSentAtRef.current < 1500) return;
      lastExitSentAtRef.current = now;
      exitInFlightRef.current = true;

      try {
        const res = await examResultsApi.exitExam(numericResultId, buildAnswersPayload());
        if (!mountedRef.current) return;
        const data = res.data;

        if (data.forcedSubmit || data.alreadyCompleted) {
          submittingRef.current = true;
          if (timerRef.current) clearInterval(timerRef.current);
          setTabLeaveWarningOpen(false);
          setForcedExitSubmitted(true);
          window.setTimeout(() => {
            navigate(`/user/result/${numericResultId}`, {
              replace: true,
              state: { forcedExitSubmit: true },
            });
          }, 2000);
          return;
        }

        setExitCount(data.exitCount);
        setTabLeaveWarningOpen(true);
      } catch {
        // Giữ nguyên phiên thi nếu lỗi kết nối mạng
      } finally {
        exitInFlightRef.current = false;
      }
    };

    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (canTrackExit() && endTimeRef.current > Date.now()) {
        beforeUnloadAtRef.current = Date.now();
        e.preventDefault();
        e.returnValue = '';
      }
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        void recordAsyncExit();
      }
    };

    const handleWindowBlur = () => {
      if (blurTimer !== null) {
        window.clearTimeout(blurTimer);
      }
      blurTimer = window.setTimeout(() => {
        blurTimer = null;
        if (!canTrackExit()) return;
        if (document.visibilityState !== 'visible') return;
        if (document.hasFocus()) return;
        // Bỏ qua nếu blur do trình duyệt vừa mở popup xác nhận beforeunload
        if (Date.now() - beforeUnloadAtRef.current < 2500) return;
        void recordAsyncExit();
      }, 250);
    };

    const handleWindowFocus = () => {
      if (blurTimer !== null) {
        window.clearTimeout(blurTimer);
        blurTimer = null;
      }
    };

    const handlePageHide = () => {
      sendExitKeepalive();
    };

    window.addEventListener('beforeunload', handleBeforeUnload);
    window.addEventListener('pagehide', handlePageHide);
    window.addEventListener('blur', handleWindowBlur);
    window.addEventListener('focus', handleWindowFocus);
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      if (blurTimer !== null) {
        window.clearTimeout(blurTimer);
      }
      window.removeEventListener('beforeunload', handleBeforeUnload);
      window.removeEventListener('pagehide', handlePageHide);
      window.removeEventListener('blur', handleWindowBlur);
      window.removeEventListener('focus', handleWindowFocus);
      document.removeEventListener('visibilitychange', handleVisibilityChange);

      if (canTrackExit()) {
        const timerId = window.setTimeout(() => {
          pendingExitTimers.delete(numericResultId);
          sendExitKeepalive();
        }, 120);
        pendingExitTimers.set(numericResultId, timerId);
      }
    };
  }, [resultId, loading, loadError, navigate]);

  const formatTime = (s: number) => {
    const m = Math.floor(s / 60);
    const sec = s % 60;
    return `${m.toString().padStart(2, '0')}:${sec.toString().padStart(2, '0')}`;
  };

  const scrollToQ = useCallback(
    (idx: number) => {
      setCurrentQ(idx);
      setMobileGridOpen(false);
      if (viewMode === 'all') {
        requestAnimationFrame(() => {
          questionRefs.current[idx]?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        });
      } else {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    },
    [viewMode]
  );

  const toggleFlag = useCallback((questionId: number) => {
    setFlagged((prev) => ({ ...prev, [questionId]: !prev[questionId] }));
  }, []);

  // Keyboard shortcuts: A/B/C/D or 1/2/3/4, ArrowLeft/ArrowRight, F to flag, Escape for lightbox
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (lightboxImage) {
          setLightboxImage(null);
          return;
        }
        if (mobileGridOpen) {
          setMobileGridOpen(false);
          return;
        }
      }

      if (showSubmitConfirm || lightboxImage || timeExpired || submitting || loading || questions.length === 0) {
        return;
      }

      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) {
        return;
      }

      const key = e.key.toLowerCase();
      const activeQ = questions[currentQ];
      if (!activeQ) return;

      const optMap: Record<string, 'A' | 'B' | 'C' | 'D'> = {
        a: 'A',
        '1': 'A',
        b: 'B',
        '2': 'B',
        c: 'C',
        '3': 'C',
        d: 'D',
        '4': 'D',
      };

      const mappedOpt = optMap[key];
      if (mappedOpt) {
        const val = activeQ[`option${mappedOpt}` as keyof Question] as string | null | undefined;
        if (typeof val === 'string' && val.trim().length > 0) {
          e.preventDefault();
          handleSelectOption(activeQ.questionId, mappedOpt, currentQ);
        }
        return;
      }

      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        scrollToQ(Math.max(0, currentQ - 1));
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        scrollToQ(Math.min(questions.length - 1, currentQ + 1));
      } else if (key === 'f') {
        e.preventDefault();
        toggleFlag(activeQ.questionId);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    currentQ,
    questions,
    showSubmitConfirm,
    lightboxImage,
    mobileGridOpen,
    timeExpired,
    submitting,
    loading,
    handleSelectOption,
    scrollToQ,
    toggleFlag,
  ]);

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen bg-surface-bg px-4" role="status">
        <div className="flex flex-col items-center gap-4">
          <div className="w-12 h-12 border-4 border-surface-border border-t-primary rounded-full animate-spin" />
          <p className="text-sm font-semibold text-slate-600">Đang chuẩn bị đề thi...</p>
        </div>
      </div>
    );
  }

  if (loadError || !exam) {
    return (
      <div className="flex items-center justify-center min-h-screen bg-surface-bg px-4">
        <div
          role="alert"
          className="max-w-md w-full bg-surface-card border border-surface-border rounded-2xl p-6 sm:p-8 text-center shadow-sm flex flex-col items-center gap-3"
        >
          <div className="w-12 h-12 rounded-full bg-red-50 text-red-600 flex items-center justify-center">
            <AlertCircle size={24} aria-hidden="true" />
          </div>
          <h1 className="text-lg font-extrabold text-slate-900">Không thể mở bài thi</h1>
          <p className="text-sm text-slate-600">
            {loadError || 'Đề thi không tồn tại hoặc chưa sẵn sàng.'}
          </p>
          <div className="flex flex-wrap justify-center gap-2.5 mt-2">
            <button
              type="button"
              onClick={handleRetryLoad}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-primary hover:bg-primary-dark text-white text-xs font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
            >
              <RefreshCw size={14} aria-hidden="true" /> Thử lại
            </button>
            <button
              type="button"
              onClick={() => navigate('/user/exams')}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-surface-border bg-surface-card text-slate-700 hover:bg-slate-50 text-xs font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
            >
              Quay lại đề thi
            </button>
          </div>
        </div>
      </div>
    );
  }

  const answeredCount = Object.keys(answers).length;
  const unansweredCount = Math.max(0, questions.length - answeredCount);
  const flaggedCount = Object.values(flagged).filter(Boolean).length;
  const progressPct = questions.length ? Math.round((answeredCount / questions.length) * 100) : 0;
  const isLowTime = timeLeft < 300;
  const totalSeconds = exam.timeLimit ? exam.timeLimit * 60 : 1;
  const timeRatioPct = Math.max(0, Math.min(100, (timeLeft / totalSeconds) * 100));

  return (
    <div className="min-h-screen bg-surface-bg font-sans text-slate-900 relative">
      {toast && (
        <div className="fixed top-4 right-4 z-[60] w-[calc(100vw-2rem)] sm:w-96">
          <Toast
            variant={toast.variant}
            message={toast.message}
            duration={5000}
            onClose={() => setToast(null)}
          />
        </div>
      )}

      {/* Overlay cưỡng chế nộp bài do thoát lần 2 */}
      {forcedExitSubmitted && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Thông báo cưỡng chế nộp bài"
          className="fixed inset-0 z-[999] bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div className="bg-surface-card rounded-3xl p-8 sm:p-10 flex flex-col items-center gap-5 shadow-2xl text-center max-w-sm w-full animate-bounce-in">
            <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-full bg-red-100 flex items-center justify-center">
              <AlertTriangle size={36} className="text-red-600" aria-hidden="true" />
            </div>
            <div>
              <h2 className="text-xl sm:text-2xl font-black text-slate-900 mb-1.5">
                Cưỡng chế nộp bài!
              </h2>
              <p className="text-slate-600 text-sm leading-relaxed">
                Bạn đã thoát khỏi bài thi lần thứ 2. Hệ thống đã tự động nộp bài và chấm điểm.
                <br />
                Đang chuyển đến trang kết quả...
              </p>
            </div>
            <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
              <div
                className="h-full bg-red-500 rounded-full animate-[shrink_2s_linear_forwards]"
                style={{ width: '100%' }}
              />
            </div>
          </div>
        </div>
      )}

      {/* Overlay hết giờ */}
      {timeExpired && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Thông báo hết giờ làm bài"
          className="fixed inset-0 z-[999] bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div className="bg-surface-card rounded-3xl p-8 sm:p-10 flex flex-col items-center gap-5 shadow-2xl text-center max-w-sm w-full animate-bounce-in">
            <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-full bg-red-100 flex items-center justify-center">
              <Clock size={36} className="text-red-600" aria-hidden="true" />
            </div>
            <div>
              <h2 className="text-2xl font-black text-slate-900 mb-1">Hết giờ!</h2>
              {autoSubmitError ? (
                <p className="text-red-600 text-sm font-medium">{autoSubmitError}</p>
              ) : (
                <p className="text-slate-600 text-sm">
                  Bài thi đã được nộp tự động.
                  <br />
                  Đang chuyển đến trang kết quả...
                </p>
              )}
            </div>
            {autoSubmitError ? (
              <button
                type="button"
                disabled={submitting}
                onClick={() => void autoSubmit()}
                className="w-full py-2.5 rounded-xl bg-primary hover:bg-primary-dark text-white text-sm font-bold transition-colors disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
              >
                {submitting ? 'Đang nộp bài...' : 'Thử nộp bài lại'}
              </button>
            ) : (
              <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                <div
                  className="h-full bg-red-500 rounded-full animate-[shrink_2s_linear_forwards]"
                  style={{ width: '100%' }}
                />
              </div>
            )}
          </div>
        </div>
      )}

      {/* Top Navbar */}
      <header className="h-16 bg-surface-card border-b border-surface-border sticky top-0 z-40 px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-3 shadow-sm">
        <div className="flex items-center gap-2.5 min-w-0">
          <img src="/logo.png" alt="QuizChat" className="w-8 h-8 object-contain shrink-0" />
          <span className="font-extrabold text-lg sm:text-xl text-primary truncate">QuizChat</span>
        </div>

        <div className="flex items-center gap-2 sm:gap-4 shrink-0">
          {/* Compact mobile/tablet timer pill */}
          <div
            aria-label={`Thời gian còn lại ${formatTime(timeLeft)}`}
            className={`lg:hidden inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-xs font-extrabold tabular-nums ${
              isLowTime
                ? 'bg-red-50 border-red-300 text-red-700'
                : 'bg-surface-muted border-surface-border text-slate-800'
            }`}
          >
            <Clock size={14} aria-hidden="true" />
            <span>{formatTime(timeLeft)}</span>
          </div>

          <button
            type="button"
            onClick={() => setMobileGridOpen(true)}
            className="lg:hidden px-3 py-1.5 rounded-full border border-surface-border bg-surface-card text-xs font-bold text-slate-700 hover:bg-surface-muted transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
          >
            Câu hỏi ({answeredCount}/{questions.length})
          </button>

          {/* Autosave status pill */}
          {saveStatus === 'saving' && (
            <div
              role="status"
              aria-live="polite"
              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full border border-amber-200 bg-amber-50 text-xs font-bold text-amber-800"
            >
              <RefreshCw size={12} className="animate-spin" aria-hidden="true" />
              <span>Đang lưu...</span>
            </div>
          )}
          {saveStatus === 'saved' && (
            <div
              role="status"
              aria-live="polite"
              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full border border-emerald-200 bg-emerald-50 text-xs font-bold text-emerald-700"
            >
              <CheckCircle size={12} aria-hidden="true" />
              <span>Đã lưu</span>
            </div>
          )}
          {saveStatus === 'error' && (
            <div
              role="alert"
              className="inline-flex items-center gap-2 px-3 py-1 rounded-full border border-red-200 bg-red-50 text-xs font-bold text-red-700"
            >
              <AlertCircle size={12} aria-hidden="true" />
              <span>Lưu thất bại</span>
              {!sessionExpiredNotice && (
                <button
                  type="button"
                  onClick={handleRetrySave}
                  className="underline hover:text-red-900 focus-visible:outline-none"
                >
                  Thử lại
                </button>
              )}
            </div>
          )}

          <div className="hidden sm:flex items-center gap-2 px-3 py-1 bg-primary-light rounded-full border border-primary/20">
            <div className="w-2 h-2 rounded-full bg-primary animate-pulse" aria-hidden="true" />
            <span className="text-xs font-bold text-primary-dark">PHIÊN LÀM BÀI TRỰC TUYẾN</span>
          </div>
        </div>
      </header>

      <div className="max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8 py-5 sm:py-8 flex flex-col lg:flex-row gap-6 lg:gap-8">
        {/* Main Content */}
        <main className="flex-1 min-w-0 flex flex-col gap-6 sm:gap-8">
          {/* Header */}
          <div
            style={{ viewTransitionName: 'exam-card-morph' }}
            className="bg-surface-card p-5 sm:p-6 rounded-2xl border border-surface-border shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4"
          >
            <div className="min-w-0">
              <h1 className="text-xl sm:text-2xl lg:text-3xl font-black text-slate-900 mb-1 break-words">
                {exam.title}
              </h1>
              <p className="text-xs sm:text-sm font-semibold text-slate-500 flex flex-wrap items-center gap-2 uppercase tracking-wide">
                Chủ đề:{' '}
                <span className="text-slate-700">{exam.description || exam.category}</span>
              </p>
            </div>

            {questions.length > 1 && (
              <div
                role="group"
                aria-label="Chế độ hiển thị câu hỏi"
                className="inline-flex items-center p-1 rounded-xl bg-surface-muted border border-surface-border shrink-0 self-start sm:self-center"
              >
                <button
                  type="button"
                  onClick={() => setViewMode('all')}
                  aria-pressed={viewMode === 'all'}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                    viewMode === 'all'
                      ? 'bg-surface-card text-primary shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Layers size={14} aria-hidden="true" />
                  Xem tất cả
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('focus')}
                  aria-pressed={viewMode === 'focus'}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                    viewMode === 'focus'
                      ? 'bg-surface-card text-primary shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Maximize2 size={14} aria-hidden="true" />
                  Tập trung (1 câu)
                </button>
              </div>
            )}
          </div>

          {exitCount >= 1 && (
            <div
              role="alert"
              className="flex items-start gap-3 rounded-2xl border-2 border-amber-400 bg-amber-50 p-4 text-sm text-amber-950 shadow-sm"
            >
              <AlertTriangle size={20} className="mt-0.5 shrink-0 text-amber-600" aria-hidden="true" />
              <div>
                <p className="font-extrabold">
                  Cảnh báo: Bạn đã thoát khỏi màn hình bài thi 1/1 lần cho phép!
                </p>
                <p className="text-xs text-amber-900 mt-0.5 leading-relaxed">
                  Vui lòng ở yên trong tab bài thi này cho đến khi nộp bài. Nếu chuyển tab, mở cửa sổ khác,
                  đóng tab hoặc tải lại trang thêm lần nữa, hệ thống sẽ{' '}
                  <strong>cưỡng chế nộp bài thi ngay lập tức</strong>.
                </p>
              </div>
            </div>
          )}

          {sessionExpiredNotice && (
            <div
              role="alert"
              className="flex items-start gap-3 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900"
            >
              <AlertCircle size={18} className="mt-0.5 shrink-0 text-amber-700" aria-hidden="true" />
              <div>
                <p className="font-bold">Đã hết thời gian làm bài.</p>
                <p className="text-xs text-amber-800 mt-0.5">
                  Hệ thống không cho phép lưu thêm đáp án sau khi hết giờ.
                </p>
              </div>
            </div>
          )}

          {saveStatus === 'error' && saveErrorMessage && !sessionExpiredNotice && (
            <div
              role="alert"
              className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-semibold text-red-700"
            >
              <span>{saveErrorMessage}</span>
              <button
                type="button"
                onClick={handleRetrySave}
                className="inline-flex items-center gap-1.5 self-start sm:self-auto px-3 py-1.5 rounded-lg bg-red-600 text-white hover:bg-red-700 transition-colors"
              >
                <RefreshCw size={12} aria-hidden="true" /> Thử lưu lại
              </button>
            </div>
          )}

          {/* Questions List */}
          {questions.length === 0 ? (
            <div className="bg-surface-card border border-dashed border-surface-border rounded-2xl p-10 text-center text-sm font-medium text-slate-600">
              Đề thi này hiện chưa có câu hỏi nào.
            </div>
          ) : (
            <div className="flex flex-col gap-5 sm:gap-6">
              {(viewMode === 'focus'
                ? questions.slice(currentQ, currentQ + 1).map((q) => ({ q, idx: currentQ }))
                : questions.map((q, idx) => ({ q, idx }))
              ).map(({ q, idx }) => {
                const selected = answers[q.questionId];
                const isFlagged = !!flagged[q.questionId];
                return (
                  <article
                    key={q.questionId}
                    ref={(el) => {
                      questionRefs.current[idx] = el;
                    }}
                    aria-label={`Câu hỏi ${idx + 1}`}
                    onFocusCapture={() => setCurrentQ(idx)}
                    className={`bg-surface-card rounded-2xl border transition-all duration-200 p-5 sm:p-7 ${
                      currentQ === idx
                        ? 'border-primary shadow-md shadow-primary/5'
                        : 'border-surface-border shadow-sm'
                    }`}
                  >
                    <div className="flex flex-col gap-4">
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center gap-2.5">
                          <span className="inline-flex items-center justify-center px-2.5 py-1 rounded-lg bg-primary-light text-primary-dark text-xs font-extrabold border border-primary/20">
                            Câu {idx + 1}/{questions.length}
                          </span>
                          {selected && (
                            <span className="text-xs font-semibold text-emerald-700">
                              Đã chọn {selected}
                            </span>
                          )}
                        </div>
                        <button
                          type="button"
                          aria-pressed={isFlagged}
                          onClick={() => {
                            setCurrentQ(idx);
                            toggleFlag(q.questionId);
                          }}
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 ${
                            isFlagged
                              ? 'bg-amber-50 border-amber-300 text-amber-800'
                              : 'bg-surface-card border-surface-border text-slate-600 hover:bg-surface-muted'
                          }`}
                        >
                          <Bookmark
                            size={13}
                            className={isFlagged ? 'fill-amber-500 text-amber-600' : ''}
                            aria-hidden="true"
                          />
                          <span>{isFlagged ? 'Đã đánh dấu' : 'Xem lại'}</span>
                        </button>
                      </div>

                      <div
                        role="heading"
                        aria-level={2}
                        className="text-base sm:text-lg font-bold text-slate-900 leading-relaxed break-words"
                      >
                        <QuestionContentRenderer
                          content={q.questionContent}
                          variant="block"
                          allowCodeCopy={false}
                        />
                      </div>

                      {q.imageUrl && (
                        <button
                          type="button"
                          onClick={() =>
                            setLightboxImage({
                              src: getImageUrl(q.imageUrl)!,
                              alt: `Hình minh họa câu ${idx + 1}`,
                            })
                          }
                          aria-label={`Phóng to hình minh họa câu ${idx + 1}`}
                          className="group relative rounded-xl overflow-hidden border border-surface-border bg-surface-bg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
                        >
                          <img
                            src={getImageUrl(q.imageUrl)!}
                            alt={`Hình minh họa câu ${idx + 1}`}
                            className="w-full object-contain max-h-72"
                          />
                          <span className="absolute bottom-2.5 right-2.5 inline-flex items-center gap-1 rounded-lg bg-slate-900/75 px-2.5 py-1 text-[11px] font-semibold text-white opacity-90 group-hover:opacity-100 transition-opacity">
                            <ZoomIn size={13} aria-hidden="true" /> Phóng to
                          </span>
                        </button>
                      )}

                      <div
                        role="radiogroup"
                        aria-label={`Các đáp án cho câu hỏi ${idx + 1}`}
                        className="grid grid-cols-1 gap-2.5 sm:gap-3"
                      >
                        {(['A', 'B', 'C', 'D'] as const)
                          .filter((opt) => {
                            const val = q[`option${opt}` as keyof Question] as string | null | undefined;
                            return typeof val === 'string' && val.trim().length > 0;
                          })
                          .map((opt) => {
                            const label = q[`option${opt}` as keyof Question] as string;
                            const isSelected = selected === opt;
                            return (
                              <button
                                key={opt}
                                type="button"
                                role="radio"
                                aria-checked={isSelected}
                                disabled={sessionExpiredNotice || timeExpired || submitting}
                                onClick={() => handleSelectOption(q.questionId, opt, idx)}
                                className={`group flex items-center gap-3.5 sm:gap-4 px-4 sm:px-5 py-3.5 sm:py-4 rounded-xl border-2 transition-all text-left disabled:opacity-60 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 ${
                                  isSelected
                                    ? 'border-primary bg-primary-light/50'
                                    : 'border-surface-border hover:border-primary/40 hover:bg-surface-bg'
                                }`}
                              >
                                <div
                                  aria-hidden="true"
                                  className={`w-8 h-8 rounded-full border-2 flex items-center justify-center text-xs font-black transition-all shrink-0 ${
                                    isSelected
                                      ? 'bg-primary border-primary text-white shadow-sm'
                                      : 'bg-surface-card border-slate-300 text-slate-600 group-hover:border-primary group-hover:text-primary'
                                  }`}
                                >
                                  {opt}
                                </div>
                                <span
                                  className={`text-sm font-semibold leading-snug break-words min-w-0 ${
                                    isSelected ? 'text-primary-dark' : 'text-slate-800'
                                  }`}
                                >
                                  <QuestionContentRenderer content={label} variant="inline" />
                                </span>
                              </button>
                            );
                          })}
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}

          {/* Navigation */}
          {questions.length > 0 && (
            <div className="flex flex-col gap-2 py-2 sm:py-4">
              <div className="flex flex-wrap justify-between items-center gap-3">
                <button
                  type="button"
                  onClick={() => scrollToQ(Math.max(0, currentQ - 1))}
                  disabled={currentQ === 0}
                  className="flex items-center gap-2 px-4 sm:px-6 py-2.5 sm:py-3 rounded-xl border border-surface-border bg-surface-card text-sm font-bold text-slate-700 hover:border-primary hover:text-primary transition-all disabled:opacity-40 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
                >
                  <ChevronLeft size={18} aria-hidden="true" /> Câu trước
                </button>
                <div className="text-xs font-bold text-slate-600 tracking-wider uppercase">
                  Câu {currentQ + 1} / {questions.length}
                </div>
                <button
                  type="button"
                  onClick={() => scrollToQ(Math.min(questions.length - 1, currentQ + 1))}
                  disabled={currentQ === questions.length - 1}
                  className="flex items-center gap-2 px-4 sm:px-6 py-2.5 sm:py-3 rounded-xl bg-primary text-white text-sm font-bold shadow-sm hover:bg-primary-dark transition-all disabled:opacity-40 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
                >
                  Câu tiếp <ChevronRight size={18} aria-hidden="true" />
                </button>
              </div>
              <p className="hidden lg:block text-center text-[11px] text-slate-400 font-medium">
                Phím tắt: <kbd className="px-1.5 py-0.5 rounded bg-slate-100 border border-slate-200 text-slate-600">A–D</kbd> hoặc <kbd className="px-1.5 py-0.5 rounded bg-slate-100 border border-slate-200 text-slate-600">1–4</kbd> chọn đáp án · <kbd className="px-1.5 py-0.5 rounded bg-slate-100 border border-slate-200 text-slate-600">←</kbd> <kbd className="px-1.5 py-0.5 rounded bg-slate-100 border border-slate-200 text-slate-600">→</kbd> chuyển câu · <kbd className="px-1.5 py-0.5 rounded bg-slate-100 border border-slate-200 text-slate-600">F</kbd> đánh dấu xem lại
              </p>
            </div>
          )}
        </main>

        {/* Sidebar */}
        <aside
          aria-label="Thông tin thời gian và danh sách câu hỏi"
          className="w-full lg:w-[340px] shrink-0 flex flex-col gap-5 lg:sticky lg:top-24 h-fit"
        >
          {/* Timer Card */}
          <div
            className={`bg-surface-card p-6 rounded-2xl border-2 shadow-sm text-center ${
              isLowTime ? 'border-red-400 bg-red-50/30' : 'border-surface-border'
            }`}
          >
            <div
              className={`flex items-center justify-center gap-2 text-xs font-extrabold uppercase tracking-widest mb-2.5 ${
                isLowTime ? 'text-red-700' : 'text-slate-600'
              }`}
            >
              <Clock size={14} aria-hidden="true" /> Thời gian còn lại
            </div>
            <div
              aria-live="off"
              className={`text-4xl sm:text-5xl font-black tracking-tight tabular-nums ${
                isLowTime ? 'text-red-600' : 'text-slate-900'
              }`}
            >
              {formatTime(timeLeft)}
            </div>
            {isLowTime && timeLeft > 0 && (
              <p className="mt-2 text-xs font-bold text-red-600">
                Sắp hết giờ làm bài!
              </p>
            )}
            <div className="mt-4 h-2 bg-slate-100 rounded-full overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-500 ${
                  isLowTime ? 'bg-red-500' : 'bg-primary'
                }`}
                style={{ width: `${timeRatioPct}%` }}
              />
            </div>
          </div>

          {/* Question Grid Card */}
          <div className="bg-surface-card p-5 sm:p-6 rounded-2xl border border-surface-border shadow-sm">
            <div className="flex justify-between items-center mb-3">
              <h2 className="text-sm font-extrabold text-slate-900 uppercase tracking-wider">
                Danh sách câu hỏi
              </h2>
              <span className="text-xs font-bold text-slate-600">
                Đã làm {answeredCount}/{questions.length}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-1.5 mb-3.5">
              {[
                { key: 'all', label: `Tất cả (${questions.length})` },
                { key: 'unanswered', label: `Chưa làm (${unansweredCount})` },
                { key: 'flagged', label: `Xem lại (${flaggedCount})` },
              ].map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setGridFilter(tab.key as 'all' | 'unanswered' | 'flagged')}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors ${
                    gridFilter === tab.key
                      ? 'bg-primary text-white'
                      : 'bg-surface-muted text-slate-600 hover:bg-slate-200/70'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
            <div className="grid grid-cols-5 sm:grid-cols-8 lg:grid-cols-5 gap-2">
              {questions.map((q, idx) => {
                const isAnswered = !!answers[q.questionId];
                const isActive = currentQ === idx;
                const isFlagged = !!flagged[q.questionId];
                if (gridFilter === 'unanswered' && isAnswered) return null;
                if (gridFilter === 'flagged' && !isFlagged) return null;
                return (
                  <button
                    key={q.questionId}
                    type="button"
                    onClick={() => scrollToQ(idx)}
                    aria-current={isActive ? 'step' : undefined}
                    aria-label={`Đi tới câu ${idx + 1}${isAnswered ? ', đã trả lời' : ', chưa trả lời'}${isFlagged ? ', đã đánh dấu xem lại' : ''}`}
                    className={`relative aspect-square rounded-lg text-xs font-bold transition-all border-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 ${
                      isAnswered
                        ? 'bg-primary border-primary text-white shadow-sm'
                        : isActive
                          ? 'border-primary text-primary-dark bg-primary-light'
                          : 'border-surface-border text-slate-600 bg-surface-card hover:border-slate-300'
                    }`}
                  >
                    {idx + 1 < 10 ? `0${idx + 1}` : idx + 1}
                    {isFlagged && (
                      <span
                        aria-hidden="true"
                        className="absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full bg-amber-500 border border-white"
                      />
                    )}
                  </button>
                );
              })}
            </div>
            <div className="flex flex-wrap gap-3.5 mt-5 pt-4 border-t border-surface-border">
              <div className="flex items-center gap-1.5 text-[11px] font-bold text-slate-600">
                <div className="w-2.5 h-2.5 rounded bg-primary" aria-hidden="true" /> Đã làm
              </div>
              <div className="flex items-center gap-1.5 text-[11px] font-bold text-slate-600">
                <div
                  className="w-2.5 h-2.5 rounded border-2 border-slate-300"
                  aria-hidden="true"
                />{' '}
                Chưa làm
              </div>
              <div className="flex items-center gap-1.5 text-[11px] font-bold text-slate-600">
                <div
                  className="w-2.5 h-2.5 rounded border-2 border-primary bg-primary-light"
                  aria-hidden="true"
                />{' '}
                Hiện tại
              </div>
              <div className="flex items-center gap-1.5 text-[11px] font-bold text-slate-600">
                <div className="w-2.5 h-2.5 rounded-full bg-amber-500" aria-hidden="true" /> Xem lại
              </div>
            </div>
          </div>

          {/* Progress Card */}
          <div className="bg-surface-card p-5 sm:p-6 rounded-2xl border border-surface-border shadow-sm">
            <h2 className="text-sm font-extrabold text-slate-900 uppercase tracking-wider mb-3.5">
              Tiến độ làm bài
            </h2>
            <div className="flex justify-between text-xs font-bold mb-2">
              <span className="text-slate-600">Đã trả lời</span>
              <span className="text-primary">{progressPct}%</span>
            </div>
            <div className="h-2 bg-slate-100 rounded-full overflow-hidden mb-4">
              <div
                className="h-full bg-primary rounded-full transition-all duration-500"
                style={{ width: `${progressPct}%` }}
              />
            </div>
            <div className="space-y-2.5">
              <div className="flex justify-between items-center">
                <span className="text-xs font-semibold text-slate-600">Đánh dấu xem lại</span>
                <span className="text-xs font-extrabold text-slate-900">{flaggedCount}</span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-xs font-semibold text-slate-600">Câu chưa trả lời</span>
                <span className="text-xs font-extrabold text-slate-900">{unansweredCount}</span>
              </div>
            </div>
          </div>

          {/* Submit Button */}
          <button
            type="button"
            onClick={handleSubmitClick}
            disabled={submitting}
            className="w-full py-4 bg-primary hover:bg-primary-dark text-white font-black text-sm rounded-2xl shadow-lg shadow-primary/20 transition-all flex items-center justify-center gap-2.5 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
          >
            {submitting ? (
              <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
            ) : (
              <>
                <Send size={18} aria-hidden="true" />
                NỘP BÀI THI
              </>
            )}
          </button>
          <p className="text-xs font-medium text-slate-600 text-center leading-relaxed">
            Sau khi nộp, bạn không thể chỉnh sửa câu trả lời.
            <br />
            Điểm số sẽ được tính toán tự động.
          </p>
        </aside>
      </div>

      {/* Mobile Bottom Sheet for Question Grid */}
      {mobileGridOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Bảng câu hỏi"
          className="lg:hidden fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-end"
          onClick={() => setMobileGridOpen(false)}
        >
          <div
            className="w-full max-h-[82vh] bg-surface-card rounded-t-3xl p-5 flex flex-col gap-4 overflow-y-auto shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-sm font-extrabold text-slate-900 uppercase tracking-wider">
                  Danh sách câu hỏi
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Đã làm {answeredCount}/{questions.length} · Đánh dấu {flaggedCount}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setMobileGridOpen(false)}
                aria-label="Đóng bảng câu hỏi"
                className="w-9 h-9 rounded-xl border border-surface-border flex items-center justify-center text-slate-600 hover:bg-surface-muted"
              >
                <X size={18} aria-hidden="true" />
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {[
                { key: 'all', label: `Tất cả (${questions.length})` },
                { key: 'unanswered', label: `Chưa làm (${unansweredCount})` },
                { key: 'flagged', label: `Xem lại (${flaggedCount})` },
              ].map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setGridFilter(tab.key as 'all' | 'unanswered' | 'flagged')}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-colors ${
                    gridFilter === tab.key
                      ? 'bg-primary text-white'
                      : 'bg-surface-muted text-slate-600'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-5 sm:grid-cols-8 gap-2">
              {questions.map((q, idx) => {
                const isAnswered = !!answers[q.questionId];
                const isActive = currentQ === idx;
                const isFlagged = !!flagged[q.questionId];
                if (gridFilter === 'unanswered' && isAnswered) return null;
                if (gridFilter === 'flagged' && !isFlagged) return null;
                return (
                  <button
                    key={q.questionId}
                    type="button"
                    onClick={() => scrollToQ(idx)}
                    className={`relative aspect-square rounded-lg text-xs font-bold transition-all border-2 ${
                      isAnswered
                        ? 'bg-primary border-primary text-white shadow-sm'
                        : isActive
                          ? 'border-primary text-primary-dark bg-primary-light'
                          : 'border-surface-border text-slate-600 bg-surface-card'
                    }`}
                  >
                    {idx + 1 < 10 ? `0${idx + 1}` : idx + 1}
                    {isFlagged && (
                      <span
                        aria-hidden="true"
                        className="absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full bg-amber-500 border border-white"
                      />
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Lightbox Image Modal */}
      {lightboxImage && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Xem ảnh kích thước lớn"
          className="fixed inset-0 z-[70] bg-black/85 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setLightboxImage(null)}
        >
          <button
            type="button"
            onClick={() => setLightboxImage(null)}
            aria-label="Đóng ảnh"
            className="absolute top-4 right-4 w-10 h-10 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center transition-colors"
          >
            <X size={20} aria-hidden="true" />
          </button>
          <img
            src={lightboxImage.src}
            alt={lightboxImage.alt}
            onClick={(e) => e.stopPropagation()}
            className="max-w-full max-h-[88vh] object-contain rounded-xl shadow-2xl bg-white"
          />
        </div>
      )}

      <ConfirmDialog
        isOpen={showSubmitConfirm}
        onClose={() => !submitting && setShowSubmitConfirm(false)}
        onConfirm={confirmSubmit}
        title="Xác nhận nộp bài thi?"
        description={
          <div className="space-y-1.5">
            <p>
              Bạn đã trả lời <strong>{answeredCount}/{questions.length}</strong> câu hỏi.
            </p>
            {unansweredCount > 0 && (
              <p className="text-amber-700 font-medium">
                Còn {unansweredCount} câu hỏi chưa được trả lời.
              </p>
            )}
            {flaggedCount > 0 && (
              <p className="text-amber-700 font-medium">
                Có {flaggedCount} câu hỏi đang được đánh dấu xem lại.
              </p>
            )}
            <p>Sau khi nộp, bạn không thể chỉnh sửa câu trả lời.</p>
          </div>
        }
        confirmLabel="Nộp bài ngay"
        cancelLabel="Tiếp tục làm"
        variant={unansweredCount > 0 ? 'warning' : 'primary'}
        loading={submitting}
      />

      {/* Cảnh báo vi phạm rời tab/màn hình thi lần 1 */}
      {tabLeaveWarningOpen && !forcedExitSubmitted && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Cảnh báo rời khỏi màn hình thi"
          className="fixed inset-0 z-[80] bg-black/60 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div className="bg-surface-card border border-amber-300 rounded-3xl p-6 sm:p-8 max-w-md w-full shadow-2xl flex flex-col items-center text-center gap-4 animate-bounce-in">
            <div className="w-14 h-14 rounded-full bg-amber-100 text-amber-600 flex items-center justify-center">
              <AlertTriangle size={28} aria-hidden="true" />
            </div>
            <div>
              <h2 className="text-lg sm:text-xl font-black text-slate-900 mb-1.5">
                Cảnh báo rời khỏi màn hình thi (Lần 1/1)
              </h2>
              <p className="text-sm text-slate-600 leading-relaxed">
                Hệ thống ghi nhận bạn vừa chuyển sang tab khác hoặc rời khỏi màn hình làm bài.
                <br />
                Bạn chỉ được phép vi phạm tối đa <strong>1 lần</strong>. Nếu tiếp tục thoát khỏi tab
                hoặc màn hình thi lần thứ 2, bài thi sẽ bị <strong>cưỡng chế nộp ngay lập tức</strong>.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setTabLeaveWarningOpen(false)}
              className="w-full py-3 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-sm font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
            >
              Tôi đã hiểu, tiếp tục làm bài
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default ExamTaking;
