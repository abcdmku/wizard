import { FLOW_VIEW } from '../map/flow-view'

export const PLAY_VIEW = {
  ...FLOW_VIEW,
  /** 1 is a pace at which each sentence can be read. */
  speed: 1,
  autoRun: true,
  /** List what the code printed among the events. */
  prints: true,
  fontSize: 14,
  wrap: false,
  /** Percent of the window for the run, and of the right side for the events. */
  stage: 45,
  side: 38,
}
export type PlayView = typeof PLAY_VIEW

export const SPEEDS = [
  [0.5, 'Slow'],
  [1, 'Normal'],
  [3, 'Fast'],
] as const

export const FONT_SIZES = [
  [13, 'Small'],
  [14, 'Medium'],
  [16, 'Large'],
] as const
