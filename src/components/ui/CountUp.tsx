import React, { useLayoutEffect, useRef } from 'react';

export interface CountUpProps {
  /** Target numeric value to count up to */
  value: number;
  /** Animation duration in milliseconds (default: 850) */
  duration?: number;
  /** Delay before starting the animation in milliseconds (default: 0) */
  delay?: number;
  /** Fixed decimal places; inferred automatically from `value` when omitted */
  decimals?: number;
  /** Optional text rendered before the number */
  prefix?: string;
  /** Optional text rendered after the number (e.g. "%") */
  suffix?: string;
  /** Locale for default number formatting (default: 'vi-VN') */
  locale?: string;
  /** Custom formatter overriding locale formatting */
  formatValue?: (value: number) => string;
  /** Additional CSS classes */
  className?: string;
}

const easeOutCubic = (t: number): number => 1 - Math.pow(1 - t, 3);

const inferDecimals = (num: number): number => {
  if (!Number.isFinite(num) || Number.isInteger(num)) return 0;
  const parts = String(num).split('.');
  return parts[1] ? Math.min(parts[1].length, 2) : 0;
};

const prefersReducedMotion = (): boolean =>
  typeof window !== 'undefined' &&
  typeof window.matchMedia === 'function' &&
  window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export const CountUp: React.FC<CountUpProps> = ({
  value,
  duration = 850,
  delay = 0,
  decimals,
  prefix = '',
  suffix = '',
  locale = 'vi-VN',
  formatValue,
  className = '',
}) => {
  const safeTarget = Number.isFinite(value) ? value : 0;
  const resolvedDecimals = decimals ?? inferDecimals(safeTarget);

  const displayRef = useRef<HTMLSpanElement>(null);
  const currentValueRef = useRef<number>(0);
  const formatValueRef = useRef(formatValue);

  useLayoutEffect(() => {
    formatValueRef.current = formatValue;
  }, [formatValue]);

  const formatForRender = (num: number): string => {
    const body = formatValue
      ? formatValue(num)
      : resolvedDecimals > 0
        ? num.toLocaleString(locale, {
            minimumFractionDigits: resolvedDecimals,
            maximumFractionDigits: resolvedDecimals,
          })
        : Math.round(num).toLocaleString(locale);
    return `${prefix}${body}${suffix}`;
  };

  useLayoutEffect(() => {
    const el = displayRef.current;
    if (!el) return;

    const format = (num: number): string => {
      const customFormat = formatValueRef.current;
      const body = customFormat
        ? customFormat(num)
        : resolvedDecimals > 0
          ? num.toLocaleString(locale, {
              minimumFractionDigits: resolvedDecimals,
              maximumFractionDigits: resolvedDecimals,
            })
          : Math.round(num).toLocaleString(locale);
      return `${prefix}${body}${suffix}`;
    };

    const from = currentValueRef.current;
    const to = safeTarget;
    const safeDuration = Math.max(0, duration);
    const safeDelay = Math.max(0, delay);

    if (prefersReducedMotion() || safeDuration === 0 || from === to) {
      el.textContent = format(to);
      currentValueRef.current = to;
      return;
    }

    let lastRendered = format(from);
    el.textContent = lastRendered;

    let rafId = 0;
    const startTime = performance.now();

    const step = (now: number) => {
      const elapsed = now - startTime - safeDelay;
      if (elapsed < 0) {
        rafId = window.requestAnimationFrame(step);
        return;
      }

      const progress = Math.min(1, elapsed / safeDuration);
      const eased = easeOutCubic(progress);
      const current = progress >= 1 ? to : from + (to - from) * eased;

      currentValueRef.current = current;

      const nextText = format(current);
      if (nextText !== lastRendered) {
        el.textContent = nextText;
        lastRendered = nextText;
      }

      if (progress < 1) {
        rafId = window.requestAnimationFrame(step);
      }
    };

    rafId = window.requestAnimationFrame(step);

    return () => {
      if (rafId) {
        window.cancelAnimationFrame(rafId);
      }
    };
  }, [safeTarget, duration, delay, resolvedDecimals, prefix, suffix, locale]);

  return (
    <span className={`tabular-nums ${className}`.trim()}>
      <span className="sr-only">{formatForRender(safeTarget)}</span>
      <span ref={displayRef} aria-hidden="true" />
    </span>
  );
};
