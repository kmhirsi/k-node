/**
 * MicroBench: a processor die on the bench, seen as a thermal camera sees it. Requests stream in
 * along a ribbon and cross the die front to back: fetch, decode, execute, retire. Where they queue,
 * the die runs hot. A probe on a lead reads it, and the four tubes on the instrument show where the
 * time went: waiting on the front end, wasted, waiting on the back end, or doing work.
 */
import {
  type Layer,
  type Rgb,
  type Scene,
  type Stage,
  clamp,
  css,
  drawGlow,
  drawLayer,
  fadeDown,
  fillOval,
  fillPoly,
  lerp,
  mix,
  paintGlow,
  paintLayer,
  pulse,
  rgb,
  roundedRect,
  seeded,
  stageScene,
  strokeLine,
} from './artKit';
import {
  type IsoView,
  type Spot,
  faceTop,
  isoBox,
  isoFill,
  isoFloor,
  isoPoint,
  isoRing,
  isoStroke,
  tonesOf,
} from './isoKit';
import { DEMO_H, DEMO_W } from './surface';

const VIEW: IsoView = { x: 258, y: 72, across: 2.8, down: 1.3, up: 1.7 };
/** The layers are painted a little larger than the picture, so they can shift under the gaze. */
const PAD = 12;
const DIE = { w: 100, d: 60, top: 8 } as const;

interface Block {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly d: number;
}

const FETCH: Block = { x: 6, y: 6, w: 14, d: 48 };
const DECODE: Block = { x: 24, y: 12, w: 10, d: 36 };
const EXECUTE: Block = { x: 40, y: 6, w: 30, d: 28 };
const MEMORY: Block = { x: 40, y: 38, w: 30, d: 16 };
const RETIRE: Block = { x: 76, y: 10, w: 18, d: 40 };
const BLOCKS: readonly Block[] = [FETCH, DECODE, EXECUTE, MEMORY, RETIRE];

/** The instrument the probe reports to, standing behind the die. */
const BENCH = { x: 88, y: -42, w: 20, d: 28, h: 20 } as const;
const TUBE = { r: 1.7, h: 30 } as const;
const TUBE_AT = [-18, -24.7, -31.3, -38] as const;
/** Front-end bound, wasted, back-end bound, retiring. */
const TUBE_COLOURS: readonly Rgb[] = [
  rgb('#ffb347'),
  rgb('#ff6fa5'),
  rgb('#5cc8ff'),
  rgb('#63e6a4'),
];
/** The many small services of one load, each its own colour. */
const SERVICES: readonly Rgb[] = [
  rgb('#7ef0c9'),
  rgb('#6bd6ff'),
  rgb('#b79bff'),
  rgb('#ff9ecb'),
  rgb('#ffe27a'),
];
const HEAVY: Rgb = rgb('#fff1c9');
const MINT: Rgb = rgb('#8ff5d2');

/** What the die can take in and carry out each second. The load decides which of them runs short. */
const FETCH_RATE = 14;
const EXECUTE_RATE = 3.9;
const FETCH_QUEUE = 28;
const EXECUTE_QUEUE = 10;
/** Requests a second: a crowd of small services, or a few heavy media jobs. */
const ARRIVALS = { small: 20, heavy: 6.5 } as const;

const HEAT_SCALE = 2;
const HEAT_TICK = 0.05;
const TAP = 0.5;
const LEAN = { x: 0.36, y: -0.933 } as const;

/** Puts whatever is drawn next onto the die's tilted top face, in the die's own flat units. */
function onDie(ctx: CanvasRenderingContext2D): void {
  const origin = isoPoint(VIEW, 0, 0, DIE.top);
  ctx.transform(VIEW.across, VIEW.down, -VIEW.across, VIEW.down, origin.x, origin.y);
}

function paintBoard(density: number): Layer | null {
  return paintLayer(density, DEMO_W + PAD * 2, DEMO_H + PAD * 2, (ctx) => {
    ctx.translate(PAD, PAD);
    const random = seeded(31);
    ctx.fillStyle = fadeDown(ctx, 0, DEMO_H, [
      [0, '#020f0c'],
      [1, '#06281f'],
    ]);
    ctx.fillRect(-PAD, -PAD, DEMO_W + PAD * 2, DEMO_H + PAD * 2);
    const under = ctx.createRadialGradient(320, 196, 30, 320, 196, 340);
    under.addColorStop(0, 'rgba(40, 200, 150, 0.22)');
    under.addColorStop(1, 'rgba(40, 200, 150, 0)');
    ctx.fillStyle = under;
    ctx.fillRect(-PAD, -PAD, DEMO_W + PAD * 2, DEMO_H + PAD * 2);
    // Traces of the board, each ending in a pad
    for (let trace = 0; trace < 54; trace += 1) {
      const fixed = -70 + random() * 250;
      const from = -100 + random() * 230;
      const to = from + 18 + random() * 70;
      const colour = `rgba(64, 190, 150, ${0.1 + random() * 0.15})`;
      const alongX = trace % 2 === 0;
      isoStroke(ctx, VIEW, colour, 1, [
        alongX ? [from, fixed, 0] : [fixed, from, 0],
        alongX ? [to, fixed, 0] : [fixed, to, 0],
      ]);
      const end = alongX ? isoPoint(VIEW, to, fixed) : isoPoint(VIEW, fixed, to);
      fillOval(ctx, colour, end.x, end.y, 2.6, 1.2);
    }
    // A few small parts soldered around the socket
    for (const [x, y] of [
      [28, 84],
      [44, 87],
      [60, 84],
      [-30, 58],
      [-33, 72],
      [52, -30],
      [64, -34],
      [122, 40],
    ] as const) {
      isoBox(ctx, VIEW, x, y, 0, 4, 7, 2.6, tonesOf(rgb('#27524a')));
    }
  });
}

function paintRibbon(
  ctx: CanvasRenderingContext2D,
  x0: number,
  x1: number,
  y0: number,
  y1: number,
): void {
  isoFill(ctx, VIEW, 'rgba(0, 0, 0, 0.32)', faceTop(0, x0, y0, x1, y1));
  isoFill(ctx, VIEW, '#0d382e', faceTop(DIE.top, x0, y0, x1, y1));
  for (let lane = 1; lane < 7; lane += 1) {
    const y = lerp(y0, y1, lane / 7);
    isoStroke(ctx, VIEW, 'rgba(110, 231, 183, 0.3)', 0.8, [
      [x0, y, DIE.top],
      [x1, y, DIE.top],
    ]);
  }
  isoStroke(ctx, VIEW, 'rgba(160, 255, 220, 0.5)', 1, [
    [x0, y1, DIE.top],
    [x1, y1, DIE.top],
  ]);
}

/** The die's own layout, drawn flat: the blocks a request passes through and the buses between. */
function paintDieTop(ctx: CanvasRenderingContext2D): void {
  const random = seeded(606);
  ctx.fillStyle = '#061f19';
  ctx.fillRect(0, 0, DIE.w, DIE.d);
  for (let cell = 0; cell < 460; cell += 1) {
    ctx.fillStyle = `rgba(110, 231, 183, ${0.03 + random() * 0.06})`;
    ctx.fillRect(random() * DIE.w, random() * DIE.d, 0.6 + random() * 2.4, 0.5 + random() * 1.2);
  }
  const plate = 'rgba(110, 231, 183, 0.08)';
  ctx.lineWidth = 0.4;
  ctx.strokeStyle = 'rgba(110, 231, 183, 0.4)';
  for (const block of BLOCKS) {
    ctx.fillStyle = plate;
    ctx.fillRect(block.x, block.y, block.w, block.d);
    ctx.strokeRect(block.x, block.y, block.w, block.d);
  }
  ctx.strokeRect(1.2, 1.2, DIE.w - 2.4, DIE.d - 2.4);

  ctx.lineWidth = 0.25;
  ctx.strokeStyle = 'rgba(110, 231, 183, 0.24)';
  ctx.beginPath();
  // Fetch: the instruction cache, row on row of cells
  for (let y = FETCH.y + 3; y < FETCH.y + FETCH.d; y += 3) {
    ctx.moveTo(FETCH.x, y);
    ctx.lineTo(FETCH.x + FETCH.w, y);
  }
  for (let x = FETCH.x + 3.5; x < FETCH.x + FETCH.w; x += 3.5) {
    ctx.moveTo(x, FETCH.y);
    ctx.lineTo(x, FETCH.y + FETCH.d);
  }
  // Decode: chevrons pointing the way the work goes
  for (let y = DECODE.y + 4; y < DECODE.y + DECODE.d - 2; y += 5) {
    ctx.moveTo(DECODE.x + 2, y - 2);
    ctx.lineTo(DECODE.x + DECODE.w - 2, y);
    ctx.lineTo(DECODE.x + 2, y + 2);
  }
  // Memory: a finer grid
  for (let y = MEMORY.y + 2; y < MEMORY.y + MEMORY.d; y += 2) {
    ctx.moveTo(MEMORY.x, y);
    ctx.lineTo(MEMORY.x + MEMORY.w, y);
  }
  for (let x = MEMORY.x + 2.5; x < MEMORY.x + MEMORY.w; x += 2.5) {
    ctx.moveTo(x, MEMORY.y);
    ctx.lineTo(x, MEMORY.y + MEMORY.d);
  }
  ctx.stroke();

  // Execute: six units side by side
  ctx.lineWidth = 0.35;
  for (let unit = 0; unit < 6; unit += 1) {
    const x = EXECUTE.x + 2 + (unit % 3) * 9.3;
    const y = EXECUTE.y + 2 + Math.floor(unit / 3) * 12.6;
    ctx.strokeRect(x, y, 7.4, 10.8);
    ctx.fillStyle = plate;
    ctx.fillRect(x + 2, y + 3, 3.4, 4.8);
  }
  // Retire: the loop finished work waits in, to leave in order
  roundedRect(ctx, RETIRE.x + 3, RETIRE.y + 4, RETIRE.w - 6, RETIRE.d - 8, 5);
  ctx.lineWidth = 0.5;
  ctx.stroke();
  roundedRect(ctx, RETIRE.x + 6, RETIRE.y + 7, RETIRE.w - 12, RETIRE.d - 14, 3);
  ctx.stroke();

  // The buses from block to block
  ctx.lineWidth = 0.3;
  ctx.strokeStyle = 'rgba(140, 245, 205, 0.36)';
  ctx.beginPath();
  for (const [x0, y0, x1, y1] of [
    [0, 30, 6, 30],
    [20, 30, 24, 30],
    [34, 26, 40, 20],
    [34, 34, 40, 46],
    [70, 20, 76, 26],
    [70, 46, 76, 34],
    [94, 30, 100, 30],
  ] as const) {
    for (let wire = -2; wire <= 2; wire += 1) {
      ctx.moveTo(x0, y0 + wire * 1.1);
      ctx.lineTo(x1, y1 + wire * 1.1);
    }
  }
  ctx.stroke();
}

function paintChip(density: number): Layer | null {
  return paintLayer(density, DEMO_W + PAD * 2, DEMO_H + PAD * 2, (ctx) => {
    ctx.translate(PAD, PAD);
    // The instrument, behind everything
    isoBox(ctx, VIEW, BENCH.x, BENCH.y, 0, BENCH.w, BENCH.d, BENCH.h, tonesOf(rgb('#1f4a44')));
    for (const y of TUBE_AT) {
      const foot = isoPoint(VIEW, BENCH.x + BENCH.w / 2, y, BENCH.h);
      fillOval(ctx, '#0a211e', foot.x, foot.y, 8.4, 4);
    }
    const socket = isoPoint(VIEW, BENCH.x + BENCH.w / 2, BENCH.y + BENCH.d, 10);
    fillOval(ctx, '#0a1d1b', socket.x, socket.y, 5, 6);
    fillOval(ctx, 'rgba(143, 245, 210, 0.7)', socket.x, socket.y, 2.2, 2.8);

    // The socket the die sits in, with its row of contacts
    isoBox(ctx, VIEW, -10, -9, 0, 120, 78, 3, tonesOf(rgb('#0f4536')));
    for (let pad = 0; pad < 22; pad += 1) {
      const x = -6 + pad * 5.2;
      isoFill(ctx, VIEW, 'rgba(232, 197, 92, 0.75)', [
        [x, 69, 0.6],
        [x + 2.6, 69, 0.6],
        [x + 2.6, 69, 2.4],
        [x, 69, 2.4],
      ]);
    }
    for (let pad = 0; pad < 14; pad += 1) {
      const y = -5 + pad * 5.2;
      isoFill(ctx, VIEW, 'rgba(170, 140, 60, 0.7)', [
        [110, y, 0.6],
        [110, y + 2.6, 0.6],
        [110, y + 2.6, 2.4],
        [110, y, 2.4],
      ]);
    }

    paintRibbon(ctx, -90, 0, 22, 38);
    isoBox(ctx, VIEW, 0, 0, 3, DIE.w, DIE.d, DIE.top - 3, tonesOf(rgb('#0c3528')));
    ctx.save();
    onDie(ctx);
    paintDieTop(ctx);
    ctx.restore();
    isoStroke(ctx, VIEW, 'rgba(170, 255, 225, 0.55)', 1, [
      [0, DIE.d, DIE.top],
      [DIE.w, DIE.d, DIE.top],
      [DIE.w, 0, DIE.top],
    ]);
    paintRibbon(ctx, DIE.w, 184, 23, 37);
  });
}

/** The outline of an upright glass column between two heights on screen. */
function traceColumn(
  ctx: CanvasRenderingContext2D,
  x: number,
  footY: number,
  headY: number,
  rx: number,
  ry: number,
): void {
  ctx.beginPath();
  ctx.ellipse(x, footY, rx, ry, 0, 0, Math.PI);
  ctx.lineTo(x - rx, headY);
  ctx.ellipse(x, headY, rx, ry, 0, Math.PI, Math.PI * 2);
  ctx.closePath();
}

function drawTube(
  ctx: CanvasRenderingContext2D,
  y: number,
  colour: Rgb,
  level: number,
  glow: Layer | null,
  lit: number,
): void {
  const foot = isoPoint(VIEW, BENCH.x + BENCH.w / 2, y, BENCH.h);
  const tall = TUBE.h * VIEW.up;
  const rx = TUBE.r * VIEW.across * Math.SQRT2;
  const ry = TUBE.r * VIEW.down * Math.SQRT2;
  const surface = foot.y - clamp(level, 0.03, 1) * (tall - 4);
  traceColumn(ctx, foot.x, foot.y, foot.y - tall, rx, ry);
  ctx.fillStyle = 'rgba(150, 235, 210, 0.1)';
  ctx.fill();
  drawGlow(ctx, glow, foot.x, (foot.y + surface) / 2, 26, 0.3 + lit * 0.5);
  traceColumn(ctx, foot.x, foot.y, surface, rx - 1, ry - 0.5);
  ctx.fillStyle = css(mix(colour, [10, 30, 26], 0.18));
  ctx.fill();
  fillOval(ctx, css(mix(colour, [255, 255, 255], 0.45)), foot.x, surface, rx - 1, ry - 0.5);
  traceColumn(ctx, foot.x, foot.y, foot.y - tall, rx, ry);
  ctx.strokeStyle = 'rgba(205, 255, 238, 0.5)';
  ctx.lineWidth = 1;
  ctx.stroke();
  strokeLine(
    ctx,
    'rgba(255, 255, 255, 0.42)',
    1.4,
    foot.x - rx * 0.55,
    foot.y - tall + 5,
    foot.x - rx * 0.55,
    foot.y - 3,
  );
}

/** The probe, held at a slant with its point on `tip`. */
function drawProbe(ctx: CanvasRenderingContext2D, tip: Spot): Spot {
  const at = (along: number, side: number): [number, number] => [
    tip.x + LEAN.x * along - LEAN.y * side,
    tip.y + LEAN.y * along + LEAN.x * side,
  ];
  const [neckX, neckY] = at(24, 0);
  strokeLine(ctx, '#dbe9e5', 1.8, tip.x, tip.y, neckX, neckY);
  fillPoly(ctx, '#8fa6a0', [...at(21, -2.2), ...at(30, -4.6), ...at(30, 4.6), ...at(21, 2.2)]);
  fillPoly(ctx, '#15282a', [...at(30, -5), ...at(84, -6.6), ...at(84, 6.6), ...at(30, 5)]);
  fillPoly(ctx, 'rgba(255, 255, 255, 0.17)', [
    ...at(32, -4.2),
    ...at(82, -5.7),
    ...at(82, -2.7),
    ...at(32, -2),
  ]);
  fillPoly(ctx, css(MINT), [...at(40, -5.3), ...at(47, -5.5), ...at(47, 5.5), ...at(40, 5.3)]);
  for (const ring of [57, 61, 65]) {
    const [x0, y0] = at(ring, -6);
    const [x1, y1] = at(ring, 6);
    strokeLine(ctx, 'rgba(0, 0, 0, 0.45)', 1, x0, y0, x1, y1);
  }
  fillPoly(ctx, '#0b1a1c', [...at(84, -6.6), ...at(93, -3.4), ...at(93, 3.4), ...at(84, 6.6)]);
  const [x, y] = at(93, 0);
  return { x, y };
}

function drawDiamond(
  ctx: CanvasRenderingContext2D,
  colour: string,
  x: number,
  y: number,
  size: number,
): void {
  fillPoly(ctx, colour, [
    x - size * 1.5,
    y,
    x,
    y - size * 0.72,
    x + size * 1.5,
    y,
    x,
    y + size * 0.72,
  ]);
}

interface Packet {
  /** The seven points it passes, as x, y pairs on the die's floor. */
  readonly path: readonly number[];
  readonly heavy: boolean;
  readonly service: number;
  leg: number;
  along: number;
  waiting: boolean;
}

interface Mark {
  readonly x: number;
  readonly y: number;
  readonly born: number;
}

function placeOf(packet: Packet): Spot {
  const i = packet.leg * 2;
  return {
    x: lerp(packet.path[i] ?? 0, packet.path[i + 2] ?? 0, packet.along),
    y: lerp(packet.path[i + 1] ?? 0, packet.path[i + 3] ?? 0, packet.along),
  };
}

/** How many of the last points of a route are off the die again. */
const LEGS = 6;

function build({ density, gaze }: Stage): Scene {
  const random = seeded(470);
  const board = paintBoard(density);
  const chip = paintChip(density);
  const tubeGlows = TUBE_COLOURS.map((colour) => paintGlow(density, 26, colour));
  const mintGlow = paintGlow(density, 24, MINT);
  const heavyGlow = paintGlow(density, 14, HEAVY);

  // The heat picture: small, added to wherever work waits, and always fading
  const heat = document.createElement('canvas');
  heat.width = DIE.w * HEAT_SCALE;
  heat.height = DIE.d * HEAT_SCALE;
  const heatCtx = heat.getContext('2d');
  const blob = document.createElement('canvas');
  blob.width = 32;
  blob.height = 32;
  const blobCtx = blob.getContext('2d');
  if (blobCtx) {
    const fade = blobCtx.createRadialGradient(16, 16, 0, 16, 16, 16);
    fade.addColorStop(0, 'rgba(255, 104, 28, 1)');
    fade.addColorStop(0.5, 'rgba(255, 90, 24, 0.42)');
    fade.addColorStop(1, 'rgba(255, 80, 20, 0)');
    blobCtx.fillStyle = fade;
    blobCtx.fillRect(0, 0, 32, 32);
  }

  let packets: Packet[] = [];
  let sparks: Mark[] = [];
  let ripples: Mark[] = [];
  let media = false;
  let arrivals = 0;
  let fetchBudget = 0;
  let executeBudget = 0;
  let fetchWait = 0;
  let executeWait = 0;
  let heatClock = 0;
  let clock = 0;
  let switchedAt = -100;
  let tapAt = -100;
  let readDue = -1;
  let litAt = -100;
  const tip = { x: 50, y: 30 };
  let held: Spot | null = null;
  let sampled = [0.6, 0.06, 0.1, 0.24];
  const shown = [...sampled];
  const sway = [0, 0, 0, 0];

  const spotIn = (block: Block): [number, number] => [
    block.x + 1.5 + random() * (block.w - 3),
    block.y + 1.5 + random() * (block.d - 3),
  ];

  const send = (heavy: boolean, along: number): void => {
    const lane = random() * 2 - 1;
    const [fetchX, fetchY] = spotIn(FETCH);
    const [workX, workY] = spotIn(heavy && random() < 0.55 ? MEMORY : EXECUTE);
    packets.push({
      path: [
        -90,
        30 + lane * 6,
        fetchX,
        fetchY,
        29,
        30 + lane * 13,
        workX,
        workY,
        85,
        30 + lane * 15,
        100,
        30 + lane * 5,
        184,
        30 + lane * 5,
      ],
      heavy,
      service: Math.floor(random() * SERVICES.length),
      leg: 0,
      along,
      waiting: false,
    });
  };

  const shares = (): number[] => {
    const front = 0.07 + 0.56 * clamp(fetchWait / (FETCH_QUEUE - 2), 0, 1);
    const back = 0.09 + 0.56 * clamp(executeWait / (EXECUTE_QUEUE - 1), 0, 1);
    const wasted = 0.06;
    return [front, wasted, back, Math.max(0.06, 1 - front - back - wasted)];
  };

  const warm = (): void => {
    if (!heatCtx) {
      return;
    }
    heatCtx.globalAlpha = 1;
    heatCtx.globalCompositeOperation = 'destination-out';
    heatCtx.fillStyle = 'rgba(0, 0, 0, 0.085)';
    heatCtx.fillRect(0, 0, heat.width, heat.height);
    heatCtx.globalCompositeOperation = 'lighter';
    for (const packet of packets) {
      const place = placeOf(packet);
      if (place.x < 0 || place.x > DIE.w) {
        continue;
      }
      const reach = packet.heavy ? (packet.waiting ? 9 : 5) : packet.waiting ? 5.5 : 3.5;
      heatCtx.globalAlpha = packet.waiting
        ? packet.heavy
          ? 0.13
          : 0.085
        : packet.heavy
          ? 0.04
          : 0.014;
      heatCtx.drawImage(
        blob,
        (place.x - reach) * HEAT_SCALE,
        (place.y - reach) * HEAT_SCALE,
        reach * 2 * HEAT_SCALE,
        reach * 2 * HEAT_SCALE,
      );
    }
  };

  const advance = (dt: number): void => {
    clock += dt;
    // Requests arrive, unless the die is already backed up to its door
    arrivals += dt * (media ? ARRIVALS.heavy : ARRIVALS.small);
    while (arrivals >= 1) {
      arrivals -= 1;
      if (fetchWait < FETCH_QUEUE && executeWait < EXECUTE_QUEUE) {
        send(media, 0);
      }
    }
    for (const packet of packets) {
      if (packet.waiting) {
        continue;
      }
      const i = packet.leg * 2;
      const span = Math.hypot(
        (packet.path[i + 2] ?? 0) - (packet.path[i] ?? 0),
        (packet.path[i + 3] ?? 0) - (packet.path[i + 1] ?? 0),
      );
      const pace = packet.leg === 0 || packet.leg === LEGS - 1 ? 60 : 34;
      packet.along += (pace * dt) / Math.max(1, span);
      if (packet.along >= 1) {
        packet.along = 0;
        packet.leg += 1;
        // Two doors: into the front end, and into the back end
        packet.waiting = packet.leg === 1 || packet.leg === 3;
        if (packet.leg === 1 && !packet.heavy && fetchBudget < 1) {
          // Its code is not in the instruction cache: a miss
          sparks.push({ x: packet.path[2] ?? 0, y: packet.path[3] ?? 0, born: clock });
        }
      }
    }
    // A crowd of small services is costly to fetch; a heavy job is costly to carry out
    fetchBudget = Math.min(2, fetchBudget + FETCH_RATE * dt);
    executeBudget = Math.min(1.5, executeBudget + EXECUTE_RATE * dt);
    fetchWait = 0;
    executeWait = 0;
    for (const packet of packets) {
      if (!packet.waiting) {
        continue;
      }
      if (packet.leg === 1) {
        const cost = packet.heavy ? 0.2 : 1;
        if (fetchBudget >= cost) {
          fetchBudget -= cost;
          packet.waiting = false;
        } else {
          fetchWait += cost;
        }
      } else {
        const cost = packet.heavy ? 1 : 0.07;
        if (executeBudget >= cost) {
          executeBudget -= cost;
          packet.waiting = false;
        } else {
          executeWait += cost;
        }
      }
    }
    packets = packets.filter((packet) => packet.leg < LEGS);
    sparks = sparks.filter((spark) => clock - spark.born < 0.3).slice(-40);
    heatClock += dt;
    while (heatClock >= HEAT_TICK) {
      heatClock -= HEAT_TICK;
      warm();
    }
  };

  // The picture opens on a die that has been under load for a while
  for (let tick = 0; tick < 170; tick += 1) {
    advance(HEAT_TICK);
  }
  sampled = shares();
  for (const [tube, share] of sampled.entries()) {
    shown[tube] = share;
  }

  const tap = (now: number): void => {
    tapAt = now;
    readDue = now + 0.42;
  };

  return {
    step(dt, now): void {
      advance(dt);
      const point = gaze.point;
      if (point) {
        const floor = isoFloor(
          VIEW,
          point.x + gaze.x * 7,
          point.y + gaze.y * 4 + DIE.top * VIEW.up,
        );
        held = { x: clamp(floor.x, 2, DIE.w - 2), y: clamp(floor.y, 2, DIE.d - 2) };
      } else {
        held = null;
      }
      const targetX = held ? held.x : 50 + Math.sin(now * 0.37) * 38;
      const targetY = held ? held.y : 30 + Math.sin(now * 0.53 + 1) * 20;
      const ease = 1 - Math.exp(-dt * (held ? 10 : 3));
      tip.x += (targetX - tip.x) * ease;
      tip.y += (targetY - tip.y) * ease;
      if (now - tapAt > 3.4) {
        // Left alone, the probe takes a reading every few seconds
        tap(now);
      }
      if (readDue > 0 && now >= readDue) {
        ripples.push({ x: tip.x, y: tip.y, born: now });
        sampled = shares();
        readDue = -1;
        litAt = now;
      }
      ripples = ripples.filter((ripple) => now - ripple.born < 0.7);
      // The tubes come to their new levels with a little slosh
      for (let tube = 0; tube < shown.length; tube += 1) {
        const level = shown[tube] ?? 0;
        const push = ((sampled[tube] ?? 0) - level) * 60 - (sway[tube] ?? 0) * 7;
        sway[tube] = (sway[tube] ?? 0) + push * dt;
        shown[tube] = level + (sway[tube] ?? 0) * dt;
      }
    },

    draw(ctx, now): void {
      drawLayer(ctx, board, -PAD - gaze.x * 3, -PAD - gaze.y * 2);
      ctx.save();
      ctx.translate(-gaze.x * 7, -gaze.y * 4);
      drawLayer(ctx, chip, -PAD, -PAD);

      // Heat, and the flash of each instruction cache miss
      ctx.save();
      onDie(ctx);
      ctx.globalCompositeOperation = 'lighter';
      if (heatCtx) {
        ctx.drawImage(heat, 0, 0, DIE.w, DIE.d);
      }
      for (const spark of sparks) {
        ctx.fillStyle = `rgba(255, 236, 190, ${0.9 * (1 - (clock - spark.born) / 0.3)})`;
        ctx.fillRect(spark.x - 1.7, spark.y - 1.4, 3.4, 2.8);
      }
      ctx.restore();

      // A change of load runs down the ribbon ahead of the new requests
      const swept = (now - switchedAt) / 0.55;
      if (swept > 0 && swept < 1) {
        const front = lerp(-90, 0, swept);
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        isoFill(
          ctx,
          VIEW,
          css(media ? HEAVY : MINT, 0.5 * Math.sin(swept * Math.PI)),
          faceTop(DIE.top, front - 16, 22, Math.min(0, front + 4), 38),
        );
        ctx.restore();
      }

      for (const packet of packets) {
        const place = placeOf(packet);
        const jitter = packet.waiting ? Math.sin(now * 9 + packet.service + place.x) * 0.35 : 0;
        const spot = isoPoint(VIEW, place.x + jitter, place.y, DIE.top + 0.6);
        if (packet.heavy) {
          drawGlow(ctx, heavyGlow, spot.x, spot.y, 14, 0.55);
          drawDiamond(ctx, css(HEAVY), spot.x, spot.y, 3.6);
        } else {
          drawDiamond(ctx, css(SERVICES[packet.service] ?? MINT), spot.x, spot.y, 1.7);
        }
      }

      for (const ripple of ripples) {
        const t = (now - ripple.born) / 0.7;
        isoRing(ctx, VIEW, css(MINT, 0.9 * (1 - t)), 2, ripple.x, ripple.y, DIE.top, 2 + t * 16);
        isoRing(ctx, VIEW, css(MINT, 0.5 * (1 - t)), 1, ripple.x, ripple.y, DIE.top, t * 9);
      }

      const lit = pulse(now, litAt, 0.7);
      for (let tube = TUBE_AT.length - 1; tube >= 0; tube -= 1) {
        drawTube(
          ctx,
          TUBE_AT[tube] ?? 0,
          TUBE_COLOURS[tube] ?? MINT,
          (shown[tube] ?? 0) * 1.45,
          tubeGlows[tube] ?? null,
          lit,
        );
      }

      // The probe: it hovers over the die, and drops onto it to take a reading
      const sinceTap = now - tapAt;
      const pressed =
        sinceTap < TAP
          ? clamp(sinceTap / 0.1, 0, 1) * (1 - clamp((sinceTap - 0.32) / (TAP - 0.32), 0, 1))
          : 0;
      const hover = 7 * (1 - pressed) + Math.sin(now * 2.1) * 0.5;
      const ground = isoPoint(VIEW, tip.x, tip.y, DIE.top);
      const point = isoPoint(VIEW, tip.x, tip.y, DIE.top + hover);
      strokeLine(ctx, 'rgba(0, 0, 0, 0.2)', 6, ground.x + 4, ground.y, ground.x + 58, ground.y - 9);
      fillOval(ctx, 'rgba(0, 0, 0, 0.42)', ground.x + 1, ground.y, 6.5, 2.8);
      drawGlow(ctx, mintGlow, ground.x, ground.y, 12 + pressed * 14, 0.25 + pressed * 0.75);
      const plug = drawProbe(ctx, point);
      const socket = isoPoint(VIEW, BENCH.x + BENCH.w / 2, BENCH.y + BENCH.d, 10);
      const sagX = (plug.x + socket.x) / 2;
      const sagY = Math.max(plug.y, socket.y) + 34;
      ctx.lineCap = 'round';
      ctx.strokeStyle = '#0a1b1c';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(plug.x, plug.y);
      ctx.quadraticCurveTo(sagX, sagY, socket.x, socket.y);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(143, 245, 210, 0.22)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(plug.x - 1, plug.y - 1);
      ctx.quadraticCurveTo(sagX - 1, sagY - 1, socket.x - 1, socket.y - 1);
      ctx.stroke();
      const sent = (sinceTap - 0.1) / 0.32;
      if (sent > 0 && sent < 1) {
        // The reading on its way up the lead
        const u = 1 - sent;
        drawGlow(
          ctx,
          mintGlow,
          u * u * plug.x + 2 * u * sent * sagX + sent * sent * socket.x,
          u * u * plug.y + 2 * u * sent * sagY + sent * sent * socket.y,
          11,
          1,
        );
      }
      ctx.restore();
    },

    click(_x, _y, now): void {
      // A tap puts the probe down where it points, and a burst of requests comes in
      if (held) {
        tip.x = held.x;
        tip.y = held.y;
      }
      tap(now);
      for (let extra = 0; extra < 9; extra += 1) {
        send(media, 0.45 + extra * 0.05);
      }
    },

    move(index, now): void {
      if (index === 0) {
        // Perf Sample: read the counters now
        tap(now);
        return;
      }
      // Switch Load: the crowd of small services, or the few heavy media jobs
      media = !media;
      switchedAt = now;
    },
  };
}

export const createMicroBenchScene = stageScene(build);
