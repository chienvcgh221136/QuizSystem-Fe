import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { KeyboardEvent as ReactKeyboardEvent } from 'react';
import './GliderTabs.css';

export type GliderTabTone = 'primary' | 'blue' | 'teal' | 'amber' | 'rose' | 'slate';

export interface GliderTabItem<T extends string = string> {
  id: T;
  label: string;
  count?: number | string;
  icon?: React.ReactNode;
  tone?: GliderTabTone;
}

export interface GliderTabsProps<T extends string = string> {
  items: ReadonlyArray<GliderTabItem<T>>;
  value: T;
  onChange: (value: T) => void;
  ariaLabel: string;
  size?: 'md' | 'sm';
  className?: string;
}

export function GliderTabs<T extends string = string>({
  items,
  value,
  onChange,
  ariaLabel,
  size = 'md',
  className = '',
}: GliderTabsProps<T>) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const pillRef = useRef<HTMLSpanElement>(null);
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const [ready, setReady] = useState(false);
  const [scrollHint, setScrollHint] = useState({ start: false, end: false });

  const activeIndex = Math.max(
    0,
    items.findIndex((item) => item.id === value)
  );
  const activeTone: GliderTabTone = items[activeIndex]?.tone ?? 'primary';

  const syncGlider = useCallback((instant = false) => {
    const pillEl = pillRef.current;
    const activeTab = tabRefs.current[activeIndex];
    if (!pillEl || !activeTab) return;

    if (instant) {
      pillEl.style.transition = 'none';
    }
    pillEl.style.setProperty('--gx', `${activeTab.offsetLeft}px`);
    pillEl.style.setProperty('--gw', `${activeTab.offsetWidth}px`);

    if (instant) {
      void pillEl.offsetWidth;
      pillEl.style.transition = '';
    }
  }, [activeIndex]);

  const syncScrollHint = useCallback(() => {
    const wrapEl = wrapRef.current;
    if (!wrapEl) return;
    const start = wrapEl.scrollLeft > 2;
    const end = wrapEl.scrollLeft + wrapEl.clientWidth < wrapEl.scrollWidth - 2;
    setScrollHint((prev) =>
      prev.start === start && prev.end === end ? prev : { start, end }
    );
  }, []);

  useLayoutEffect(() => {
    syncGlider(!ready);
    syncScrollHint();
    if (!ready) {
      const raf = window.requestAnimationFrame(() => setReady(true));
      return () => window.cancelAnimationFrame(raf);
    }
  }, [syncGlider, syncScrollHint, ready, items]);

  useEffect(() => {
    const wrapEl = wrapRef.current;
    const activeTab = tabRefs.current[activeIndex];
    if (!wrapEl || !activeTab) return;
    if (wrapEl.scrollWidth <= wrapEl.clientWidth + 2) return;

    const tabLeft = activeTab.offsetLeft;
    const tabRight = tabLeft + activeTab.offsetWidth;
    const viewLeft = wrapEl.scrollLeft;
    const viewRight = viewLeft + wrapEl.clientWidth;
    const pad = 28;

    let nextScrollLeft: number | null = null;
    if (tabLeft - pad < viewLeft) {
      nextScrollLeft = Math.max(0, tabLeft - pad);
    } else if (tabRight + pad > viewRight) {
      nextScrollLeft = tabRight + pad - wrapEl.clientWidth;
    }

    if (nextScrollLeft !== null) {
      const prefersReducedMotion =
        typeof window !== 'undefined' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      wrapEl.scrollTo({
        left: nextScrollLeft,
        behavior: prefersReducedMotion ? 'auto' : 'smooth',
      });
    }
  }, [activeIndex]);

  useEffect(() => {
    const trackEl = trackRef.current;
    const wrapEl = wrapRef.current;
    if (!trackEl || !wrapEl || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(() => {
      syncGlider(true);
      syncScrollHint();
    });
    observer.observe(trackEl);
    observer.observe(wrapEl);
    return () => observer.disconnect();
  }, [syncGlider, syncScrollHint]);

  const handleKeyDown = (e: ReactKeyboardEvent<HTMLButtonElement>, idx: number) => {
    let nextIdx: number | null = null;
    if (e.key === 'ArrowRight') nextIdx = (idx + 1) % items.length;
    else if (e.key === 'ArrowLeft') nextIdx = (idx - 1 + items.length) % items.length;
    else if (e.key === 'Home') nextIdx = 0;
    else if (e.key === 'End') nextIdx = items.length - 1;

    if (nextIdx === null) return;
    e.preventDefault();
    const targetItem = items[nextIdx];
    if (!targetItem) return;
    onChange(targetItem.id);
    tabRefs.current[nextIdx]?.focus();
  };

  return (
    <div
      ref={wrapRef}
      onScroll={syncScrollHint}
      className={`qc-glider-wrap ${scrollHint.start ? 'has-scroll-start' : ''} ${scrollHint.end ? 'has-scroll-end' : ''} ${className}`}
    >
      <div
        ref={trackRef}
        role="tablist"
        aria-label={ariaLabel}
        data-tone={activeTone}
        className={`qc-glider-tabs ${size === 'sm' ? 'is-sm' : ''} ${ready ? 'is-ready' : ''}`}
      >
        <span ref={pillRef} className="qc-glider-pill" aria-hidden="true" />
        {items.map((item, idx) => {
          const isSelected = item.id === value;
          return (
            <button
              key={item.id}
              ref={(el) => {
                tabRefs.current[idx] = el;
              }}
              type="button"
              role="tab"
              aria-selected={isSelected}
              tabIndex={isSelected ? 0 : -1}
              onClick={() => onChange(item.id)}
              onKeyDown={(e) => handleKeyDown(e, idx)}
              className="qc-glider-tab"
            >
              {item.icon && (
                <span className="qc-glider-icon" aria-hidden="true">
                  {item.icon}
                </span>
              )}
              <span>{item.label}</span>
              {item.count !== undefined && (
                <span className="qc-glider-badge">{item.count}</span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
