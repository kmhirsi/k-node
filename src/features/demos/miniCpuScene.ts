/**
 * MiniCPU: a working model of a processor on a floating board. The program lies down one arm as
 * eight instruction tiles, the memory stands down the other as eight pillars, and the processor
 * sits where they meet. Every clock tick fetches one instruction and carries it out, and the
 * program it runs is a real one: it sorts the pillars by height.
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
  fadeDown,
  fillDisc,
  mix,
  paintGlow,
  paintLayer,
  pulse,
  rgb,
  routeLength,
  routePoint,
  seeded,
  stageScene,
} from './artKit';
import {
  type IsoView,
  type Tones,
  faceLeft,
  faceRight,
  faceTop,
  isoBox,
  isoCylinder,
  isoDisc,
  isoFill,
  isoPoint,
  isoRing,
  isoStroke,
  tonesOf,
} from './isoKit';
import { DEMO_H, DEMO_W } from './surface';

/** The little machine: two registers, a cursor into memory, and an eight-instruction program. */
export interface SortMachine {
  readonly memory: number[];
  a: number;
  b: number;
  /** The pair being compared is memory[i] and memory[i + 1]. */
  i: number;
  /** Cells from here up are already in place. */
  last: number;
  pc: number;
  swap: boolean;
  swappedThisPass: boolean;
  done: boolean;
}

export type SortEvent =
  | { readonly kind: 'load' | 'store'; readonly register: 'a' | 'b'; readonly cell: number }
  | { readonly kind: 'compare'; readonly swap: boolean }
  | { readonly kind: 'branch'; readonly taken: boolean }
  | { readonly kind: 'next' | 'jump' };

const PROGRAM_LENGTH = 8;

export function createSortMachine(values: readonly number[]): SortMachine {
  return {
    memory: [...values],
    a: 0,
    b: 0,
    i: 0,
    last: values.length - 1,
    pc: 0,
    swap: false,
    swappedThisPass: false,
    done: values.length < 2,
  };
}

/**
 * Runs one instruction of the sorting program:
 * 0 load A, 1 load B, 2 compare, 3 skip the swap if in order, 4 and 5 store them swapped,
 * 6 move to the next pair, 7 jump back to the start.
 */
export function stepSortMachine(machine: SortMachine): SortEvent {
  const pc = machine.pc;
  machine.pc = (pc + 1) % PROGRAM_LENGTH;
  if (pc === 0) {
    machine.a = machine.memory[machine.i] ?? 0;
    return { kind: 'load', register: 'a', cell: machine.i };
  }
  if (pc === 1) {
    machine.b = machine.memory[machine.i + 1] ?? 0;
    return { kind: 'load', register: 'b', cell: machine.i + 1 };
  }
  if (pc === 2) {
    machine.swap = machine.a > machine.b;
    return { kind: 'compare', swap: machine.swap };
  }
  if (pc === 3) {
    if (!machine.swap) {
      machine.pc = 6;
    }
    return { kind: 'branch', taken: !machine.swap };
  }
  if (pc === 4) {
    machine.memory[machine.i] = machine.b;
    machine.swappedThisPass = true;
    return { kind: 'store', register: 'b', cell: machine.i };
  }
  if (pc === 5) {
    machine.memory[machine.i + 1] = machine.a;
    return { kind: 'store', register: 'a', cell: machine.i + 1 };
  }
  if (pc === 6) {
    machine.i += 1;
    if (machine.i >= machine.last) {
      if (!machine.swappedThisPass || machine.last <= 1) {
        machine.done = true;
      }
      machine.i = 0;
      machine.last -= 1;
      machine.swappedThisPass = false;
    }
    return { kind: 'next' };
  }
  return { kind: 'jump' };
}

const VIEW: IsoView = { x: 342, y: 8, across: 2.1, down: 1.05, up: 2.1 };

const TEAL = rgb('#5eead4');
const ORANGE = rgb('#ff8a3d');
const VIOLET = rgb('#b79cff');
const GOLD = rgb('#f5c84c');
const CREAM = rgb('#fff1dc');
const RUST = rgb('#8a2b12');
const AMBER = rgb('#ffc24d');

const CERAMIC = tonesOf(rgb('#e6dccf'));
const TILE = tonesOf(rgb('#d2c8bd'));
const SLATE = tonesOf(rgb('#2a2e44'));
const BRASS = tonesOf(rgb('#b98a3a'));

/** What each instruction is, by colour: 0 load, 1 arithmetic, 2 branch, 3 store. */
const OPCODES = [0, 0, 1, 2, 3, 3, 1, 2] as const;
const GEMS: readonly Rgb[] = [TEAL, ORANGE, VIOLET, GOLD];

const CELLS = 8;
const CORE = { x: 40, y: 40, size: 42, h: 28 } as const;
const NEAR = CORE.x + CORE.size;
const LANE = 77;
const FIRST = 94;
const PITCH = 12;
const PILLAR = { y: 44, w: 9, d: 10 } as const;
const TILES = { x: 42, w: 26, d: 9 } as const;
const CLOCK = { x: 127, y: 127, r: 15 } as const;
const REGISTERS = [
  { x: 45, y: 61 },
  { x: 61, y: 45 },
] as const;

function slot(index: number): number {
  return FIRST + index * PITCH;
}

function heightOf(value: number): number {
  return 3 + value * 3.6;
}

function pillarTones(value: number, lift = 0): Tones {
  return tonesOf(mix(RUST, AMBER, clamp((value - 1) / 7, 0, 1)), lift);
}

/** From a memory pillar, out to the lane and along it to the processor's right-hand wall. */
function memoryRoute(cell: number): Route {
  const x = slot(cell) + PILLAR.w / 2;
  return [
    [x, PILLAR.y + PILLAR.d + 2],
    [x, LANE],
    [NEAR + 1, LANE],
  ];
}

/** From an instruction tile, out to the lane and along it to the processor's left-hand wall. */
function programRoute(index: number): Route {
  const y = slot(index) + TILES.d / 2;
  return [
    [TILES.x + TILES.w + 1, y],
    [LANE, y],
    [LANE, NEAR + 1],
  ];
}

function shuffled(random: () => number): number[] {
  const values = Array.from({ length: CELLS }, (_, index) => index + 1);
  for (let i = values.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    const held = values[i] ?? 0;
    values[i] = values[j] ?? 0;
    values[j] = held;
  }
  return values;
}

const BACK = { x: -10, y: -6, w: DEMO_W + 20, h: DEMO_H + 12 } as const;

function paintBackdrop(density: number): Layer | null {
  return paintLayer(density, BACK.w, BACK.h, (ctx) => {
    ctx.translate(-BACK.x, -BACK.y);
    const random = seeded(1971);
    ctx.fillStyle = fadeDown(ctx, BACK.y, BACK.y + BACK.h, [
      [0, '#090a15'],
      [0.6, '#16111f'],
      [1, '#24151d'],
    ]);
    ctx.fillRect(BACK.x, BACK.y, BACK.w, BACK.h);
    ctx.save();
    ctx.translate(342, 214);
    ctx.scale(1, 0.56);
    const bloom = ctx.createRadialGradient(0, 0, 0, 0, 0, 360);
    bloom.addColorStop(0, 'rgba(255, 138, 61, 0.26)');
    bloom.addColorStop(0.5, 'rgba(212, 90, 30, 0.1)');
    bloom.addColorStop(1, 'rgba(212, 90, 30, 0)');
    fillDisc(ctx, bloom, 0, 0, 360);
    ctx.restore();
    for (let i = 0; i < 80; i += 1) {
      ctx.fillStyle = `rgba(255, 220, 190, ${0.05 + random() * 0.22})`;
      fillDisc(
        ctx,
        ctx.fillStyle,
        BACK.x + random() * BACK.w,
        BACK.y + random() * BACK.h,
        0.4 + random() ** 3 * 1.2,
      );
    }
  });
}

const BOARD = { x: -12, y: -8, w: DEMO_W + 24, h: DEMO_H + 16 } as const;
const EDGE = 192;
const INNER = 86;
const THICK = 6;

function paintBoard(density: number): Layer | null {
  return paintLayer(density, BOARD.w, BOARD.h, (ctx) => {
    ctx.translate(-BOARD.x, -BOARD.y);
    // The light the board floats on
    const under = isoPoint(VIEW, 96, 96, -26);
    ctx.save();
    ctx.translate(under.x, under.y);
    ctx.scale(1, 0.42);
    const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, 300);
    glow.addColorStop(0, 'rgba(255, 150, 70, 0.3)');
    glow.addColorStop(1, 'rgba(255, 150, 70, 0)');
    fillDisc(ctx, glow, 0, 0, 300);
    ctx.restore();

    // The board is an L: the walls that face the viewer, then the top
    for (const wall of [
      faceLeft(INNER, INNER, EDGE, -THICK, 0),
      faceLeft(EDGE, 34, INNER, -THICK, 0),
    ]) {
      isoFill(ctx, VIEW, SLATE.left, wall);
    }
    for (const wall of [
      faceRight(EDGE, 34, INNER, -THICK, 0),
      faceRight(INNER, INNER, EDGE, -THICK, 0),
    ]) {
      isoFill(ctx, VIEW, SLATE.right, wall);
    }
    isoFill(ctx, VIEW, SLATE.top, [
      [34, 34, 0],
      [EDGE, 34, 0],
      [EDGE, INNER, 0],
      [INNER, INNER, 0],
      [INNER, EDGE, 0],
      [34, EDGE, 0],
    ]);
    isoStroke(ctx, VIEW, 'rgba(255, 241, 220, 0.4)', 1, [
      [34, EDGE, 0],
      [INNER, EDGE, 0],
      [INNER, INNER, 0],
      [EDGE, INNER, 0],
      [EDGE, 34, 0],
    ]);

    // The two lanes the data rides in
    isoFill(ctx, VIEW, 'rgba(8, 8, 20, 0.5)', faceTop(0, 72, NEAR, 82, EDGE - 4));
    isoFill(ctx, VIEW, 'rgba(8, 8, 20, 0.5)', faceTop(0, NEAR, 72, EDGE - 4, 82));
    ctx.setLineDash([3, 5]);
    isoStroke(ctx, VIEW, css(ORANGE, 0.55), 1.2, [
      [LANE, NEAR, 0],
      [LANE, EDGE - 6, 0],
    ]);
    isoStroke(ctx, VIEW, css(ORANGE, 0.55), 1.2, [
      [NEAR, LANE, 0],
      [EDGE - 6, LANE, 0],
    ]);
    ctx.setLineDash([]);
    // Inlaid traces from every tile and pillar to its lane
    for (let index = 0; index < CELLS; index += 1) {
      const at = slot(index);
      isoStroke(ctx, VIEW, 'rgba(255, 138, 61, 0.3)', 1, [
        [TILES.x + TILES.w, at + TILES.d / 2, 0],
        [72, at + TILES.d / 2, 0],
      ]);
      isoStroke(ctx, VIEW, 'rgba(255, 138, 61, 0.3)', 1, [
        [at + PILLAR.w / 2, PILLAR.y + PILLAR.d, 0],
        [at + PILLAR.w / 2, 72, 0],
      ]);
      // A seat for each pillar
      isoFill(
        ctx,
        VIEW,
        'rgba(8, 8, 20, 0.45)',
        faceTop(0, at - 1, PILLAR.y - 1, at + PILLAR.w + 1, PILLAR.y + PILLAR.d + 1),
      );
    }
    // A plinth under the processor
    isoFill(
      ctx,
      VIEW,
      'rgba(8, 8, 20, 0.5)',
      faceTop(0, CORE.x - 3, CORE.y - 3, NEAR + 3, NEAR + 3),
    );

    // The clock floats on its own disc, wired to the processor's near corner
    isoStroke(ctx, VIEW, 'rgba(255, 138, 61, 0.5)', 1.4, [
      [NEAR + 3, NEAR + 3, 0],
      [CLOCK.x - 9, CLOCK.y - 9, 0],
    ]);
    isoCylinder(ctx, VIEW, CLOCK.x, CLOCK.y, -THICK, CLOCK.r + 2.5, THICK, SLATE);
    isoDisc(ctx, VIEW, BRASS.right, CLOCK.x, CLOCK.y, 0.2, CLOCK.r);
    isoDisc(ctx, VIEW, '#1b1524', CLOCK.x, CLOCK.y, 0.2, CLOCK.r - 2.2);
  });
}

function drawBead(
  ctx: CanvasRenderingContext2D,
  view: IsoView,
  route: Route,
  t: number,
  glow: Layer | null,
  size: number,
): void {
  const length = routeLength(route);
  const at = routePoint(route, length * t);
  const spot = isoPoint(view, at.x, at.y, 3);
  const tail = routePoint(route, length * t - 9);
  const trail = isoPoint(view, tail.x, tail.y, 3);
  ctx.strokeStyle = 'rgba(255, 220, 170, 0.5)';
  ctx.lineWidth = size * 0.9;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(trail.x, trail.y);
  ctx.lineTo(spot.x, spot.y);
  ctx.stroke();
  drawGlow(ctx, glow, spot.x, spot.y, size * 5.5, 1);
  fillDisc(ctx, '#fffaf0', spot.x, spot.y, size);
}

function build({ density, gaze }: Stage): Scene {
  const backdrop = paintBackdrop(density);
  const board = paintBoard(density);
  const amberGlow = paintGlow(density, 30, AMBER);
  const creamGlow = paintGlow(density, 36, CREAM);
  const gemGlows = GEMS.map((gem) => paintGlow(density, 26, gem));
  const random = seeded(8080);
  const motes = Array.from({ length: 16 }, () => ({
    x: random() * DEMO_W,
    y: random() * DEMO_H,
    speed: 3 + random() * 7,
    size: 0.6 + random() * 1.1,
  }));

  let machine = createSortMachine(shuffled(random));
  const shown = [...machine.memory];
  const heldUntil = shown.map(() => 0);
  const registers = [0, 0];
  let registersHeld = 0;
  let event: SortEvent | null = null;
  let eventPc = 0;
  let tickAt = 0;
  let span = 0.55;
  let nextTick = 0.4;
  let turboUntil = -1;
  let slowNext = false;
  let doneAt = -100;
  let reshuffled = true;
  let marker = 0;
  let hand = 0;
  let hover = -1;
  let pokeAt = -100;
  let pokeCell = 0;

  function tick(now: number): void {
    eventPc = machine.pc;
    event = stepSortMachine(machine);
    tickAt = now;
    if (event.kind === 'store') {
      heldUntil[event.cell] = now + span * 0.85;
    } else if (event.kind === 'load') {
      registersHeld = now + span * 0.85;
    }
    if (machine.done) {
      doneAt = now + span;
      reshuffled = false;
      turboUntil = -1;
    }
  }

  function pillarAt(view: IsoView, x: number, y: number): number {
    for (let cell = CELLS - 1; cell >= 0; cell -= 1) {
      const centre = slot(cell) + PILLAR.w / 2;
      const foot = isoPoint(view, centre, PILLAR.y + PILLAR.d, 0);
      const head = isoPoint(view, centre, PILLAR.y, heightOf(shown[cell] ?? 1));
      if (Math.abs(x - foot.x) <= 14 && y >= head.y - 8 && y <= foot.y + 6) {
        return cell;
      }
    }
    return -1;
  }

  function panned(): IsoView {
    return { ...VIEW, x: VIEW.x - gaze.x * 8, y: VIEW.y - gaze.y * 5 };
  }

  return {
    step(dt, now): void {
      hover = gaze.point ? pillarAt(panned(), gaze.point.x, gaze.point.y) : -1;
      const turbo = now < turboUntil;

      if (!reshuffled && now > doneAt + 1.9) {
        // Sorted and admired: deal the memory out again and start over
        machine = createSortMachine(shuffled(random));
        reshuffled = true;
        nextTick = now + 0.9;
        event = null;
      }
      if (reshuffled) {
        let budget = 6;
        while (now >= nextTick && budget > 0 && !machine.done) {
          span = turbo ? 0.045 : slowNext ? 1.1 : 0.55;
          slowNext = false;
          tick(nextTick);
          nextTick += span;
          budget -= 1;
        }
        if (now > nextTick) {
          nextTick = now;
        }
      }

      const rate = 1 - Math.exp(-dt * Math.max(9, 3 / span));
      for (let cell = 0; cell < CELLS; cell += 1) {
        if (now >= (heldUntil[cell] ?? 0)) {
          const value = shown[cell] ?? 0;
          shown[cell] = value + ((machine.memory[cell] ?? 0) - value) * rate;
        }
      }
      if (now >= registersHeld) {
        registers[0] = (registers[0] ?? 0) + (machine.a - (registers[0] ?? 0)) * rate;
        registers[1] = (registers[1] ?? 0) + (machine.b - (registers[1] ?? 0)) * rate;
      }
      marker += (machine.i - marker) * (1 - Math.exp(-dt * 12));
      const turn = Math.atan2(
        Math.sin(angleOf(machine.pc) - hand),
        Math.cos(angleOf(machine.pc) - hand),
      );
      hand += turn * (1 - Math.exp(-dt * 16));

      for (const mote of motes) {
        mote.y -= mote.speed * dt;
        if (mote.y < -4) {
          mote.y = DEMO_H + 4;
        }
      }
    },

    draw(ctx, now): void {
      const view = panned();
      const panX = view.x - VIEW.x;
      const panY = view.y - VIEW.y;
      const turbo = now < turboUntil;
      const t = clamp((now - tickAt) / span, 0, 1.4);
      const celebrating = now - doneAt;
      drawLayer(ctx, backdrop, BACK.x + panX * 0.35, BACK.y + panY * 0.35);
      for (const mote of motes) {
        fillDisc(ctx, 'rgba(255, 200, 150, 0.35)', mote.x + panX * 0.6, mote.y, mote.size);
      }
      drawLayer(ctx, board, BOARD.x + panX, BOARD.y + panY);

      // In turbo both lanes run hot
      if (turbo) {
        for (const lane of [
          faceTop(0, 73, NEAR, 81, EDGE - 5),
          faceTop(0, NEAR, 73, EDGE - 5, 81),
        ]) {
          isoFill(ctx, view, css(ORANGE, 0.22 + Math.sin(now * 40) * 0.08), lane);
        }
      }

      // The clock: eight pips, a hand on the instruction being run, a ring on every tick
      for (let pip = 0; pip < PROGRAM_LENGTH; pip += 1) {
        const angle = angleOf(pip);
        const spot = isoPoint(
          view,
          CLOCK.x + Math.cos(angle) * (CLOCK.r - 5),
          CLOCK.y + Math.sin(angle) * (CLOCK.r - 5),
          0.4,
        );
        const gem = GEMS[OPCODES[pip] ?? 0] ?? CREAM;
        const live = pip === eventPc;
        fillDisc(ctx, css(gem, live ? 1 : 0.5), spot.x, spot.y, live ? 2.4 : 1.6);
        if (live) {
          drawGlow(ctx, gemGlows[OPCODES[pip] ?? 0] ?? null, spot.x, spot.y, 12, 0.9);
        }
      }
      const hub = isoPoint(view, CLOCK.x, CLOCK.y, 0.6);
      const tip = isoPoint(
        view,
        CLOCK.x + Math.cos(hand) * (CLOCK.r - 6.5),
        CLOCK.y + Math.sin(hand) * (CLOCK.r - 6.5),
        0.6,
      );
      ctx.strokeStyle = css(CREAM);
      ctx.lineWidth = 2.2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(hub.x, hub.y);
      ctx.lineTo(tip.x, tip.y);
      ctx.stroke();
      fillDisc(ctx, css(GOLD), hub.x, hub.y, 2.6);
      if (t < 1 && !turbo) {
        isoRing(ctx, view, css(CREAM, (1 - t) * 0.8), 1.6, CLOCK.x, CLOCK.y, 0.4, CLOCK.r + t * 9);
        if (t < 0.3) {
          // The tick runs up the wire to the processor
          const along = t / 0.3;
          const from = CLOCK.x - 9;
          const run = isoPoint(
            view,
            from + (NEAR + 3 - from) * along,
            from + (NEAR + 3 - from) * along,
            0.5,
          );
          drawGlow(ctx, creamGlow, run.x, run.y, 12, 1);
        }
      }

      // The processor: ceramic block, arithmetic diamond on the left wall, vents on the right
      isoBox(ctx, view, CORE.x, CORE.y, 0, CORE.size, CORE.size, CORE.h, CERAMIC);
      isoFill(ctx, view, 'rgba(60, 30, 20, 0.2)', faceLeft(NEAR, CORE.x, NEAR, 0, 3.5));
      isoFill(ctx, view, 'rgba(40, 20, 20, 0.25)', faceRight(NEAR, CORE.y, NEAR, 0, 3.5));
      const working = event?.kind === 'compare' ? pulse(now, tickAt + span * 0.2, span) : 0;
      const swapping = event?.kind === 'compare' && event.swap;
      const mid = CORE.x + CORE.size / 2;
      isoFill(ctx, view, '#2b2030', [
        [mid - 11, NEAR, 14],
        [mid, NEAR, 25],
        [mid + 11, NEAR, 14],
        [mid, NEAR, 3],
      ]);
      isoFill(ctx, view, css(swapping ? ORANGE : CREAM, 0.22 + working * 0.78), [
        [mid - 7.5, NEAR, 14],
        [mid, NEAR, 21.5],
        [mid + 7.5, NEAR, 14],
        [mid, NEAR, 6.5],
      ]);
      if (working > 0.05) {
        const face = isoPoint(view, mid, NEAR, 14);
        drawGlow(ctx, swapping ? amberGlow : creamGlow, face.x, face.y, 40, working);
      }
      for (const z of [8, 13, 18]) {
        isoFill(
          ctx,
          view,
          'rgba(50, 30, 34, 0.55)',
          faceRight(NEAR, CORE.y + 9, NEAR - 9, z, z + 2.2),
        );
      }
      const fetching = pulse(now, tickAt, Math.min(span, 0.5));
      const lamp = isoPoint(view, NEAR, CORE.y + 5, 23);
      fillDisc(ctx, css(GEMS[OPCODES[eventPc] ?? 0] ?? CREAM), lamp.x, lamp.y, 2 + fetching);
      isoFill(
        ctx,
        view,
        'rgba(60, 40, 50, 0.14)',
        faceTop(CORE.h, CORE.x + 3, CORE.y + 3, NEAR - 3, NEAR - 3),
      );
      // The two registers stand on the lid, as tall as what they hold
      for (const index of [1, 0]) {
        const seat = REGISTERS[index];
        const value = registers[index] ?? 0;
        if (seat) {
          isoFill(
            ctx,
            view,
            'rgba(30, 20, 30, 0.35)',
            faceTop(CORE.h, seat.x - 1, seat.y - 1, seat.x + 12, seat.y + 12),
          );
          isoBox(
            ctx,
            view,
            seat.x,
            seat.y,
            CORE.h,
            11,
            11,
            0.8 + value * 1.7,
            pillarTones(Math.max(1, value), working * 0.25),
          );
        }
      }

      // The program: eight tiles, each with a gem for what it does; the one being run stands proud
      for (let index = 0; index < PROGRAM_LENGTH; index += 1) {
        const y = slot(index);
        const live = index === eventPc;
        const rise = live ? 1 + pulse(now, tickAt, Math.min(span, 0.4)) * 2.5 + 2 : 0;
        const gem = GEMS[OPCODES[index] ?? 0] ?? CREAM;
        isoBox(ctx, view, TILES.x, y, 0, TILES.w, TILES.d, 2.6 + rise, TILE);
        const top = 2.6 + rise;
        isoFill(
          ctx,
          view,
          css(gem, live ? 1 : 0.72),
          faceTop(top, TILES.x + 15, y + 1.8, TILES.x + 23.5, y + TILES.d - 1.8),
        );
        for (let pip = 0; pip <= index % 3; pip += 1) {
          isoFill(
            ctx,
            view,
            'rgba(60, 44, 50, 0.6)',
            faceTop(top, TILES.x + 3 + pip * 3.6, y + 3.4, TILES.x + 5.2 + pip * 3.6, y + 5.6),
          );
        }
        if (live) {
          const spot = isoPoint(view, TILES.x + 19, y + TILES.d / 2, top);
          drawGlow(ctx, gemGlows[OPCODES[index] ?? 0] ?? null, spot.x, spot.y, 26, 0.75);
        }
      }
      // A branch or a jump is the run of light that carries the program somewhere else
      if ((event?.kind === 'jump' || (event?.kind === 'branch' && event.taken)) && t < 1) {
        const from = slot(eventPc) + TILES.d / 2;
        const to = slot(event.kind === 'jump' ? 0 : 6) + TILES.d / 2;
        const a = isoPoint(view, LANE, from, 1);
        const b = isoPoint(view, LANE, from + (to - from) * clamp(t * 1.6, 0, 1), 1);
        ctx.strokeStyle = css(VIOLET, 1 - t);
        ctx.lineWidth = 3;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
        drawGlow(ctx, gemGlows[2] ?? null, b.x, b.y, 20, 1 - t);
      }

      // The memory: eight pillars, and the two under comparison wear a bracket
      for (let cell = 0; cell < CELLS; cell += 1) {
        const value = shown[cell] ?? 1;
        const cheer =
          celebrating > 0 && celebrating < 1.9 ? pulse(now, doneAt + cell * 0.09, 0.55) : 0;
        const poked = cell === pokeCell ? pulse(now, pokeAt, 0.4) : 0;
        const settled = reshuffled && cell > machine.last ? 0.1 : 0;
        const lift = cheer * 0.35 + poked * 0.3 + settled + (cell === hover ? 0.16 : 0);
        isoBox(
          ctx,
          view,
          slot(cell),
          PILLAR.y,
          cheer * 4,
          PILLAR.w,
          PILLAR.d,
          heightOf(value),
          pillarTones(value, lift),
        );
        if (cheer > 0.05) {
          const cap = isoPoint(view, slot(cell) + 4.5, PILLAR.y + 5, heightOf(value) + cheer * 4);
          drawGlow(ctx, amberGlow, cap.x, cap.y, 30, cheer);
        }
      }
      if (reshuffled && !machine.done) {
        const z = heightOf(8) + 6;
        const y = PILLAR.y + PILLAR.d / 2;
        const x0 = FIRST + marker * PITCH + 1;
        const x1 = x0 + PITCH + PILLAR.w - 2;
        isoStroke(ctx, view, css(CREAM, 0.9), 1.6, [
          [x0, y, z - 3],
          [x0, y, z],
          [x1, y, z],
          [x1, y, z - 3],
        ]);
      }

      // What is on the move this tick: the instruction to the processor, then the data
      if (event && t < 1) {
        const tf = t / 0.4;
        if (tf < 1) {
          const opcode = OPCODES[eventPc] ?? 0;
          drawBead(ctx, view, programRoute(eventPc), tf, gemGlows[opcode] ?? null, 2.4);
        }
        const td = (t - 0.28) / 0.6;
        if ((event.kind === 'load' || event.kind === 'store') && td > 0 && td < 1) {
          const value = event.register === 'a' ? machine.a : machine.b;
          drawBead(
            ctx,
            view,
            memoryRoute(event.cell),
            event.kind === 'load' ? td : 1 - td,
            amberGlow,
            2 + value * 0.28,
          );
        }
      }

      if (celebrating > 0 && celebrating < 1.2) {
        const spread = celebrating / 1.2;
        isoRing(
          ctx,
          view,
          css(AMBER, (1 - spread) * 0.8),
          2,
          CORE.x + CORE.size / 2,
          CORE.y + CORE.size / 2,
          0,
          20 + spread * 120,
        );
      }
    },

    click(x, y, now): void {
      const cell = pillarAt(panned(), x, y);
      if (cell !== -1 && reshuffled) {
        // A pillar that is poked takes a new height, and the sort has to start again
        const old = machine.memory[cell] ?? 1;
        const value = ((old + 2 + Math.floor(random() * 5)) % CELLS) + 1;
        const memory = [...machine.memory];
        memory[cell] = value;
        machine = createSortMachine(memory);
        pokeAt = now;
        pokeCell = cell;
        return;
      }
      // Anywhere else is a push on the clock
      nextTick = Math.min(nextTick, now);
    },

    move(index, now): void {
      if (index === 0) {
        // Step Clock: one tick, taken slowly enough to follow
        slowNext = true;
        turboUntil = -1;
        nextTick = now;
        return;
      }
      // Turbo Execute: the clock races until the memory is in order
      turboUntil = now + 9;
      nextTick = Math.min(nextTick, now);
    },
  };
}

/** Where on the clock face an instruction's pip sits. */
function angleOf(pc: number): number {
  return (pc / PROGRAM_LENGTH) * Math.PI * 2 - Math.PI * 0.75;
}

export const createMiniCpuScene = stageScene(build);
