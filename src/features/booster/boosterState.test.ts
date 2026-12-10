import { describe, expect, it } from 'vitest';
import { createBoosterController } from './boosterState';

describe('createBoosterController', () => {
  it('opens, cycles the stack with wraparound, switches view modes, flips cards, and resets on reseal', () => {
    const ctrl = createBoosterController(4);
    expect(ctrl.getState().isOpen).toBe(false);

    ctrl.open();
    expect(ctrl.getState().isOpen).toBe(true);
    expect(ctrl.getState().activeIndex).toBe(0);

    expect(ctrl.nextCard()).toBe(1);
    expect(ctrl.prevCard()).toBe(0);
    expect(ctrl.prevCard()).toBe(3);
    expect(ctrl.selectCard(5)).toBe(1);
    expect(ctrl.getState().viewedIndices.has(3)).toBe(true);

    ctrl.setViewMode('spread');
    expect(ctrl.getState().viewMode).toBe('spread');

    expect(ctrl.toggleFlip('gpt-scratch')).toBe(true);
    expect(ctrl.toggleFlip('gpt-scratch')).toBe(false);
    ctrl.toggleFlip('ptcg-cv');

    ctrl.reseal();
    expect(ctrl.getState().isOpen).toBe(false);
    expect(ctrl.getState().viewMode).toBe('stack');
    expect(ctrl.getState().flippedIds.size).toBe(0);
  });

  it('dismisses booster cards one-way without wrapping until the pack is complete', () => {
    const ctrl = createBoosterController(4);
    ctrl.open();

    expect(ctrl.dismissActiveCard()).toEqual({ dismissedIndex: 0, complete: false });
    expect(ctrl.getState().activeIndex).toBe(1);
    expect(ctrl.getState().dismissedIndices.has(0)).toBe(true);
    expect(ctrl.getState().isPackComplete).toBe(false);

    expect(ctrl.dismissActiveCard()).toEqual({ dismissedIndex: 1, complete: false });
    expect(ctrl.dismissActiveCard()).toEqual({ dismissedIndex: 2, complete: false });
    expect(ctrl.dismissActiveCard()).toEqual({ dismissedIndex: 3, complete: true });
    expect(ctrl.getState().isPackComplete).toBe(true);
    expect(ctrl.getState().dismissedIndices.size).toBe(4);
  });
});
