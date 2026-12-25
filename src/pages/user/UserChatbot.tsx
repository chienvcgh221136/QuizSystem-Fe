import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowDown,
  ArrowRight,
  Bot,
  Maximize2,
  MessageSquare,
  Minimize2,
  Plus,
  Sparkles,
  Square,
  X,
} from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';
import {
  getActiveExamResumePath,
  isClientCancelError,
  parseStudentAiAccessError,
  tutorApi,
  type StudentAiAccessErrorInfo,
  type TutorConversationSummary,
  type TutorDailyQuotaSnapshot,
  type TutorLiveRunTerminalEvent,
} from '../../api/services';
import { useAuth } from '../../context/auth-context';
import { useChatEnterSubmit } from '../../utils/useChatEnterSubmit';
import { getPageAwareSuggestions, loadSavedTutorPanelWidth } from '../../utils/tutorUiHelpers';
import { TutorBackToTop } from '../../components/user/tutor/TutorBackToTop';
import { TutorConversationDrawer } from '../../components/user/tutor/TutorConversationDrawer';
import { TutorDockHandle } from '../../components/user/tutor/TutorDockHandle';
import { TutorMessageList, type TutorChatItem } from '../../components/user/tutor/TutorMessageList';
import { TutorWelcomeSuggestions } from '../../components/user/tutor/TutorWelcomeSuggestions';
import {
  applyContinueTerminalToMessages,
  applyRunErrorToMessages,
  buildAskTerminalChatItem,
  clearLegacyTutorSessionStorage,
  isStudentAccessBlockError,
  mapServerMessagesToChatItems,
  readSavedActiveConvId,
  saveActiveConvId,
} from '../../components/user/tutor/tutorMessageState';
import { usePaperPlaneFlight } from '../../components/user/tutor/usePaperPlaneFlight';
import { useRevealStream } from '../../components/user/tutor/useRevealStream';
import { useStickToBottom } from '../../components/user/tutor/useStickToBottom';
import { useTutorLiveRun } from '../../components/user/tutor/useTutorLiveRun';
import './UserChatbot.css';

export interface OpenTutorEventDetail {
  prompt?: string;
  resultId?: number;
  questionOrder?: number;
  questionId?: number;
  autoSend?: boolean;
}

const MAX_TUTOR_MESSAGE_CHARS = 2000;

interface PendingTerminalReveal {
  terminal: TutorLiveRunTerminalEvent;
  mode: 'ask' | 'continue';
  conversationId: number;
  targetMessageId: number | null;
  finalReply: string;
  continueBase: string;
  deltaToReveal: string;
}

const prefersReducedMotion = (): boolean =>
  typeof window !== 'undefined' &&
  typeof window.matchMedia === 'function' &&
  window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const UserChatbot: React.FC = () => {
  const { user } = useAuth();
  const location = useLocation();

  const resultRouteMatch = location.pathname.match(/^\/user\/result\/(\d+)$/);
  const activeResultId = resultRouteMatch ? Number(resultRouteMatch[1]) : undefined;
  const userKey =
    typeof user?.userId === 'number'
      ? String(user.userId)
      : user?.username
        ? user.username.toLowerCase()
        : null;

  const [isOpen, setIsOpen] = useState(false);
  const [isExpanded, setIsExpanded] = useState(false);
  const [panelWidth, setPanelWidth] = useState<number | null>(() => loadSavedTutorPanelWidth());
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [conversations, setConversations] = useState<TutorConversationSummary[]>([]);
  const [conversationsLoading, setConversationsLoading] = useState(false);
  const [activeConversationId, setActiveConversationId] = useState<number | null>(() =>
    readSavedActiveConvId(userKey)
  );
  const [messages, setMessages] = useState<TutorChatItem[]>([]);
  const [messagesLoading, setMessagesLoading] = useState(false);
  const [quota, setQuota] = useState<TutorDailyQuotaSnapshot | null>(null);
  const [historyAccessError, setHistoryAccessError] = useState<StudentAiAccessErrorInfo | null>(null);
  const [input, setInput] = useState('');
  const [composerShake, setComposerShake] = useState(false);
  const [continueBaseText, setContinueBaseText] = useState('');
  const [pendingTerminal, setPendingTerminal] = useState<PendingTerminalReveal | null>(null);
  const [pendingTutorContext, setPendingTutorContext] = useState<{
    resultId?: number;
    questionOrder?: number;
    questionId?: number;
  } | null>(null);

  const inputRef = useRef<HTMLTextAreaElement>(null);
  const launcherRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const sendBtnRef = useRef<HTMLButtonElement>(null);
  const wasOpenRef = useRef(false);
  const shakeRafRef = useRef<number | null>(null);
  const activeConvIdRef = useRef<number | null>(activeConversationId);
  const messagesRef = useRef<TutorChatItem[]>(messages);
  const continueBaseTextRef = useRef(continueBaseText);
  const pendingTerminalRef = useRef<PendingTerminalReveal | null>(pendingTerminal);
  const isRevealingRef = useRef(false);
  const sendStartingRef = useRef(false);
  const isRunningRef = useRef(false);
  const inputId = useId();
  const panelId = useId();
  const trailMaskId = useId();

  useEffect(() => {
    activeConvIdRef.current = activeConversationId;
  }, [activeConversationId]);

  useEffect(() => {
    messagesRef.current = messages;
  }, [messages]);

  useEffect(() => {
    continueBaseTextRef.current = continueBaseText;
  }, [continueBaseText]);

  useEffect(() => {
    pendingTerminalRef.current = pendingTerminal;
  }, [pendingTerminal]);

  const {
    flightPhase,
    sendStatus,
    skySvgRef,
    trailPathRef,
    maskPathRef,
    launchPaperPlane,
    resetFlightState,
  } = usePaperPlaneFlight(panelRef, sendBtnRef);

  const { scrollRef, contentRef, isAwayFromBottom, scrollToBottom } = useStickToBottom(
    `${activeConversationId ?? 'new'}:${isOpen ? 'open' : 'closed'}`
  );

  const quickPrompts = useMemo(
    () => getPageAwareSuggestions(location.pathname),
    [location.pathname]
  );

  const refreshConversations = useCallback(async (): Promise<TutorConversationSummary[]> => {
    if (!userKey) return [];
    try {
      const res = await tutorApi.listConversations();
      const list = res.data?.conversations ?? [];
      setConversations(list);
      setHistoryAccessError(null);
      return list;
    } catch (err) {
      if (!isClientCancelError(err)) {
        const parsed = parseStudentAiAccessError(err);
        if (isStudentAccessBlockError(parsed)) setHistoryAccessError(parsed);
      }
      return [];
    }
  }, [userKey]);

  const loadConversationMessages = useCallback(
    async (convId: number): Promise<{ items: TutorChatItem[]; activeRunId: string | null }> => {
      setMessagesLoading(true);
      try {
        const res = await tutorApi.getMessages(convId);
        if (activeConvIdRef.current !== convId) return { items: [], activeRunId: null };
        setHistoryAccessError(null);
        const mapped = mapServerMessagesToChatItems(res.data?.messages ?? []);
        setMessages(mapped);
        return { items: mapped, activeRunId: res.data?.activeRunId ?? null };
      } catch (err) {
        if (!isClientCancelError(err)) {
          const parsed = parseStudentAiAccessError(err);
          if (isStudentAccessBlockError(parsed)) setHistoryAccessError(parsed);
        }
        return { items: [], activeRunId: null };
      } finally {
        setMessagesLoading(false);
      }
    },
    []
  );

  const commitPendingTerminal = useCallback(
    (pending: PendingTerminalReveal) => {
      setContinueBaseText('');
      if (pending.mode === 'continue' && typeof pending.targetMessageId === 'number') {
        const targetId = pending.targetMessageId;
        setMessages((prev) =>
          applyContinueTerminalToMessages(prev, targetId, pending.terminal, pending.finalReply)
        );
        void refreshConversations();
        return;
      }

      setMessages((prev) => [...prev, buildAskTerminalChatItem(pending.terminal, pending.finalReply)]);
      void refreshConversations();
    },
    [refreshConversations]
  );

  const flushPendingTerminalNow = useCallback(() => {
    const pending = pendingTerminalRef.current;
    if (!pending) return;
    pendingTerminalRef.current = null;
    setPendingTerminal(null);
    commitPendingTerminal(pending);
  }, [commitPendingTerminal]);

  const liveRun = useTutorLiveRun({
    onQuotaUpdate: (nextQuota) => setQuota(nextQuota),
    onTerminal: (terminal, ctx) => {
      const finalReply = (terminal.fullMessage || terminal.message || ctx.accumulatedText || '').trim();

      if (ctx.mode === 'ask') {
        const lastItem = messagesRef.current[messagesRef.current.length - 1];
        const wasReconnectedAfterReload = !lastItem || lastItem.role !== 'user';
        if (wasReconnectedAfterReload && ctx.conversationId > 0 && terminal.outcome !== 'error') {
          setContinueBaseText('');
          void loadConversationMessages(ctx.conversationId);
          void refreshConversations();
          return;
        }
      }

      const continueBase = ctx.mode === 'continue' ? continueBaseTextRef.current : '';
      const deltaToReveal =
        ctx.mode === 'continue' && continueBase && finalReply.startsWith(continueBase)
          ? finalReply.slice(continueBase.length)
          : finalReply;

      const shouldDrainSmoothly =
        !prefersReducedMotion() &&
        isRevealingRef.current &&
        deltaToReveal.length > 0 &&
        terminal.outcome !== 'error' &&
        terminal.reason !== 'client_aborted';

      if (shouldDrainSmoothly) {
        const nextPending: PendingTerminalReveal = {
          terminal,
          mode: ctx.mode,
          conversationId: ctx.conversationId,
          targetMessageId: ctx.targetMessageId,
          finalReply,
          continueBase,
          deltaToReveal,
        };
        pendingTerminalRef.current = nextPending;
        setPendingTerminal(nextPending);
        return;
      }

      commitPendingTerminal({
        terminal,
        mode: ctx.mode,
        conversationId: ctx.conversationId,
        targetMessageId: ctx.targetMessageId,
        finalReply,
        continueBase,
        deltaToReveal,
      });
    },
    onRunError: (errInfo, ctx) => {
      pendingTerminalRef.current = null;
      setPendingTerminal(null);
      setContinueBaseText('');
      if (
        ctx.mode === 'continue' &&
        (errInfo.code === 'ALREADY_COMPLETED' || errInfo.code === 'REVISION_CONFLICT')
      ) {
        if (ctx.conversationId) void loadConversationMessages(ctx.conversationId);
        return;
      }
      setMessages((prev) =>
        applyRunErrorToMessages(prev, errInfo, ctx.mode, ctx.targetMessageId)
      );
    },
  });

  const {
    startAskRun,
    startContinueRun,
    reconnectActiveRun,
    cancelActiveRun,
    detachReader,
    clearSteps,
  } = liveRun;

  useEffect(() => {
    isRunningRef.current = liveRun.isRunning;
  }, [liveRun.isRunning]);

  const isContinuingActive =
    (liveRun.isRunning && liveRun.activeRun?.mode === 'continue') ||
    pendingTerminal?.mode === 'continue';
  const continuingTargetMessageId = liveRun.isRunning
    ? (liveRun.activeRun?.targetMessageId ?? null)
    : (pendingTerminal?.targetMessageId ?? null);
  const effectiveContinueBase =
    pendingTerminal?.mode === 'continue' ? pendingTerminal.continueBase : continueBaseText;
  const rawDeltaForReveal = liveRun.isRunning
    ? isContinuingActive
      ? continueBaseText && liveRun.streamingText.startsWith(continueBaseText)
        ? liveRun.streamingText.slice(continueBaseText.length)
        : liveRun.streamingText
      : liveRun.streamingText
    : (pendingTerminal?.deltaToReveal ?? '');
  const { displayText: revealedStreamDelta, isRevealing } = useRevealStream(
    rawDeltaForReveal,
    liveRun.isRunning,
    flushPendingTerminalNow
  );
  const isVisualStreaming = liveRun.isRunning || Boolean(pendingTerminal);

  useEffect(() => {
    isRevealingRef.current = isRevealing;
  }, [isRevealing]);

  // Dọn khóa sessionStorage cũ từ trước Pha 3 và tải danh sách hội thoại bền vững theo UserId
  useEffect(() => {
    clearLegacyTutorSessionStorage();
    if (!userKey) return;

    let cancelled = false;
    const bootstrap = async () => {
      setConversationsLoading(true);
      const [list, quotaRes] = await Promise.all([
        refreshConversations(),
        tutorApi.getQuota().catch(() => null),
      ]);
      if (cancelled) return;
      if (quotaRes?.data) setQuota(quotaRes.data);
      setConversationsLoading(false);

      const savedId = readSavedActiveConvId(userKey);
      const resolvedId =
        savedId && list.some((c) => c.conversationId === savedId)
          ? savedId
          : list[0]?.conversationId ?? null;

      activeConvIdRef.current = resolvedId;
      setActiveConversationId(resolvedId);
      saveActiveConvId(userKey, resolvedId);

      if (resolvedId !== null) {
        const loaded = await loadConversationMessages(resolvedId);
        if (!cancelled) {
          void reconnectActiveRun(resolvedId, loaded.items);
        }
      } else {
        setMessages([]);
      }
    };

    void bootstrap();
    return () => {
      cancelled = true;
    };
  }, [userKey, refreshConversations, loadConversationMessages, reconnectActiveRun]);

  // Làm mới hạn mức và danh sách hội thoại khi mở lại khung chat
  useEffect(() => {
    if (!isOpen || !userKey) return;
    let cancelled = false;
    const syncOnOpen = async () => {
      const [quotaRes, listRes] = await Promise.all([
        tutorApi.getQuota().catch(() => null),
        tutorApi.listConversations().catch(() => null),
      ]);
      if (cancelled) return;
      if (quotaRes?.data) setQuota(quotaRes.data);
      if (listRes?.data?.conversations) setConversations(listRes.data.conversations);
    };
    void syncOnOpen();
    return () => {
      cancelled = true;
    };
  }, [isOpen, userKey]);

  useEffect(() => {
    const panelEl = panelRef.current as (HTMLDivElement & { inert?: boolean }) | null;
    if (panelEl) panelEl.inert = !isOpen;
  }, [isOpen]);

  useEffect(() => {
    if (isOpen) {
      wasOpenRef.current = true;
      const focusTimer = window.setTimeout(
        () => inputRef.current?.focus({ preventScroll: true }),
        prefersReducedMotion() ? 0 : 320
      );
      const onKeyDown = (e: KeyboardEvent) => {
        if (e.key === 'Escape') {
          e.preventDefault();
          if (drawerOpen) setDrawerOpen(false);
          else setIsOpen(false);
        }
      };
      window.addEventListener('keydown', onKeyDown);
      return () => {
        window.clearTimeout(focusTimer);
        window.removeEventListener('keydown', onKeyDown);
      };
    } else if (wasOpenRef.current) {
      wasOpenRef.current = false;
      launcherRef.current?.focus({ preventScroll: true });
    }
  }, [isOpen, drawerOpen]);

  useEffect(() => {
    return () => {
      if (shakeRafRef.current !== null) window.cancelAnimationFrame(shakeRafRef.current);
    };
  }, []);

  const sendTutorMessage = useCallback(
    async (
      rawText: string,
      options?: { resultId?: number; questionOrder?: number; questionId?: number }
    ) => {
      const userMsg = rawText.trim();
      if (!userMsg || sendStartingRef.current || isRunningRef.current) return;

      flushPendingTerminalNow();

      if (userMsg.length > MAX_TUTOR_MESSAGE_CHARS) {
        setMessages((prev) => [
          ...prev,
          {
            role: 'ai',
            text: '',
            errorBanner: `Tin nhắn tối đa ${MAX_TUTOR_MESSAGE_CHARS} ký tự. Bạn vui lòng rút gọn câu hỏi nhé.`,
            errorCode: 'MESSAGE_TOO_LONG',
          },
        ]);
        return;
      }

      sendStartingRef.current = true;
      const effectiveResultId = options?.resultId ?? pendingTutorContext?.resultId ?? activeResultId;
      const effectiveQuestionOrder = options?.questionOrder ?? pendingTutorContext?.questionOrder;
      const effectiveQuestionId = options?.questionId ?? pendingTutorContext?.questionId;
      setPendingTutorContext(null);
      setInput('');
      setMessages((prev) => [...prev, { role: 'user', text: userMsg }]);
      launchPaperPlane();
      scrollToBottom();

      try {
        const started = await startAskRun({
          message: userMsg,
          conversationId: activeConvIdRef.current ?? undefined,
          resultId: effectiveResultId,
          questionOrder: effectiveQuestionOrder,
          questionId: effectiveQuestionId,
        });

        if (started.status === 'attached_existing') {
          // Server đang có lượt chạy sống ở hội thoại này: gỡ bong bóng lạc quan vừa thêm và giữ lại nội dung ô nhập
          setMessages((prev) => {
            if (prev.length > 0 && prev[prev.length - 1].role === 'user' && prev[prev.length - 1].text === userMsg) {
              return prev.slice(0, -1);
            }
            return prev;
          });
          setInput(userMsg);
          resetFlightState();
        } else if (started.status === 'started' && started.conversationId !== activeConvIdRef.current) {
          activeConvIdRef.current = started.conversationId;
          setActiveConversationId(started.conversationId);
          saveActiveConvId(userKey, started.conversationId);
          void refreshConversations();
        }
      } finally {
        sendStartingRef.current = false;
      }
    },
    [activeResultId, flushPendingTerminalNow, launchPaperPlane, pendingTutorContext, refreshConversations, resetFlightState, scrollToBottom, startAskRun, userKey]
  );

  const handleContinueMessage = useCallback(
    async (item: TutorChatItem) => {
      if (
        isRunningRef.current ||
        !item.canContinue ||
        typeof item.messageId !== 'number' ||
        activeConvIdRef.current === null
      ) {
        return;
      }

      flushPendingTerminalNow();
      const baseText = item.text || '';
      setContinueBaseText(baseText);
      setMessages((prev) =>
        prev.map((m) =>
          m.role === 'ai' && m.messageId === item.messageId
            ? { ...m, errorBanner: undefined, errorCode: undefined, retryAfterSeconds: undefined }
            : m
        )
      );

      const ok = await startContinueRun(
        item.messageId,
        item.revision,
        baseText,
        activeConvIdRef.current
      );
      if (!ok) setContinueBaseText('');
    },
    [flushPendingTerminalNow, startContinueRun]
  );

  useEffect(() => {
    const handleOpenTutor = (event: Event) => {
      const customEvt = event as CustomEvent<OpenTutorEventDetail | undefined>;
      const detail = customEvt.detail;
      setIsOpen(true);
      if (!detail?.prompt) return;
      if (detail.autoSend) {
        if (isRunningRef.current) {
          setInput(detail.prompt);
          setPendingTutorContext(
            detail.resultId || detail.questionId || detail.questionOrder
              ? {
                resultId: detail.resultId,
                questionOrder: detail.questionOrder,
                questionId: detail.questionId,
              }
              : null
          );
          return;
        }
        void sendTutorMessage(detail.prompt, {
          resultId: detail.resultId,
          questionOrder: detail.questionOrder,
          questionId: detail.questionId,
        });
      } else {
        setInput(detail.prompt);
        setPendingTutorContext(
          detail.resultId || detail.questionId || detail.questionOrder
            ? {
              resultId: detail.resultId,
              questionOrder: detail.questionOrder,
              questionId: detail.questionId,
            }
            : null
        );
      }
    };
    window.addEventListener('quizchat:open-tutor', handleOpenTutor);
    return () => window.removeEventListener('quizchat:open-tutor', handleOpenTutor);
  }, [sendTutorMessage]);

  const handleSelectConversation = useCallback(
    (convId: number) => {
      if (convId === activeConvIdRef.current) return;
      detachReader();
      clearSteps();
      resetFlightState();
      pendingTerminalRef.current = null;
      setPendingTerminal(null);
      setContinueBaseText('');
      activeConvIdRef.current = convId;
      setActiveConversationId(convId);
      saveActiveConvId(userKey, convId);
      void loadConversationMessages(convId).then((loaded) => {
        if (loaded.activeRunId && activeConvIdRef.current === convId) {
          void reconnectActiveRun(convId, loaded.items);
        }
      });
    },
    [clearSteps, detachReader, loadConversationMessages, reconnectActiveRun, resetFlightState, userKey]
  );

  const handleCreateNewConversation = useCallback(() => {
    detachReader();
    clearSteps();
    resetFlightState();
    pendingTerminalRef.current = null;
    setPendingTerminal(null);
    setContinueBaseText('');
    setHistoryAccessError(null);
    activeConvIdRef.current = null;
    setActiveConversationId(null);
    saveActiveConvId(userKey, null);
    setMessages([]);
  }, [clearSteps, detachReader, resetFlightState, userKey]);

  const handleRenameConversation = useCallback(async (convId: number, title: string) => {
    const res = await tutorApi.renameConversation(convId, title);
    setConversations((prev) =>
      prev.map((c) =>
        c.conversationId === convId
          ? { ...c, title: res.data.title, updatedAt: res.data.updatedAt }
          : c
      )
    );
  }, []);

  const handleDeleteConversation = useCallback(
    async (convId: number) => {
      await tutorApi.deleteConversation(convId);
      const remaining = conversations.filter((c) => c.conversationId !== convId);
      setConversations(remaining);

      if (activeConvIdRef.current === convId) {
        detachReader();
        clearSteps();
        pendingTerminalRef.current = null;
        setPendingTerminal(null);
        setContinueBaseText('');
        const nextId = remaining[0]?.conversationId ?? null;
        activeConvIdRef.current = nextId;
        setActiveConversationId(nextId);
        saveActiveConvId(userKey, nextId);
        if (nextId !== null) {
          const loaded = await loadConversationMessages(nextId);
          if (loaded.activeRunId && activeConvIdRef.current === nextId) {
            void reconnectActiveRun(nextId, loaded.items);
          }
        } else {
          setMessages([]);
        }
      }
    },
    [clearSteps, conversations, detachReader, loadConversationMessages, reconnectActiveRun, userKey]
  );

  const handleFeedbackUpdated = useCallback((messageId: number, feedback: 1 | -1 | null) => {
    setMessages((prev) =>
      prev.map((m) => (m.role === 'ai' && m.messageId === messageId ? { ...m, feedback } : m))
    );
  }, []);

  const triggerComposerShake = () => {
    if (shakeRafRef.current !== null) window.cancelAnimationFrame(shakeRafRef.current);
    setComposerShake(false);
    shakeRafRef.current = window.requestAnimationFrame(() => {
      setComposerShake(true);
      shakeRafRef.current = null;
    });
    inputRef.current?.focus({ preventScroll: true });
  };

  const handleSend = (textOverride?: string) => {
    if (liveRun.isRunning) return;
    const textToSend = textOverride ?? input;
    if (!textToSend.trim()) {
      triggerComposerShake();
      return;
    }
    void sendTutorMessage(textToSend);
  };

  const enterSubmitHandlers = useChatEnterSubmit((currentValue) => handleSend(currentValue));
  const handleCloseChatOnLink = useCallback(() => setIsOpen(false), []);

  const visibleConversations = useMemo(
    () => (userKey ? conversations : []),
    [userKey, conversations]
  );
  const visibleMessages = userKey ? messages : [];
  const visibleQuota = userKey ? quota : null;
  const visibleActiveConvId = userKey ? activeConversationId : null;

  const activeConversation = useMemo(
    () => visibleConversations.find((c) => c.conversationId === visibleActiveConvId) ?? null,
    [visibleConversations, visibleActiveConvId]
  );

  const showQuotaBadge = Boolean(
    visibleQuota && visibleQuota.enabled && !visibleQuota.isUnlimitedBypass
  );
  const quotaToneClass =
    visibleQuota && visibleQuota.remaining === 0
      ? 'bg-red-50 text-red-700 border-red-200'
      : visibleQuota && visibleQuota.remaining <= 5
        ? 'bg-amber-50 text-amber-800 border-amber-200'
        : 'bg-emerald-50 text-emerald-700 border-emerald-200';

  return (
    <div className={`qc-u450 ${isOpen ? 'is-open' : ''} ${isExpanded ? 'is-expanded' : ''}`}>
      <TutorBackToTop pathname={location.pathname} />

      <span aria-hidden="true" className="qc-u450-tip">
        Hỏi Gia sư AI
      </span>

      {/* Morphing FAB -> Khung nổi chat */}
      <div className="qc-u450-fab">
        {isOpen && <TutorDockHandle width={panelWidth} onWidthChange={setPanelWidth} />}

        <button
          ref={launcherRef}
          type="button"
          onClick={() => setIsOpen(true)}
          aria-label="Mở cửa sổ Gia sư AI"
          aria-expanded={isOpen}
          aria-controls={panelId}
          className="qc-u450-open focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
        >
          <Bot size={26} strokeWidth={2} aria-hidden="true" />
        </button>

        <div
          ref={panelRef}
          id={panelId}
          role="dialog"
          aria-modal="false"
          aria-label="Cửa sổ trò chuyện Gia sư AI"
          className="qc-u450-p"
        >
          {/* #005 Paper-plane flight trail overlay */}
          <svg ref={skySvgRef} className="qc-u005-sky" aria-hidden="true">
            <defs>
              <mask id={trailMaskId} maskUnits="userSpaceOnUse">
                <path
                  ref={maskPathRef}
                  className="qc-u005-mk"
                  fill="none"
                  stroke="#fff"
                  strokeWidth="10"
                  strokeLinecap="round"
                  pathLength={1}
                  strokeDasharray="1 1"
                  strokeDashoffset={1}
                />
              </mask>
            </defs>
            <path ref={trailPathRef} className="qc-u005-tr" mask={`url(#${trailMaskId})`} />
          </svg>

          <TutorConversationDrawer
            open={drawerOpen}
            conversations={visibleConversations}
            activeConversationId={visibleActiveConvId}
            loading={conversationsLoading}
            onClose={() => setDrawerOpen(false)}
            onSelect={handleSelectConversation}
            onCreateNew={handleCreateNewConversation}
            onRename={handleRenameConversation}
            onDelete={handleDeleteConversation}
          />

          {/* Header */}
          <div
            style={{ '--i': 0 } as React.CSSProperties}
            className="px-3.5 py-2.5 bg-surface-card border-b border-surface-border flex items-center justify-between gap-2 shrink-0"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="qc-u450-av" aria-hidden="true">
                <Bot size={19} strokeWidth={2} />
              </span>
              <div className="min-w-0">
                <h3 className="font-bold text-[13.5px] text-slate-900 truncate">
                  {activeConversation?.title || 'Gia sư AI'}
                </h3>
                {showQuotaBadge && visibleQuota ? (
                  <span
                    className={`inline-flex items-center px-1.5 py-0.2 rounded-full border text-[10.5px] font-semibold leading-tight mt-0.5 ${quotaToneClass}`}
                    title={
                      visibleQuota.resetsAtVietnam
                        ? `Đặt lại lúc ${visibleQuota.resetsAtVietnam}`
                        : 'Hạn mức Gia sư AI hàng ngày'
                    }
                  >
                    Còn {visibleQuota.remaining}/{visibleQuota.dailyLimit} lượt AI hôm nay
                  </span>
                ) : (
                  <p className="text-[11px] text-slate-500 font-medium truncate">
                    Hỗ trợ học tập 
                  </p>
                )}
              </div>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => setDrawerOpen(true)}
                aria-label="Mở danh sách hội thoại"
                title="Danh sách hội thoại"
                className="w-8 h-8 flex items-center justify-center rounded-[9px] text-slate-500 hover:bg-surface-muted hover:text-primary transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 shrink-0"
              >
                <MessageSquare size={16} aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={handleCreateNewConversation}
                aria-label="Cuộc trò chuyện mới"
                title="Cuộc trò chuyện mới"
                className="w-8 h-8 flex items-center justify-center rounded-[9px] text-slate-500 hover:bg-surface-muted hover:text-primary transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 shrink-0"
              >
                <Plus size={16} aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setPanelWidth(null);
                  setIsExpanded((prev) => !prev);
                }}
                aria-label={isExpanded ? 'Thu nhỏ cửa sổ chat' : 'Phóng to cửa sổ chat'}
                title={isExpanded ? 'Thu nhỏ' : 'Phóng to'}
                className="hidden lg:flex w-8 h-8 items-center justify-center rounded-[9px] text-slate-500 hover:bg-surface-muted hover:text-slate-800 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 shrink-0"
              >
                {isExpanded ? (
                  <Minimize2 size={15} aria-hidden="true" />
                ) : (
                  <Maximize2 size={15} aria-hidden="true" />
                )}
              </button>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                aria-label="Đóng Gia sư AI"
                className="w-8 h-8 flex items-center justify-center rounded-[9px] text-slate-500 hover:bg-surface-muted hover:text-slate-800 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 shrink-0"
              >
                <X size={16} aria-hidden="true" />
              </button>
            </div>
          </div>

          {/* Body với vùng cuộn bám đáy useStickToBottom */}
          <div style={{ '--i': 1 } as React.CSSProperties} className="relative flex-1 min-h-0 flex flex-col">
            <div
              ref={scrollRef}
              role="log"
              aria-live="polite"
              aria-label="Nội dung cuộc trò chuyện"
              className="flex-1 overflow-y-auto p-3.5 bg-surface-bg"
            >
              <div ref={contentRef} className="flex flex-col gap-3">
                {historyAccessError && (() => {
                  const historyResumePath =
                    historyAccessError.code === 'EXAM_IN_PROGRESS'
                      ? getActiveExamResumePath(historyAccessError.resultId, historyAccessError.examId)
                      : null;
                  return (
                    <div
                      role="alert"
                      className="rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 text-[12px] text-red-800 space-y-2"
                    >
                      <div className="flex items-start gap-1.5">
                        <AlertCircle
                          size={14}
                          className="shrink-0 mt-0.5 text-red-600"
                          aria-hidden="true"
                        />
                        <span className="font-medium break-words">{historyAccessError.message}</span>
                      </div>
                      {historyResumePath && (
                        <div className="pl-5">
                          <Link
                            to={historyResumePath}
                            onClick={handleCloseChatOnLink}
                            className="inline-flex items-center gap-1.5 min-h-[30px] px-3 py-1 rounded-lg bg-primary hover:bg-primary-dark text-white text-[11.5px] font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50"
                          >
                            <span>Quay lại bài thi</span>
                            <ArrowRight size={13} aria-hidden="true" />
                          </Link>
                        </div>
                      )}
                    </div>
                  );
                })()}

                {messagesLoading && visibleMessages.length === 0 ? (
                  <p className="text-center text-[12px] text-slate-400 py-8">
                    Đang tải lịch sử hội thoại...
                  </p>
                ) : visibleMessages.length === 0 && !isVisualStreaming ? (
                  <TutorWelcomeSuggestions
                    fullName={user?.fullName || user?.username}
                    pathname={location.pathname}
                    onSelectPrompt={(prompt) => void sendTutorMessage(prompt)}
                  />
                ) : null}

                <TutorMessageList
                  messages={visibleMessages}
                  isRunning={isVisualStreaming}
                  isContinuingActive={isContinuingActive}
                  continuingTargetMessageId={continuingTargetMessageId}
                  continueBaseText={effectiveContinueBase}
                  revealedStreamDelta={revealedStreamDelta}
                  sendStatus={sendStatus}
                  onContinueMessage={(item) => void handleContinueMessage(item)}
                  onSelectQuizOption={(letter) => void sendTutorMessage(`Mình chọn ${letter}`)}
                  onRequestNextQuiz={() => void sendTutorMessage('Đố lại mình 1 câu sai khác')}
                  onExplainQuizQuestion={(questionId, resultId, category) =>
                    void sendTutorMessage(
                      `Giải thích giúp mình câu hỏi này${category ? ` (môn ${category})` : ''} thật dễ hiểu.`,
                      {
                        questionId,
                        resultId: typeof resultId === 'number' ? resultId : undefined,
                      }
                    )
                  }
                  onFeedbackUpdated={handleFeedbackUpdated}
                  onInternalLinkClick={handleCloseChatOnLink}
                />
              </div>
            </div>

            {isAwayFromBottom && (
              <button
                type="button"
                onClick={scrollToBottom}
                aria-label="Cuộn xuống tin nhắn mới nhất"
                className="absolute bottom-2.5 left-1/2 -translate-x-1/2 z-10 inline-flex items-center gap-1 px-3 py-1 rounded-full bg-slate-900/85 hover:bg-slate-900 text-white text-[11.5px] font-semibold shadow-md backdrop-blur-sm transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50"
              >
                <ArrowDown size={12.5} aria-hidden="true" />
                <span>Xuống cuối</span>
              </button>
            )}
          </div>

          {/* Quick Prompts + Input Area */}
          <div
            style={{ '--i': 2 } as React.CSSProperties}
            className="bg-surface-card border-t border-surface-border/70 shrink-0"
          >
            {!isVisualStreaming && visibleMessages.length > 0 && (
              <div
                aria-label="Gợi ý câu hỏi nhanh"
                className="qc-u450-prompts px-3 pt-2.5 pb-1.5 flex items-center gap-1.5 overflow-x-auto"
              >
                <Sparkles
                  size={13}
                  className="qc-u450-sparkle text-primary shrink-0"
                  aria-hidden="true"
                />
                {quickPrompts.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    onClick={() => void sendTutorMessage(prompt)}
                    className="qc-u450-chip"
                  >
                    <span>{prompt}</span>
                  </button>
                ))}
              </div>
            )}

            {liveRun.isRunning && (
              <div className="px-3.5 pt-2.5 pb-1 flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-2 text-[11.5px] font-semibold text-slate-500">
                  <span className="w-2 h-2 rounded-full bg-primary animate-pulse" aria-hidden="true" />
                  {isContinuingActive
                    ? 'Gia sư AI đang viết tiếp...'
                    : 'Gia sư AI đang trả lời...'}
                </span>
                <button
                  type="button"
                  disabled={liveRun.cancelling}
                  onClick={() => void cancelActiveRun()}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-red-50 hover:bg-red-100 text-red-600 text-[11px] font-bold transition-colors disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500/40"
                >
                  <Square size={10} fill="currentColor" aria-hidden="true" />
                  <span>{liveRun.cancelling ? 'Đang dừng...' : 'Dừng trả lời'}</span>
                </button>
              </div>
            )}

            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleSend();
              }}
              className="p-3"
            >
              {pendingTutorContext && (
                <div className="mb-2 flex items-center justify-between gap-2 rounded-lg border border-indigo-200 bg-indigo-50/80 px-2.5 py-1 text-[11.5px] font-medium text-indigo-800">
                  <span className="truncate">
                    Đang đính kèm ngữ cảnh
                    {pendingTutorContext.questionId ? ` câu #${pendingTutorContext.questionId}` : ''}
                    {pendingTutorContext.resultId ? ` (Bài thi #${pendingTutorContext.resultId})` : ''}
                  </span>
                  <button
                    type="button"
                    onClick={() => setPendingTutorContext(null)}
                    aria-label="Gỡ ngữ cảnh câu hỏi đang đính kèm"
                    className="shrink-0 rounded p-0.5 text-indigo-600 hover:bg-indigo-100 hover:text-indigo-900"
                  >
                    <X size={13} aria-hidden="true" />
                  </button>
                </div>
              )}
              <label htmlFor={inputId} className="sr-only">
                Nhập câu hỏi cho Gia sư AI
              </label>
              <div
                className={`qc-u005-cp ${composerShake ? 'is-shake' : ''}`}
                onAnimationEnd={() => setComposerShake(false)}
              >
                <textarea
                  ref={inputRef}
                  id={inputId}
                  rows={Math.min(5, Math.max(1, input.split('\n').length))}
                  maxLength={MAX_TUTOR_MESSAGE_CHARS}
                  disabled={liveRun.isRunning}
                  className="qc-u005-in"
                  placeholder="Hỏi bài AI... (Shift+Enter xuống dòng)"
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onCompositionEnd={enterSubmitHandlers.onCompositionEnd}
                  onKeyDown={enterSubmitHandlers.onKeyDown}
                  onBlur={enterSubmitHandlers.onBlur}
                />
                <button
                  ref={sendBtnRef}
                  type="submit"
                  disabled={liveRun.isRunning}
                  aria-label="Gửi tin nhắn"
                  className={[
                    'qc-u005-btn',
                    flightPhase === 'fly' ? 'is-fly' : '',
                    flightPhase === 'done' ? 'is-done' : '',
                    flightPhase === 'back' ? 'is-back' : '',
                    liveRun.isRunning && flightPhase === 'idle' ? 'is-dim' : '',
                  ]
                    .filter(Boolean)
                    .join(' ')}
                >
                  <svg className="qc-u005-rg" viewBox="0 0 50 50" aria-hidden="true">
                    <circle cx="25" cy="25" r="23" />
                  </svg>
                  <svg className="qc-u005-pl" viewBox="0 0 28 24" aria-hidden="true">
                    <path d="M1 3 27 12 10 13Z" fill="#ffffff" />
                    <path d="M10 13 27 12 6 22Z" fill="#D6F5E3" />
                    <path d="M10 13 27 12 12.5 17Z" fill="#A4E8C1" />
                  </svg>
                  <svg className="qc-u005-ck" viewBox="0 0 20 20" aria-hidden="true">
                    <path d="M4 10.5 8.3 14.5 16 6" />
                  </svg>
                </button>
              </div>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
};

export default UserChatbot;
