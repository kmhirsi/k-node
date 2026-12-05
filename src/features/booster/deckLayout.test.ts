import { describe, expect, it } from 'vitest';
import {
  CARD_H,
  CARD_W,
  computeDeckScale,
  computePackScale,
  computePose,
  spreadPose,
  spreadRowWidth,
  stackPose,
} from './deckLayout';

describe('deckLayout', () => {
  it('uses real TCG card proportions (63:88)', () => {
    expect(CARD_W / CARD_H).toBeCloseTo(63 / 88, 1);
  });

  it('stacks cards behind the top card and hides anything too deep', () => {
    const top = stackPose(0);
    const behind = stackPose(2);
    expect(top.z).toBeGreaterThan(behind.z);
    expect(behind.brightness).toBeLessThan(top.brightness);
    expect(stackPose(5).visible).toBe(false);
  });

  it('rotates the stack around the active card', () => {
    expect(computePose('stack', 2, 2, 4).z).toBe(stackPose(0).z);
    expect(computePose('stack', 0, 2, 4).z).toBe(stackPose(2).z);
  });

  it('spreads cards in a centred row', () => {
    const first = spreadPose(0, 4);
    const last = spreadPose(3, 4);
    expect(first.x).toBeCloseTo(-last.x, 5);
    expect(last.x - first.x).toBeCloseTo(spreadRowWidth(4) - CARD_W, 5);
  });

  it('shrinks the spread deck on narrow stages and uses a 2x2 grid on portrait viewports', () => {
    const wide = computeDeckScale('spread', 4, 2.4, 4.67);
    const narrow = computeDeckScale('spread', 4, 0.8, 4.67);
    expect(narrow).toBeLessThan(wide);
    expect(computeDeckScale('stack', 4, 2.4, 4.67)).toBeGreaterThan(1);

    const topLeft = spreadPose(0, 4, 0.7);
    const topRight = spreadPose(1, 4, 0.7);
    const botLeft = spreadPose(2, 4, 0.7);
    expect(topLeft.y).toBeGreaterThan(0);
    expect(topRight.y).toBeCloseTo(topLeft.y, 5);
    expect(botLeft.y).toBeLessThan(0);
    expect(topLeft.x).toBeCloseTo(-topRight.x, 5);
  });

  it('scales the sealed pack down on narrow mobile viewports', () => {
    expect(computePackScale(1.6, 4.67, 2.52, 4.2)).toBe(1);
    const mobileScale = computePackScale(0.6, 4.67, 2.52, 4.2);
    expect(mobileScale).toBeLessThan(1);
    expect(mobileScale).toBeGreaterThan(0.55);
  });
});
