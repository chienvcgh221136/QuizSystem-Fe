/**
 * Orchestrates the painterly AI exam-creation choreography on the Draft Exam pane:
 * 1. Launches the mascot smoothly out of the chat header into the Draft pane (no pop-in/jumping).
 * 2. Sweeps across the exam title & metadata pills like writing with a brush.
 * 3. Sketches each spotlighted question card like drawing a picture:
 *    - Card canvas fades/sketches in
 *    - Mascot sweeps across the question prompt while a feathered mask reveals it at 60fps
 *    - Mascot glides smoothly down options A -> B -> C -> D, sweeping across each option
 *    - Mascot stamps the emerald highlight on the correct answer
 * 4. Smoothly glides to the final Save/Publish/Settings button and hands off to `AiGuideOverlay`.
 *
 * Performance: continuous 60fps brush reveal writes `--qc-paint-pct` directly to DOM nodes so
 * React only re-renders on discrete phase transitions. Fully skippable and reduced-motion safe.
 */
import { useCallback, useEffect, useRef, useState, type Dispatch, type MutableRefObject, type SetStateAction } from 'react';
import {
  flyBotTo,
  hideFloatingBot,
  paintAcrossElement,
  prefersReducedMotion,
  returnBotHome,
  setBotSpawnFromElement,
} from './ai-cursor-store';
import type { AiGuideStep } from './AiGuideOverlay';
import { clearAllHighlights, highlightElement } from './ai-spotlight';

export interface ChoreographyQuestionLike {
  id?: number;
  text: string;
  level?: string;
  options?: string[];
  answer?: string;
  imageUrl?: string | null;
}

export interface ChoreographyDraftLike<Q extends ChoreographyQuestionLike = ChoreographyQuestionLike> {
  title: string;
  category?: string;
  level?: string;
  timeLimit?: number;
  status?: string;
  isTruncated?: boolean;
  progress: number;
  questions?: Q[];
}

export interface ActiveCardPaint {
  questionIndex: number;
  phase: 'card' | 'text' | 'options' | 'answer';
  /** Number of options fully revealed so far */
  revealedOptions: number;
  /** Option index currently being painted (-1 when none) */
  activeOptionIndex: number;
  /** Whether the correct answer highlight & checkmark have been stamped */
  answerMarked: boolean;
}

export interface DraftStageRefs {
  headerBotRef: MutableRefObject<HTMLDivElement | null>;
  draftScrollRef: MutableRefObject<HTMLDivElement | null>;
  draftMetaCardRef: MutableRefObject<HTMLDivElement | null>;
  draftTitleRef: MutableRefObject<HTMLHeadingElement | null>;
  draftMetaPillsRef: MutableRefObject<HTMLDivElement | null>;
  draftCardRefs: MutableRefObject<Record<number, HTMLDivElement | null>>;
  draftQuestionTextRefs: MutableRefObject<Record<number, HTMLDivElement | null>>;
  draftOptionRefs: MutableRefObject<Record<string, HTMLDivElement | null>>;
  draftSettingsBtnRef: MutableRefObject<HTMLButtonElement | null>;
  draftSaveBtnRef: MutableRefObject<HTMLButtonElement | null>;
  draftPublishBtnRef: MutableRefObject<HTMLButtonElement | null>;
}

export interface UseDraftChoreographyOptions<
  Q extends ChoreographyQuestionLike,
  D extends ChoreographyDraftLike<Q>,
> {
  minQuestionCount: number;
  maxQuestionCount: number;
  resolveCorrectOptionIndex: (q: Q) => number;
  setDraftExam: Dispatch<SetStateAction<D | null>>;
  setHighlightDraft: Dispatch<SetStateAction<boolean>>;
  setDraftPage: Dispatch<SetStateAction<number>>;
  draftPageSizeRef: MutableRefObject<number>;
  resetDraftFilters: () => void;
  refs: DraftStageRefs;
  onChoreographyComplete?: () => void;
}

export interface RunDraftChoreographyArgs<
  Q extends ChoreographyQuestionLike,
  D extends ChoreographyDraftLike<Q>,
> {
  previousDraft: D | null;
  nextDraftMeta: Omit<D, 'progress' | 'questions'>;
  totalQuestions: Q[];
  isModification: boolean;
  showGuide?: boolean;
}

const MAX_SPOTLIGHT_CARDS = 3;

function sleep(ms: number, signal?: AbortSignal): Promise<boolean> {
  if (signal?.aborted) return Promise.resolve(false);
  return new Promise<boolean>((resolve) => {
    const onAbort = () => {
      clearTimeout(timer);
      resolve(false);
    };
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve(true);
    }, ms);
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

function nextPaint(signal?: AbortSignal): Promise<boolean> {
  if (signal?.aborted) return Promise.resolve(false);
  return new Promise<boolean>((resolve) => {
    let raf2 = 0;
    const raf1 = requestAnimationFrame(() => {
      if (signal?.aborted) {
        resolve(false);
        return;
      }
      raf2 = requestAnimationFrame(() => resolve(!signal?.aborted));
    });
    signal?.addEventListener(
      'abort',
      () => {
        cancelAnimationFrame(raf1);
        cancelAnimationFrame(raf2);
        resolve(false);
      },
      { once: true },
    );
  });
}

function isQuestionEqual(a?: ChoreographyQuestionLike, b?: ChoreographyQuestionLike): boolean {
  if (!a || !b) return false;
  if (a.text !== b.text || a.answer !== b.answer || a.level !== b.level || a.imageUrl !== b.imageUrl) {
    return false;
  }
  const optsA = a.options ?? [];
  const optsB = b.options ?? [];
  if (optsA.length !== optsB.length) return false;
  for (let i = 0; i < optsA.length; i += 1) {
    if (optsA[i] !== optsB[i]) return false;
  }
  return true;
}

function findChangedQuestionIndices<Q extends ChoreographyQuestionLike>(
  prevQuestions: Q[] | undefined,
  nextQuestions: Q[],
): number[] {
  const prev = prevQuestions ?? [];
  const changed: number[] = [];
  for (let i = 0; i < nextQuestions.length; i += 1) {
    if (!isQuestionEqual(prev[i], nextQuestions[i])) {
      changed.push(i);
    }
  }
  return changed;
}

function setPaintPercent(el: HTMLElement | null | undefined, ratio: number) {
  if (!el) return;
  el.style.setProperty('--qc-paint-pct', `${(Math.max(0, Math.min(1, ratio)) * 100).toFixed(1)}%`);
}

function clearPaintPercent(el: HTMLElement | null | undefined) {
  if (!el) return;
  el.style.removeProperty('--qc-paint-pct');
}

export function useDraftChoreography<
  Q extends ChoreographyQuestionLike,
  D extends ChoreographyDraftLike<Q>,
>({
  minQuestionCount,
  maxQuestionCount,
  resolveCorrectOptionIndex,
  setDraftExam,
  setHighlightDraft,
  setDraftPage,
  draftPageSizeRef,
  resetDraftFilters,
  refs,
  onChoreographyComplete,
}: UseDraftChoreographyOptions<Q, D>) {
  const [isChoreographing, setIsChoreographing] = useState(false);
  const [stageMessage, setStageMessage] = useState<string | null>(null);
  const [typingTitle, setTypingTitle] = useState<string | null>(null);
  const [paintingCard, setPaintingCard] = useState<ActiveCardPaint | null>(null);
  const [guideSteps, setGuideSteps] = useState<AiGuideStep[]>([]);

  const abortRef = useRef<AbortController | null>(null);
  const commitFinalRef = useRef<(() => void) | null>(null);
  const highlightTimerRef = useRef<number | null>(null);

  const clearGuide = useCallback(() => {
    setGuideSteps([]);
  }, []);

  const resetAllInlinePaintVars = useCallback(() => {
    for (const el of Object.values(refs.draftQuestionTextRefs.current)) {
      clearPaintPercent(el);
    }
    for (const el of Object.values(refs.draftOptionRefs.current)) {
      clearPaintPercent(el);
    }
  }, [refs]);

  const flashDraftRing = useCallback(() => {
    if (highlightTimerRef.current !== null) {
      window.clearTimeout(highlightTimerRef.current);
    }
    setHighlightDraft(true);
    highlightTimerRef.current = window.setTimeout(() => {
      setHighlightDraft(false);
      highlightTimerRef.current = null;
    }, 1600);
  }, [setHighlightDraft]);

  const cancelChoreography = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    commitFinalRef.current = null;
    hideFloatingBot();
    clearAllHighlights();
    resetAllInlinePaintVars();
    setTypingTitle(null);
    setPaintingCard(null);
    setStageMessage(null);
    setIsChoreographing(false);
    setGuideSteps([]);
  }, [resetAllInlinePaintVars]);

  const skipChoreography = useCallback(() => {
    const commitFinal = commitFinalRef.current;
    abortRef.current?.abort();
    abortRef.current = null;
    commitFinalRef.current = null;
    hideFloatingBot();
    clearAllHighlights();
    resetAllInlinePaintVars();
    setTypingTitle(null);
    setPaintingCard(null);
    setStageMessage(null);
    setIsChoreographing(false);
    commitFinal?.();
    onChoreographyComplete?.();
  }, [onChoreographyComplete, resetAllInlinePaintVars]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      hideFloatingBot();
      clearAllHighlights();
      if (highlightTimerRef.current !== null) {
        window.clearTimeout(highlightTimerRef.current);
      }
    };
  }, []);

  const buildFinalGuideSteps = useCallback(
    (meta: Omit<D, 'progress' | 'questions'>, totalCount: number): AiGuideStep[] => {
      if (meta.status === 'Published') return [];

      const countValid = totalCount >= minQuestionCount && totalCount <= maxQuestionCount;
      if (meta.isTruncated || !countValid) {
        const target = refs.draftSettingsBtnRef.current ?? refs.draftMetaCardRef.current;
        if (!target) return [];
        const reason = meta.isTruncated
          ? 'Bản thảo chạm giới hạn độ dài AI. Hãy rà soát các câu cuối và kiểm tra cấu hình trước khi lưu.'
          : totalCount < minQuestionCount
            ? `Đề hiện mới có ${totalCount}/${minQuestionCount} câu tối thiểu. Hãy nhắn AI bổ sung thêm câu trước khi lưu hoặc xuất bản.`
            : `Đề đang có ${totalCount}/${maxQuestionCount} câu tối đa. Hãy yêu cầu AI rút gọn số câu trước khi xuất bản.`;
        return [
          {
            el: target,
            title: 'Cần kiểm tra lại bản thảo',
            message: reason,
          },
        ];
      }

      const publishBtn = refs.draftPublishBtnRef.current;
      const saveBtn = refs.draftSaveBtnRef.current;
      const primaryTarget =
        publishBtn && !publishBtn.disabled
          ? publishBtn
          : saveBtn && !saveBtn.disabled
            ? saveBtn
            : null;

      if (!primaryTarget) return [];

      return [
        {
          el: primaryTarget,
          title: 'Bản thảo đề thi đã sẵn sàng',
          message: `AI đã vẽ xong ${totalCount} câu (${meta.timeLimit || 30} phút · ${meta.category || 'Chung'}). Hãy rà soát lại nội dung rồi tự bấm Lưu nháp hoặc Duyệt & Xuất bản.`,
        },
      ];
    },
    [maxQuestionCount, minQuestionCount, refs],
  );

  /** Sweep the mascot across the title while typing characters right underneath the brush. */
  const paintTitleEffect = useCallback(
    async (targetEl: HTMLElement | null, fullTitle: string, label: string, signal: AbortSignal): Promise<boolean> => {
      const cleaned = fullTitle.trim();
      if (!targetEl || cleaned.length < 4 || prefersReducedMotion()) {
        setTypingTitle(null);
        return !signal.aborted;
      }

      if (!(await flyBotTo(targetEl, label, signal, 480))) return false;

      let lastLen = 0;
      const durationMs = Math.min(1050, Math.max(620, cleaned.length * 16));
      const ok = await paintAcrossElement(targetEl, {
        label,
        durationMs,
        signal,
        onProgress: (progress) => {
          const nextLen = Math.max(1, Math.ceil(cleaned.length * progress));
          if (nextLen !== lastLen) {
            lastLen = nextLen;
            setTypingTitle(cleaned.slice(0, nextLen));
          }
        },
      });

      setTypingTitle(null);
      return ok;
    },
    [],
  );

  /** Paint one question card like drawing a picture: card frame -> question text -> each option A..D -> answer stamp. */
  const paintSingleQuestionCard = useCallback(
    async (
      questionIndex: number,
      question: Q,
      totalCount: number,
      isUpdate: boolean,
      signal: AbortSignal,
    ): Promise<boolean> => {
      const cardEl = refs.draftCardRefs.current[questionIndex];
      if (!cardEl) return !signal.aborted;

      const validOptions = (question.options ?? []).filter(Boolean);
      const correctIdx = resolveCorrectOptionIndex(question);
      const qLabel = isUpdate
        ? `Đang vẽ lại câu ${questionIndex + 1}...`
        : `Đang vẽ câu ${questionIndex + 1}/${totalCount}...`;

      // 1. Frame sketches in, mascot glides smoothly to the card
      setPaintingCard({
        questionIndex,
        phase: 'card',
        revealedOptions: 0,
        activeOptionIndex: -1,
        answerMarked: false,
      });

      cardEl.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      if (!(await flyBotTo(cardEl, qLabel, signal, 440))) return false;

      // 2. Paint the question text smoothly from left to right
      setPaintingCard({
        questionIndex,
        phase: 'text',
        revealedOptions: 0,
        activeOptionIndex: -1,
        answerMarked: false,
      });
      if (!(await nextPaint(signal))) return false;

      const textEl = refs.draftQuestionTextRefs.current[questionIndex];
      if (textEl) {
        setPaintPercent(textEl, 0.04);
        const textDuration = Math.min(820, Math.max(520, question.text.length * 7));
        const ok = await paintAcrossElement(textEl, {
          label: `Đang viết câu ${questionIndex + 1}...`,
          durationMs: textDuration,
          signal,
          onProgress: (p) => setPaintPercent(textEl, p),
        });
        clearPaintPercent(textEl);
        if (!ok) return false;
      }

      // 3. Glide down and paint each option A -> B -> C -> D smoothly
      for (let oIdx = 0; oIdx < validOptions.length; oIdx += 1) {
        if (signal.aborted) return false;
        const letter = String.fromCharCode(65 + oIdx);
        setPaintingCard({
          questionIndex,
          phase: 'options',
          revealedOptions: oIdx,
          activeOptionIndex: oIdx,
          answerMarked: false,
        });

        if (!(await nextPaint(signal))) return false;
        const optEl = refs.draftOptionRefs.current[`${questionIndex}-${oIdx}`];
        if (optEl) {
          setPaintPercent(optEl, 0.04);
          // Smooth gentle glide to the next option row
          if (!(await flyBotTo(optEl, `Đang vẽ đáp án ${letter}...`, signal, 190))) return false;
          const ok = await paintAcrossElement(optEl, {
            label: `Đang vẽ đáp án ${letter}...`,
            durationMs: 300,
            signal,
            onProgress: (p) => setPaintPercent(optEl, p),
          });
          clearPaintPercent(optEl);
          if (!ok) return false;
        }
      }

      // 4. Stamp the correct answer with a gentle flourish
      if (correctIdx >= 0 && validOptions.length > 0) {
        const correctLetter = String.fromCharCode(65 + correctIdx);
        const correctEl = refs.draftOptionRefs.current[`${questionIndex}-${correctIdx}`];
        if (correctEl) {
          if (!(await flyBotTo(correctEl, `Chấm đáp án đúng: ${correctLetter}`, signal, 260))) {
            return false;
          }
        }
        setPaintingCard({
          questionIndex,
          phase: 'answer',
          revealedOptions: validOptions.length,
          activeOptionIndex: -1,
          answerMarked: true,
        });
        if (correctEl) {
          highlightElement(correctEl, 900, { pad: 3 });
        }
        if (!(await sleep(280, signal))) return false;
      }

      setPaintingCard(null);
      highlightElement(cardEl, 1100, { pad: 4 });
      return sleep(140, signal);
    },
    [refs, resolveCorrectOptionIndex],
  );

  const runDraftChoreography = useCallback(
    async ({
      previousDraft,
      nextDraftMeta,
      totalQuestions,
      isModification,
      showGuide = true,
    }: RunDraftChoreographyArgs<Q, D>) => {
      abortRef.current?.abort();
      hideFloatingBot();
      clearAllHighlights();
      resetAllInlinePaintVars();
      setGuideSteps([]);
      setTypingTitle(null);
      setPaintingCard(null);

      const finalDraft = {
        ...nextDraftMeta,
        progress: 100,
        questions: totalQuestions,
      } as unknown as D;

      if (totalQuestions.length === 0) {
        setDraftExam(finalDraft);
        setIsChoreographing(false);
        setStageMessage(null);
        return;
      }

      if (prefersReducedMotion()) {
        setDraftExam(finalDraft);
        setIsChoreographing(false);
        setStageMessage(null);
        flashDraftRing();
        onChoreographyComplete?.();
        if (showGuide) {
          const ready = await nextPaint();
          if (ready) {
            setGuideSteps(buildFinalGuideSteps(nextDraftMeta, totalQuestions.length));
          }
        }
        return;
      }

      // Seed the floating mascot at the chat header mascot so it glides smoothly across into the Draft pane
      setBotSpawnFromElement(refs.headerBotRef.current);

      const controller = new AbortController();
      const { signal } = controller;
      abortRef.current = controller;
      commitFinalRef.current = () => setDraftExam(finalDraft);

      setIsChoreographing(true);
      resetDraftFilters();

      try {
        if (!isModification || !previousDraft) {
          // --- NEW EXAM PAINTING CHOREOGRAPHY ---
          setDraftPage(1);
          setStageMessage('AI đang phác thảo tiêu đề đề thi...');
          setTypingTitle('');
          setDraftExam({
            ...nextDraftMeta,
            progress: 10,
            questions: [] as Q[],
          } as unknown as D);

          if (!(await nextPaint(signal))) return;
          refs.draftScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });

          // 1. Glide from chat header & paint the exam title
          const titleTarget = refs.draftTitleRef.current ?? refs.draftMetaCardRef.current;
          if (!(await paintTitleEffect(titleTarget, nextDraftMeta.title, 'Đang viết tiêu đề đề thi...', signal))) {
            return;
          }
          if (titleTarget) highlightElement(titleTarget, 1000, { pad: 6 });

          setDraftExam({
            ...nextDraftMeta,
            progress: 24,
            questions: [] as Q[],
          } as unknown as D);

          // 2. Smoothly sweep across metadata pills (category, level, time)
          const metaTarget = refs.draftMetaPillsRef.current ?? refs.draftMetaCardRef.current;
          if (metaTarget) {
            setStageMessage('AI đang thiết lập thông số đề thi...');
            if (!(await flyBotTo(metaTarget, 'Thiết lập danh mục & thời gian...', signal, 380))) return;
            if (
              !(await paintAcrossElement(metaTarget, {
                label: 'Thiết lập danh mục & thời gian...',
                durationMs: 480,
                signal,
              }))
            ) {
              return;
            }
            highlightElement(metaTarget, 1000, { pad: 6 });
            if (!(await sleep(160, signal))) return;
          }

          // 3. Draw the first 3 questions like painting a picture (prompt + options A..D + correct answer)
          const spotlightCount = Math.min(MAX_SPOTLIGHT_CARDS, totalQuestions.length);
          for (let i = 0; i < spotlightCount; i += 1) {
            if (signal.aborted) return;
            const progress = Math.round(30 + ((i + 1) / (spotlightCount + 2)) * 52);
            setStageMessage(`AI đang vẽ câu ${i + 1}/${totalQuestions.length}...`);
            setDraftExam({
              ...nextDraftMeta,
              progress,
              questions: totalQuestions.slice(0, i + 1),
            } as unknown as D);

            if (!(await nextPaint(signal))) return;
            if (!(await paintSingleQuestionCard(i, totalQuestions[i], totalQuestions.length, false, signal))) {
              return;
            }
          }

          // 4. Gently cascade remaining questions so large exams (20–100Q) finish smoothly without waiting too long
          if (totalQuestions.length > spotlightCount) {
            const remaining = totalQuestions.length - spotlightCount;
            setStageMessage(`AI đang hoàn thiện ${remaining} câu còn lại...`);
            const batches = remaining > 12 ? 3 : 2;
            for (let b = 1; b <= batches; b += 1) {
              if (signal.aborted) return;
              const count =
                b === batches
                  ? totalQuestions.length
                  : spotlightCount + Math.ceil((remaining * b) / batches);
              const progress = b === batches ? 100 : Math.min(96, 84 + b * 5);
              setDraftExam({
                ...nextDraftMeta,
                progress,
                questions: totalQuestions.slice(0, count),
              } as unknown as D);
              if (b < batches && !(await sleep(150, signal))) return;
            }
          } else {
            setDraftExam(finalDraft);
          }
        } else {
          // --- MODIFICATION PAINTING CHOREOGRAPHY ---
          const titleChanged = previousDraft.title !== nextDraftMeta.title;
          const metaChanged =
            previousDraft.category !== nextDraftMeta.category ||
            previousDraft.level !== nextDraftMeta.level ||
            previousDraft.timeLimit !== nextDraftMeta.timeLimit;
          const changedIndices = findChangedQuestionIndices(previousDraft.questions, totalQuestions);

          setDraftExam(finalDraft);
          if (!(await nextPaint(signal))) return;

          if (titleChanged) {
            setStageMessage('AI đang viết lại tiêu đề đề thi...');
            refs.draftScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
            const titleTarget = refs.draftTitleRef.current ?? refs.draftMetaCardRef.current;
            if (!(await paintTitleEffect(titleTarget, nextDraftMeta.title, 'Đang cập nhật tiêu đề...', signal))) {
              return;
            }
            if (titleTarget) highlightElement(titleTarget, 1100, { pad: 6 });
          }

          if (metaChanged) {
            setStageMessage('AI đang cập nhật thông số đề thi...');
            const metaTarget = refs.draftMetaPillsRef.current ?? refs.draftMetaCardRef.current;
            if (metaTarget) {
              if (!(await flyBotTo(metaTarget, 'Cập nhật cấu hình đề...', signal, 420))) return;
              if (
                !(await paintAcrossElement(metaTarget, {
                  label: 'Cập nhật cấu hình đề...',
                  durationMs: 460,
                  signal,
                }))
              ) {
                return;
              }
              highlightElement(metaTarget, 1200, { pad: 6 });
              if (!(await sleep(160, signal))) return;
            }
          }

          const spotlightIndices = changedIndices.slice(0, MAX_SPOTLIGHT_CARDS);
          const pageSize = Math.max(1, draftPageSizeRef.current || 20);
          for (const idx of spotlightIndices) {
            if (signal.aborted) return;
            const targetPage = Math.floor(idx / pageSize) + 1;
            setDraftPage(targetPage);
            setStageMessage(`AI đang vẽ lại câu ${idx + 1}...`);

            if (!(await nextPaint(signal))) return;
            if (!(await paintSingleQuestionCard(idx, totalQuestions[idx], totalQuestions.length, true, signal))) {
              return;
            }
          }

          if (!titleChanged && !metaChanged && spotlightIndices.length === 0) {
            const metaCard = refs.draftMetaCardRef.current;
            if (metaCard) {
              setStageMessage('AI vừa cập nhật bản thảo...');
              if (!(await flyBotTo(metaCard, 'Đã cập nhật bản thảo', signal, 460))) return;
              highlightElement(metaCard, 1200, { pad: 4 });
            }
          }
        }

        // --- FINAL HANDOFF: GLIDE TO ACTION BUTTON & SHOW GUIDE ---
        if (!(await nextPaint(signal))) return;

        const steps = showGuide ? buildFinalGuideSteps(nextDraftMeta, totalQuestions.length) : [];
        if (steps.length > 0) {
          setStageMessage('Hoàn tất! Sẵn sàng lưu hoặc xuất bản.');
          if (!(await flyBotTo(steps[0].el, 'Hoàn tất vẽ đề!', signal, 480))) return;
          if (!(await sleep(200, signal))) return;
          setGuideSteps(steps);
          setStageMessage('Hoàn tất! Đang quay về vị trí...');
          await returnBotHome(refs.headerBotRef.current, signal, 560);
        } else {
          setStageMessage('Hoàn tất! Đang quay về vị trí...');
          await returnBotHome(refs.headerBotRef.current, signal, 560);
        }

        flashDraftRing();
        onChoreographyComplete?.();
      } finally {
        if (abortRef.current === controller) {
          abortRef.current = null;
          commitFinalRef.current = null;
          if (signal.aborted) {
            hideFloatingBot();
          }
          resetAllInlinePaintVars();
          setTypingTitle(null);
          setPaintingCard(null);
          setStageMessage(null);
          setIsChoreographing(false);
        }
      }
    },
    [
      buildFinalGuideSteps,
      draftPageSizeRef,
      flashDraftRing,
      onChoreographyComplete,
      paintSingleQuestionCard,
      paintTitleEffect,
      refs,
      resetAllInlinePaintVars,
      resetDraftFilters,
      setDraftExam,
      setDraftPage,
    ],
  );

  return {
    isChoreographing,
    stageMessage,
    typingTitle,
    paintingCard,
    guideSteps,
    clearGuide,
    runDraftChoreography,
    skipChoreography,
    cancelChoreography,
  };
}
