import { useCallback, useEffect, useRef, useState } from 'react';

const NEAR_BOTTOM_PX = 48;

/**
 * Giữ vùng chat bám đáy mượt bằng ResizeObserver + requestAnimationFrame (`useBamDay`).
 * Khi người dùng chủ động cuộn lên sẽ tạm nhả bám và hiện nút "Xuống cuối".
 */
export function useStickToBottom(resetKey?: string | number | null) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const stickyRef = useRef(true);
  const [isAwayFromBottom, setIsAwayFromBottom] = useState(false);
  const kickScrollRef = useRef<() => void>(() => {});

  useEffect(() => {
    const el = scrollRef.current;
    const inner = contentRef.current;
    if (!el || !inner) return;

    const getMaxScrollTop = () => Math.max(0, el.scrollHeight - el.clientHeight);
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let rafId = 0;
    let prevTop = el.scrollTop;

    const step = () => {
      const remaining = getMaxScrollTop() - el.scrollTop;
      if (!stickyRef.current || remaining < 1) {
        rafId = 0;
        return;
      }
      el.scrollTop =
        reducedMotion || remaining > el.clientHeight * 2
          ? getMaxScrollTop()
          : el.scrollTop + Math.max(1, remaining * 0.22);
      prevTop = el.scrollTop;
      rafId = requestAnimationFrame(step);
    };

    kickScrollRef.current = () => {
      if (!rafId) {
        rafId = requestAnimationFrame(step);
      }
    };

    const handleScroll = () => {
      const scrolledUp = el.scrollTop < prevTop - 1;
      prevTop = el.scrollTop;
      const nearBottom = getMaxScrollTop() - el.scrollTop < NEAR_BOTTOM_PX;
      if (scrolledUp && !nearBottom) {
        stickyRef.current = false;
      } else if (nearBottom) {
        stickyRef.current = true;
      }
      setIsAwayFromBottom(!stickyRef.current && !nearBottom);
    };

    stickyRef.current = true;
    el.scrollTop = getMaxScrollTop();
    prevTop = el.scrollTop;
    setIsAwayFromBottom(false);

    const observer = new ResizeObserver(() => kickScrollRef.current());
    observer.observe(inner);
    observer.observe(el);
    el.addEventListener('scroll', handleScroll, { passive: true });

    return () => {
      cancelAnimationFrame(rafId);
      observer.disconnect();
      el.removeEventListener('scroll', handleScroll);
    };
  }, [resetKey]);

  const scrollToBottom = useCallback(() => {
    stickyRef.current = true;
    setIsAwayFromBottom(false);
    kickScrollRef.current();
  }, []);

  return { scrollRef, contentRef, isAwayFromBottom, scrollToBottom };
}
