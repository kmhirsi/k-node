/**
 * Rust CPU Sim: the processor as a brass marble machine. Marbles leave the hopper in program
 * order, two a cycle, and run down tracks of different lengths, so they finish out of order. The
 * rack on the right holds a place for each one and lets them go strictly in order. An escapement
 * beats the two halves of every cycle, propagate then latch, and a paper tape prints the schedule.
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
  lerp,
  mix,
  paintGlow,
  paintLayer,
  rgb,
  roundedRect,
  routeLength,
  routePoint,
  scatter,
  smoothstep,
  stageScene,
  strokeLine,
} from './artKit';
import { DEMO_H, DEMO_W } from './surface';

/** How many instructions can be in flight, and how many may enter or leave in one cycle. */
export const ROB_SIZE = 8;
export const WIDTH = 2;
/** How many cycles an instruction spends on each of the three tracks. */
const TRACK_STEPS = [2, 3, 5] as const;

interface RobSlot {
  readonly id: number;
  readonly track: number;
  readonly step: number;
  readonly done: boolean;
}

/** The whole machine between two cycles. The reorder buffer holds ids retired..next-1, in order. */
export interface Schedule {
  readonly cycle: number;
  readonly next: number;
  readonly retired: number;
  readonly rob: readonly RobSlot[];
}

export function createSchedule(): Schedule {
  return { cycle: 0, next: 0, retired: 0, rob: [] };
}

/**
 * One clock cycle. Everything is decided from the state as it stands (propagate) and takes effect
 * together (latch): up to WIDTH finished instructions leave from the head, in order; every other
 * one moves a step along its track, or is written back once it has run it; and up to WIDTH new
 * ones are dispatched into whatever room the reorder buffer had.
 */
export function stepSchedule(now: Schedule, pick: (id: number) => number): Schedule {
  let commits = 0;
  while (commits < WIDTH && now.rob[commits]?.done === true) {
    commits += 1;
  }
  const rob: RobSlot[] = [];
  for (const slot of now.rob.slice(commits)) {
    if (slot.done) {
      rob.push(slot);
    } else if (slot.step < (TRACK_STEPS[slot.track] ?? 1)) {
      rob.push({ id: slot.id, track: slot.track, step: slot.step + 1, done: false });
    } else {
      rob.push({ id: slot.id, track: slot.track, step: slot.step, done: true });
    }
  }
  const room = Math.min(WIDTH, ROB_SIZE - now.rob.length);
  const taken: number[] = [];
  let next = now.next;
  for (let fresh = 0; fresh < room; fresh += 1) {
    let track = pick(next);
    if (taken.includes(track) || TRACK_STEPS[track] === undefined) {
      // One instruction enters a track per cycle
      track = TRACK_STEPS.findIndex((_, index) => !taken.includes(index));
    }
    taken.push(track);
    rob.push({ id: next, track, step: 0, done: false });
    next += 1;
  }
  return { cycle: now.cycle + 1, next, retired: now.retired + commits, rob };
}

const BRASS: Rgb = rgb('#d9a441');
const BRASS_LIGHT: Rgb = rgb('#ffe29a');
const BRASS_DARK: Rgb = rgb('#8a5a1e');
const DARK: Rgb = [30, 12, 6];
const AMBER: Rgb = rgb('#ffb347');
const STEAM: Rgb = rgb('#e6f4ff');
/** Marble colours run in program order, so the order they leave in can be read off as a spectrum. */
const MARBLES: readonly Rgb[] = [
  '#ffe07a',
  '#ffb44d',
  '#ff8a3c',
  '#f2603d',
  '#e2477c',
  '#b85ccb',
  '#6f82ea',
  '#48bcdc',
].map((hex) => rgb(hex));
const INKS = MARBLES.map((colour) => css(mix(colour, DARK, 0.22)));
const FAINT_INKS = MARBLES.map((colour) => css(mix(colour, DARK, 0.22), 0.62));

const PAD = 12;
const R = 8;
const HOPPER = { x: 100, y: 90, gap: 17.5, shown: 6 } as const;
const TRACKS: readonly Route[] = [
  [
    [156, 44],
    [300, 55],
    [452, 66],
  ],
  [
    [156, 92],
    [300, 103],
    [452, 114],
  ],
  [
    [156, 140],
    [432, 152],
    [446, 161],
    [432, 170],
    [178, 180],
    [164, 189],
    [178, 198],
    [452, 212],
  ],
];
const TRACK_LENGTHS = TRACKS.map((route) => routeLength(route));
const CUP = { x: 648, y: 150, gap: 22, tilt: 0.9 } as const;
const TRAY = { x: 488, y: 236, gap: 21, shown: 8 } as const;
const WHEEL = { x: 590, y: 66, r: 26, teeth: 12 } as const;
const PIVOT = { x: 590, y: 30 } as const;
const LAMPS = [512, 534] as const;
const PRINT_X = 452;
const COL = 13;
const ROW_Y = 275;
const ROW_GAP = 6.3;
const MAX_COLS = 38;
const PERIOD = 1;
const RUSH_PERIOD = 0.3;

type PlaceKind = 'hopper' | 'track' | 'cup' | 'tray' | 'gone';

/** Where a marble is: `index` is its place in a row, or its step along a track. */
interface Place {
  readonly kind: PlaceKind;
  readonly index: number;
  readonly track: number;
}

interface Spot {
  readonly x: number;
  readonly y: number;
}

function placeOf(state: Schedule, id: number): Place {
  if (id >= state.next) {
    return { kind: 'hopper', index: Math.min(HOPPER.shown, id - state.next), track: 0 };
  }
  if (id < state.retired) {
    const index = id - (state.retired - TRAY.shown);
    return { kind: index >= 0 ? 'tray' : 'gone', index, track: 0 };
  }
  const index = id - state.retired;
  const slot = state.rob[index];
  if (!slot || slot.done) {
    return { kind: 'cup', index, track: 0 };
  }
  return { kind: 'track', index: slot.step, track: slot.track };
}

function cupSpot(index: number): Spot {
  return { x: CUP.x - index * CUP.gap, y: CUP.y - index * CUP.tilt };
}

function onTrack(track: number, step: number): Spot {
  const route = TRACKS[track] ?? [];
  return routePoint(route, ((TRACK_LENGTHS[track] ?? 0) * step) / (TRACK_STEPS[track] ?? 1));
}

function spotOf(place: Place): Spot {
  switch (place.kind) {
    case 'hopper': {
      return { x: HOPPER.x, y: HOPPER.y - place.index * HOPPER.gap };
    }
    case 'track': {
      return onTrack(place.track, place.index);
    }
    case 'cup': {
      return cupSpot(place.index);
    }
    case 'tray': {
      return {
        x: TRAY.x + place.index * TRAY.gap,
        y: TRAY.y + (TRAY.shown - 1 - place.index) * 0.5,
      };
    }
    default: {
      return { x: TRAY.x - 14, y: TRAY.y + 22 };
    }
  }
}

/** The point a marble has reached, `u` of the way from one place to the next. */
function between(from: Place, to: Place, u: number): Spot {
  if (from.kind === 'track' && to.kind === 'track' && from.track === to.track) {
    return onTrack(from.track, lerp(from.index, to.index, u));
  }
  const a = spotOf(from);
  const b = spotOf(to);
  if (from.kind === 'cup' && to.kind === 'tray') {
    // Down the chute at the head of the rack and along the tray
    const chute: Route = [
      [a.x, a.y],
      [669, 162],
      [670, 216],
      [656, 233],
      [b.x, b.y],
    ];
    return routePoint(chute, routeLength(chute) * u);
  }
  const tossed =
    from.kind === 'hopper' && to.kind === 'track'
      ? 14
      : from.kind === 'track' && to.kind === 'cup'
        ? 34
        : 0;
  return { x: lerp(a.x, b.x, u), y: lerp(a.y, b.y, u) - Math.sin(u * Math.PI) * tossed };
}

function sameSpot(a: Place, b: Place): boolean {
  return a.kind === b.kind && a.index === b.index && a.track === b.track;
}

function traceGear(
  ctx: CanvasRenderingContext2D,
  radius: number,
  teeth: number,
  depth: number,
): void {
  const half = Math.PI / teeth;
  ctx.beginPath();
  for (let tooth = 0; tooth < teeth; tooth += 1) {
    const angle = (tooth / teeth) * Math.PI * 2;
    for (const [turn, reach] of [
      [-0.5, radius - depth],
      [-0.3, radius],
      [0.3, radius],
      [0.5, radius - depth],
    ] as const) {
      ctx.lineTo(Math.cos(angle + turn * half) * reach, Math.sin(angle + turn * half) * reach);
    }
  }
  ctx.closePath();
}

function paintGear(density: number, radius: number, teeth: number, body: string): Layer | null {
  return paintLayer(density, radius * 2 + 4, radius * 2 + 4, (ctx) => {
    ctx.translate(radius + 2, radius + 2);
    traceGear(ctx, radius, teeth, radius * 0.16);
    ctx.fillStyle = body;
    ctx.fill();
    fillDisc(ctx, 'rgba(0, 0, 0, 0.3)', 0, 0, radius * 0.66);
    for (let spoke = 0; spoke < 5; spoke += 1) {
      const angle = (spoke / 5) * Math.PI * 2;
      strokeLine(
        ctx,
        body,
        radius * 0.16,
        0,
        0,
        Math.cos(angle) * radius * 0.7,
        Math.sin(angle) * radius * 0.7,
      );
    }
    fillDisc(ctx, body, 0, 0, radius * 0.24);
    fillDisc(ctx, 'rgba(0, 0, 0, 0.45)', 0, 0, radius * 0.09);
  });
}

/** The escape wheel: a ring of raked teeth for the anchor to catch. */
function paintEscapeWheel(density: number): Layer | null {
  const size = WHEEL.r * 2 + 4;
  return paintLayer(density, size, size, (ctx) => {
    ctx.translate(size / 2, size / 2);
    ctx.beginPath();
    for (let tooth = 0; tooth < WHEEL.teeth; tooth += 1) {
      const angle = (tooth / WHEEL.teeth) * Math.PI * 2;
      const next = ((tooth + 0.82) / WHEEL.teeth) * Math.PI * 2;
      ctx.lineTo(Math.cos(angle) * WHEEL.r, Math.sin(angle) * WHEEL.r);
      ctx.lineTo(Math.cos(next) * (WHEEL.r - 7), Math.sin(next) * (WHEEL.r - 7));
    }
    ctx.closePath();
    ctx.fillStyle = css(BRASS);
    ctx.fill();
    fillDisc(ctx, '#3a1c0c', 0, 0, WHEEL.r - 11);
    for (let spoke = 0; spoke < 4; spoke += 1) {
      const angle = (spoke / 4) * Math.PI * 2;
      strokeLine(
        ctx,
        css(BRASS),
        3,
        0,
        0,
        Math.cos(angle) * (WHEEL.r - 9),
        Math.sin(angle) * (WHEEL.r - 9),
      );
    }
    fillDisc(ctx, css(BRASS_LIGHT), 0, 0, 4.6);
    fillDisc(ctx, '#3a1c0c', 0, 0, 1.8);
  });
}

function paintWall(density: number): Layer | null {
  return paintLayer(density, DEMO_W + PAD * 2, DEMO_H + PAD * 2, (ctx) => {
    ctx.translate(PAD, PAD);
    ctx.fillStyle = fadeDown(ctx, 0, DEMO_H, [
      [0, '#431807'],
      [0.55, '#5e230c'],
      [1, '#210b04'],
    ]);
    ctx.fillRect(-PAD, -PAD, DEMO_W + PAD * 2, DEMO_H + PAD * 2);
    const lamp = ctx.createRadialGradient(150, -30, 20, 150, -30, 420);
    lamp.addColorStop(0, 'rgba(255, 196, 120, 0.42)');
    lamp.addColorStop(1, 'rgba(255, 196, 120, 0)');
    ctx.fillStyle = lamp;
    ctx.fillRect(-PAD, -PAD, DEMO_W + PAD * 2, DEMO_H + PAD * 2);
    // Boiler plate: seams and rivets
    for (const y of [84, 172]) {
      ctx.fillStyle = 'rgba(20, 6, 2, 0.22)';
      ctx.fillRect(-PAD, y, DEMO_W + PAD * 2, 2);
      for (let rivet = 0; rivet < 20; rivet += 1) {
        fillDisc(ctx, 'rgba(255, 190, 120, 0.12)', 10 + rivet * 36, y - 7, 2.2);
      }
    }
    // Great wheels of some larger engine, far behind
    for (const [x, y, radius, teeth] of [
      [44, 286, 130, 22],
      [668, 4, 96, 18],
    ] as const) {
      ctx.save();
      ctx.translate(x, y);
      traceGear(ctx, radius, teeth, 13);
      ctx.fillStyle = 'rgba(26, 8, 2, 0.34)';
      ctx.fill();
      ctx.restore();
      fillDisc(ctx, 'rgba(90, 32, 10, 0.5)', x, y, radius * 0.6);
    }
  });
}

function strokeRoute(
  ctx: CanvasRenderingContext2D,
  route: Route,
  colour: string,
  width: number,
  lift = 0,
): void {
  ctx.strokeStyle = colour;
  ctx.lineWidth = width;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.beginPath();
  for (const [x, y] of route) {
    ctx.lineTo(x, y - lift);
  }
  ctx.stroke();
}

/** A channel a marble runs in: brass walls, a dark bed, light along the top edge. */
function paintChannel(ctx: CanvasRenderingContext2D, route: Route): void {
  strokeRoute(ctx, route, css(BRASS_DARK), 23);
  strokeRoute(ctx, route, '#c8923a', 20.4);
  strokeRoute(ctx, route, '#3a1a0b', 16.6);
  strokeRoute(ctx, route, 'rgba(255, 226, 154, 0.55)', 1.2, 10.4);
}

function paintWorks(density: number): Layer | null {
  return paintLayer(density, DEMO_W + PAD * 2, DEMO_H + PAD * 2, (ctx) => {
    ctx.translate(PAD, PAD);
    // The frame: posts on a bed
    for (const x of [200, 316, 420]) {
      strokeLine(ctx, '#4a2810', 4.5, x, 34, x, 246);
      strokeLine(ctx, 'rgba(255, 214, 140, 0.3)', 1, x - 1.3, 34, x - 1.3, 246);
    }
    roundedRect(ctx, 58, 243, 400, 13, 3);
    ctx.fillStyle = '#2b1710';
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 214, 140, 0.35)';
    ctx.fillRect(62, 244, 392, 1.4);
    ctx.fillStyle = fadeDown(ctx, 248, DEMO_H, [
      [0, '#3a1c0e'],
      [1, '#170905'],
    ]);
    ctx.fillRect(PRINT_X, 250, DEMO_W + PAD - PRINT_X, DEMO_H);
    ctx.fillStyle = css(BRASS);
    ctx.fillRect(PRINT_X, 250, DEMO_W + PAD - PRINT_X, 2.5);
    for (let rivet = 0; rivet < 9; rivet += 1) {
      fillDisc(ctx, css(BRASS_DARK), 508 + rivet * 22, 264, 2.2);
      fillDisc(ctx, css(BRASS_LIGHT, 0.6), 507.4 + rivet * 22, 263.4, 0.9);
    }

    // The paper tape the schedule is printed on
    ctx.fillStyle = 'rgba(0, 0, 0, 0.4)';
    ctx.fillRect(-PAD, 267, PRINT_X + PAD, 70);
    ctx.fillStyle = fadeDown(ctx, 262, 332, [
      [0, '#f7ecd3'],
      [1, '#e3d1aa'],
    ]);
    ctx.fillRect(-PAD, 262, PRINT_X + PAD, 70);
    const slot = ctx.createLinearGradient(PRINT_X - 30, 0, PRINT_X, 0);
    slot.addColorStop(0, 'rgba(40, 16, 6, 0)');
    slot.addColorStop(1, 'rgba(40, 16, 6, 0.5)');
    ctx.fillStyle = slot;
    ctx.fillRect(PRINT_X - 30, 262, 30, 70);

    // The three tracks, and a rest for every cycle a marble spends on them
    for (const [track, route] of TRACKS.entries()) {
      paintChannel(ctx, route);
      for (let step = 0; step <= (TRACK_STEPS[track] ?? 1); step += 1) {
        const rest = onTrack(track, step);
        ctx.strokeStyle = 'rgba(255, 214, 140, 0.42)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(rest.x, rest.y, R + 1.4, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    // The hopper, and the wires that guide a marble to its track
    ctx.fillStyle = 'rgba(255, 226, 180, 0.11)';
    ctx.fillRect(HOPPER.x - 11.5, -PAD, 23, HOPPER.y + 10 + PAD);
    for (const side of [-11.5, 11.5]) {
      strokeLine(
        ctx,
        'rgba(255, 236, 200, 0.5)',
        1.2,
        HOPPER.x + side,
        -PAD,
        HOPPER.x + side,
        HOPPER.y + 9,
      );
    }
    for (const route of TRACKS) {
      const [startX, startY] = route[0] ?? [0, 0];
      ctx.strokeStyle = css(BRASS, 0.8);
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(HOPPER.x + 9, HOPPER.y + 10);
      ctx.quadraticCurveTo(HOPPER.x + 30, (HOPPER.y + startY) / 2 + 6, startX - 10, startY + 8);
      ctx.stroke();
    }
    roundedRect(ctx, HOPPER.x - 14, HOPPER.y + 8, 28, 7, 2);
    ctx.fillStyle = css(BRASS);
    ctx.fill();

    // The rack that keeps a place for every marble in flight: a rail and eight cradles
    const tail = cupSpot(ROB_SIZE - 1);
    const head = cupSpot(0);
    strokeLine(ctx, css(BRASS_DARK), 5, tail.x - 12, tail.y + 11, head.x + 10, head.y + 11);
    strokeLine(ctx, css(BRASS_LIGHT, 0.6), 1, tail.x - 12, tail.y + 9, head.x + 10, head.y + 9);
    for (let cup = 0; cup < ROB_SIZE; cup += 1) {
      const spot = cupSpot(cup);
      ctx.strokeStyle = css(BRASS);
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(spot.x, spot.y, R + 2.2, Math.PI * 0.12, Math.PI * 0.88);
      ctx.stroke();
    }
    for (const x of [tail.x - 12, head.x - 80]) {
      strokeLine(ctx, '#4a2810', 4, x, tail.y + 12, x, 250);
    }

    // The way out, and the tray the finished ones line up in
    paintChannel(ctx, [
      [head.x + 8, head.y + 3],
      [669, 162],
      [670, 216],
      [656, 234],
      [TRAY.x - 10, TRAY.y + 5],
    ]);

    // The printer the tray empties into
    roundedRect(ctx, PRINT_X - 4, 244, 50, 100, 4);
    ctx.fillStyle = '#2a140c';
    ctx.fill();
    ctx.fillStyle = css(BRASS);
    ctx.fillRect(PRINT_X - 6, 242, 54, 5);
    ctx.fillStyle = css(BRASS_LIGHT, 0.7);
    ctx.fillRect(PRINT_X - 6, 242, 54, 1.2);
    fillPoly(ctx, css(BRASS_DARK), [462, 228, 480, 232, 478, 244, 458, 244]);
    for (const y of [276, 296, 316]) {
      ctx.fillStyle = 'rgba(255, 214, 140, 0.16)';
      ctx.fillRect(PRINT_X + 6, y, 30, 2);
    }

    // The plate the escapement is mounted on, and the arm the two lamps hang from
    roundedRect(ctx, 556, 12, 68, 100, 9);
    ctx.fillStyle = '#2e150a';
    ctx.fill();
    ctx.strokeStyle = css(BRASS, 0.55);
    ctx.lineWidth = 1.4;
    ctx.stroke();
    for (const [x, y] of [
      [563, 19],
      [617, 19],
      [563, 105],
      [617, 105],
    ] as const) {
      fillDisc(ctx, css(BRASS), x, y, 2.2);
    }
    strokeLine(ctx, css(BRASS_DARK), 3, 556, 30, 502, 30);
    for (const x of LAMPS) {
      strokeLine(ctx, css(BRASS_DARK), 2, x, 30, x, 38);
    }
  });
}

function drawSpun(
  ctx: CanvasRenderingContext2D,
  layer: Layer | null,
  x: number,
  y: number,
  angle: number,
): void {
  if (!layer) {
    return;
  }
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.drawImage(layer.canvas, -layer.w / 2, -layer.h / 2, layer.w, layer.h);
  ctx.restore();
}

function drawMarble(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  colour: Rgb,
  heavy: boolean,
  alpha: number,
): void {
  if (alpha <= 0) {
    return;
  }
  ctx.globalAlpha = Math.min(1, alpha);
  fillDisc(ctx, css(mix(colour, DARK, 0.5)), x, y, R);
  fillDisc(ctx, css(colour), x - 0.4, y - 0.6, R - 1.4);
  if (heavy) {
    // A slow one wears an iron band
    ctx.fillStyle = '#2a1410';
    ctx.fillRect(x - R + 1.2, y - 2, R * 2 - 2.4, 4);
  }
  fillDisc(ctx, 'rgba(255, 255, 255, 0.78)', x - R * 0.36, y - R * 0.4, R * 0.27);
  ctx.globalAlpha = 1;
}

function drawLamp(
  ctx: CanvasRenderingContext2D,
  glow: Layer | null,
  x: number,
  colour: Rgb,
  lit: number,
): void {
  fillDisc(ctx, '#2a1208', x, 44, 7);
  fillDisc(ctx, css(mix([70, 36, 20], colour, clamp(lit, 0, 1))), x, 44, 5.6);
  fillDisc(ctx, 'rgba(255, 255, 255, 0.5)', x - 1.8, 42, 1.5);
  drawGlow(ctx, glow, x, 44, 16 + lit * 18, lit);
}

/** One printed cycle: for each instruction in flight, a mark on its own row. */
interface Cell {
  readonly row: number;
  readonly hue: number;
  /** 0 running on a track, 1 finished and waiting its turn, 2 leaving. */
  readonly kind: number;
}

function build({ density, gaze }: Stage): Scene {
  const wall = paintWall(density);
  const works = paintWorks(density);
  const bigGear = paintGear(density, 62, 16, '#6e3212');
  const smallGear = paintGear(density, 34, 10, '#7d3b15');
  const plinthGear = paintGear(density, 44, 12, '#8a4a1a');
  const wheel = paintEscapeWheel(density);
  const amberGlow = paintGlow(density, 34, AMBER);
  const steamGlow = paintGlow(density, 34, STEAM);

  const heavy = new Set<number>();
  const pick = (id: number): number => {
    if (heavy.has(id)) {
      return 2;
    }
    const roll = scatter(id, 7, 0);
    return roll < 0.5 ? 0 : roll < 0.82 ? 1 : 2;
  };

  let current = createSchedule();
  let planned = stepSchedule(current, pick);
  const columns: Cell[][] = [];
  const print = (): void => {
    const cells: Cell[] = [];
    for (let id = current.retired; id < planned.retired; id += 1) {
      cells.push({ row: id % ROB_SIZE, hue: id % MARBLES.length, kind: 2 });
    }
    for (const slot of planned.rob) {
      cells.push({
        row: slot.id % ROB_SIZE,
        hue: slot.id % MARBLES.length,
        kind: slot.done ? 1 : 0,
      });
    }
    columns.push(cells);
    if (columns.length > MAX_COLS) {
      columns.shift();
    }
  };
  // The machine has been running: the tape is already out and the tray is full
  for (let cycle = 0; cycle < 44; cycle += 1) {
    print();
    current = planned;
    planned = stepSchedule(current, pick);
  }

  let beat = 0;
  let latched = false;
  let hold = 0;
  let rush = 0;
  let hovered = -1;

  /** How far the latch has carried everything from where it was to where it goes. */
  const carried = (): number => (latched ? smoothstep(0, 1, clamp((beat - 0.5) / 0.42, 0, 1)) : 0);

  return {
    step(dt): void {
      const holding = hold > 0 && !latched && beat >= 0.44;
      if (holding) {
        // Propagate: the next state stands worked out, and nothing has moved yet
        hold -= dt;
      } else {
        beat += dt / (rush > 0 ? RUSH_PERIOD : PERIOD);
      }
      for (let guard = 0; guard < 4; guard += 1) {
        if (!latched && beat >= 0.5 && hold <= 0) {
          latched = true;
          print();
        }
        if (beat < 1) {
          break;
        }
        beat -= 1;
        current = planned;
        planned = stepSchedule(current, pick);
        latched = false;
        rush = Math.max(0, rush - 1);
        for (const id of heavy) {
          if (id < current.retired) {
            heavy.delete(id);
          }
        }
      }

      hovered = -1;
      const point = gaze.point;
      if (point) {
        const u = carried();
        let nearest = 15;
        for (let id = current.retired; id < planned.next + HOPPER.shown; id += 1) {
          const spot = between(placeOf(current, id), placeOf(planned, id), u);
          const away = Math.hypot(spot.x - point.x - gaze.x * 7, spot.y - point.y - gaze.y * 4);
          if (away < nearest) {
            nearest = away;
            hovered = id;
          }
        }
      }
    },

    draw(ctx, now): void {
      const u = carried();
      const turned = current.cycle + (latched ? easeOutBack(clamp((beat - 0.5) / 0.3, 0, 1)) : 0);
      const holding = hold > 0 && !latched && beat >= 0.44;
      drawLayer(ctx, wall, -PAD - gaze.x * 3, -PAD - gaze.y * 2);
      ctx.save();
      ctx.translate(-gaze.x * 7, -gaze.y * 4);

      // The train that drives it turns one tooth each cycle
      drawSpun(ctx, bigGear, 318, 150, (turned / 16) * Math.PI * 2);
      drawSpun(ctx, smallGear, 232, 86, -(turned / 10) * Math.PI * 2 + 0.2);
      drawLayer(ctx, works, -PAD, -PAD);
      drawSpun(ctx, plinthGear, 600, 306, (turned / 12) * Math.PI * 2);

      // The escapement: the anchor rocks one way to propagate, the other to latch
      const tilt =
        beat < 0.5
          ? lerp(0.2, -0.2, smoothstep(0, 0.12, beat))
          : lerp(-0.2, 0.2, smoothstep(0.5, 0.6, beat));
      const bobX = PIVOT.x + Math.sin(tilt * 1.7) * 74;
      const bobY = PIVOT.y + Math.cos(tilt * 1.7) * 74;
      strokeLine(ctx, css(BRASS_DARK), 2.4, PIVOT.x, PIVOT.y, bobX, bobY);
      drawSpun(ctx, wheel, WHEEL.x, WHEEL.y, (turned / WHEEL.teeth) * Math.PI * 2);
      fillDisc(ctx, css(BRASS_DARK), bobX, bobY, 9);
      fillDisc(ctx, css(BRASS), bobX - 0.6, bobY - 0.8, 7.4);
      fillDisc(ctx, css(BRASS_LIGHT, 0.8), bobX - 2.6, bobY - 3, 2);
      ctx.save();
      ctx.translate(PIVOT.x, PIVOT.y);
      ctx.rotate(tilt);
      fillPoly(
        ctx,
        '#e9eef2',
        [-30, 16, -24, 2, 0, -5, 24, 2, 30, 16, 24, 14, 20, 5, 0, 1, -20, 5, -24, 14],
      );
      fillPoly(ctx, '#8f9aa3', [-30, 16, -24, 14, -22, 22, -27, 24]);
      fillPoly(ctx, '#8f9aa3', [30, 16, 24, 14, 22, 22, 27, 24]);
      ctx.restore();
      fillDisc(ctx, css(BRASS_LIGHT), PIVOT.x, PIVOT.y, 3.4);
      fillDisc(ctx, '#3a1c0c', PIVOT.x, PIVOT.y, 1.4);

      // Two lamps: one burns while the next state is worked out, one flashes as it is taken
      const thinking = latched ? 0.12 : holding ? 0.8 + Math.sin(now * 9) * 0.2 : 0.75;
      const taken = latched ? 1 - clamp((beat - 0.5) / 0.4, 0, 1) : 0;
      drawLamp(ctx, amberGlow, LAMPS[0], AMBER, thinking);
      drawLamp(ctx, steamGlow, LAMPS[1], STEAM, taken);
      if (rush > 0) {
        drawGlow(ctx, steamGlow, WHEEL.x, WHEEL.y, 60, taken * 0.8);
      }

      // A ring in each marble's colour marks the place kept for it on the rack
      for (const [index, slot] of planned.rob.entries()) {
        const was = slot.id < current.next ? slot.id - current.retired : -1;
        const from = cupSpot(Math.max(was, index));
        const to = cupSpot(index);
        const colour = MARBLES[slot.id % MARBLES.length] ?? BRASS;
        ctx.strokeStyle = css(colour, was < 0 ? u : 1);
        ctx.lineWidth = slot.id === hovered ? 2.6 : 1.6;
        ctx.beginPath();
        ctx.arc(lerp(from.x, to.x, u), lerp(from.y, to.y, u), R - 0.8, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Propagate: where everything will go, shown before anything moves
      const foreseen = latched ? 0 : holding ? 1 : smoothstep(0.04, 0.4, beat) * 0.8;
      if (foreseen > 0) {
        for (let id = current.retired; id < planned.next; id += 1) {
          const from = placeOf(current, id);
          const to = placeOf(planned, id);
          const shifted = from.kind === to.kind && from.kind !== 'track';
          if (sameSpot(from, to) || shifted) {
            continue;
          }
          const colour = MARBLES[id % MARBLES.length] ?? BRASS;
          const goal = spotOf(to);
          const swell = holding ? 1 + Math.sin(now * 8) * 0.12 : 1;
          ctx.strokeStyle = css(colour, foreseen);
          ctx.lineWidth = holding ? 2 : 1.4;
          ctx.beginPath();
          ctx.arc(goal.x, goal.y, (R + 2.6) * swell, 0, Math.PI * 2);
          ctx.stroke();
          for (let dot = 1; dot <= 5; dot += 1) {
            const spot = between(from, to, dot / 6);
            fillDisc(ctx, css(colour, foreseen * 0.8), spot.x, spot.y, holding ? 1.6 : 1.1);
          }
        }
      }

      // The marbles themselves
      for (let id = current.retired - TRAY.shown; id < planned.next + HOPPER.shown; id += 1) {
        if (id < 0) {
          continue;
        }
        const from = placeOf(current, id);
        const to = placeOf(planned, id);
        if (from.kind === 'gone') {
          continue;
        }
        const spot = between(from, to, u);
        const colour = MARBLES[id % MARBLES.length] ?? BRASS;
        if (id === hovered) {
          drawGlow(ctx, amberGlow, spot.x, spot.y, 20, 0.8);
        }
        drawMarble(ctx, spot.x, spot.y, colour, heavy.has(id), to.kind === 'gone' ? 1 - u : 1);
      }
      strokeLine(ctx, 'rgba(255, 255, 255, 0.3)', 1.6, HOPPER.x - 6, 0, HOPPER.x - 6, HOPPER.y + 4);

      // The tape: a column a cycle, a row for each place on the rack
      ctx.save();
      ctx.beginPath();
      ctx.rect(-PAD, 262, PRINT_X + PAD, 72);
      ctx.clip();
      if (hovered >= 0) {
        ctx.fillStyle = css(MARBLES[hovered % MARBLES.length] ?? BRASS, 0.3);
        ctx.fillRect(-PAD, ROW_Y + (hovered % ROB_SIZE) * ROW_GAP - 1, PRINT_X + PAD, 6.4);
      }
      const slide = latched ? u : 1;
      for (let age = 0; age < columns.length; age += 1) {
        const column = columns[columns.length - 1 - age] ?? [];
        const x = PRINT_X - (age + slide) * COL;
        ctx.fillStyle = 'rgba(70, 36, 16, 0.45)';
        ctx.fillRect(x + COL / 2 - 1, 266, 2, 2);
        ctx.fillRect(x + COL / 2 - 1, 327.5, 2, 2);
        for (const cell of column) {
          const y = ROW_Y + cell.row * ROW_GAP;
          if (cell.kind === 1) {
            ctx.fillStyle = FAINT_INKS[cell.hue] ?? '#000';
            ctx.fillRect(x + 1.5, y + 1.4, COL - 3, 1.6);
            continue;
          }
          ctx.fillStyle = INKS[cell.hue] ?? '#000';
          ctx.fillRect(x + 1.5, y, COL - 3, 4.4);
          if (cell.kind === 2) {
            ctx.fillStyle = '#2a1410';
            ctx.fillRect(x + COL - 4.5, y, 3, 4.4);
          }
        }
      }
      ctx.restore();
      ctx.restore();
    },

    click(): void {
      // A tap makes the next marble out of the hopper a slow one
      for (let id = planned.next; id < planned.next + HOPPER.shown; id += 1) {
        if (!heavy.has(id)) {
          heavy.add(id);
          return;
        }
      }
    },

    move(index): void {
      if (index === 0) {
        // Propagate: stop on the first half of the cycle
        hold = 2;
        return;
      }
      // Latch Cycle: run a handful of cycles off at speed
      rush = 6;
    },
  };
}

export const createRustCpuScene = stageScene(build);
