import { describe, expect, it } from 'vitest';
// @ts-ignore -- Round 1 test written before coder's module merges
import { createBoosterController } from './boosterState';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function isBoosterOpen(state: unknown): boolean {
  if (!isRecord(state)) {
    throw new TypeError(`Expected booster state object, received ${typeof state}`);
  }

  if (typeof state['isOpen'] === 'boolean') {
    return state['isOpen'];
  }
  if (typeof state['open'] === 'boolean') {
    return state['open'];
  }
  if (typeof state['sealed'] === 'boolean') {
    return !state['sealed'];
  }
  if (typeof state['phase'] === 'string') {
    return state['phase'] !== 'sealed';
  }
  if (typeof state['status'] === 'string') {
    return state['status'] !== 'sealed';
  }

  throw new Error(
    `Unable to determine open/sealed state from keys: ${Object.keys(state).join(', ')}`,
  );
}

function getFlippedCollection(state: unknown): unknown {
  if (!isRecord(state)) {
    throw new TypeError(`Expected booster state object, received ${typeof state}`);
  }

  for (const key of ['flippedCardIds', 'flippedIds', 'flippedCards', 'flipped']) {
    if (key in state) {
      return state[key];
    }
  }

  throw new Error(
    `Unable to locate flipped card collection in keys: ${Object.keys(state).join(', ')}`,
  );
}

function isCardFlipped(state: unknown, cardId: string): boolean {
  const flipped = getFlippedCollection(state);

  if (flipped instanceof Set) {
    return flipped.has(cardId);
  }
  if (Array.isArray(flipped)) {
    return flipped.includes(cardId);
  }
  if (isRecord(flipped)) {
    return Boolean(flipped[cardId]);
  }

  throw new Error(`Unsupported flipped card collection type: ${typeof flipped}`);
}

function getFlippedCount(state: unknown): number {
  const flipped = getFlippedCollection(state);

  if (flipped instanceof Set) {
    return flipped.size;
  }
  if (Array.isArray(flipped)) {
    return flipped.length;
  }
  if (isRecord(flipped)) {
    return Object.values(flipped).filter(Boolean).length;
  }

  throw new Error(`Unsupported flipped card collection type: ${typeof flipped}`);
}

describe('createBoosterController', () => {
  it('starts sealed with no flipped cards', () => {
    const controller = createBoosterController();
    const state = controller.getState();

    expect(isBoosterOpen(state)).toBe(false);
    expect(getFlippedCount(state)).toBe(0);
  });

  it('opens the booster pack and remains open when open() is called repeatedly', () => {
    const controller = createBoosterController();

    controller.open();
    expect(isBoosterOpen(controller.getState())).toBe(true);

    controller.open();
    expect(isBoosterOpen(controller.getState())).toBe(true);
  });

  it('toggles individual card flip state independently', () => {
    const controller = createBoosterController();
    controller.open();

    controller.toggleFlip('causal-self-attention');
    expect(isCardFlipped(controller.getState(), 'causal-self-attention')).toBe(true);
    expect(isCardFlipped(controller.getState(), 'cv-reticle')).toBe(false);
    expect(getFlippedCount(controller.getState())).toBe(1);

    controller.toggleFlip('cv-reticle');
    expect(isCardFlipped(controller.getState(), 'causal-self-attention')).toBe(true);
    expect(isCardFlipped(controller.getState(), 'cv-reticle')).toBe(true);
    expect(getFlippedCount(controller.getState())).toBe(2);

    controller.toggleFlip('causal-self-attention');
    expect(isCardFlipped(controller.getState(), 'causal-self-attention')).toBe(false);
    expect(isCardFlipped(controller.getState(), 'cv-reticle')).toBe(true);
    expect(getFlippedCount(controller.getState())).toBe(1);
  });

  it('reseals the pack and resets all flipped cards', () => {
    const controller = createBoosterController();
    controller.open();
    controller.toggleFlip('causal-self-attention');
    controller.toggleFlip('cv-reticle');

    controller.reseal();
    const resealed = controller.getState();

    expect(isBoosterOpen(resealed)).toBe(false);
    expect(getFlippedCount(resealed)).toBe(0);
    expect(isCardFlipped(resealed, 'causal-self-attention')).toBe(false);
    expect(isCardFlipped(resealed, 'cv-reticle')).toBe(false);
  });

  it('starts with all cards unflipped when reopened after reseal', () => {
    const controller = createBoosterController();
    controller.open();
    controller.toggleFlip('causal-self-attention');
    controller.reseal();
    controller.open();

    const reopened = controller.getState();
    expect(isBoosterOpen(reopened)).toBe(true);
    expect(getFlippedCount(reopened)).toBe(0);
    expect(isCardFlipped(reopened, 'causal-self-attention')).toBe(false);
  });
});
