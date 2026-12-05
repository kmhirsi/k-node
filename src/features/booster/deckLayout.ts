import type { DeckViewMode } from './boosterState';

/** Real TCG proportions (63 x 88 mm). Shared by the pouch cards, the deck, and the textures. */
export const CARD_W = 1.96;
export const CARD_H = 2.74;

export interface CardPose {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly rotZ: number;
  readonly brightness: number;
  readonly visible: boolean;
}

const MAX_VISIBLE_DEPTH = 3;
const SPREAD_GAP = 0.34;

export function stackPose(depth: number): CardPose {
  const d = Math.min(depth, MAX_VISIBLE_DEPTH);
  return {
    x: d * 0.13,
    y: -d * 0.05,
    z: 0.3 - d * 0.18,
    rotZ: -d * 0.05,
    brightness: Math.max(0.42, 1 - d * 0.2),
    visible: depth <= MAX_VISIBLE_DEPTH,
  };
}

export function spreadRowWidth(count: number): number {
  return count * CARD_W + Math.max(0, count - 1) * SPREAD_GAP;
}

export function spreadPose(index: number, count: number): CardPose {
  const x = -spreadRowWidth(count) / 2 + CARD_W / 2 + index * (CARD_W + SPREAD_GAP);
  return { x, y: 0, z: 0.2, rotZ: 0, brightness: 1, visible: true };
}

export function computePose(
  mode: DeckViewMode,
  index: number,
  activeIndex: number,
  count: number,
): CardPose {
  if (mode === 'spread') {
    return spreadPose(index, count);
  }
  const depth = (index - activeIndex + count) % count;
  return stackPose(depth);
}

/**
 * Uniform scale applied to the whole deck so cards fill the stage.
 * `aspect` is canvas width / height, `visibleHeight` the world height visible at z = 0.
 */
export function computeDeckScale(
  mode: DeckViewMode,
  count: number,
  aspect: number,
  visibleHeight: number,
): number {
  const byHeight = (visibleHeight * 0.75) / CARD_H;
  const visibleWidth = visibleHeight * aspect;
  const rowWidth = mode === 'spread' ? spreadRowWidth(count) : CARD_W + 0.6;
  const byWidth = (visibleWidth * 0.94) / rowWidth;
  return Math.max(0.3, Math.min(byHeight, byWidth));
}
