import { useCallback, useEffect, useRef, useState } from 'react';
import {
  isClientCancelError,
  parseStudentAiAccessError,
  tutorApi,
  type StudentAiAccessErrorInfo,
  type TutorDailyQuotaSnapshot,
  type TutorLiveRunTerminalEvent,
  type TutorRequestPayload,
  type TutorStepEvent,
} from '../../../api/services';

export interface ActiveLiveRunState {
  runId: string;
  conversationId: number;
  mode: 'ask' | 'continue';
  targetMessageId: number | null;
}

export type StartAskRunResult =
  | { status: 'started'; runId: string; conversationId: number; conversationTitle?: string }
  | { status: 'attached_existing'; runId: string; conversationId: number }
  | { status: 'error' };

export interface UseTutorLiveRunOptions {
  onQuotaUpdate?: (quota: TutorDailyQuotaSnapshot) => void;
  onTerminal?: (
    terminal: TutorLiveRunTerminalEvent,
    context: {
      mode: 'ask' | 'continue';
      conversationId: number;
      targetMessageId: number | null;
      accumulatedText: string;
    }
  ) => void;
  onRunError?: (
    error: StudentAiAccessErrorInfo,
    context: {
      mode: 'ask' | 'continue';
      conversationId: number | null;
      targetMessageId: number | null;
    }
  ) => void;
}

/**
 * Quản lý vòng đời lượt chạy sống Gia sư AI trên server (`POST /api/tutor/runs` -> SSE `/events`):
 * hỗ trợ phát `data-buoc`, `reset` fallback, tự nối lại sau F5 qua `GET /api/tutor/runs/active`, và dừng tường minh.
 */
export function useTutorLiveRun(options: UseTutorLiveRunOptions) {
  const [activeRun, setActiveRun] = useState<ActiveLiveRunState | null>(null);
  const [streamingText, setStreamingText] = useState('');
  const [steps, setSteps] = useState<TutorStepEvent[]>([]);
  const [cancelling, setCancelling] = useState(false);

  const optionsRef = useRef(options);
  const activeRunRef = useRef<ActiveLiveRunState | null>(null);

  useEffect(() => {
    optionsRef.current = options;
  }, [options]);

  useEffect(() => {
    activeRunRef.current = activeRun;
  }, [activeRun]);

  const readerAbortRef = useRef<AbortController | null>(null);
  const lastSeqRef = useRef(0);
  const accumulatedRef = useRef('');
  const generationRef = useRef(0);

  const detachReader = useCallback(() => {
    readerAbortRef.current?.abort();
    readerAbortRef.current = null;
  }, []);

  useEffect(() => {
    return () => {
      readerAbortRef.current?.abort();
    };
  }, []);

  const upsertStep = useCallback((incoming: TutorStepEvent) => {
    setSteps((prev) => {
      const idx = prev.findIndex((s) => s.stepId === incoming.stepId);
      if (idx === -1) return [...prev, incoming];
      const next = [...prev];
      next[idx] = incoming;
      return next;
    });
  }, []);

  const attachToRun = useCallback(
    async (
      runState: ActiveLiveRunState,
      initialBaseText = '',
      afterSeq = 0
    ) => {
      detachReader();
      const gen = ++generationRef.current;
      const controller = new AbortController();
      readerAbortRef.current = controller;

      activeRunRef.current = runState;
      setActiveRun(runState);
      setCancelling(false);
      if (afterSeq === 0) {
        setSteps([]);
        accumulatedRef.current = initialBaseText;
        setStreamingText(initialBaseText);
      }
      lastSeqRef.current = afterSeq;

      let terminalReceived = false;

      try {
        const term = await tutorApi.subscribeRunEvents(runState.runId, {
          afterSeq,
          signal: controller.signal,
          onSeq: (seq) => {
            if (generationRef.current === gen && seq > lastSeqRef.current) {
              lastSeqRef.current = seq;
            }
          },
          onStep: (step) => {
            if (generationRef.current !== gen) return;
            upsertStep(step);
          },
          onDelta: (chunk) => {
            if (generationRef.current !== gen) return;
            accumulatedRef.current += chunk;
            setStreamingText(accumulatedRef.current);
          },
          onReset: () => {
            if (generationRef.current !== gen) return;
            accumulatedRef.current = initialBaseText;
            setStreamingText(initialBaseText);
          },
          onTerminal: (evt) => {
            if (generationRef.current !== gen) return;
            terminalReceived = true;
            if (evt.quota) {
              optionsRef.current.onQuotaUpdate?.(evt.quota);
            }
            optionsRef.current.onTerminal?.(evt, {
              mode: runState.mode,
              conversationId: evt.conversationId ?? runState.conversationId,
              targetMessageId: runState.targetMessageId,
              accumulatedText: accumulatedRef.current,
            });
          },
        });

        if (generationRef.current === gen && !terminalReceived && term) {
          if (term.quota) {
            optionsRef.current.onQuotaUpdate?.(term.quota);
          }
          optionsRef.current.onTerminal?.(term, {
            mode: runState.mode,
            conversationId: term.conversationId ?? runState.conversationId,
            targetMessageId: runState.targetMessageId,
            accumulatedText: accumulatedRef.current,
          });
        }
      } catch (err) {
        if (generationRef.current !== gen) return;
        if (isClientCancelError(err)) return;

        const parsed = parseStudentAiAccessError(err);
        optionsRef.current.onRunError?.(parsed, {
          mode: runState.mode,
          conversationId: runState.conversationId,
          targetMessageId: runState.targetMessageId,
        });
      } finally {
        if (generationRef.current === gen) {
          readerAbortRef.current = null;
          activeRunRef.current = null;
          setActiveRun(null);
          setStreamingText('');
          setCancelling(false);
        }
      }
    },
    [detachReader, upsertStep]
  );

  const startAskRun = useCallback(
    async (
      payload: TutorRequestPayload & { conversationId?: number }
    ): Promise<StartAskRunResult> => {
      try {
        const res = await tutorApi.startRun(payload);
        const { runId, conversationId, conversationTitle } = res.data;
        void attachToRun(
          { runId, conversationId, mode: 'ask', targetMessageId: null },
          '',
          0
        );
        return { status: 'started', runId, conversationId, conversationTitle };
      } catch (err) {
        if (isClientCancelError(err)) return { status: 'error' };
        const parsed = parseStudentAiAccessError(err);
        // Nếu server báo RUN_ALREADY_ACTIVE (409), tự nối vào lượt đang chạy thay vì lỗi
        const axiosData = (err as { response?: { data?: { activeRunId?: string; conversationId?: number } } })
          ?.response?.data;
        if (parsed.code === 'RUN_ALREADY_ACTIVE' && axiosData?.activeRunId && axiosData?.conversationId) {
          void attachToRun(
            {
              runId: axiosData.activeRunId,
              conversationId: axiosData.conversationId,
              mode: 'ask',
              targetMessageId: null,
            },
            '',
            0
          );
          return {
            status: 'attached_existing',
            runId: axiosData.activeRunId,
            conversationId: axiosData.conversationId,
          };
        }

        optionsRef.current.onRunError?.(parsed, {
          mode: 'ask',
          conversationId: payload.conversationId ?? null,
          targetMessageId: null,
        });
        return { status: 'error' };
      }
    },
    [attachToRun]
  );

  const startContinueRun = useCallback(
    async (
      messageId: number,
      expectedRevision: number | undefined,
      baseText: string,
      conversationId: number
    ): Promise<boolean> => {
      try {
        const res = await tutorApi.startContinueRun({ messageId, expectedRevision });
        const { runId, conversationId: resolvedConvId } = res.data;
        void attachToRun(
          {
            runId,
            conversationId: resolvedConvId || conversationId,
            mode: 'continue',
            targetMessageId: messageId,
          },
          baseText,
          0
        );
        return true;
      } catch (err) {
        if (isClientCancelError(err)) return false;
        const parsed = parseStudentAiAccessError(err);
        optionsRef.current.onRunError?.(parsed, {
          mode: 'continue',
          conversationId,
          targetMessageId: messageId,
        });
        return false;
      }
    },
    [attachToRun]
  );

  const reconnectActiveRun = useCallback(
    async (conversationId: number, existingMessages?: Array<{ messageId?: number; text: string }>) => {
      try {
        const res = await tutorApi.getActiveRuns(conversationId);
        const running = res.data?.runs?.[0];
        if (!running) return false;
        if (activeRunRef.current?.runId === running.runId) return true;

        const mode: 'ask' | 'continue' = running.mode === 'continue' ? 'continue' : 'ask';
        const targetMessageId = running.targetMessageId ?? null;
        const baseText =
          mode === 'continue' && targetMessageId && existingMessages
            ? existingMessages.find((m) => m.messageId === targetMessageId)?.text ?? ''
            : '';

        void attachToRun(
          {
            runId: running.runId,
            conversationId: running.conversationId,
            mode,
            targetMessageId,
          },
          baseText,
          0
        );
        return true;
      } catch {
        return false;
      }
    },
    [attachToRun]
  );

  const cancelActiveRun = useCallback(async () => {
    const current = activeRunRef.current;
    if (!current) return;
    setCancelling(true);
    try {
      await tutorApi.cancelRun(current.runId);
    } catch {
      // Lượt có thể vừa kết thúc xong trên server
      detachReader();
    }
  }, [detachReader]);

  const clearSteps = useCallback(() => {
    setSteps([]);
  }, []);

  return {
    activeRun,
    isRunning: activeRun !== null,
    streamingText,
    steps,
    cancelling,
    startAskRun,
    startContinueRun,
    reconnectActiveRun,
    cancelActiveRun,
    detachReader,
    clearSteps,
  };
}
