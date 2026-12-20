import { useEffect, useRef } from 'react';
import type React from 'react';

/**
 * Handles Enter-to-submit (while preserving Shift+Enter for newlines) on chat textareas,
 * ensuring a single Enter press still submits when a Vietnamese/IME composition is active.
 */
export function useChatEnterSubmit(onSend: (currentValue: string) => void) {
  const onSendRef = useRef(onSend);
  const pendingEnterRef = useRef(false);
  const submitTimerRef = useRef<number | null>(null);

  useEffect(() => {
    onSendRef.current = onSend;
  }, [onSend]);

  useEffect(() => {
    return () => {
      if (submitTimerRef.current !== null) {
        window.clearTimeout(submitTimerRef.current);
      }
    };
  }, []);

  const scheduleSend = (target: HTMLTextAreaElement) => {
    if (submitTimerRef.current !== null) {
      window.clearTimeout(submitTimerRef.current);
    }
    submitTimerRef.current = window.setTimeout(() => {
      submitTimerRef.current = null;
      onSendRef.current(target.value);
    }, 0);
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    const isEnterKey =
      e.key === 'Enter' ||
      (e.key === 'Process' && (e.code === 'Enter' || e.code === 'NumpadEnter'));

    if (!isEnterKey || e.shiftKey) {
      pendingEnterRef.current = false;
      return;
    }

    if (e.repeat) {
      e.preventDefault();
      return;
    }

    // If an IME is still composing (e.g., Windows/macOS Vietnamese Telex/VNI),
    // let the IME finish committing the final character before sending on the same Enter press.
    if (e.nativeEvent.isComposing || e.key === 'Process') {
      pendingEnterRef.current = true;
      return;
    }

    pendingEnterRef.current = false;
    e.preventDefault();
    onSendRef.current(e.currentTarget.value);
  };

  const onCompositionEnd = (e: React.CompositionEvent<HTMLTextAreaElement>) => {
    if (!pendingEnterRef.current) return;
    pendingEnterRef.current = false;
    scheduleSend(e.currentTarget);
  };

  const onBlur = () => {
    pendingEnterRef.current = false;
  };

  return { onKeyDown, onCompositionEnd, onBlur };
}
