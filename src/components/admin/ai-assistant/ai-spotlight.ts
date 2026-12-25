/**
 * Temporary spotlight ring drawn around elements the AI just updated or created.
 * Lives outside React's DOM subtree so re-renders never strip the highlight.
 */

const activeCleanups = new Set<() => void>();

/** Continuously align `ringEl` around `targetEl` using compositor-friendly transforms. */
export function followElementRect(targetEl: HTMLElement, ringEl: HTMLElement, pad = 5): () => void {
  let rafId = 0;
  const sync = () => {
    if (!targetEl.isConnected || targetEl.getClientRects().length === 0) {
      ringEl.style.opacity = '0';
      return;
    }
    const r = targetEl.getBoundingClientRect();
    ringEl.style.opacity = '';
    ringEl.style.transform = `translate3d(${(r.left - pad).toFixed(1)}px, ${(r.top - pad).toFixed(1)}px, 0)`;
    ringEl.style.width = `${(r.width + pad * 2).toFixed(1)}px`;
    ringEl.style.height = `${(r.height + pad * 2).toFixed(1)}px`;
    rafId = requestAnimationFrame(sync);
  };
  sync();
  return () => cancelAnimationFrame(rafId);
}

/** Draw a transient spotlight ring around `el` for `durationMs`. */
export function highlightElement(
  el: Element | null | undefined,
  durationMs = 1_400,
  options?: { scroll?: boolean; pad?: number },
): () => void {
  if (!(el instanceof HTMLElement) || !el.isConnected) return () => {};
  if (options?.scroll) {
    el.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }

  const ring = document.createElement('div');
  ring.className = 'qc-ai-ring';
  ring.setAttribute('aria-hidden', 'true');
  document.body.appendChild(ring);

  const stopFollow = followElementRect(el, ring, options?.pad ?? 5);
  let removed = false;

  const cleanup = () => {
    if (removed) return;
    removed = true;
    clearTimeout(timer);
    stopFollow();
    ring.remove();
    activeCleanups.delete(cleanup);
  };

  const timer = setTimeout(cleanup, durationMs);
  activeCleanups.add(cleanup);
  return cleanup;
}

/** Immediately remove all active transient spotlight rings (used on skip/unmount). */
export function clearAllHighlights(): void {
  for (const cleanup of [...activeCleanups]) {
    cleanup();
  }
}
