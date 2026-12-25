/**
 * Non-modal step-by-step guided spotlight + floating card pointing to key actions
 * (such as "Lưu nháp", "Duyệt & Xuất bản", or "Cấu hình") after AI finishes preparing a draft.
 * Does not block page interaction; clicking the highlighted element advances/dismisses automatically.
 */
import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Sparkles, X } from 'lucide-react';
import { followElementRect } from './ai-spotlight';
import './ai-stage.css';

export interface AiGuideStep {
  el: HTMLElement;
  title: string;
  message: string;
}

const CARD_WIDTH = 300;
const EDGE_GAP = 12;

function computeCardPosition(targetEl: HTMLElement, cardHeight: number): { left: number; top: number } {
  const r = targetEl.getBoundingClientRect();
  const spaceAbove = r.top - EDGE_GAP;
  const spaceBelow = window.innerHeight - r.bottom - EDGE_GAP;

  // Prefer placing above footer action buttons when space below is tight.
  const placeBelow = spaceBelow >= cardHeight + 8 || spaceBelow >= spaceAbove;
  const top = placeBelow
    ? Math.min(r.bottom + EDGE_GAP, window.innerHeight - cardHeight - EDGE_GAP)
    : Math.max(EDGE_GAP, r.top - cardHeight - EDGE_GAP);

  const preferredLeft = r.left + r.width / 2 - CARD_WIDTH / 2;
  const left = Math.min(Math.max(EDGE_GAP, preferredLeft), window.innerWidth - CARD_WIDTH - EDGE_GAP);

  return { left, top };
}

function ActiveGuideStep({
  step,
  index,
  total,
  onNext,
  onClose,
}: {
  step: AiGuideStep;
  index: number;
  total: number;
  onNext: () => void;
  onClose: () => void;
}) {
  const headingId = useId();
  const ringRef = useRef<HTMLDivElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const onNextRef = useRef(onNext);
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onNextRef.current = onNext;
    onCloseRef.current = onClose;
  }, [onNext, onClose]);
  const { el } = step;

  useLayoutEffect(() => {
    if (!el.isConnected) {
      onCloseRef.current();
      return;
    }

    el.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    const stopRing = ringRef.current ? followElementRect(el, ringRef.current, 5) : () => {};

    let rafId = 0;
    const syncCard = () => {
      if (!el.isConnected || el.getClientRects().length === 0) {
        onCloseRef.current();
        return;
      }
      const card = cardRef.current;
      if (card) {
        const { left, top } = computeCardPosition(el, card.offsetHeight || 120);
        card.style.transform = `translate3d(${left.toFixed(1)}px, ${top.toFixed(1)}px, 0)`;
      }
      rafId = requestAnimationFrame(syncCard);
    };

    syncCard();

    const onTargetClick = () => onNextRef.current();
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCloseRef.current();
    };

    el.addEventListener('click', onTargetClick);
    document.addEventListener('keydown', onKeyDown);

    return () => {
      stopRing();
      cancelAnimationFrame(rafId);
      el.removeEventListener('click', onTargetClick);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [el]);

  const isLast = index + 1 >= total;

  return createPortal(
    <div className="qc-ai-guide-layer">
      <div ref={ringRef} className="qc-ai-ring qc-ai-ring-persist" aria-hidden="true" />
      <aside
        ref={cardRef}
        role="region"
        aria-labelledby={headingId}
        className="qc-ai-guide-card"
        style={{ width: CARD_WIDTH }}
      >
        <div className="qc-ai-guide-head">
          <div className="qc-ai-guide-title-wrap">
            <span className="qc-ai-guide-icon" aria-hidden="true">
              <Sparkles size={13} />
            </span>
            <h4 id={headingId} className="qc-ai-guide-title">
              {step.title}
            </h4>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng chỉ dẫn"
            className="qc-ai-guide-close"
          >
            <X size={14} aria-hidden="true" />
          </button>
        </div>

        <p className="qc-ai-guide-body">{step.message}</p>

        <div className="qc-ai-guide-actions">
          {total > 1 && (
            <span className="qc-ai-guide-counter">
              Bước {index + 1} / {total}
            </span>
          )}
          <button
            type="button"
            onClick={onNext}
            className={`qc-ai-guide-btn ${isLast ? 'is-primary' : 'is-primary'}`}
          >
            {isLast ? 'Đã hiểu' : 'Tiếp'}
          </button>
        </div>
      </aside>
    </div>,
    document.body,
  );
}

export function AiGuideOverlay({
  steps,
  onClear,
}: {
  steps: AiGuideStep[];
  onClear: () => void;
}) {
  const [cursor, setCursor] = useState<{ steps: AiGuideStep[]; index: number }>({
    steps,
    index: 0,
  });

  const stepIndex = cursor.steps === steps ? cursor.index : 0;
  const currentStep = steps[stepIndex];

  if (!currentStep) return null;

  const handleNext = () => {
    const nextIndex = stepIndex + 1;
    if (nextIndex >= steps.length) {
      onClear();
    } else {
      setCursor({ steps, index: nextIndex });
    }
  };

  return (
    <ActiveGuideStep
      step={currentStep}
      index={stepIndex}
      total={steps.length}
      onNext={handleNext}
      onClose={onClear}
    />
  );
}
