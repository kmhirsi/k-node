/**
 * Pack Art: the picture printed on the front of the sealed booster. Each one is a card's own scene,
 * run to a chosen moment and photographed large, so the wrapper always shows the real card art and
 * never a second drawing of it that could drift.
 */
import type { DemoSurface } from '../demos/surface';

/**
 * One instruction for getting a scene into its pose: let time pass, point at the art, tap it, or
 * play one of the card's two moves. Distances are scene pixels, times are seconds.
 */
type PoseStep =
  | readonly ['wait', number]
  | readonly ['aim', number, number]
  | readonly ['tap', number, number]
  | readonly ['move', number];

export interface PackArt {
  readonly id: string;
  /** The card scene the picture is taken from. */
  readonly demoId: string;
  /** That card's name, printed small under the picture. */
  readonly feature: string;
  /** The card type's colour: the wrapper's foil ink. */
  readonly accent: string;
  /** The darkest colour of the scene: the wrapper's film around the picture. */
  readonly deep: string;
  /** The part of the scene the wrapper shows, in scene pixels. */
  readonly crop: {
    readonly x: number;
    readonly y: number;
    readonly w: number;
    readonly h: number;
  };
  readonly pose: readonly PoseStep[];
}

/**
 * One per card type, in the order the packs come. Each pose is a moment of the card's own story:
 * the squid's volley reaching the statue's core, the swarm flying the nose cone up to the rocket,
 * every attention head reading the line of lanterns at once, the robot's scan finding the bricks.
 */
export const PACK_ARTS: readonly PackArt[] = [
  {
    id: 'tako',
    demoId: 'ogj-tako',
    feature: 'Shingeki no Tako',
    accent: '#5eead4',
    deep: '#080b27',
    crop: { x: 254, y: 0, w: 372, h: 334 },
    pose: [
      ['aim', 348, 252],
      ['wait', 2.4],
      ['move', 1],
      ['wait', 0.4],
    ],
  },
  {
    id: 'delamain',
    demoId: 'delamain-pipeline',
    feature: 'Delamain',
    accent: '#6ee7b7',
    deep: '#04110f',
    crop: { x: 306, y: 0, w: 372, h: 334 },
    pose: [
      ['move', 1],
      ['wait', 3.6],
    ],
  },
  {
    id: 'gpt',
    demoId: 'gpt-attention',
    feature: 'GPT-200M',
    accent: '#d8b4fe',
    deep: '#0b0720',
    crop: { x: 170, y: 0, w: 372, h: 334 },
    pose: [
      ['wait', 3],
      ['move', 0],
      ['wait', 0.2],
    ],
  },
  {
    id: 'robot',
    demoId: 'make-robot',
    feature: 'EVA-01',
    accent: '#fdba74',
    deep: '#0c0e16',
    crop: { x: 244, y: 0, w: 372, h: 334 },
    pose: [
      ['wait', 1.65],
      ['move', 0],
      ['wait', 0.2],
    ],
  },
];

/** The art for a pack, by its number in the series (from 1). */
export function packArtFor(packNumber: number): PackArt {
  const count = PACK_ARTS.length;
  const index = (((Math.max(1, Math.floor(packNumber)) - 1) % count) + count) % count;
  return PACK_ARTS[index] ?? (PACK_ARTS[0] as PackArt);
}

/** Makes a card scene at a given resolution (canvas pixels per scene pixel). */
export type SceneMaker = (demoId: string, resolution: number) => DemoSurface | null;

/** Where the scene's clock starts: a few seconds in, as on a page that has been open a moment. */
const START_MS = 4000;
/** Steps of the scene's clock in a second of its pose: as few as its motion stays steady at. */
const TICKS_PER_SECOND = 15;
const TICK_MS = 1000 / TICKS_PER_SECOND;
/**
 * How long one turn of the work may run before it gives the page back. A fast machine gets through
 * a whole pose in a turn or two; a slow phone takes one tick at a time and never drops a frame.
 */
const TURN_MS = 5;

/**
 * The work of taking one picture, in turns short enough to fit between frames: build the scene, run
 * it to its pose with nothing painted, then paint one frame and cut the picture out of it.
 */
function* develop(
  art: PackArt,
  make: SceneMaker,
  widthPx: number,
): Generator<undefined, HTMLCanvasElement | null, undefined> {
  const { crop } = art;
  const resolution = widthPx / crop.w;
  const surface = make(art.demoId, resolution);
  if (!surface) {
    return null;
  }
  try {
    const ctx = surface.canvas.getContext('2d');
    if (!ctx) {
      return null;
    }
    yield undefined;

    // Getting into the pose happens in the dark: with an empty clip every stroke of the scene is
    // thrown away before it costs anything, so seconds of its clock pass in a few milliseconds.
    let clock = START_MS;
    let turnEnds = performance.now() + TURN_MS;
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, 0, 0);
    ctx.clip();
    for (const step of art.pose) {
      if (step[0] === 'wait') {
        for (let left = Math.round(step[1] * TICKS_PER_SECOND); left > 0; left -= 1) {
          clock += TICK_MS;
          surface.update(clock);
          if (performance.now() >= turnEnds) {
            yield undefined;
            turnEnds = performance.now() + TURN_MS;
          }
        }
      } else if (step[0] === 'aim') {
        surface.pointer(step[1], step[2], 'move');
      } else if (step[0] === 'tap') {
        surface.pointer(step[1], step[2], 'click');
      } else {
        surface.triggerMove?.(step[1]);
      }
    }
    ctx.restore();
    yield undefined;

    // The one frame that is kept, painted only where the picture will be cut from
    ctx.save();
    ctx.beginPath();
    ctx.rect(crop.x, crop.y, crop.w, crop.h);
    ctx.clip();
    surface.update(clock + TICK_MS);
    ctx.restore();

    const picture = document.createElement('canvas');
    picture.width = Math.round(widthPx);
    picture.height = Math.round((widthPx * crop.h) / crop.w);
    const print = picture.getContext('2d');
    if (!print) {
      return null;
    }
    print.drawImage(
      surface.canvas,
      crop.x * resolution,
      crop.y * resolution,
      crop.w * resolution,
      crop.h * resolution,
      0,
      0,
      picture.width,
      picture.height,
    );
    return picture;
  } finally {
    surface.dispose();
    // Hand the large canvas back now instead of waiting for the collector
    surface.canvas.width = 0;
    surface.canvas.height = 0;
  }
}

/**
 * Takes the picture for a pack art, `widthPx` wide, a little at a time, and hands it to `done`
 * (null where there is no canvas to draw on). Returns a function that calls the work off.
 */
export function developPackArt(
  art: PackArt,
  make: SceneMaker,
  widthPx: number,
  done: (picture: HTMLCanvasElement | null) => void,
): () => void {
  const work = develop(art, make, widthPx);
  let timer: ReturnType<typeof setTimeout> | null = null;
  let over = false;
  const turn = (): void => {
    timer = null;
    if (over) {
      return;
    }
    const result = work.next();
    if (result.done) {
      over = true;
      done(result.value);
      return;
    }
    timer = setTimeout(turn, 0);
  };
  timer = setTimeout(turn, 0);
  return (): void => {
    if (over) {
      return;
    }
    over = true;
    if (timer !== null) {
      clearTimeout(timer);
    }
    work.return(null);
  };
}
