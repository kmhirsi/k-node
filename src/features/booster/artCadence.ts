/**
 * Chooses how often the art of the cards is redrawn. Every redraw paints a scene and sends it to
 * the GPU again, which a slow phone can feel as a hitch in the whole deck. The art starts at its
 * full rate and gives it up only where that is shown to buy smoothness:
 *
 * - `live`: the full rate.
 * - `flipbook`: a few frames a second, like an animated GIF.
 * - `still`: a held picture, which plays for a moment whenever the visitor touches it.
 *
 * Frame times are noisy, so a lower level is kept only after an A/B/A test: slow at the higher
 * level, faster at the lower one, and slow again back at the higher one. A flipbook is put back to
 * the full rate now and then, and a still that plays smoothly while awake becomes a flipbook.
 */
export type ArtLevel = 'live' | 'flipbook' | 'still';

export interface ArtCadence {
  readonly level: ArtLevel;
  /** Seconds between two redraws of a card's art right now; Infinity while it is held still. */
  readonly interval: number;
  /**
   * Records one frame. `steady` says whether the frame shows what the settled deck costs to draw:
   * not an upload, not an opening, not a moment when another governor is running a test.
   */
  frame(deltaMs: number, steady: boolean): void;
  /** The visitor touched the art or turned to another card: art held still plays for a moment. */
  wake(): void;
}

const LEVELS: readonly ArtLevel[] = ['live', 'flipbook', 'still'];
const FLIPBOOK = 1;
const STILL = 2;

const FLIPBOOK_INTERVAL = 1 / 8;
/** How long art that is held still plays after a touch. */
const WAKE_MS = 3500;
/** A frame this long is a pause (hidden tab, blocked main thread), not render cost. */
const PAUSE_MS = 250;
const WINDOW_MS = 1000;
const MIN_WINDOW_FRAMES = 6;
/** Fewer than fifty frames a second, as a window's average. */
const SLOW_FRAME_MS = 20;
/** Slow windows in a row before the art is put to the test. */
const SLOW_WINDOWS = 2;
/** Frames have to get at least this much shorter for a lower level to count as smoother. */
const GAIN = 0.92;
/** Frames ignored after the level changes. */
const SETTLE_FRAMES = 3;
/** Tests that found the slowness was not about the art, after which the art is left alone. */
const MAX_FALSE_ALARMS = 2;
/** Smooth windows a still has to play through, awake, before it becomes a flipbook. */
const SMOOTH_WAKES = 2;
/** How long a flipbook waits before the full rate is tried again; doubles after each failure. */
const RETRY_MS = 20_000;
const MAX_RETRIES = 3;

interface Measured {
  readonly level: number;
  readonly frameMs: number;
}

type Mode =
  /** Redrawing at a level that is believed to be fine. */
  | { readonly kind: 'watch' }
  /** Stepping down from `from`, looking for a level that is smoother. */
  | { readonly kind: 'descend'; readonly from: Measured }
  /** Back at `from` to see whether it is slow again, before `faster` is kept. */
  | { readonly kind: 'confirm'; readonly from: Measured; readonly faster: Measured }
  /** A flipbook, back at the full rate for one window to see whether it holds now. */
  | { readonly kind: 'retry' }
  | { readonly kind: 'done' };

/** Mean frame time without the longest frame, so a lone hitch does not read as a slow window. */
function typicalFrameMs(samples: readonly number[]): number {
  let sum = 0;
  let longest = 0;
  for (const sample of samples) {
    sum += sample;
    longest = Math.max(longest, sample);
  }
  return samples.length > 1 ? (sum - longest) / (samples.length - 1) : sum;
}

/** @param fullInterval Seconds between redraws at the full rate. */
export function createArtCadence(fullInterval: number): ArtCadence {
  let level = 0;
  let mode: Mode = { kind: 'watch' };
  let samples: number[] = [];
  let elapsed = 0;
  let settle = 0;
  let slowWindows = 0;
  let falseAlarms = 0;
  let wakeMs = 0;
  let smoothWakes = 0;
  let retries = 0;
  let retryInMs = Number.POSITIVE_INFINITY;

  function clearWindow(): void {
    samples = [];
    elapsed = 0;
  }

  function setLevel(next: number): void {
    if (next !== level) {
      level = next;
      settle = SETTLE_FRAMES;
    }
  }

  function scheduleRetry(): void {
    retryInMs = retries < MAX_RETRIES ? RETRY_MS * 2 ** retries : Number.POSITIVE_INFINITY;
  }

  function falseAlarm(): void {
    falseAlarms += 1;
    mode = falseAlarms >= MAX_FALSE_ALARMS ? { kind: 'done' } : { kind: 'watch' };
  }

  function watch(frameMs: number): void {
    if (level === STILL) {
      // Only judged while awake, when it plays at the flipbook's pace
      smoothWakes = frameMs <= SLOW_FRAME_MS ? smoothWakes + 1 : 0;
      if (smoothWakes >= SMOOTH_WAKES) {
        smoothWakes = 0;
        setLevel(FLIPBOOK);
        scheduleRetry();
      }
      return;
    }
    if (frameMs <= SLOW_FRAME_MS) {
      slowWindows = 0;
      if (level === FLIPBOOK && retryInMs <= 0) {
        mode = { kind: 'retry' };
        setLevel(0);
      }
      return;
    }
    slowWindows += 1;
    if (slowWindows < SLOW_WINDOWS) {
      return;
    }
    slowWindows = 0;
    mode = { kind: 'descend', from: { level, frameMs } };
    setLevel(level + 1);
  }

  function judge(frameMs: number): void {
    if (mode.kind === 'watch') {
      watch(frameMs);
      return;
    }

    if (mode.kind === 'descend') {
      if (frameMs <= mode.from.frameMs * GAIN) {
        // Smoother here. Go back up to see whether that was the art or just the moment
        mode = { kind: 'confirm', from: mode.from, faster: { level, frameMs } };
        setLevel(mode.from.level);
        return;
      }
      if (level < STILL) {
        // No gain yet. A flipbook of several cards can still fill every frame, so try a still
        setLevel(level + 1);
        return;
      }
      // No smoother even with the art held still: the art is not what is slow, so let it play
      setLevel(mode.from.level);
      falseAlarm();
      return;
    }

    if (mode.kind === 'confirm') {
      const { faster } = mode;
      if (faster.frameMs > frameMs * GAIN) {
        // Not slow any more at the higher level, so the gain came from something else
        falseAlarm();
        return;
      }
      // Smoother for certain. If it is still slow, the watch carries on down from here
      setLevel(faster.level);
      mode = { kind: 'watch' };
      scheduleRetry();
      return;
    }

    if (mode.kind === 'retry') {
      mode = { kind: 'watch' };
      if (frameMs > SLOW_FRAME_MS) {
        setLevel(FLIPBOOK);
        retries += 1;
        scheduleRetry();
      }
    }
  }

  /** A test only means something within one steady stretch of frames. */
  function abandon(): void {
    clearWindow();
    slowWindows = 0;
    if (mode.kind === 'descend' || mode.kind === 'confirm') {
      setLevel(mode.from.level);
      mode = { kind: 'watch' };
    } else if (mode.kind === 'retry') {
      setLevel(FLIPBOOK);
      mode = { kind: 'watch' };
      scheduleRetry();
    }
  }

  return {
    get level(): ArtLevel {
      return LEVELS[level] ?? 'live';
    },
    get interval(): number {
      if (level === 0) {
        return fullInterval;
      }
      if (level === STILL && wakeMs <= 0) {
        return Number.POSITIVE_INFINITY;
      }
      return Math.max(fullInterval, FLIPBOOK_INTERVAL);
    },
    frame(deltaMs: number, steady: boolean): void {
      const awake = wakeMs > 0;
      wakeMs = Math.max(0, wakeMs - deltaMs);
      if (mode.kind === 'done') {
        return;
      }
      if (!steady) {
        abandon();
        return;
      }
      if (deltaMs > PAUSE_MS) {
        clearWindow();
        return;
      }
      if (mode.kind === 'watch' && level === FLIPBOOK) {
        retryInMs -= deltaMs;
      }
      if (settle > 0) {
        settle -= 1;
        return;
      }
      // A still is tested held still, and watched only while it plays
      if (level === STILL && awake !== (mode.kind === 'watch')) {
        clearWindow();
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
    wake(): void {
      wakeMs = WAKE_MS;
    },
  };
}
