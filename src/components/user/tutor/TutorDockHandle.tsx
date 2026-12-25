import React, { useEffect, useRef, type KeyboardEvent, type PointerEvent } from 'react';
import {
  clampTutorPanelWidth,
  getMaxTutorPanelWidth,
  MIN_TUTOR_PANEL_WIDTH,
  saveTutorPanelWidth,
} from '../../../utils/tutorUiHelpers';

const KEY_STEP = 32;

const applyWidthCssVar = (width: number | null) => {
  const root = document.documentElement;
  if (width === null) {
    root.style.removeProperty('--tutor-panel-width');
  } else {
    root.style.setProperty('--tutor-panel-width', `${width}px`);
  }
};

export interface TutorDockHandleProps {
  width: number | null;
  onWidthChange: (nextWidth: number | null) => void;
}

/**
 * Tay kéo ở mép trái khung nổi Gia sư AI trên desktop (`TayKeo`):
 * chỉ ghi biến CSS `--tutor-panel-width` lúc đang kéo để không re-render React,
 * thả tay mới lưu vào `localStorage`, bấm đúp reset về kích thước mặc định.
 */
export const TutorDockHandle: React.FC<TutorDockHandleProps> = ({ width, onWidthChange }) => {
  const handleRef = useRef<HTMLDivElement>(null);
  const draggingWidthRef = useRef<number | null>(null);

  useEffect(() => {
    applyWidthCssVar(width);
  }, [width]);

  useEffect(() => {
    return () => {
      document.documentElement.classList.remove('qc-tutor-resizing');
    };
  }, []);

  const getCurrentRenderedWidth = (): number =>
    handleRef.current?.parentElement?.getBoundingClientRect().width ?? MIN_TUTOR_PANEL_WIDTH;

  const handlePointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    draggingWidthRef.current = clampTutorPanelWidth(getCurrentRenderedWidth());
    document.documentElement.classList.add('qc-tutor-resizing');
  };

  const handlePointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (draggingWidthRef.current === null) return;
    const next = clampTutorPanelWidth(window.innerWidth - e.clientX - 20);
    draggingWidthRef.current = next;
    applyWidthCssVar(next);
  };

  const finishDrag = () => {
    if (draggingWidthRef.current === null) return;
    const finalWidth = draggingWidthRef.current;
    draggingWidthRef.current = null;
    document.documentElement.classList.remove('qc-tutor-resizing');
    saveTutorPanelWidth(finalWidth);
    onWidthChange(finalWidth);
  };

  const handleDoubleClick = () => {
    saveTutorPanelWidth(null);
    onWidthChange(null);
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const cur = getCurrentRenderedWidth();
    const map: Record<string, number> = {
      ArrowLeft: cur + KEY_STEP,
      ArrowRight: cur - KEY_STEP,
      Home: getMaxTutorPanelWidth(),
      End: MIN_TUTOR_PANEL_WIDTH,
    };
    const nextRaw = map[e.key];
    if (nextRaw === undefined) return;
    e.preventDefault();
    const next = clampTutorPanelWidth(nextRaw);
    saveTutorPanelWidth(next);
    onWidthChange(next);
  };

  return (
    <div
      ref={handleRef}
      role="separator"
      aria-orientation="vertical"
      aria-label="Kéo đổi bề rộng khung Gia sư AI"
      aria-valuemin={MIN_TUTOR_PANEL_WIDTH}
      aria-valuemax={getMaxTutorPanelWidth()}
      aria-valuenow={width ?? undefined}
      tabIndex={0}
      title="Kéo để đổi bề rộng, bấm đúp để về mặc định"
      className="qc-u450-drag-handle hidden md:flex"
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={finishDrag}
      onPointerCancel={finishDrag}
      onDoubleClick={handleDoubleClick}
      onKeyDown={handleKeyDown}
    />
  );
};
