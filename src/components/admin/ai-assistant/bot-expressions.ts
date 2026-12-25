/**
 * Mascot states for QuizChat's AI assistant mapped to artboards & state machines inside `/mascot/011y.riv`.
 */
export const BOT_STATES = ['idle', 'thinking', 'reading', 'working', 'happy', 'error', 'sleep'] as const;
export type BotState = (typeof BOT_STATES)[number];

export interface RiveMascotPreset {
  artboard: string;
  stateMachine: string;
}

export const MASCOT_RIV_SRC = '/mascot/011y.riv';

/**
 * Uses the `O11Y` artboard (600x400) which has a 100% transparent background,
 * paired with bubble-free state machines for every assistant status.
 */
export const RIVE_MASCOT_PRESETS: Record<BotState, RiveMascotPreset> = {
  idle: { artboard: 'O11Y', stateMachine: 'O11Y-Homepage' },
  thinking: { artboard: 'O11Y', stateMachine: 'O11Y-Thinking' },
  reading: { artboard: 'O11Y', stateMachine: 'O11Y-Thinking' },
  working: { artboard: 'O11Y', stateMachine: 'O11Y-Thinking' },
  happy: { artboard: 'O11Y', stateMachine: 'O1Y-Happy' },
  error: { artboard: 'O11Y', stateMachine: 'O11Y-Sad' },
  sleep: { artboard: 'O11Y', stateMachine: 'O11Y-Homepage' },
};
