import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';

const FLYING_PLANE_SVG =
  '<svg viewBox="0 0 28 24"><path d="M1 3 27 12 10 13Z" fill="#ffffff"/><path d="M10 13 27 12 6 22Z" fill="#D6F5E3"/><path d="M10 13 27 12 12.5 17Z" fill="#A4E8C1"/><path d="M1 3 27 12 10 13Z" fill="none" stroke="#1B8F3D" stroke-width=".9" stroke-linejoin="round"/><path d="M10 13 27 12 6 22Z" fill="none" stroke="#1B8F3D" stroke-width=".9" stroke-linejoin="round"/></svg>';

export function usePaperPlaneFlight(
  panelRef: RefObject<HTMLDivElement | null>,
  sendBtnRef: RefObject<HTMLButtonElement | null>
) {
  const [flightPhase, setFlightPhase] = useState<'idle' | 'fly' | 'done' | 'back'>('idle');
  const [sendStatus, setSendStatus] = useState<'sending' | 'sent' | null>(null);

  const skySvgRef = useRef<SVGSVGElement>(null);
  const trailPathRef = useRef<SVGPathElement>(null);
  const maskPathRef = useRef<SVGPathElement>(null);
  const flightTimersRef = useRef<number[]>([]);
  const flyingPlaneRef = useRef<HTMLDivElement | null>(null);

  const clearFlightAnimations = useCallback(() => {
    flightTimersRef.current.forEach((id) => window.clearTimeout(id));
    flightTimersRef.current = [];
    if (flyingPlaneRef.current) {
      flyingPlaneRef.current.remove();
      flyingPlaneRef.current = null;
    }
    if (trailPathRef.current) {
      trailPathRef.current.style.opacity = '0';
    }
  }, []);

  useEffect(() => {
    return () => {
      clearFlightAnimations();
    };
  }, [clearFlightAnimations]);

  const resetFlightState = useCallback(() => {
    clearFlightAnimations();
    setSendStatus(null);
    setFlightPhase('idle');
  }, [clearFlightAnimations]);

  const launchPaperPlane = useCallback(() => {
    clearFlightAnimations();

    const prefersReducedMotion =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const panelEl = panelRef.current;
    const btnEl = sendBtnRef.current;

    if (prefersReducedMotion || !panelEl || !btnEl) {
      setSendStatus('sent');
      setFlightPhase('idle');
      return;
    }

    const r = panelEl.getBoundingClientRect();
    const b = btnEl.getBoundingClientRect();
    if (r.width === 0 || r.height === 0) {
      setSendStatus('sent');
      setFlightPhase('idle');
      return;
    }

    const w = r.width;
    const h = r.height;
    const x = b.left - r.left + b.width / 2;
    const y = b.top - r.top + b.height / 2;
    const sx = Math.min(w * 0.42, 180);
    const sy = Math.min(h * 0.56, 330);

    const d =
      `M${x} ${y} ` +
      `C${x - sx * 0.22} ${y - sy * 0.18} ${x - sx} ${y - sy * 0.22} ${x - sx} ${y - sy * 0.44} ` +
      `C${x - sx} ${y - sy * 0.64} ${x - sx * 0.45} ${y - sy * 0.68} ${x - sx * 0.4} ${y - sy * 0.52} ` +
      `C${x - sx * 0.34} ${y - sy * 0.38} ${x - sx * 0.82} ${y - sy * 0.34} ${x - sx * 0.78} ${y - sy * 0.54} ` +
      `C${x - sx * 0.74} ${y - sy * 0.74} ${x - sx * 0.08} ${y - sy * 0.88} ${x + sx * 0.55} ${y - sy * 1.05}`;

    skySvgRef.current?.setAttribute('viewBox', `0 0 ${Math.round(w)} ${Math.round(h)}`);
    if (trailPathRef.current) {
      trailPathRef.current.setAttribute('d', d);
      trailPathRef.current.style.opacity = '';
    }
    maskPathRef.current?.setAttribute('d', d);

    setSendStatus('sending');
    setFlightPhase('fly');

    const fp = document.createElement('div');
    fp.className = 'qc-u005-fp';
    fp.setAttribute('aria-hidden', 'true');
    fp.innerHTML = FLYING_PLANE_SVG;
    panelEl.appendChild(fp);
    flyingPlaneRef.current = fp;

    const dur = 1100;
    const ease = 'cubic-bezier(0.45, 0, 0.3, 1)';
    const canPath =
      typeof CSS !== 'undefined' &&
      typeof CSS.supports === 'function' &&
      CSS.supports('offset-path', 'path("M0 0L1 1")');

    if (canPath && fp.animate) {
      fp.style.offsetPath = `path("${d}")`;
      fp.style.offsetRotate = 'auto';
      fp.animate(
        [
          { offsetDistance: '0%', transform: 'scale(0.75)' },
          { offsetDistance: '35%', transform: 'scale(1.22)', offset: 0.35 },
          { offsetDistance: '100%', transform: 'scale(0.7)' },
        ],
        { duration: dur, easing: ease, fill: 'forwards' }
      );
    } else if (fp.animate) {
      fp.animate(
        [
          { transform: `translate(${x - 16}px, ${y - 14}px)` },
          {
            transform: `translate(${x + sx * 0.55 - 16}px, ${y - sy * 1.05 - 14}px) rotate(-40deg)`,
          },
        ],
        { duration: dur, easing: ease, fill: 'forwards' }
      );
    }

    if (maskPathRef.current?.animate) {
      maskPathRef.current.animate([{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }], {
        duration: dur,
        easing: ease,
        fill: 'forwards',
      });
    }

    const tDone = window.setTimeout(() => {
      setFlightPhase('done');
      setSendStatus('sent');
    }, dur - 80);

    const tCleanup = window.setTimeout(() => {
      if (flyingPlaneRef.current) {
        flyingPlaneRef.current.remove();
        flyingPlaneRef.current = null;
      }
      if (trailPathRef.current) {
        trailPathRef.current.style.opacity = '0';
      }
    }, dur + 60);

    const tBack = window.setTimeout(() => setFlightPhase('back'), dur + 680);
    const tIdle = window.setTimeout(() => setFlightPhase('idle'), dur + 1280);
    flightTimersRef.current = [tDone, tCleanup, tBack, tIdle];
  }, [clearFlightAnimations, panelRef, sendBtnRef]);

  return {
    flightPhase,
    sendStatus,
    skySvgRef,
    trailPathRef,
    maskPathRef,
    launchPaperPlane,
    resetFlightState,
  };
}
