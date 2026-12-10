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
const SPREAD_GRID_GAP_X = 0.28;
const SPREAD_GRID_GAP_Y = 0.28;
const PORTRAIT_SPREAD_ASPECT = 0.95;

function gridColumns(count: number, aspect: number): number | null {
  if (count >= 4 && aspect < PORTRAIT_SPREAD_ASPECT) {
    return 2;
  }
  if (count > 5) {
    return count <= 8 ? 4 : Math.min(5, Math.ceil(Math.sqrt(count * aspect)));
  }
  return null;
}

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

export function spreadPose(index: number, count: number, aspect = 1.6): CardPose {
  const cols = gridColumns(count, aspect);
  if (cols !== null) {
    const rows = Math.ceil(count / cols);
    const col = index % cols;
    const row = Math.floor(index / cols);
    const gridW = cols * CARD_W + (cols - 1) * SPREAD_GRID_GAP_X;
    const gridH = rows * CARD_H + (rows - 1) * SPREAD_GRID_GAP_Y;
    const x = -gridW / 2 + CARD_W / 2 + col * (CARD_W + SPREAD_GRID_GAP_X);
    const y = gridH / 2 - CARD_H / 2 - row * (CARD_H + SPREAD_GRID_GAP_Y);
    return { x, y, z: 0.2, rotZ: 0, brightness: 1, visible: true };
  }
  const x = -spreadRowWidth(count) / 2 + CARD_W / 2 + index * (CARD_W + SPREAD_GAP);
  return { x, y: 0, z: 0.2, rotZ: 0, brightness: 1, visible: true };
}

export function computePose(
  mode: DeckViewMode,
  index: number,
  activeIndex: number,
  count: number,
  aspect = 1.6,
): CardPose {
  if (mode === 'spread') {
    return spreadPose(index, count, aspect);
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
  const visibleWidth = visibleHeight * aspect;
  const cols = mode === 'spread' ? gridColumns(count, aspect) : null;
  if (cols !== null) {
    const rows = Math.ceil(count / cols);
    const gridW = cols * CARD_W + (cols - 1) * SPREAD_GRID_GAP_X;
    const gridH = rows * CARD_H + (rows - 1) * SPREAD_GRID_GAP_Y;
    const byHeight = (visibleHeight * 0.88) / gridH;
    const byWidth = (visibleWidth * 0.92) / gridW;
    return Math.max(0.28, Math.min(byHeight, byWidth));
  }
  const byHeight = (visibleHeight * 0.75) / CARD_H;
  const rowWidth = mode === 'spread' ? spreadRowWidth(count) : CARD_W + 0.6;
  const byWidth = (visibleWidth * 0.94) / rowWidth;
  return Math.max(0.3, Math.min(byHeight, byWidth));
}

/**
 * Responsive scale for the sealed booster pack so it fits comfortably on narrow mobile viewports.
 */
export function computePackScale(
  aspect: number,
  visibleHeight: number,
  packWidth: number,
  packHeight: number,
): number {
  const visibleWidth = visibleHeight * aspect;
  const byWidth = (visibleWidth * 0.8) / packWidth;
  const byHeight = (visibleHeight * 0.9) / packHeight;
  return Math.max(0.55, Math.min(1, byWidth, byHeight));
}
