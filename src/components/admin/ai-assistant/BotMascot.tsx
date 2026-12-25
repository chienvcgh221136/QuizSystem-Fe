/**
 * Rive-powered animated AI mascot (`/mascot/011y.riv`) for QuizChat.
 * Maps QuizChat's `BotState` onto O11Y's artboards and state machines, pauses when hidden/offscreen
 * or explicitly paused, supports pointer interaction on idle, and respects `prefers-reduced-motion`.
 * Purely decorative (`aria-hidden="true"`); surrounding UI provides live text status.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { Alignment, Fit, Layout, useRive } from '@rive-app/react-canvas';
import { MASCOT_RIV_SRC, RIVE_MASCOT_PRESETS, type BotState } from './bot-expressions';
import { prefersReducedMotion } from './ai-cursor-store';
import './BotMascot.css';

export interface BotMascotProps {
  state?: BotState;
  size?: number;
  withAura?: boolean;
  paused?: boolean;
  className?: string;
}

export function BotMascot({
  state = 'idle',
  size = 48,
  withAura = false,
  paused = false,
  className = '',
}: BotMascotProps) {
  const wrapRef = useRef<HTMLSpanElement>(null);
  const [initialPreset] = useState(() => RIVE_MASCOT_PRESETS[state]);
  const loadedPresetRef = useRef<string>(`${initialPreset.artboard}::${initialPreset.stateMachine}`);
  const reducedMotion = useMemo(() => prefersReducedMotion(), []);

  const layout = useMemo(
    () =>
      new Layout({
        fit: Fit.Contain,
        alignment: Alignment.Center,
      }),
    [],
  );

  const { rive, RiveComponent } = useRive(
    {
      src: MASCOT_RIV_SRC,
      artboard: initialPreset.artboard,
      stateMachines: initialPreset.stateMachine,
      layout,
      autoplay: !reducedMotion && !paused,
    },
    {
      shouldResizeCanvasToContainer: true,
    },
  );

  // Switch artboard / state machine cleanly when `state` changes
  useEffect(() => {
    if (!rive) return;
    const preset = RIVE_MASCOT_PRESETS[state];
    const key = `${preset.artboard}::${preset.stateMachine}`;

    if (loadedPresetRef.current !== key) {
      loadedPresetRef.current = key;
      rive.load({
        src: MASCOT_RIV_SRC,
        artboard: preset.artboard,
        stateMachines: preset.stateMachine,
        autoplay: !reducedMotion && !paused,
      });
    }

    const inputs = rive.stateMachineInputs(preset.stateMachine);
    if (inputs) {
      const eyesFollow = inputs.find((inp) => inp.name === 'Eyes Follow');
      if (eyesFollow && typeof eyesFollow.value === 'boolean') {
        eyesFollow.value = !reducedMotion && !paused;
      }
    }

    if (reducedMotion || paused) {
      rive.pause();
    }
  }, [rive, state, layout, reducedMotion, paused]);

  // Pause Rive rendering when offscreen, tab hidden, or explicitly paused
  useEffect(() => {
    const host = wrapRef.current;
    if (!rive || !host) return;

    if (reducedMotion || paused) {
      rive.pause();
      return;
    }

    let inView = true;
    const syncPlayback = () => {
      if (inView && !document.hidden) {
        rive.play();
      } else {
        rive.pause();
      }
    };

    syncPlayback();

    let observer: IntersectionObserver | null = null;
    if (typeof IntersectionObserver !== 'undefined') {
      observer = new IntersectionObserver(([entry]) => {
        inView = entry.isIntersecting;
        syncPlayback();
      });
      observer.observe(host);
    }

    document.addEventListener('visibilitychange', syncPlayback);
    return () => {
      observer?.disconnect();
      document.removeEventListener('visibilitychange', syncPlayback);
    };
  }, [rive, reducedMotion, paused]);

  const handlePoke = () => {
    if (!rive || reducedMotion || paused) return;
    const preset = RIVE_MASCOT_PRESETS[state];
    const inputs = rive.stateMachineInputs(preset.stateMachine);
    const hitInput = inputs?.find((inp) => inp.name === 'Hit');
    hitInput?.fire();
  };

  const isActive = !paused && (state === 'thinking' || state === 'reading' || state === 'working');

  return (
    <span
      ref={wrapRef}
      className={`qc-bot-wrap ${withAura ? 'has-aura' : ''} ${className}`}
      style={{ width: size, height: size }}
      data-active={isActive ? 'true' : undefined}
      data-state={state}
      aria-hidden="true"
      onPointerDown={handlePoke}
    >
      {withAura && <span className="qc-bot-aura" />}
      <span className="qc-bot-rive-stage">
        <RiveComponent className="qc-bot-rive-canvas" />
      </span>
    </span>
  );
}
