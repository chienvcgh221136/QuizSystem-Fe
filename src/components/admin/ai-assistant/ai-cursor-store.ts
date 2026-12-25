/**
 * External store driving the floating AI mascot cursor.
 * Supports:
 * - Seeding initial spawn position (e.g. from the chat header mascot so it glides smoothly out of chat)
 * - Smooth continuous curved glides between DOM elements (no teleporting/jumping)
 * - Brush-stroke sweeping across an element (left -> right with gentle painting wave)
 */
import { useSyncExternalStore } from 'react';

const LINGER_MS = 1_800;

export interface AiCursorSnapshot {
  target: HTMLElement | null;
  label: string | null;
  /** 'glide' = traveling to element; 'paint' = actively sweeping across element like drawing */
  mode: 'glide' | 'paint';
  /** Horizontal stroke progress across target element (0..1) when mode === 'paint' */
  strokeProgress: number;
  /** Optional origin point used when the mascot first appears so it flies out smoothly */
  spawnOrigin: { x: number; y: number } | null;
}

let snapshot: AiCursorSnapshot = {
  target: null,
  label: null,
  mode: 'glide',
  strokeProgress: 0,
  spawnOrigin: null,
};
let lingerTimer: ReturnType<typeof setTimeout> | undefined;
const listeners = new Set<() => void>();

function emit(next: AiCursorSnapshot) {
  snapshot = next;
  for (const listener of listeners) listener();
}

export function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

/** Remember where the mascot should launch from (e.g. the chat header mascot). */
export function setBotSpawnFromElement(el: HTMLElement | null | undefined): void {
  if (!el || !el.isConnected) return;
  const r = el.getBoundingClientRect();
  snapshot = {
    ...snapshot,
    spawnOrigin: { x: r.left + r.width / 2, y: r.top + r.height / 2 },
  };
}

function waitMs(ms: number, signal?: AbortSignal): Promise<boolean> {
  if (signal?.aborted) return Promise.resolve(false);
  return new Promise<boolean>((resolve) => {
    const onAbort = () => {
      clearTimeout(timer);
      resolve(false);
    };
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve(true);
    }, ms);
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

function scheduleLingerHide() {
  clearTimeout(lingerTimer);
  lingerTimer = setTimeout(() => {
    emit({
      target: null,
      label: null,
      mode: 'glide',
      strokeProgress: 0,
      spawnOrigin: snapshot.spawnOrigin,
    });
  }, LINGER_MS);
}

/**
 * Smoothly glide the floating mascot to `el` along a continuous path.
 * Default duration is unhurried (~520ms) so the user can visually follow its flight.
 */
export async function flyBotTo(
  el: HTMLElement | null | undefined,
  label?: string | null,
  signal?: AbortSignal,
  durationMs = 520,
): Promise<boolean> {
  if (!el || !el.isConnected || signal?.aborted) return false;
  scheduleLingerHide();
  emit({
    target: el,
    label: label ?? null,
    mode: 'glide',
    strokeProgress: 0,
    spawnOrigin: snapshot.spawnOrigin,
  });

  if (prefersReducedMotion()) return !signal?.aborted;
  return waitMs(durationMs, signal);
}

/**
 * Sweep the mascot continuously from left to right across `el` like painting a stroke,
 * invoking `onProgress(0..1)` every animation frame so text/options reveal right under the brush.
 */
export async function paintAcrossElement(
  el: HTMLElement | null | undefined,
  options: {
    label?: string | null;
    durationMs: number;
    signal?: AbortSignal;
    onProgress?: (progress: number) => void;
  },
): Promise<boolean> {
  const { label, durationMs, signal, onProgress } = options;
  if (!el || !el.isConnected || signal?.aborted) return false;

  if (prefersReducedMotion()) {
    onProgress?.(1);
    return !signal?.aborted;
  }

  scheduleLingerHide();

  return new Promise<boolean>((resolve) => {
    const startTime = performance.now();
    let rafId = 0;

    const cleanupAbort = () => {
      cancelAnimationFrame(rafId);
      resolve(false);
    };

    if (signal?.aborted) {
      resolve(false);
      return;
    }
    signal?.addEventListener('abort', cleanupAbort, { once: true });

    const step = (now: number) => {
      if (signal?.aborted || !el.isConnected) {
        signal?.removeEventListener('abort', cleanupAbort);
        resolve(false);
        return;
      }

      const raw = Math.min(1, (now - startTime) / Math.max(1, durationMs));
      // Smooth ease-in-out cubic so the brushstroke accelerates and eases gently
      const eased = raw < 0.5 ? 2 * raw * raw : 1 - Math.pow(-2 * raw + 2, 2) / 2;

      scheduleLingerHide();
      emit({
        target: el,
        label: label ?? null,
        mode: 'paint',
        strokeProgress: eased,
        spawnOrigin: snapshot.spawnOrigin,
      });
      onProgress?.(eased);

      if (raw >= 1) {
        signal?.removeEventListener('abort', cleanupAbort);
        resolve(true);
        return;
      }

      rafId = requestAnimationFrame(step);
    };

    rafId = requestAnimationFrame(step);
  });
}

/** Immediately hide the floating mascot. */
export function hideFloatingBot(): void {
  clearTimeout(lingerTimer);
  lingerTimer = undefined;
  if (snapshot.target !== null || snapshot.label !== null) {
    emit({
      target: null,
      label: null,
      mode: 'glide',
      strokeProgress: 0,
      spawnOrigin: snapshot.spawnOrigin,
    });
  }
}

export function useAiCursor(): AiCursorSnapshot {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    () => snapshot,
  );
}
