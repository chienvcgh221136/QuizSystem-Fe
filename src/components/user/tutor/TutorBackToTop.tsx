import React, { useEffect, useRef, useState } from 'react';

export interface TutorBackToTopProps {
  pathname: string;
}

/**
 * Nút cuộn lên đầu trang kèm vòng tiến độ cuộn đặt trên nút nổi Gia sư AI.
 */
export const TutorBackToTop: React.FC<TutorBackToTopProps> = ({ pathname }) => {
  const [scrollProgress, setScrollProgress] = useState(0);
  const [showScrollTop, setShowScrollTop] = useState(false);
  const [isFlyTop, setIsFlyTop] = useState(false);
  const flyTimerRef = useRef<number | null>(null);

  useEffect(() => {
    const updateScrollState = () => {
      const scrollTop = window.scrollY || document.documentElement.scrollTop || 0;
      const maxScroll = document.documentElement.scrollHeight - window.innerHeight;
      const progress = maxScroll > 0 ? Math.min(1, Math.max(0, scrollTop / maxScroll)) : 0;
      setScrollProgress(progress);
      setShowScrollTop(scrollTop >= 120);
    };

    updateScrollState();
    window.addEventListener('scroll', updateScrollState, { passive: true });
    window.addEventListener('resize', updateScrollState);
    return () => {
      window.removeEventListener('scroll', updateScrollState);
      window.removeEventListener('resize', updateScrollState);
    };
  }, [pathname]);

  useEffect(() => {
    return () => {
      if (flyTimerRef.current !== null) window.clearTimeout(flyTimerRef.current);
    };
  }, []);

  const handleBackToTop = () => {
    setIsFlyTop(false);
    window.requestAnimationFrame(() => setIsFlyTop(true));
    if (flyTimerRef.current !== null) window.clearTimeout(flyTimerRef.current);
    flyTimerRef.current = window.setTimeout(() => setIsFlyTop(false), 750);

    const prefersReducedMotion =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    window.scrollTo({ top: 0, behavior: prefersReducedMotion ? 'auto' : 'smooth' });
  };

  return (
    <button
      type="button"
      onClick={handleBackToTop}
      aria-label="Lên đầu trang"
      title="Lên đầu trang"
      style={{ '--p': scrollProgress.toFixed(3) } as React.CSSProperties}
      className={`qc-u450-top focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50 ${
        !showScrollTop ? 'is-hide' : ''
      } ${isFlyTop ? 'is-fly' : ''}`}
    >
      <svg className="qc-rg" viewBox="0 0 44 44" aria-hidden="true">
        <circle className="qc-tr" cx="22" cy="22" r="19.5" />
        <circle className="qc-pr" cx="22" cy="22" r="19.5" />
      </svg>
      <svg className="qc-ar" viewBox="0 0 18 18" aria-hidden="true">
        <path d="M9 14.5V4M4.5 8 9 3.5 13.5 8" />
      </svg>
    </button>
  );
};
