import React, { useEffect, useMemo, useRef, useState } from 'react';

export interface BreathingHeadlineProps {
  text: string;
  as?: 'h1' | 'h2';
  containerRef?: React.RefObject<HTMLElement | null>;
  className?: string;
  baseWeight?: number;
  hoverWeight?: number;
  radius?: number;
}

interface CharNode {
  el: HTMLSpanElement;
  w: number;
  k: number;
  x: number;
  y: number;
}

const splitGraphemes = (value: string): string[] => {
  const normalized = value.normalize('NFC');
  if (typeof Intl !== 'undefined' && 'Segmenter' in Intl) {
    const segmenter = new Intl.Segmenter('vi', { granularity: 'grapheme' });
    return Array.from(segmenter.segment(normalized), (s) => s.segment);
  }
  return Array.from(normalized);
};

export const BreathingHeadline: React.FC<BreathingHeadlineProps> = ({
  text,
  as = 'h2',
  containerRef,
  className = '',
  baseWeight = 600,
  hoverWeight = 900,
  radius = 125,
}) => {
  const HeadingTag = as;
  const headingRef = useRef<HTMLHeadingElement>(null);
  const charRefs = useRef<(HTMLSpanElement | null)[]>([]);
  const [inverted, setInverted] = useState(false);
  const invertedRef = useRef(false);

  const words = useMemo(() => {
    return text
      .normalize('NFC')
      .split(' ')
      .filter((w) => w.length > 0)
      .map((word) => splitGraphemes(word));
  }, [text]);

  useEffect(() => {
    invertedRef.current = inverted;
  }, [inverted]);

  useEffect(() => {
    const headingEl = headingRef.current;
    const hostEl = containerRef?.current ?? headingEl;
    if (!headingEl || !hostEl) return;

    const rm =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const chars: CharNode[] = charRefs.current
      .slice(0, words.reduce((sum, w) => sum + w.length, 0))
      .filter((el): el is HTMLSpanElement => el !== null)
      .map((el) => ({
        el,
        w: invertedRef.current ? hoverWeight : baseWeight,
        k: invertedRef.current ? 1 : 0,
        x: 0,
        y: 0,
      }));

    if (chars.length === 0) return;

    const measure = () => {
      const hostRect = hostEl.getBoundingClientRect();
      if (hostRect.width === 0) return;

      chars.forEach((c) => {
        c.el.style.width = '';
        c.el.style.setProperty('--w', String(hoverWeight));
      });

      chars.forEach((c) => {
        const w = c.el.getBoundingClientRect().width;
        if (w > 0) {
          c.el.style.width = `${Math.ceil(w * 0.97)}px`;
        }
      });

      chars.forEach((c) => {
        c.el.style.setProperty('--w', String(Math.round(c.w)));
        const r = c.el.getBoundingClientRect();
        c.x = r.left + r.width / 2 - hostRect.left;
        c.y = r.top + r.height / 2 - hostRect.top;
      });
    };

    let ptr: { x: number; y: number } | null = null;
    let rafId = 0;
    let lastTime = 0;

    const frame = (now: number) => {
      rafId = 0;
      if (!headingEl.isConnected) return;

      const dt = Math.min(0.05, Math.max(0, (now - lastTime) / 1000));
      lastTime = now;
      let busy = false;
      const inv = invertedRef.current;

      for (const c of chars) {
        let f = 0;
        if (ptr) {
          const d = Math.hypot(c.x - ptr.x, (c.y - ptr.y) * 1.25);
          f = d < radius ? 0.5 + 0.5 * Math.cos((d / radius) * Math.PI) : 0;
        }

        const tw = inv
          ? hoverWeight - f * (hoverWeight - 350)
          : baseWeight + f * (hoverWeight - baseWeight);
        const tk = inv ? 1 - f : f;
        const alpha = rm ? 1 : Math.min(1, dt * (ptr ? 14 : 4.5));

        c.w += (tw - c.w) * alpha;
        c.k += (tk - c.k) * alpha;

        if (Math.abs(tw - c.w) > 0.8 || Math.abs(tk - c.k) > 0.008) {
          busy = true;
        }

        const scaleFactor = inv ? 1 - f : f;
        c.el.style.setProperty('--w', String(Math.round(c.w / 10) * 10));
        c.el.style.setProperty('--s', (1 + scaleFactor * 0.09).toFixed(3));
        c.el.style.setProperty('--k', c.k.toFixed(3));
      }

      if (busy) {
        rafId = window.requestAnimationFrame(frame);
      }
    };

    const kick = () => {
      if (!rafId) {
        lastTime = performance.now();
        rafId = window.requestAnimationFrame(frame);
      }
    };

    const handlePointerMove = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return;
      const hostRect = hostEl.getBoundingClientRect();
      ptr = {
        x: e.clientX - hostRect.left,
        y: e.clientY - hostRect.top,
      };
      kick();
    };

    const handlePointerLeave = () => {
      ptr = null;
      kick();
    };

    const handleHeadingClick = () => {
      kick();
    };

    measure();
    kick();

    hostEl.addEventListener('pointermove', handlePointerMove);
    hostEl.addEventListener('pointerleave', handlePointerLeave);
    headingEl.addEventListener('click', handleHeadingClick);

    const resizeObserver =
      typeof ResizeObserver !== 'undefined' ? new ResizeObserver(measure) : null;
    resizeObserver?.observe(hostEl);

    if (document.fonts?.ready) {
      void document.fonts.ready.then(() => {
        if (headingEl.isConnected) measure();
      });
    }

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      hostEl.removeEventListener('pointermove', handlePointerMove);
      hostEl.removeEventListener('pointerleave', handlePointerLeave);
      headingEl.removeEventListener('click', handleHeadingClick);
      resizeObserver?.disconnect();
    };
  }, [words, containerRef, baseWeight, hoverWeight, radius]);

  let flatIndex = 0;

  return (
    <HeadingTag
      ref={headingRef}
      onClick={() => setInverted((prev) => !prev)}
      title={inverted ? 'Chế độ: Mảnh lại khi lại gần (nhấn để đảo)' : 'Chế độ: Đậm lên khi lại gần (nhấn để đảo)'}
      className={`qc-u357-hd cursor-pointer select-none ${className}`}
    >
      <span className="sr-only">{text}</span>
      <span aria-hidden="true" className="qc-u357-tx">
        {words.map((wordChars, wi) => (
          <React.Fragment key={wi}>
            <span className="qc-u357-word">
              {wordChars.map((ch) => {
                const idx = flatIndex++;
                return (
                  <span
                    key={idx}
                    ref={(el) => {
                      charRefs.current[idx] = el;
                    }}
                    className="qc-u357-c"
                  >
                    {ch}
                  </span>
                );
              })}
            </span>
            {wi < words.length - 1 ? <span className="qc-u357-sp"> </span> : null}
          </React.Fragment>
        ))}
      </span>
    </HeadingTag>
  );
};
