import { afterEach, describe, expect, it, vi } from 'vitest';
import { INITIAL_PROJECT_DECK } from '../../data/site';
import { DEMO_H, DEMO_W, type DemoSurface } from '../demos/surface';
import { PACK_ARTS, type PackArt, developPackArt, packArtFor } from './packArt';

/** The drawing calls the picture-taking makes itself; the scene's own strokes are not its concern. */
function fakeInk(): {
  save: () => void;
  restore: () => void;
  beginPath: () => void;
  clip: () => void;
  rect: ReturnType<typeof vi.fn>;
  drawImage: ReturnType<typeof vi.fn>;
} {
  return {
    save: () => {},
    restore: () => {},
    beginPath: () => {},
    clip: () => {},
    rect: vi.fn(),
    drawImage: vi.fn(),
  };
}

/** A canvas that hands out the given ink: jsdom's own cannot be drawn on, and says so loudly. */
function fakeCanvas(ink: ReturnType<typeof fakeInk> | null): HTMLCanvasElement {
  return Object.assign(document.createElement('canvas'), { getContext: () => ink });
}

/** A scene that only keeps a log of what was asked of it. */
function fakeScene(canvas: HTMLCanvasElement, log: string[]): DemoSurface {
  return {
    canvas,
    update: (timeMs) => {
      log.push(`frame ${Math.round(timeMs)}`);
    },
    pointer: (x, y, kind) => {
      log.push(`${kind} ${x},${y}`);
    },
    triggerMove: (index) => {
      log.push(`move ${index}`);
    },
    dispose: () => {
      log.push('dispose');
    },
  };
}

const TEST_ART: PackArt = {
  ...packArtFor(1),
  crop: { x: 100, y: 20, w: 200, h: 100 },
  pose: [
    ['aim', 10, 20],
    ['wait', 0.2],
    ['move', 1],
    ['tap', 30, 40],
    ['wait', 0.1],
  ],
};

describe('packArt', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it('gives each pack of the series its art, and starts over after the last', () => {
    const series = [1, 2, 3, 4].map((n) => packArtFor(n).id);
    expect(new Set(series).size).toBe(PACK_ARTS.length);
    expect([5, 6, 7, 8].map((n) => packArtFor(n).id)).toEqual(series);
    expect(packArtFor(0)).toBe(packArtFor(1));
    expect(packArtFor(-3)).toBe(packArtFor(1));
    expect(packArtFor(2.9)).toBe(packArtFor(2));
  });

  it('pictures a real card of each type, under its own name, from inside its scene', () => {
    const shape = packArtFor(1).crop;
    const types = new Set<string>();
    for (const art of PACK_ARTS) {
      const card = INITIAL_PROJECT_DECK.find((c) => c.demoId === art.demoId);
      expect(card?.cardName).toBe(art.feature);
      types.add(card?.cardType ?? 'none');
      expect(art.crop.x).toBeGreaterThanOrEqual(0);
      expect(art.crop.y).toBeGreaterThanOrEqual(0);
      expect(art.crop.x + art.crop.w).toBeLessThanOrEqual(DEMO_W);
      expect(art.crop.y + art.crop.h).toBeLessThanOrEqual(DEMO_H);
      // One window shape for all, so every wrapper is laid out the same
      expect(art.crop.w / art.crop.h).toBeCloseTo(shape.w / shape.h, 5);
    }
    expect(types.size).toBe(PACK_ARTS.length);
    expect(types.has('none')).toBe(false);
  });

  it('runs the scene to its pose, keeps one frame and cuts the picture out of it', () => {
    vi.useFakeTimers();
    const log: string[] = [];
    const sceneInk = fakeInk();
    const pictureInk = fakeInk();
    const sceneCanvas = fakeCanvas(sceneInk);
    const pictureCanvas = fakeCanvas(pictureInk);
    const make = vi.fn(() => fakeScene(sceneCanvas, log));
    // The only element the work makes is the canvas the picture is cut into
    vi.spyOn(document, 'createElement').mockReturnValue(pictureCanvas);
    const done = vi.fn();

    developPackArt(TEST_ART, make, 400, done);
    expect(make).not.toHaveBeenCalled();
    vi.runAllTimers();

    expect(make).toHaveBeenCalledWith(TEST_ART.demoId, 2);
    expect(log).toEqual([
      'move 10,20',
      'frame 4067',
      'frame 4133',
      'frame 4200',
      'move 1',
      'click 30,40',
      'frame 4267',
      'frame 4333',
      'frame 4400',
      'dispose',
    ]);
    // In the dark on the way to the pose, then lit only where the picture is cut from
    expect(sceneInk.rect.mock.calls).toEqual([
      [0, 0, 0, 0],
      [100, 20, 200, 100],
    ]);
    expect(done).toHaveBeenCalledTimes(1);
    expect(done).toHaveBeenCalledWith(pictureCanvas);
    expect(pictureCanvas).toMatchObject({ width: 400, height: 200 });
    expect(pictureInk.drawImage).toHaveBeenCalledWith(
      sceneCanvas,
      200,
      40,
      400,
      200,
      0,
      0,
      400,
      200,
    );
    // The large scene canvas is handed back at once
    expect(sceneCanvas.width).toBe(0);
  });

  it('takes no picture where there is no canvas to draw on, and lets go of the scene', () => {
    vi.useFakeTimers();
    const log: string[] = [];
    const done = vi.fn();
    developPackArt(TEST_ART, () => fakeScene(fakeCanvas(null), log), 400, done);
    vi.runAllTimers();
    expect(done).toHaveBeenCalledWith(null);
    expect(log).toEqual(['dispose']);
  });

  it('reports a scene that cannot be made', () => {
    vi.useFakeTimers();
    const done = vi.fn();
    developPackArt(TEST_ART, () => null, 400, done);
    vi.runAllTimers();
    expect(done).toHaveBeenCalledWith(null);
  });

  it('can be called off before it starts and part-way through', () => {
    vi.useFakeTimers();
    const log: string[] = [];
    const make = vi.fn(() => fakeScene(fakeCanvas(fakeInk()), log));
    const done = vi.fn();

    developPackArt(TEST_ART, make, 400, done)();
    vi.runAllTimers();
    expect(make).not.toHaveBeenCalled();

    const callOff = developPackArt(TEST_ART, make, 400, done);
    vi.advanceTimersToNextTimer();
    expect(make).toHaveBeenCalledTimes(1);
    callOff();
    vi.runAllTimers();
    expect(log).toEqual(['dispose']);
    expect(done).not.toHaveBeenCalled();
  });
});
