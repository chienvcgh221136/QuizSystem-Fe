import { useEffect, useRef, useState } from 'react';
import { patchStreamingMarkdown } from '../../../utils/tutorMarkdown';

const MIN_CHARS_PER_SEC = 32;
const MAX_CHARS_PER_SEC = { streaming: 95, finished: 140 };
const CATCH_UP_WINDOW_SEC = { streaming: 2.2, finished: 1.2 };
const FRAME_INTERVAL_MS = 40;

const prefersReducedMotion = (): boolean =>
  typeof window !== 'undefined' &&
  window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export function nextRevealCursor(
  cursor: number,
  totalLen: number,
  deltaSec: number,
  isFinished: boolean
): number {
  const remaining = totalLen - cursor;
  if (remaining <= 0) return totalLen;
  const windowSec = isFinished ? CATCH_UP_WINDOW_SEC.finished : CATCH_UP_WINDOW_SEC.streaming;
  const maxSpeed = isFinished ? MAX_CHARS_PER_SEC.finished : MAX_CHARS_PER_SEC.streaming;
  const speed = Math.min(maxSpeed, Math.max(MIN_CHARS_PER_SEC, remaining / windowSec));
  return Math.min(totalLen, cursor + speed * deltaSec);
}

export function sliceAtWordBoundary(text: string, cursor: number, isFinished: boolean): string {
  if (isFinished && cursor >= text.length) return text;
  const part = text.slice(0, Math.floor(cursor));
  if (/\s/.test(text[part.length] ?? '')) return part;
  const lastSpace = part.search(/\s\S*$/);
  return lastSpace < 0 ? '' : part.slice(0, lastSpace + 1);
}

/**
 * Hiện chữ mượt theo từng từ (`useHienDan`) và vá Markdown/KaTeX đang viết dở qua `patchStreamingMarkdown`.
 * Tự động hiện ngay nếu máy bật `prefers-reduced-motion: reduce` hoặc khi không ở chế độ đang stream.
 */
export function useRevealStream(
  text: string,
  isStreaming: boolean,
  onRevealComplete?: () => void
): { displayText: string; isRevealing: boolean } {
  const [revealed, setRevealed] = useState<string | null>(() =>
    isStreaming && !prefersReducedMotion() ? '' : null
  );
  const latestRef = useRef({ text, isStreaming });
  const onRevealCompleteRef = useRef(onRevealComplete);
  useEffect(() => {
    latestRef.current = { text, isStreaming };
  }, [text, isStreaming]);
  useEffect(() => {
    onRevealCompleteRef.current = onRevealComplete;
  }, [onRevealComplete]);

  const cursorRef = useRef(0);
  const prevTextLenRef = useRef(text.length);

  // Khi bắt đầu lượt stream mới hoặc reset buffer (độ dài văn bản đột ngột giảm), khởi động lại bộ hiện dần
  useEffect(() => {
    if (isStreaming && !prefersReducedMotion()) {
      if (revealed === null || text.length < prevTextLenRef.current) {
        cursorRef.current = 0;
        setRevealed('');
      }
    }
    prevTextLenRef.current = text.length;
  }, [isStreaming, text.length, revealed]);

  const isRevealing = revealed !== null;

  useEffect(() => {
    if (!isRevealing) return;
    let lastTs = performance.now();
    let rafId = requestAnimationFrame(function tick(now) {
      rafId = requestAnimationFrame(tick);
      if (now - lastTs < FRAME_INTERVAL_MS) return;

      const { text: fullText, isStreaming: stillStreaming } = latestRef.current;
      const dtSec = Math.min(now - lastTs, 250) / 1000;
      lastTs = now;

      cursorRef.current = nextRevealCursor(cursorRef.current, fullText.length, dtSec, !stillStreaming);
      if (!stillStreaming && cursorRef.current >= fullText.length) {
        cancelAnimationFrame(rafId);
        setRevealed(null);
        onRevealCompleteRef.current?.();
        return;
      }

      setRevealed(sliceAtWordBoundary(fullText, cursorRef.current, !stillStreaming));
    });

    return () => cancelAnimationFrame(rafId);
  }, [isRevealing]);

  if (revealed === null) {
    return { displayText: isStreaming ? patchStreamingMarkdown(text) : text, isRevealing: false };
  }

  return { displayText: patchStreamingMarkdown(revealed), isRevealing: true };
}
