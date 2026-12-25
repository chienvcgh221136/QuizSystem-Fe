/**
 * Floating AI mascot overlay with continuous physics-driven glide, brush-stroke sweeping,
 * subtle tilt in direction of travel, and fading emerald ink trail particles.
 * Non-interactive (pointer-events: none) and purely visual (aria-hidden="true").
 */
import { useEffect, useLayoutEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { BotMascot } from './BotMascot';
import {
  FLOATING_BOT_SIZE,
  prefersReducedMotion,
  useAiCursor,
  type AiCursorSnapshot,
} from './ai-cursor-store';
import './ai-stage.css';

const TRAIL_POOL_SIZE = 7;

function computeDesiredPoint(snap: AiCursorSnapshot): { x: number; y: number } | null {
  const { target, mode, strokeProgress } = snap;
  if (!target || !target.isConnected || target.getClientRects().length === 0) return null;

  const r = target.getBoundingClientRect();

  if (mode === 'return') {
    return {
      x: r.left + (r.width - FLOATING_BOT_SIZE) / 2,
      y: r.top + (r.height - FLOATING_BOT_SIZE) / 2,
    };
  }

  if (mode === 'paint') {
    // Sweep smoothly across the element width with a gentle artistic brush wave
    const sweepSpan = Math.min(Math.max(r.width * 0.88, 36), 340);
    const waveY = Math.sin(strokeProgress * Math.PI * 3) * 3.5;
    const rawX = r.left + strokeProgress * sweepSpan - FLOATING_BOT_SIZE * 0.25;
    const rawY = r.top + Math.min(r.height * 0.28, 16) - FLOATING_BOT_SIZE * 0.72 + waveY;
    return {
      x: Math.max(8, Math.min(rawX, window.innerWidth - FLOATING_BOT_SIZE - 12)),
      y: Math.max(8, Math.min(rawY, window.innerHeight - FLOATING_BOT_SIZE - 12)),
    };
  }

  // Resting / gliding destination near top-left edge so text is never obscured
  const rawX = r.left - FLOATING_BOT_SIZE * 0.42;
  const rawY = r.top - FLOATING_BOT_SIZE * 0.62;
  return {
    x: Math.max(8, Math.min(rawX, window.innerWidth - FLOATING_BOT_SIZE - 12)),
    y: Math.max(8, Math.min(rawY, window.innerHeight - FLOATING_BOT_SIZE - 12)),
  };
}

export function AiCursorOverlay() {
  const cursor = useAiCursor();
  const cursorRef = useRef(cursor);
  const containerRef = useRef<HTMLDivElement>(null);
  const botWrapRef = useRef<HTMLDivElement>(null);
  const trailRefs = useRef<(HTMLSpanElement | null)[]>([]);

  // Continuous physics state kept outside React renders
  const physicsRef = useRef({
    initialized: false,
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    lastTime: 0,
    lastTrailAt: 0,
    trailCursor: 0,
  });

  useEffect(() => {
    cursorRef.current = cursor;
  }, [cursor]);

  useLayoutEffect(() => {
    const el = containerRef.current;
    if (!el || !cursor.target) return;

    const p = physicsRef.current;
    if (p.initialized) return;

    const desired = computeDesiredPoint(cursor);
    if (!desired) return;

    const reduced = prefersReducedMotion();
    const origin = !reduced && cursor.spawnOrigin ? cursor.spawnOrigin : desired;
    const initialScale = !reduced && cursor.spawnOrigin ? cursor.spawnOrigin.scale : 1;

    p.x = origin.x;
    p.y = origin.y;
    p.vx = 0;
    p.vy = 0;
    p.lastTime = performance.now();
    p.initialized = true;

    el.style.transform = `translate3d(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px, 0)`;
    if (botWrapRef.current) {
      botWrapRef.current.style.transform = `rotate(0deg) scale(${initialScale.toFixed(3)})`;
    }
  }, [cursor]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    if (!cursor.target) {
      physicsRef.current.initialized = false;
      physicsRef.current.vx = 0;
      physicsRef.current.vy = 0;
      for (const dot of trailRefs.current) {
        if (dot) dot.style.opacity = '0';
      }
      return;
    }

    const reduced = prefersReducedMotion();
    let rafId = 0;

    const tick = (now: number) => {
      const snap = cursorRef.current;
      const desired = computeDesiredPoint(snap);
      if (!desired || !containerRef.current) return;

      const p = physicsRef.current;

      if (!p.initialized || reduced) {
        const origin = !reduced && snap.spawnOrigin ? snap.spawnOrigin : desired;
        p.x = origin.x;
        p.y = origin.y;
        p.vx = 0;
        p.vy = 0;
        p.lastTime = now;
        p.initialized = true;
      }

      const dt = Math.min(0.05, Math.max(0.004, (now - p.lastTime) / 1000));
      p.lastTime = now;

      if (reduced) {
        p.x = desired.x;
        p.y = desired.y;
        p.vx = 0;
        p.vy = 0;
      } else {
        // Critically-damped smooth spring: responsive brush follow when painting, firm landing when returning home
        const stiffness = snap.mode === 'paint' ? 145 : snap.mode === 'return' ? 105 : 72;
        const damping = snap.mode === 'paint' ? 21 : snap.mode === 'return' ? 19 : 15;
        const ax = stiffness * (desired.x - p.x) - damping * p.vx;
        const ay = stiffness * (desired.y - p.y) - damping * p.vy;
        p.vx += ax * dt;
        p.vy += ay * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
      }

      containerRef.current.style.transform = `translate3d(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px, 0)`;

      const distHome = Math.hypot(desired.x - p.x, desired.y - p.y);

      // Subtle lean into movement direction and seamless scale handoff between header seat (68px) and floating brush (54px)
      if (botWrapRef.current) {
        let tilt = reduced ? 0 : Math.max(-14, Math.min(14, p.vx * 0.022));
        let scale = 1;

        if (snap.mode === 'paint') {
          scale = 1.04;
        } else if (snap.mode === 'return') {
          const homeScale = snap.target
            ? Math.max(0.85, Math.min(1.4, snap.target.getBoundingClientRect().width / FLOATING_BOT_SIZE))
            : 1;
          const t = Math.max(0, Math.min(1, 1 - distHome / 150));
          scale = 1 + (homeScale - 1) * t;
          tilt *= 1 - t;
        } else if (snap.spawnOrigin) {
          const distFromHome = Math.hypot(p.x - snap.spawnOrigin.x, p.y - snap.spawnOrigin.y);
          const t = Math.max(0, Math.min(1, 1 - distFromHome / 140));
          scale = 1 + (snap.spawnOrigin.scale - 1) * t;
        }

        botWrapRef.current.style.transform = `rotate(${tilt.toFixed(1)}deg) scale(${scale.toFixed(3)})`;
      }

      // Emit soft emerald ink-trail sparkles while moving or painting (stop just before landing at home)
      if (!reduced && !(snap.mode === 'return' && distHome < 24)) {
        const speed = Math.hypot(p.vx, p.vy);
        const interval = snap.mode === 'paint' ? 45 : 65;
        if ((speed > 38 || snap.mode === 'paint') && now - p.lastTrailAt > interval) {
          p.lastTrailAt = now;
          const dot = trailRefs.current[p.trailCursor % TRAIL_POOL_SIZE];
          p.trailCursor += 1;
          if (dot) {
            const dotX = p.x + FLOATING_BOT_SIZE * 0.48;
            const dotY = p.y + FLOATING_BOT_SIZE * 0.78;
            dot.style.transform = `translate3d(${dotX.toFixed(1)}px, ${dotY.toFixed(1)}px, 0) scale(1)`;
            dot.style.opacity = snap.mode === 'paint' ? '0.85' : '0.55';
            // Trigger smooth CSS fade-out on next frame
            requestAnimationFrame(() => {
              dot.style.transform = `translate3d(${(dotX - p.vx * 0.04).toFixed(1)}px, ${(dotY + 6).toFixed(1)}px, 0) scale(0.2)`;
              dot.style.opacity = '0';
            });
          }
        }
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [cursor.target]);

  const isVisible = Boolean(cursor.target);
  const isPainting = cursor.mode === 'paint';

  return createPortal(
    <>
      <div className="qc-ai-trail-layer" aria-hidden="true">
        {Array.from({ length: TRAIL_POOL_SIZE }).map((_, i) => (
          <span
            key={i}
            ref={(el) => {
              trailRefs.current[i] = el;
            }}
            className="qc-ai-ink-dot"
          />
        ))}
      </div>

      <div
        ref={containerRef}
        className="qc-ai-cursor"
        data-visible={isVisible ? 'true' : undefined}
        data-painting={isPainting ? 'true' : undefined}
        aria-hidden="true"
      >
        <div ref={botWrapRef} className="qc-ai-cursor-bot">
          <BotMascot
            state={cursor.mode === 'return' ? 'happy' : 'working'}
            size={FLOATING_BOT_SIZE}
            paused={!isVisible}
          />
          <span className="qc-ai-brush-nib" />
        </div>
        {cursor.label && <span className="qc-ai-cursor-pill">{cursor.label}</span>}
      </div>
    </>,
    document.body,
  );
}
