import { describe, expect, it } from 'vitest';
import { type ArtCadence, type ArtLevel, createArtCadence } from './artCadence';

const VSYNC_MS = 16.7;
/** The full rate of the art on a phone. */
const FULL = 1 / 16;

type Device = (interval: number) => number;

/**
 * A 60 Hz device showing `cards` live cards. A frame costs `baseMs` to make, plus `artMs` for each
 * card whose art it redraws, and is shown at the next refresh. Redraws that fall due together are
 * spread over the following frames, as the deck does.
 */
function device(cards: number, baseMs: number, artMs: number): Device {
  let owed = 0;
  let lastFrameMs = VSYNC_MS;
  return (interval) => {
    owed = Math.min(cards, owed + (cards * lastFrameMs) / (interval * 1000));
    const redraws = Math.floor(owed);
    owed -= redraws;
    lastFrameMs = Math.max(1, Math.ceil((baseMs + redraws * artMs) / VSYNC_MS)) * VSYNC_MS;
    return lastFrameMs;
  };
}

/** A deck that makes thirty frames a second whatever the art does. */
function slowAnyway(): number {
  return 2 * VSYNC_MS;
}

/** Feeds `seconds` of steady frames from the device and returns the levels the art went through. */
function run(cadence: ArtCadence, frameMs: Device, seconds: number): Set<ArtLevel> {
  const seen = new Set<ArtLevel>();
  for (let t = 0; t < seconds * 1000;) {
    const deltaMs = frameMs(cadence.interval);
    cadence.frame(deltaMs, true);
    seen.add(cadence.level);
    t += deltaMs;
  }
  return seen;
}

describe('artCadence', () => {
  it('plays the art at its full rate while frames are fast', () => {
    const cadence = createArtCadence(FULL);
    const seen = run(cadence, device(1, 8, 4), 60);
    expect([...seen]).toEqual(['live']);
    expect(cadence.interval).toBe(FULL);
  });

  it('ignores a lone hitch, a pause and a short slow spell', () => {
    const cadence = createArtCadence(FULL);
    run(cadence, () => VSYNC_MS, 2);
    cadence.frame(180, true);
    cadence.frame(4000, true);
    run(cadence, () => VSYNC_MS, 2);
    run(cadence, () => 2 * VSYNC_MS, 1.2);
    const seen = run(cadence, () => VSYNC_MS, 5);
    expect([...seen]).toEqual(['live']);
  });

  it('turns the art into a flipbook where every redraw drops a frame', () => {
    const cadence = createArtCadence(FULL);
    // One live card: 10 ms a frame, 10 ms more on the frames that redraw its art
    const phone = device(1, 10, 10);
    run(cadence, phone, 10);
    expect(cadence.level).toBe('flipbook');
    expect(cadence.interval).toBe(1 / 8);
    // The full rate is tried again a few times, and given up on for good
    const later = run(cadence, phone, 400);
    expect(later.has('still')).toBe(false);
    expect(cadence.level).toBe('flipbook');
  });

  it('holds the art still where even a flipbook of the spread fills every frame', () => {
    const cadence = createArtCadence(FULL);
    const phone = device(5, 9, 9);
    run(cadence, phone, 20);
    expect(cadence.level).toBe('still');
    expect(cadence.interval).toBe(Number.POSITIVE_INFINITY);

    // A touch plays it for a moment, at the flipbook's pace, and then it rests again
    cadence.wake();
    expect(cadence.interval).toBe(1 / 8);
    run(cadence, phone, 5);
    expect(cadence.level).toBe('still');
    expect(cadence.interval).toBe(Number.POSITIVE_INFINITY);
  });

  it('leaves the art alone when the deck is slow for another reason', () => {
    const cadence = createArtCadence(FULL);
    run(cadence, slowAnyway, 30);
    expect(cadence.level).toBe('live');
    // Two tests found nothing to gain, so no more are run
    const later = run(cadence, slowAnyway, 60);
    expect([...later]).toEqual(['live']);
  });

  it('does not blame the art for a slow spell that passes on its own', () => {
    const cadence = createArtCadence(FULL);
    let atMs = 0;
    const spells: Device = () => {
      const deltaMs = atMs % 9000 < 3200 ? 2 * VSYNC_MS : VSYNC_MS;
      atMs += deltaMs;
      return deltaMs;
    };
    run(cadence, spells, 60);
    expect(cadence.level).toBe('live');
  });

  it('abandons a test when the frames stop being steady', () => {
    const cadence = createArtCadence(FULL);
    const phone = device(1, 10, 10);
    const seen = new Set<ArtLevel>();
    // Run until the test steps down, then interrupt it, as an opening or an upload would
    for (let t = 0; t < 10_000 && cadence.level === 'live';) {
      const deltaMs = phone(cadence.interval);
      cadence.frame(deltaMs, true);
      t += deltaMs;
    }
    seen.add(cadence.level);
    cadence.frame(VSYNC_MS, false);
    seen.add(cadence.level);
    expect([...seen]).toEqual(['flipbook', 'live']);
  });

  it('lets the art play again once the device keeps up', () => {
    const cadence = createArtCadence(FULL);
    run(cadence, device(5, 9, 9), 20);
    expect(cadence.level).toBe('still');

    // Back on one card, which this phone draws with room to spare
    const light = device(1, 6, 3);
    run(cadence, light, 10);
    expect(cadence.level).toBe('still');
    cadence.wake();
    run(cadence, light, 3);
    expect(cadence.level).toBe('flipbook');
    run(cadence, light, 25);
    expect(cadence.level).toBe('live');
  });

  it('never redraws a flipbook faster than the full rate', () => {
    // Art that is already slower than a flipbook: the only step that can help is the still
    const cadence = createArtCadence(1 / 4);
    run(cadence, device(5, 12, 12), 12);
    expect(cadence.level).toBe('still');
    cadence.wake();
    expect(cadence.interval).toBe(1 / 4);
  });
});
