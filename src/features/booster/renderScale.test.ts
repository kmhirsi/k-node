import { describe, expect, it } from 'vitest';
import { type RenderScaleGovernor, createRenderScaleGovernor } from './renderScale';

/**
 * Feeds `seconds` of frames. `frameMsAt` gives each frame's length from the ratio in use and the
 * time since the run began, so a test can model a GPU short of fill rate or a passing slow spell.
 */
function run(
  governor: RenderScaleGovernor,
  frameMsAt: (scale: number, atMs: number) => number,
  seconds: number,
): Set<number> {
  const seen = new Set<number>();
  for (let t = 0; t < seconds * 1000;) {
    const frameMs = frameMsAt(governor.scale, t);
    governor.frame(frameMs);
    seen.add(governor.scale);
    t += frameMs;
  }
  return seen;
}

/** A 60 Hz display: a frame takes one refresh interval if it fits, otherwise two. */
function vsync60(costMs: number): number {
  return costMs <= 16.7 ? 16.7 : 33.4;
}

/** A slow spell every 6 s, whatever the ratio. */
function passingSlowSpells(_scale: number, atMs: number): number {
  return atMs % 6000 < 1700 ? 33.4 : 16.7;
}

describe('renderScale', () => {
  it('stays at the sharpest ratio while frames are fast', () => {
    const governor = createRenderScaleGovernor(2, 1);
    const seen = run(governor, () => 16.7, 30);
    expect([...seen]).toEqual([2]);
  });

  it('rests while frames are fast, and not while it has slowness to look into', () => {
    const governor = createRenderScaleGovernor(2, 1);
    run(governor, () => 16.7, 3);
    expect(governor.resting).toBe(true);
    // A first slow window, then the test it leads to
    run(governor, () => 33.4, 1);
    expect(governor.resting).toBe(false);
    run(governor, () => 33.4, 1.5);
    expect(governor.resting).toBe(false);
    // Slow whatever the ratio: the tests end and the frames are left to other governors
    run(governor, () => 33.4, 30);
    expect(governor.resting).toBe(true);
    expect(governor.scale).toBe(2);
  });

  it('treats 60 fps on a 120 Hz screen as fast enough', () => {
    const governor = createRenderScaleGovernor(2, 1);
    const seen = run(governor, (_scale, atMs) => (atMs < 5000 ? 8.3 : 16.7), 25);
    expect([...seen]).toEqual([2]);
  });

  it('ignores a lone hitch and a short slow spell', () => {
    const governor = createRenderScaleGovernor(2, 1);
    run(governor, () => 16.7, 2);
    governor.frame(180);
    run(governor, () => 16.7, 2);
    run(governor, () => 33.4, 1);
    const seen = run(governor, () => 16.7, 5);
    expect([...seen]).toEqual([2]);
  });

  it('gives up resolution until a fill-bound GPU holds the refresh rate, then stops', () => {
    const governor = createRenderScaleGovernor(2, 1);
    // 7 ms per unit of pixel area: 28 ms at 2x, 17.9 ms at 1.6x, 11.5 ms at 1.28x
    run(governor, (scale) => vsync60(7 * scale * scale), 30);
    expect(governor.scale).toBeCloseTo(1.28, 5);
  });

  it('stops at the floor on a GPU that is still slow there', () => {
    const governor = createRenderScaleGovernor(2, 1);
    run(governor, (scale) => 30 * scale * scale, 90);
    expect(governor.scale).toBe(1);
  });

  it('takes the sharpness back when a lower resolution buys no frame rate', () => {
    const governor = createRenderScaleGovernor(2, 1);
    // A 30 fps cap, as in iOS Low Power Mode
    const seen = run(governor, () => 33.4, 30);
    expect(seen.has(1)).toBe(true);
    expect(governor.scale).toBe(2);
    const later = run(governor, () => 33.4, 30);
    expect([...later]).toEqual([2]);
  });

  it('keeps the last ratio that paid off when later steps do not', () => {
    const governor = createRenderScaleGovernor(2, 1);
    // 2x is very slow; every lower ratio is held at 30 fps by something else
    run(governor, (scale) => (scale === 2 ? 66.8 : 33.4), 60);
    expect(governor.scale).toBeCloseTo(1.6, 5);
  });

  it('does not keep a lower ratio that only looked faster because a slow spell ended', () => {
    const governor = createRenderScaleGovernor(2, 1);
    // Slow for long enough to start a test, then fast whatever the ratio
    run(governor, (_scale, atMs) => (atMs < 1700 ? 33.4 : 16.7), 30);
    expect(governor.scale).toBe(2);
  });

  it('leaves the ratio alone once slow spells have twice turned out not to be about resolution', () => {
    const governor = createRenderScaleGovernor(2, 1);
    run(governor, passingSlowSpells, 14);
    expect(governor.scale).toBe(2);
    const later = run(governor, passingSlowSpells, 60);
    expect([...later]).toEqual([2]);
  });

  it('abandons a test when told the frames no longer say anything', () => {
    const governor = createRenderScaleGovernor(2, 1);
    run(governor, () => 33.4, 1.7);
    expect(governor.scale).toBeCloseTo(1.6, 5);
    governor.skip();
    expect(governor.scale).toBe(2);
  });

  it('does not count pauses or frames it was told to skip', () => {
    const governor = createRenderScaleGovernor(2, 1);
    for (let i = 0; i < 40; i += 1) {
      governor.frame(400);
    }
    expect(governor.scale).toBe(2);
    for (let i = 0; i < 40; i += 1) {
      run(governor, () => 33.4, 1);
      governor.skip();
    }
    expect(governor.scale).toBe(2);
  });

  it('never goes below the floor and does nothing when there is no room to move', () => {
    const lowDpr = createRenderScaleGovernor(1, 1);
    const seen = run(lowDpr, () => 50, 30);
    expect([...seen]).toEqual([1]);

    const midDpr = createRenderScaleGovernor(1.25, 1);
    run(midDpr, (scale) => 30 * scale * scale, 30);
    expect(midDpr.scale).toBe(1);
  });
});
