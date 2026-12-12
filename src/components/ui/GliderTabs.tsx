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
  const trackRef = useRef<HTMLDivElement>(null);
  const pillRef = useRef<HTMLSpanElement>(null);
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const [ready, setReady] = useState(false);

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

  useLayoutEffect(() => {
    syncGlider(!ready);
    if (!ready) {
      const raf = window.requestAnimationFrame(() => setReady(true));
      return () => window.cancelAnimationFrame(raf);
    }
  }, [syncGlider, ready, items]);

  useEffect(() => {
    const trackEl = trackRef.current;
    if (!trackEl || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(() => {
      syncGlider(true);
    });
    observer.observe(trackEl);
    return () => observer.disconnect();
  }, [syncGlider]);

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
    <div className={`qc-glider-wrap ${className}`}>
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
