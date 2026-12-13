/**
 * Chooses the pixel ratio the pack scene renders at. It starts at the sharpest ratio and gives
 * resolution up only where that is shown to buy frame rate, so a fast phone keeps a crisp image, a
 * slow one keeps a smooth one, and a phone whose frame rate is held down by something else (Low
 * Power Mode, a busy main thread) keeps its sharpness.
 *
 * Frame times are noisy, so a lower ratio is kept only after an A/B/A test: slow at the higher
 * ratio, faster at the lower one, and slow again back at the higher one.
 */
export interface RenderScaleGovernor {
  /** The pixel ratio to render at. */
  readonly scale: number;
  /**
   * True while no test is running or about to: the frames are what the current ratio costs, so
   * another governor may judge them.
   */
  readonly resting: boolean;
  /** Records the time one steady frame took. */
  frame(deltaMs: number): void;
  /**
   * Forgets the frames measured so far and abandons a test in progress. Call it for frames that
   * say nothing about steady render cost.
   */
  skip(): void;
}

/** A frame this long is a pause (hidden tab, blocked main thread), not render cost. */
const PAUSE_MS = 250;
const WINDOW_MS = 750;
const MIN_WINDOW_FRAMES = 4;
/** Slower than about 48 frames a second, as a window's typical frame. */
const SLOW_FRAME_MS = 21;
/** Slow windows in a row before any resolution is put to the test. */
const SLOW_WINDOWS = 2;
const STEP = 0.8;
/** Frames have to get at least this much shorter for a lower ratio to count as faster. */
const GAIN = 0.85;
/** Frames ignored after the ratio changes: reallocating the drawing buffer is not render cost. */
const SETTLE_FRAMES = 4;
/** Tests that found the slowness was not about resolution, after which the ratio is left alone. */
const MAX_FALSE_ALARMS = 2;

interface Measured {
  readonly scale: number;
  readonly frameMs: number;
}

type Mode =
  /** Rendering at a ratio that is believed to be fine. */
  | { readonly kind: 'watch' }
  /** Stepping down from `from`, looking for a ratio that is faster. */
  | { readonly kind: 'descend'; readonly from: Measured }
  /** Back at `from` to see whether it is slow again, before `faster` is kept. */
  | { readonly kind: 'confirm'; readonly from: Measured; readonly faster: Measured }
  | { readonly kind: 'done' };

/** Mean frame time without the slowest tenth, so a lone hitch does not read as a slow window. */
function typicalFrameMs(samples: readonly number[]): number {
  const sorted = samples.toSorted((a, b) => a - b);
  const kept = sorted.slice(0, Math.max(1, Math.floor(sorted.length * 0.9)));
  let sum = 0;
  for (const sample of kept) {
    sum += sample;
  }
  return sum / kept.length;
}

/**
 * @param max The ratio to start at.
 * @param min The lowest ratio worth rendering at.
 */
export function createRenderScaleGovernor(max: number, min: number): RenderScaleGovernor {
  const floor = Math.min(min, max);
  let scale = max;
  let samples: number[] = [];
  let elapsed = 0;
  let settle = 0;
  let slowWindows = 0;
  let falseAlarms = 0;
  let mode: Mode = max > floor ? { kind: 'watch' } : { kind: 'done' };

  function clearWindow(): void {
    samples = [];
    elapsed = 0;
  }

  function setScale(next: number): void {
    if (next !== scale) {
      scale = next;
      settle = SETTLE_FRAMES;
    }
  }

  function stepDown(): void {
    const next = scale * STEP;
    // Never leave a sliver of a step above the floor
    setScale(next < floor * 1.1 ? floor : next);
  }

  function judge(frameMs: number): void {
    if (mode.kind === 'watch') {
      if (frameMs <= SLOW_FRAME_MS) {
        slowWindows = 0;
        return;
      }
      slowWindows += 1;
      if (slowWindows < SLOW_WINDOWS) {
        return;
      }
      slowWindows = 0;
      if (scale <= floor) {
        mode = { kind: 'done' };
        return;
      }
      mode = { kind: 'descend', from: { scale, frameMs } };
      stepDown();
      return;
    }

    if (mode.kind === 'descend') {
      if (frameMs <= mode.from.frameMs * GAIN) {
        // Faster here. Go back up to see whether that was the resolution or just the moment
        mode = { kind: 'confirm', from: mode.from, faster: { scale, frameMs } };
        setScale(mode.from.scale);
        return;
      }
      if (scale > floor) {
        // No gain yet. One step can be too small to reach the next refresh interval, so try another
        stepDown();
        return;
      }
      // No faster even at the floor: resolution is not what is slow, so take the sharpness back
      setScale(mode.from.scale);
      mode = { kind: 'done' };
      return;
    }

    if (mode.kind === 'confirm') {
      const { faster } = mode;
      if (faster.frameMs > frameMs * GAIN) {
        // Not slow any more at the higher ratio, so the gain came from something else
        falseAlarms += 1;
        mode = falseAlarms >= MAX_FALSE_ALARMS ? { kind: 'done' } : { kind: 'watch' };
        return;
      }
      setScale(faster.scale);
      // Faster for certain. If it is still slow, carry on down from here
      mode =
        faster.frameMs > SLOW_FRAME_MS && faster.scale > floor
          ? { kind: 'descend', from: faster }
          : { kind: 'watch' };
    }
  }

  return {
    get scale(): number {
      return scale;
    },
    get resting(): boolean {
      return mode.kind === 'done' || (mode.kind === 'watch' && slowWindows === 0);
    },
    frame(deltaMs: number): void {
      if (mode.kind === 'done') {
        return;
      }
      if (deltaMs > PAUSE_MS) {
        clearWindow();
        return;
      }
      if (settle > 0) {
        settle -= 1;
        return;
      }
      samples.push(deltaMs);
      elapsed += deltaMs;
      if (elapsed < WINDOW_MS || samples.length < MIN_WINDOW_FRAMES) {
        return;
      }
      const frameMs = typicalFrameMs(samples);
      clearWindow();
      judge(frameMs);
    },
    skip(): void {
      clearWindow();
      slowWindows = 0;
      if (mode.kind === 'descend' || mode.kind === 'confirm') {
        // A test only means something within one steady stretch of frames
        setScale(mode.from.scale);
        mode = { kind: 'watch' };
      }
    },
  };
}
