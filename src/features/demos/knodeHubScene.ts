/**
 * k-node Hub: one lighthouse island that every visitor passes through. They come in off the open
 * sea, find their way through the labyrinth, are sealed at the gate, and are sent down one of three
 * causeways: to the card island, the savings island or the little hardware city.
 */
import {
  type Layer,
  type Rgb,
  type Route,
  type Scene,
  type Stage,
  clamp,
  css,
  drawGlow,
  drawLayer,
  easeOutBack,
  fadeDown,
  fillDisc,
  fillPoly,
  paintGlow,
  paintLayer,
  pulse,
  rgb,
  roundedRect,
  routeLength,
  routePoint,
  seeded,
  stageScene,
  strokeLine,
} from './artKit';
import {
  type IsoView,
  faceLeft,
  faceRight,
  isoBox,
  isoCylinder,
  isoDisc,
  isoFill,
  isoFloor,
  isoPoint,
  isoRing,
  isoStroke,
  tonesOf,
} from './isoKit';
import { DEMO_H, DEMO_W } from './surface';

const VIEW: IsoView = { x: 352, y: 4, across: 1.9, down: 0.95, up: 2 };

const TEAL = rgb('#5eead4');
const GOLD = rgb('#f5c84c');
const VIOLET = rgb('#a78bfa');
const ORANGE = rgb('#ff8a3d');
const WARM = rgb('#ffe2b0');

const GRASS = tonesOf(rgb('#1d6b4d'));
const SAND = tonesOf(rgb('#3d6a5c'));
const STONE = tonesOf(rgb('#5d7a72'));
const DECK = tonesOf(rgb('#6f8f86'));
const HEDGE = tonesOf(rgb('#2f9a68'));
const SHAFT = tonesOf(rgb('#d8efe7'));
const BAND = tonesOf(rgb('#1fa88f'));
const LAMP = tonesOf(rgb('#fff0c2'), 0.3);
const ROOF = tonesOf(rgb('#12463a'));
const CARD_EDGE = tonesOf(rgb('#e9e4ff'));
const CARD_BACK = tonesOf(rgb('#5b3fb0'));
const PACK = tonesOf(GOLD);
const SAFE = tonesOf(rgb('#33424a'));
const COIN = tonesOf(GOLD);
const COIN_DARK = tonesOf(rgb('#c9962a'));
const STEEL = tonesOf(rgb('#27323c'));
const GRAPHITE = tonesOf(rgb('#3a4752'));

const HUB = { x: 92, y: 98 } as const;
const ARM = 84;
const ISLE = 44;
const CELLS = 7;
const CELL = 8;
const MAZE = { x: HUB.x - (CELLS * CELL) / 2, y: HUB.y + ARM - (CELLS * CELL) / 2 } as const;
const GATE_Y = HUB.y + 34;
/** Depth (x + y) of the tower and of the gate: what is nearer than them is drawn after them. */
const TOWER_DEPTH = HUB.x + HUB.y;
const GATE_DEPTH = HUB.x + GATE_Y;

type Pair = readonly [number, number];

const DOOR: Pair = [HUB.x, HUB.y + 15];
const PIER: Pair = [HUB.x, MAZE.y + CELLS * CELL + 9];
const SEA_STARTS: readonly Pair[] = [
  [HUB.x - 30, MAZE.y + CELLS * CELL + 38],
  [HUB.x + 2, MAZE.y + CELLS * CELL + 44],
  [HUB.x + 34, MAZE.y + CELLS * CELL + 34],
];

interface Isle {
  readonly x: number;
  readonly y: number;
  readonly accent: Rgb;
  /** From the tower's door round to the landing on the island. */
  readonly way: Route;
}

/** Cards up to the left, savings up to the right, the hardware city down to the right. */
const ISLES: readonly Isle[] = [
  {
    x: HUB.x - ARM,
    y: HUB.y,
    accent: VIOLET,
    way: [
      [HUB.x - 13, HUB.y + 2],
      [HUB.x - 18, HUB.y],
      [HUB.x - ARM + 17, HUB.y],
    ],
  },
  {
    x: HUB.x,
    y: HUB.y - ARM,
    accent: GOLD,
    way: [
      [HUB.x + 13, HUB.y + 2],
      [HUB.x + 13, HUB.y - 8],
      [HUB.x + 2, HUB.y - 17],
      [HUB.x, HUB.y - 20],
      [HUB.x, HUB.y - ARM + 17],
    ],
  },
  {
    x: HUB.x + ARM,
    y: HUB.y,
    accent: ORANGE,
    way: [
      [HUB.x + 13, HUB.y + 2],
      [HUB.x + 18, HUB.y],
      [HUB.x + ARM - 17, HUB.y],
    ],
  },
];

/** The four causeways, each from its hub end outwards: x0, y0, x1, y1. */
const ARMS: readonly (readonly [number, number, number, number])[] = [
  [HUB.x, HUB.y + 18, HUB.x, MAZE.y - 3],
  [HUB.x - 18, HUB.y, HUB.x - ARM + 22, HUB.y],
  [HUB.x, HUB.y - 18, HUB.x, HUB.y - ARM + 22],
  [HUB.x + 18, HUB.y, HUB.x + ARM - 22, HUB.y],
];

interface Maze {
  /** Hedges as x, y, width, depth, far ones first. */
  readonly walls: readonly (readonly [number, number, number, number])[];
  /** Cell centres from the pier to the causeway. */
  readonly path: Route;
}

const STEPS = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
] as const;
const MIDDLE = Math.floor(CELLS / 2);
const ENTRY = MIDDLE + (CELLS - 1) * CELLS;
const EXIT = MIDDLE;
const HEDGE_WIDTH = 1.4;

function cellCentre(cell: number): Pair {
  return [MAZE.x + ((cell % CELLS) + 0.5) * CELL, MAZE.y + (Math.floor(cell / CELLS) + 0.5) * CELL];
}

/** A labyrinth with exactly one way through, carved by a random walk that backs up when stuck. */
function buildMaze(seed: number): Maze {
  const random = seeded(seed);
  const parent = new Map<number, number>();
  const joined = new Set<number>();
  const seen = new Set<number>([EXIT]);
  const stack = [EXIT];
  while (stack.length > 0) {
    const cell = stack.at(-1) ?? EXIT;
    const cx = cell % CELLS;
    const cy = Math.floor(cell / CELLS);
    const options: number[] = [];
    for (const [dx, dy] of STEPS) {
      const nx = cx + dx;
      const ny = cy + dy;
      if (nx >= 0 && nx < CELLS && ny >= 0 && ny < CELLS && !seen.has(nx + ny * CELLS)) {
        options.push(nx + ny * CELLS);
      }
    }
    const next = options[Math.floor(random() * options.length)];
    if (next === undefined) {
      stack.pop();
      continue;
    }
    seen.add(next);
    parent.set(next, cell);
    joined.add(Math.min(cell, next) * 100 + Math.max(cell, next));
    stack.push(next);
  }

  const path: Pair[] = [];
  let at: number | undefined = ENTRY;
  while (at !== undefined) {
    path.push(cellCentre(at));
    at = parent.get(at);
  }

  const walls: [number, number, number, number][] = [];
  const half = HEDGE_WIDTH / 2;
  const long = CELL + HEDGE_WIDTH;
  for (let cy = 0; cy < CELLS; cy += 1) {
    for (let cx = 0; cx < CELLS; cx += 1) {
      const cell = cx + cy * CELLS;
      const x = MAZE.x + cx * CELL;
      const y = MAZE.y + cy * CELL;
      const openAhead = cx < CELLS - 1 && joined.has(cell * 100 + cell + 1);
      const openBelow = cy < CELLS - 1 && joined.has(cell * 100 + cell + CELLS);
      if (!openAhead) {
        walls.push([x + CELL - half, y - half, HEDGE_WIDTH, long]);
      }
      if (!openBelow && !(cy === CELLS - 1 && cx === MIDDLE)) {
        walls.push([x - half, y + CELL - half, long, HEDGE_WIDTH]);
      }
      if (cx === 0) {
        walls.push([x - half, y - half, HEDGE_WIDTH, long]);
      }
      if (cy === 0 && cx !== MIDDLE) {
        walls.push([x - half, y - half, long, HEDGE_WIDTH]);
      }
    }
  }
  walls.sort((a, b) => a[0] + a[1] + (a[2] + a[3]) / 2 - (b[0] + b[1] + (b[2] + b[3]) / 2));
  return { walls, path };
}

const SEA = { x: -14, y: -10, w: DEMO_W + 28, h: DEMO_H + 20 } as const;

function paintSlab(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  d: number,
  tones: ReturnType<typeof tonesOf>,
): void {
  // Foam where the stone meets the water
  isoStroke(ctx, VIEW, 'rgba(190, 255, 235, 0.2)', 4, [
    [x, y + d, 0],
    [x + w, y + d, 0],
    [x + w, y, 0],
  ]);
  isoBox(ctx, VIEW, x, y, 0, w, d, 4, tones);
}

function paintSea(density: number): Layer | null {
  return paintLayer(density, SEA.w, SEA.h, (ctx) => {
    ctx.translate(-SEA.x, -SEA.y);
    const random = seeded(4242);
    ctx.fillStyle = fadeDown(ctx, SEA.y, SEA.y + SEA.h, [
      [0, '#010b0a'],
      [0.5, '#062b24'],
      [1, '#041c17'],
    ]);
    ctx.fillRect(SEA.x, SEA.y, SEA.w, SEA.h);

    // The lighthouse's pool of light on the water
    const hub = isoPoint(VIEW, HUB.x, HUB.y);
    ctx.save();
    ctx.translate(hub.x, hub.y);
    ctx.scale(1, 0.5);
    const pool = ctx.createRadialGradient(0, 0, 20, 0, 0, 300);
    pool.addColorStop(0, 'rgba(70, 220, 175, 0.3)');
    pool.addColorStop(0.5, 'rgba(40, 170, 135, 0.12)');
    pool.addColorStop(1, 'rgba(40, 170, 135, 0)');
    fillDisc(ctx, pool, 0, 0, 300);
    ctx.restore();

    // Ripples, and the moon's road across the water on the right
    for (let i = 0; i < 170; i += 1) {
      ctx.fillStyle = `rgba(150, 235, 210, ${0.03 + random() * 0.08})`;
      ctx.fillRect(SEA.x + random() * SEA.w, SEA.y + random() * SEA.h, 4 + random() * 14, 1);
    }
    for (let i = 0; i < 46; i += 1) {
      const y = 12 + random() * (DEMO_H - 24);
      const spread = 10 + (y / DEMO_H) * 34;
      const length = 5 + random() * 16;
      ctx.fillStyle = `rgba(214, 255, 240, ${0.08 + random() * 0.22})`;
      ctx.fillRect(626 + (random() - 0.5) * spread - length / 2, y, length, 1.2);
    }

    // Rocks out in the corners
    for (const [x, y, size] of [
      [-52, 92, 9],
      [-40, 80, 5],
      [216, 76, 7],
      [112, -44, 8],
      [124, -38, 4],
      [170, 176, 6],
    ] as const) {
      const foot = isoPoint(VIEW, x, y);
      ctx.fillStyle = 'rgba(190, 255, 235, 0.16)';
      ctx.beginPath();
      ctx.ellipse(foot.x, foot.y + 1, size * 2.3, size * 0.8, 0, 0, Math.PI * 2);
      ctx.fill();
      fillPoly(ctx, '#0d2a24', [
        foot.x - size * 1.9,
        foot.y,
        foot.x - size * 0.9,
        foot.y - size * 1.5,
        foot.x + size * 0.3,
        foot.y - size * 1.1,
        foot.x + size * 1.8,
        foot.y,
      ]);
      fillPoly(ctx, '#1c4a3f', [
        foot.x - size * 1.9,
        foot.y,
        foot.x - size * 0.9,
        foot.y - size * 1.5,
        foot.x - size * 0.3,
        foot.y,
      ]);
    }

    // Far islands first, then the hub, then the near ones
    const half = ISLE / 2;
    for (const index of [1, 0]) {
      const isle = ISLES[index];
      if (isle) {
        paintSlab(ctx, isle.x - half, isle.y - half, ISLE, ISLE, GRASS);
      }
    }
    for (const [x0, y0, x1, y1] of [ARMS[1], ARMS[2]].filter((arm) => arm !== undefined)) {
      paintSlab(
        ctx,
        Math.min(x0, x1) - (y0 === y1 ? 0 : 4),
        Math.min(y0, y1) - (y0 === y1 ? 4 : 0),
        y0 === y1 ? Math.abs(x1 - x0) : 8,
        y0 === y1 ? 8 : Math.abs(y1 - y0),
        DECK,
      );
    }
    paintSlab(ctx, HUB.x - 18, HUB.y - 18, 36, 36, STONE);
    isoDisc(ctx, VIEW, 'rgba(10, 40, 34, 0.5)', HUB.x, HUB.y, 4, 16);
    isoDisc(ctx, VIEW, 'rgba(160, 230, 210, 0.22)', HUB.x, HUB.y, 4, 14.5);
    for (const [x0, y0, x1, y1] of [ARMS[0], ARMS[3]].filter((arm) => arm !== undefined)) {
      paintSlab(
        ctx,
        Math.min(x0, x1) - (y0 === y1 ? 0 : 4),
        Math.min(y0, y1) - (y0 === y1 ? 4 : 0),
        y0 === y1 ? Math.abs(x1 - x0) : 8,
        y0 === y1 ? 8 : Math.abs(y1 - y0),
        DECK,
      );
    }
    const city = ISLES[2];
    if (city) {
      paintSlab(ctx, city.x - half, city.y - half, ISLE, ISLE, GRASS);
      // Copper streets
      for (const offset of [-6, 12]) {
        isoStroke(ctx, VIEW, 'rgba(255, 138, 61, 0.4)', 1.2, [
          [city.x - half + 2, city.y + offset, 4],
          [city.x + half - 3, city.y + offset, 4],
        ]);
      }
    }
    const span = CELLS * CELL;
    paintSlab(ctx, MAZE.x - 3, MAZE.y - 3, span + 6, span + 6, SAND);
    paintSlab(ctx, HUB.x - 4, MAZE.y + span + 3, 8, 11, DECK);

    // Grass flecks
    for (const isle of ISLES) {
      for (let i = 0; i < 70; i += 1) {
        const spot = isoPoint(
          VIEW,
          isle.x + (random() - 0.5) * (ISLE - 3),
          isle.y + (random() - 0.5) * (ISLE - 3),
          4,
        );
        ctx.fillStyle = random() < 0.5 ? 'rgba(160, 240, 200, 0.16)' : 'rgba(0, 20, 14, 0.2)';
        ctx.fillRect(spot.x, spot.y, 1.6, 1);
      }
    }

    // Lamp posts along the causeways, unlit
    for (const [x0, y0, x1, y1] of ARMS) {
      for (const lamp of lampsOn(x0, y0, x1, y1)) {
        const spot = isoPoint(VIEW, lamp[0], lamp[1], 5);
        fillDisc(ctx, 'rgba(8, 30, 26, 0.9)', spot.x, spot.y, 1.5);
      }
    }
  });
}

/** Lamp positions down both edges of a causeway, in order from the hub outwards. */
function lampsOn(x0: number, y0: number, x1: number, y1: number): Pair[] {
  const length = Math.hypot(x1 - x0, y1 - y0);
  const ux = (x1 - x0) / length;
  const uy = (y1 - y0) / length;
  const lamps: Pair[] = [];
  for (let along = 3; along < length - 1; along += 6.5) {
    for (const side of [-3.4, 3.4]) {
      lamps.push([x0 + ux * along - uy * side, y0 + uy * along + ux * side]);
    }
  }
  return lamps;
}

function drawPadlock(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  shut: number,
): void {
  ctx.strokeStyle = '#b98a1c';
  ctx.lineWidth = 2.2 * size;
  ctx.lineCap = 'butt';
  ctx.beginPath();
  const rise = (1 - shut) * 2.6 * size;
  ctx.moveTo(x - 3.1 * size, y - 3 * size);
  ctx.lineTo(x - 3.1 * size, y - 5.4 * size - rise);
  ctx.arc(x, y - 5.4 * size - rise, 3.1 * size, Math.PI, 0);
  ctx.lineTo(x + 3.1 * size, y - 3 * size - rise);
  ctx.stroke();
  roundedRect(ctx, x - 5.6 * size, y - 3.4 * size, 11.2 * size, 8.6 * size, 2 * size);
  ctx.fillStyle = css(GOLD);
  ctx.fill();
  ctx.fillStyle = 'rgba(255, 255, 255, 0.4)';
  ctx.fillRect(x - 4 * size, y - 2.4 * size, 8 * size, 1.3 * size);
  fillDisc(ctx, '#3a2a06', x, y + 0.2 * size, 1.5 * size);
  ctx.fillStyle = '#3a2a06';
  ctx.fillRect(x - 0.6 * size, y + 0.4 * size, 1.2 * size, 2.6 * size);
}

function drawTower(ctx: CanvasRenderingContext2D, view: IsoView, lit: number): void {
  const { x, y } = HUB;
  isoCylinder(ctx, view, x, y, 4, 10.5, 5, STONE);
  isoCylinder(ctx, view, x, y, 9, 7.2, 15, SHAFT);
  isoCylinder(ctx, view, x, y, 24, 6.8, 5, BAND);
  isoCylinder(ctx, view, x, y, 29, 6.3, 14, SHAFT);
  isoCylinder(ctx, view, x, y, 43, 9.2, 2.2, STONE);
  isoCylinder(ctx, view, x, y, 45.2, 4.8, 8, LAMP);
  const rim = isoPoint(view, x, y, 53.2);
  const tip = isoPoint(view, x, y, 63);
  const rx = 6.2 * view.across * Math.SQRT2;
  const ry = 6.2 * view.down * Math.SQRT2;
  ctx.fillStyle = ROOF.right;
  ctx.beginPath();
  ctx.ellipse(rim.x, rim.y, rx, ry, 0, 0, Math.PI);
  ctx.lineTo(tip.x, tip.y);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = ROOF.left;
  ctx.beginPath();
  ctx.ellipse(rim.x, rim.y, rx, ry, 0, Math.PI * 0.5, Math.PI);
  ctx.lineTo(tip.x, tip.y);
  ctx.lineTo(rim.x, rim.y + ry);
  ctx.closePath();
  ctx.fill();
  strokeLine(ctx, '#0b2a23', 1.4, tip.x, tip.y, tip.x, tip.y - 7);
  fillDisc(ctx, css(WARM, 0.5 + lit * 0.5), tip.x, tip.y - 8, 1.5);

  // The door, and the node mark on the shaft
  const door = isoPoint(view, x, y + 7.2, 9);
  ctx.fillStyle = '#0d2a26';
  ctx.beginPath();
  ctx.moveTo(door.x - 4, door.y + 8);
  ctx.lineTo(door.x - 4, door.y - 6);
  ctx.arc(door.x, door.y - 6, 4, Math.PI, 0);
  ctx.lineTo(door.x + 4, door.y + 8);
  ctx.closePath();
  ctx.fill();
  const mark = isoPoint(view, x, y + 6.3, 36);
  ctx.strokeStyle = css(BAND_INK, 0.9);
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.moveTo(mark.x - 3.5, mark.y - 7);
  ctx.lineTo(mark.x - 3.5, mark.y + 7);
  ctx.moveTo(mark.x + 4, mark.y - 6.5);
  ctx.lineTo(mark.x - 3.5, mark.y + 0.5);
  ctx.lineTo(mark.x + 4.5, mark.y + 7);
  ctx.stroke();
  for (const [dx, dy] of [
    [-3.5, -7],
    [-3.5, 7],
    [-3.5, 0.5],
    [4, -6.5],
    [4.5, 7],
  ] as const) {
    fillDisc(ctx, css(BAND_INK), mark.x + dx, mark.y + dy, 1.7);
  }
}

const BAND_INK = rgb('#0f7f6d');

function drawCardIsle(
  ctx: CanvasRenderingContext2D,
  view: IsoView,
  isle: Isle,
  beat: number,
  now: number,
): void {
  const { x, y } = isle;
  // A second card, edge-on to the light
  isoBox(ctx, view, x - 5, y - 19, 4, 2, 15, 23, CARD_BACK);
  isoFill(ctx, view, css(VIOLET, 0.5), faceRight(x - 3, y - 17.4, y - 5.6, 6, 25));
  isoFill(ctx, view, css(GOLD, 0.8), faceRight(x - 3, y - 14, y - 9, 12, 19));

  // The big card, standing
  const lift = 4 + beat * 5;
  const x0 = x - 17;
  const x1 = x + 5;
  isoBox(ctx, view, x0, y - 1, lift, x1 - x0, 2, 32, CARD_EDGE);
  const face = y + 1;
  isoFill(ctx, view, '#6d4fd0', faceLeft(face, x0 + 1.4, x1 - 1.4, lift + 1.4, lift + 30.6));
  isoFill(ctx, view, '#cfc2ff', faceLeft(face, x0 + 3, x1 - 3, lift + 13, lift + 28));
  // The creature in the picture window is no more than a gold shape with one eye
  const heart = isoPoint(view, (x0 + x1) / 2, face, lift + 20);
  fillPoly(ctx, css(GOLD), [
    heart.x - 9,
    heart.y + 4,
    heart.x - 3,
    heart.y - 9,
    heart.x + 4,
    heart.y - 2,
    heart.x + 9,
    heart.y - 8,
    heart.x + 8,
    heart.y + 10,
    heart.x - 5,
    heart.y + 11,
  ]);
  fillDisc(ctx, '#3a2470', heart.x + 2, heart.y + 3, 1.6);
  for (const [i, tint] of [css(TEAL), css(GOLD), '#ffffff'].entries()) {
    const dot = isoPoint(view, x0 + 5 + i * 3.4, face, lift + 8.4);
    fillDisc(ctx, tint, dot.x, dot.y, 1.8);
  }
  isoFill(
    ctx,
    view,
    'rgba(255, 255, 255, 0.4)',
    faceLeft(face, x0 + 5, x1 - 5, lift + 4, lift + 5),
  );
  // Foil: a band of light that crosses the face
  const sweep = ((now * 0.22) % 1.6) - 0.3;
  if (sweep > 0 && sweep < 1) {
    const at = x0 + 1.4 + sweep * (x1 - x0 - 6);
    isoFill(ctx, view, 'rgba(255, 255, 255, 0.28)', [
      [at, face, lift + 1.4],
      [at + 2.4, face, lift + 1.4],
      [at + 5, face, lift + 30.6],
      [at + 2.6, face, lift + 30.6],
    ]);
  }

  // The booster box on the grass
  isoBox(ctx, view, x - 18, y + 9, 4, 10, 8, 6, PACK);
  isoFill(ctx, view, css(VIOLET, 0.9), faceLeft(y + 17, x - 18, x - 8, 6, 8));
}

function drawBudgetIsle(
  ctx: CanvasRenderingContext2D,
  view: IsoView,
  isle: Isle,
  coins: readonly number[],
  drop: number,
  dropOn: number,
): void {
  const { x, y } = isle;
  // The safe at the back
  isoBox(ctx, view, x - 10, y - 19, 4, 20, 11, 15, SAFE);
  isoFill(ctx, view, 'rgba(255, 255, 255, 0.08)', faceLeft(y - 8, x - 8, x + 8, 6, 17));
  const dial = isoPoint(view, x - 2, y - 8, 11.5);
  fillDisc(ctx, css(GOLD), dial.x, dial.y, 4);
  fillDisc(ctx, '#33424a', dial.x, dial.y, 2.2);
  strokeLine(ctx, css(GOLD), 1.4, dial.x, dial.y, dial.x + 2.8, dial.y - 2.2);
  const handle = isoPoint(view, x + 5, y - 8, 11.5);
  strokeLine(ctx, '#aab7bd', 2, handle.x, handle.y - 4, handle.x, handle.y + 4);

  // Three stacks that climb like a chart
  for (const [i, count] of coins.entries()) {
    const sx = x - 12 + i * 11.5;
    const sy = y + 1 + (i === 1 ? 2 : 0);
    for (let k = 0; k < count; k += 1) {
      isoCylinder(ctx, view, sx, sy, 4 + k * 1.7, 4.3, 1.7, k % 2 === 0 ? COIN : COIN_DARK);
    }
    if (i === dropOn && drop < 1) {
      // The newest coin falls onto its stack
      const fall = (1 - drop) * (1 - drop) * 26;
      isoCylinder(ctx, view, sx, sy, 4 + count * 1.7 + fall, 4.3, 1.7, COIN);
    }
    const top = isoPoint(view, sx, sy, 4 + count * 1.7);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
    ctx.beginPath();
    ctx.ellipse(top.x - 2, top.y - 0.6, 4.4, 1.3, -0.2, 0, Math.PI * 2);
    ctx.fill();
  }
}

/** Offsets from the island's centre, width, depth and height; far ones first. */
const TOWERS = [
  [-6, -15, 12, 12, 30],
  [-5, 3, 9, 9, 14],
  [9, -10, 10, 10, 21],
  [7, 5, 12, 10, 8],
] as const;

function drawCityIsle(
  ctx: CanvasRenderingContext2D,
  view: IsoView,
  isle: Isle,
  beat: number,
  now: number,
): void {
  for (const [index, [ox, oy, w, d, h]] of TOWERS.entries()) {
    const x = isle.x + ox;
    const y = isle.y + oy;
    isoBox(ctx, view, x, y, 4, w, d, h, index % 2 === 0 ? STEEL : GRAPHITE);
    // Windows: every lit one on a face is one path
    for (const side of [0, 1]) {
      ctx.beginPath();
      const across = side === 0 ? w : d;
      for (let col = 0; col * 3 + 3.2 < across; col += 1) {
        for (let row = 0; row * 4 + 5 < h; row += 1) {
          const key = index * 31 + col * 7 + row * 13 + side * 5;
          const flicker = Math.floor(now * 0.6 + key * 0.37) % 9 === 0;
          if (key % 5 < 2 || flicker) {
            continue;
          }
          const z = 6 + row * 4;
          const quad =
            side === 0
              ? faceLeft(y + d, x + 1.4 + col * 3, x + 3.2 + col * 3, z, z + 2.4)
              : faceRight(x + w, y + 1.4 + col * 3, y + 3.2 + col * 3, z, z + 2.4);
          for (const [i, [px, py, pz]] of quad.entries()) {
            const spot = isoPoint(view, px, py, pz);
            if (i === 0) {
              ctx.moveTo(spot.x, spot.y);
            } else {
              ctx.lineTo(spot.x, spot.y);
            }
          }
          ctx.closePath();
        }
      }
      ctx.fillStyle = css(ORANGE, (side === 0 ? 0.85 : 0.5) + beat * 0.15);
      ctx.fill();
    }
  }
  // A cooling fan on the tallest roof
  const fx = isle.x;
  const fy = isle.y - 9;
  isoDisc(ctx, view, '#0b1512', fx, fy, 34.2, 4.4);
  const hub = isoPoint(view, fx, fy, 34.2);
  const spin = now * (3 + beat * 14);
  ctx.strokeStyle = css(ORANGE);
  ctx.lineWidth = 2;
  ctx.lineCap = 'round';
  ctx.beginPath();
  for (let blade = 0; blade < 4; blade += 1) {
    const angle = spin + (blade * Math.PI) / 2;
    const tip = isoPoint(view, fx + Math.cos(angle) * 3.6, fy + Math.sin(angle) * 3.6, 34.2);
    ctx.moveTo(hub.x, hub.y);
    ctx.lineTo(tip.x, tip.y);
  }
  ctx.stroke();
}

function drawGate(ctx: CanvasRenderingContext2D, view: IsoView, veil: number, snap: number): void {
  const y = GATE_Y;
  isoFill(
    ctx,
    view,
    css(TEAL, 0.1 + veil * 0.45),
    faceLeft(y + 1.2, HUB.x - 4.6, HUB.x + 4.6, 4, 16),
  );
  isoBox(ctx, view, HUB.x - 7.6, y, 4, 3, 2.6, 12, STONE);
  isoBox(ctx, view, HUB.x + 4.6, y, 4, 3, 2.6, 12, STONE);
  isoBox(ctx, view, HUB.x - 8.6, y - 0.5, 16, 17.2, 3.6, 4, DECK);
  const crest = isoPoint(view, HUB.x, y + 3.1, 19.5);
  drawPadlock(ctx, crest.x, crest.y, 1 + snap * 0.5, 1 - snap * 0.9);
}

function panned(gazeX: number, gazeY: number): IsoView {
  return { ...VIEW, x: VIEW.x - gazeX * 9, y: VIEW.y - gazeY * 5 };
}

/** Which island is under a screen point, or -1; the landmarks stand taller than their ground. */
function isleUnder(
  view: IsoView,
  point: { readonly x: number; readonly y: number } | null,
): number {
  if (!point) {
    return -1;
  }
  for (const lift of [0, 24]) {
    const floor = isoFloor(view, point.x, point.y + lift);
    const hit = ISLES.findIndex(
      (isle) =>
        Math.abs(floor.x - isle.x) <= ISLE / 2 + 2 && Math.abs(floor.y - isle.y) <= ISLE / 2 + 2,
    );
    if (hit !== -1) {
      return hit;
    }
  }
  return -1;
}

type Origin = 'sea' | 'pier' | 'hub';

interface Walker {
  readonly route: Route;
  readonly length: number;
  /** How far along its route the gate stands. */
  readonly gate: number;
  readonly isle: number;
  readonly speed: number;
  along: number;
  sealed: boolean;
}

interface Pending {
  readonly at: number;
  readonly isle: number;
  readonly from: Origin;
}

const TLS_SECONDS = 5.5;
const MOST_WALKERS = 28;

function build({ density, gaze }: Stage): Scene {
  const sea = paintSea(density);
  const tealGlow = paintGlow(density, 24, TEAL);
  const warmGlow = paintGlow(density, 24, WARM);
  const goldGlow = paintGlow(density, 44, GOLD);
  const accentGlows = ISLES.map((isle) => paintGlow(density, 52, isle.accent));
  const lamps = ARMS.map(([x0, y0, x1, y1]) => lampsOn(x0, y0, x1, y1));
  const random = seeded(606);
  const glints = Array.from({ length: 18 }, () => ({
    x: random() * DEMO_W,
    y: random() * DEMO_H,
    length: 6 + random() * 12,
    phase: random() * 6.3,
  }));

  let maze = buildMaze(11);
  let mazeSeed = 11;
  let mazeAt = -100;
  let swapped = true;
  let tlsAt = -100;
  let veilAt = -100;
  let beam = 0.6;
  let spawnIn = 0.2;
  let turn = 0;
  let seaTurn = 0;
  let hover = -1;
  let dropAt = -100;
  let dropOn = 0;
  const walkers: Walker[] = [];
  const queue: Pending[] = [];
  const beats = [-100, -100, -100];
  const coins = [3, 5, 8];
  const splashes: { x: number; y: number; at: number }[] = [];

  function send(index: number, from: Origin): void {
    const isle = ISLES[index];
    if (!isle || walkers.length >= MOST_WALKERS) {
      return;
    }
    if (from === 'hub') {
      const route: Route = [DOOR, ...isle.way];
      walkers.push({
        route,
        length: routeLength(route),
        gate: 0,
        isle: index,
        speed: 42,
        along: 0,
        sealed: true,
      });
      return;
    }
    const start = SEA_STARTS[seaTurn % SEA_STARTS.length];
    seaTurn += 1;
    const inbound: Route = [
      ...(from === 'sea' && start ? [start] : []),
      PIER,
      ...maze.path,
      [HUB.x, MAZE.y - 5],
      [HUB.x, GATE_Y + 1],
    ];
    const route: Route = [...inbound, DOOR, ...isle.way];
    walkers.push({
      route,
      length: routeLength(route),
      gate: routeLength(inbound),
      isle: index,
      speed: 36 + (seaTurn % 3) * 4,
      along: 0,
      sealed: false,
    });
  }

  function nextIsle(): number {
    if (hover !== -1) {
      return hover;
    }
    turn += 1;
    return turn % ISLES.length;
  }

  function arrive(index: number, now: number): void {
    beats[index] = now;
    if (index === 1) {
      dropOn = (dropOn + 1) % coins.length;
      dropAt = now;
      const count = (coins[dropOn] ?? 0) + 1;
      coins[dropOn] = count > 11 ? 2 + dropOn * 2 : count;
    }
  }

  function drawWalkers(
    ctx: CanvasRenderingContext2D,
    view: IsoView,
    now: number,
    low: number,
    high: number,
  ): void {
    const armed = now - tlsAt < TLS_SECONDS;
    for (const walker of walkers) {
      const at = routePoint(walker.route, walker.along);
      const depth = at.x + at.y;
      if (depth < low || depth >= high) {
        continue;
      }
      const atSea = !walker.sealed && at.y > MAZE.y + CELLS * CELL + 6;
      const sealed = walker.sealed || armed;
      const bob = Math.sin(now * 5 + walker.gate + walker.along * 0.2) * 0.6;
      const spot = isoPoint(view, at.x, at.y, (atSea ? 2.5 : 7) + bob);
      const ground = isoPoint(view, at.x, at.y, atSea ? 0 : 4);
      ctx.fillStyle = 'rgba(0, 12, 10, 0.4)';
      ctx.beginPath();
      ctx.ellipse(ground.x, ground.y, 3.4, 1.5, 0, 0, Math.PI * 2);
      ctx.fill();
      for (const back of [7, 3.5]) {
        const tail = routePoint(walker.route, walker.along - back);
        const trail = isoPoint(view, tail.x, tail.y, atSea ? 2.5 : 7);
        fillDisc(
          ctx,
          css(sealed ? TEAL : WARM, back > 5 ? 0.25 : 0.45),
          trail.x,
          trail.y,
          back > 5 ? 1.4 : 2,
        );
      }
      drawGlow(ctx, sealed ? tealGlow : warmGlow, spot.x, spot.y, 15, 1);
      fillDisc(ctx, sealed ? '#e2fff8' : '#fff4dc', spot.x, spot.y, 2.7);
      if (sealed) {
        ctx.strokeStyle = css(TEAL, 0.9);
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(spot.x, spot.y, 4.8, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
  }

  // People are already on the road when the card is first seen
  for (let i = 0; i < 8; i += 1) {
    send(i % ISLES.length, 'sea');
    const walker = walkers.at(-1);
    if (walker) {
      walker.along = (walker.length * (i + 0.6)) / 8.4;
      walker.sealed = walker.along >= walker.gate;
    }
  }

  return {
    step(dt, now): void {
      const view = panned(gaze.x, gaze.y);
      hover = isleUnder(view, gaze.point);
      const aimed = ISLES[hover];
      if (aimed) {
        const want = Math.atan2(aimed.y - HUB.y, aimed.x - HUB.x);
        const gap = Math.atan2(Math.sin(want - beam), Math.cos(want - beam));
        beam += gap * (1 - Math.exp(-dt * 6));
      } else {
        beam += dt * 0.55;
      }

      const sinceMaze = now - mazeAt;
      if (!swapped && sinceMaze > 0.35) {
        mazeSeed += 1;
        maze = buildMaze(mazeSeed);
        swapped = true;
      }

      spawnIn -= dt;
      if (spawnIn <= 0 && sinceMaze > 1) {
        spawnIn = now - tlsAt < TLS_SECONDS ? 0.55 : 1.15;
        send(nextIsle(), 'sea');
      }
      for (let i = queue.length - 1; i >= 0; i -= 1) {
        const pending = queue[i];
        if (pending && now >= pending.at) {
          queue.splice(i, 1);
          send(pending.isle, pending.from);
        }
      }

      for (let i = walkers.length - 1; i >= 0; i -= 1) {
        const walker = walkers[i];
        if (!walker) {
          continue;
        }
        walker.along += walker.speed * dt;
        if (!walker.sealed && walker.along >= walker.gate) {
          walker.sealed = true;
          veilAt = now;
        }
        if (walker.along >= walker.length) {
          arrive(walker.isle, now);
          walkers.splice(i, 1);
        }
      }
      while (splashes.length > 0 && now - (splashes[0]?.at ?? now) > 1.2) {
        splashes.shift();
      }
    },

    draw(ctx, now): void {
      const view = panned(gaze.x, gaze.y);
      const panX = view.x - VIEW.x;
      const panY = view.y - VIEW.y;
      const sinceTls = now - tlsAt;
      const armed = sinceTls < TLS_SECONDS;
      drawLayer(ctx, sea, SEA.x + panX, SEA.y + panY);

      for (const glint of glints) {
        const shine = Math.sin(now * 1.3 + glint.phase);
        if (shine > 0) {
          ctx.fillStyle = `rgba(190, 255, 235, ${shine * 0.26})`;
          ctx.fillRect(glint.x + panX, glint.y + panY, glint.length, 1.2);
        }
      }

      // A boat out on the moon's road
      const boat = isoPoint(view, 214 + Math.sin(now * 0.11) * 10, 40 + Math.cos(now * 0.08) * 26);
      const rock = Math.sin(now * 1.7) * 0.06;
      ctx.save();
      ctx.translate(boat.x, boat.y);
      ctx.rotate(rock);
      ctx.fillStyle = 'rgba(190, 255, 235, 0.18)';
      ctx.fillRect(-16, 2, 30, 1.2);
      fillPoly(ctx, '#0b2420', [-11, -3, 11, -3, 7, 3, -8, 3]);
      fillPoly(ctx, '#d8efe7', [-1, -5, -1, -24, 9, -6]);
      fillPoly(ctx, '#9fc4b8', [-3, -5, -3, -19, -10, -6]);
      ctx.restore();
      drawGlow(ctx, warmGlow, boat.x + 8, boat.y - 5, 9, 0.8);

      // Buoys
      for (const [index, [bx, by]] of (
        [
          [150, 172],
          [222, 100],
          [26, 14],
        ] as const
      ).entries()) {
        const bob = Math.sin(now * 1.6 + index * 2) * 0.5;
        isoCylinder(ctx, view, bx, by, bob - 0.5, 1.7, 4, PACK);
        const light = isoPoint(view, bx, by, 5.4 + bob);
        const blink = Math.sin(now * 2.2 + index * 2.1) > 0.55 ? 1 : 0.15;
        fillDisc(ctx, css(WARM, 0.4 + blink * 0.6), light.x, light.y, 1.4);
        drawGlow(ctx, warmGlow, light.x, light.y, 10, blink * 0.8);
      }

      // The island being pointed at stands in its own light
      for (const [index, isle] of ISLES.entries()) {
        const beat = pulse(now, beats[index] ?? -100, 0.9);
        const glow = (index === hover ? 0.55 : 0.12) + beat * 0.5;
        const centre = isoPoint(view, isle.x, isle.y, 4);
        drawGlow(ctx, accentGlows[index] ?? null, centre.x, centre.y, 86, glow);
      }

      const cards = ISLES[0];
      const savings = ISLES[1];
      const city = ISLES[2];
      if (savings) {
        drawBudgetIsle(ctx, view, savings, coins, clamp((now - dropAt) / 0.4, 0, 1), dropOn);
      }
      if (cards) {
        drawCardIsle(ctx, view, cards, pulse(now, beats[0] ?? -100, 0.5), now);
      }
      drawWalkers(ctx, view, now, -1000, TOWER_DEPTH);
      drawTower(ctx, view, armed ? 1 : 0.4);
      drawWalkers(ctx, view, now, TOWER_DEPTH, GATE_DEPTH);
      drawGate(
        ctx,
        view,
        Math.max(pulse(now, veilAt, 0.5), armed ? 0.5 : 0),
        pulse(now, tlsAt, 0.6),
      );

      // The labyrinth: the solved way lit on the floor, then the hedges
      const sinceMaze = now - mazeAt;
      const lit = sinceMaze < 8 ? Math.floor((sinceMaze - 0.85) * 26) : 0;
      if (lit > 0) {
        const fade = clamp((8 - sinceMaze) / 1.5, 0, 1);
        ctx.beginPath();
        for (const [index, [cx, cy]] of maze.path.entries()) {
          if (index >= lit) {
            break;
          }
          const half = CELL / 2 - 1.2;
          const corners = [
            [cx - half, cy - half],
            [cx + half, cy - half],
            [cx + half, cy + half],
            [cx - half, cy + half],
          ] as const;
          for (const [i, [px, py]] of corners.entries()) {
            const spot = isoPoint(view, px, py, 4.1);
            if (i === 0) {
              ctx.moveTo(spot.x, spot.y);
            } else {
              ctx.lineTo(spot.x, spot.y);
            }
          }
          ctx.closePath();
        }
        ctx.fillStyle = css(TEAL, 0.42 * fade);
        ctx.fill();
        const head = maze.path[Math.min(lit, maze.path.length) - 1];
        if (head && lit <= maze.path.length + 6) {
          const spot = isoPoint(view, head[0], head[1], 6);
          drawGlow(ctx, tealGlow, spot.x, spot.y, 22, 1);
        }
      }
      const rise =
        sinceMaze < 0.35
          ? 1 - sinceMaze / 0.35
          : sinceMaze < 0.9
            ? easeOutBack((sinceMaze - 0.35) / 0.55)
            : 1;
      if (rise > 0.04) {
        for (const [x, y, w, d] of maze.walls) {
          isoBox(ctx, view, x, y, 4, w, d, 3.6 * rise, HEDGE);
        }
      }
      drawWalkers(ctx, view, now, GATE_DEPTH, 1000);
      if (city) {
        drawCityIsle(ctx, view, city, pulse(now, beats[2] ?? -100, 1.2), now);
      }

      // Causeway lamps: one in four idles, all of them chase outwards while the seal is fresh
      for (const row of lamps) {
        for (const [index, [lx, ly]] of row.entries()) {
          const step = Math.floor(index / 2);
          const phase = armed ? step - sinceTls * 9 : step - now * 1.6;
          const on = (((phase % 4) + 4) % 4 < (armed ? 1.6 : 1) ? 1 : 0) * (armed ? 1 : 0.5);
          if (on > 0) {
            const spot = isoPoint(view, lx, ly, 5);
            fillDisc(ctx, css(TEAL, on), spot.x, spot.y, 1.5);
            if (armed) {
              drawGlow(ctx, tealGlow, spot.x, spot.y, 7, 0.7);
            }
          }
        }
      }

      // The lighthouse beam, sweeping or held on the island being pointed at
      const lamp = isoPoint(view, HUB.x, HUB.y, 49);
      const reach = 128;
      const spread = 0.16;
      const left = isoPoint(
        view,
        HUB.x + Math.cos(beam - spread) * reach,
        HUB.y + Math.sin(beam - spread) * reach,
      );
      const right = isoPoint(
        view,
        HUB.x + Math.cos(beam + spread) * reach,
        HUB.y + Math.sin(beam + spread) * reach,
      );
      const far = isoPoint(view, HUB.x + Math.cos(beam) * reach, HUB.y + Math.sin(beam) * reach);
      const light = ctx.createLinearGradient(lamp.x, lamp.y, far.x, far.y);
      light.addColorStop(0, css(armed ? GOLD : WARM, 0.5));
      light.addColorStop(1, css(armed ? GOLD : WARM, 0));
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      fillPoly(ctx, light, [lamp.x, lamp.y, left.x, left.y, right.x, right.y]);
      ctx.restore();
      drawGlow(ctx, armed ? goldGlow : warmGlow, lamp.x, lamp.y, armed ? 40 : 26, 0.9);

      // Rings: the seal going out from the gate, arrivals, and taps on the water
      if (sinceTls < 1.3) {
        const t = sinceTls / 1.3;
        isoRing(ctx, view, css(GOLD, (1 - t) * 0.9), 2.4, HUB.x, GATE_Y, 4, 8 + t * 120);
        isoRing(ctx, view, css(TEAL, (1 - t) * 0.6), 1.4, HUB.x, GATE_Y, 4, 4 + t * 92);
        const gate = isoPoint(view, HUB.x, GATE_Y, 18);
        drawGlow(ctx, goldGlow, gate.x, gate.y, 44, 1 - t);
      }
      for (const [index, isle] of ISLES.entries()) {
        const since = now - (beats[index] ?? -100);
        if (since < 0.8) {
          const t = since / 0.8;
          isoRing(ctx, view, css(isle.accent, 1 - t), 1.6, isle.x, isle.y, 4, 6 + t * 26);
        }
      }
      for (const splash of splashes) {
        const t = (now - splash.at) / 1.2;
        isoRing(ctx, view, css(TEAL, (1 - t) * 0.7), 1.3, splash.x, splash.y, 0, 2 + t * 14);
      }
    },

    click(x, y, now): void {
      const view = panned(gaze.x, gaze.y);
      const hit = isleUnder(view, { x, y });
      if (hit !== -1) {
        for (let i = 0; i < 3; i += 1) {
          queue.push({ at: now + i * 0.22, isle: hit, from: 'hub' });
        }
        return;
      }
      const floor = isoFloor(view, x, y);
      splashes.push({ x: floor.x, y: floor.y, at: now });
      send(nextIsle(), 'sea');
    },

    move(index, now): void {
      if (index === 0) {
        // Auto-TLS Route: the lock snaps shut and everyone on the road is sealed and sent on
        tlsAt = now;
        for (const walker of walkers) {
          walker.sealed = true;
        }
        for (let i = 0; i < 6; i += 1) {
          queue.push({ at: now + 0.3 + i * 0.3, isle: i % ISLES.length, from: 'hub' });
        }
        return;
      }
      // Maze Navigate: the hedges sink, a new labyrinth rises, and its one way through lights up
      mazeAt = now;
      swapped = false;
      for (let i = walkers.length - 1; i >= 0; i -= 1) {
        if (!(walkers[i]?.sealed ?? true)) {
          walkers.splice(i, 1);
        }
      }
      for (let i = 0; i < 7; i += 1) {
        queue.push({ at: now + 1.5 + i * 0.3, isle: i % ISLES.length, from: 'pier' });
      }
    },
  };
}

export const createKnodeHubScene = stageScene(build);
