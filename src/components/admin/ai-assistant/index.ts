export { BotMascot, type BotMascotProps } from './BotMascot';
export type { BotState } from './bot-expressions';
export { AiCursorOverlay } from './AiCursorOverlay';
export { AiGuideOverlay, type AiGuideStep } from './AiGuideOverlay';
export {
  FLOATING_BOT_SIZE,
  flyBotTo,
  hideFloatingBot,
  paintAcrossElement,
  returnBotHome,
  setBotSpawnFromElement,
  useIsFloatingBotActive,
} from './ai-cursor-store';
export { highlightElement, clearAllHighlights } from './ai-spotlight';
export {
  useDraftChoreography,
  type ActiveCardPaint,
  type DraftStageRefs,
  type RunDraftChoreographyArgs,
} from './useDraftChoreography';
