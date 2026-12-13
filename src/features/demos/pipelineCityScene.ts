/**
 * Pipeline City: a computer laid out as a town on its own circuit board. Jobs come in at the dock,
 * ride the copper to the processor under its cooling tower, out to the memory blocks and back,
 * through the graphics plant with its two fans, and end as coins on the vault. A click builds the
 * next upgrade.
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
  strokeLine,
} from './artKit';
import {
  type IsoView,
  type Point3,
  type Spot,
  isoBox,
  isoCylinder,
  isoDisc,
  isoFill,
  isoFloor,
  isoPoint,
  isoStroke,
  tonesOf,
} from './isoKit';
import { DEMO_H, DEMO_W } from './surface';

const VIEW: IsoView = { x: 342, y: -8, across: 1.9, down: 0.95, up: 2 };

const TEAL = rgb('#5eead4');
const ORANGE = rgb('#ff8a3d');
const GOLD = rgb('#f5c84c');
const COPPER = rgb('#c9733a');
const ALU = tonesOf(rgb('#aab3c2'));
const GRAPHITE = tonesOf(rgb('#3b4152'));
const STEEL = tonesOf(rgb('#262b38'));
const RAM_TONES = tonesOf(rgb('#1b8f86'));
const BRONZE = tonesOf(rgb('#8a6424'));
const COIN = tonesOf(GOLD);
const COIN_DARK = tonesOf(mix(GOLD, [120, 70, 10], 0.35));

const CPU = { x: 80, y: 80, size: 40 } as const;
const RAM = { x: 8, w: 48, d: 5, h: 27, rows: [76, 88, 100, 112] } as const;
const BUS_X = 64;
const GPU = { x: 150, y: 100, w: 62, d: 30, h: 10 } as const;
const DOCK = { x: 82, y: 172, w: 26, d: 22 } as const;
const VAULT = { x: 166, y: 30, size: 24 } as const;

const ROUTE_IN: Route = [
  [95, 184],
  [95, 150],
  [104, 141],
  [104, 122],
];
const ROUTE_GPU: Route = [
  [120, 112],
  [150, 112],
];
const ROUTE_OUT: Route = [
  [181, 100],
  [181, 54],
];

function ramRoute(row: number): Route {
  const y = (RAM.rows[row] ?? 100) + RAM.d / 2;
  return [
    [80, 100],
    [BUS_X, 100],
    [BUS_X, y],
    [RAM.x + RAM.w + 1, y],
  ];
}

function floorLine(route: Route): Point3[] {
  return route.map(([x, y]) => [x, y, 0] as const);
}

const FLOOR = { x: -16, y: -10, w: DEMO_W + 32, h: DEMO_H + 20 } as const;

function paintFloor(density: number): Layer | null {
  return paintLayer(density, FLOOR.w, FLOOR.h, (ctx) => {
    ctx.translate(-FLOOR.x, -FLOOR.y);
    const random = seeded(1502);
    const board = ctx.createLinearGradient(0, 0, 0, DEMO_H);
    board.addColorStop(0, '#120b0a');
    board.addColorStop(0.5, '#23130d');
    board.addColorStop(1, '#170c08');
    ctx.fillStyle = board;
    ctx.fillRect(FLOOR.x, FLOOR.y, FLOOR.w, FLOOR.h);
    // Light from the processor's side of town
    const centre = isoPoint(VIEW, 100, 100);
    const pool = ctx.createRadialGradient(centre.x, centre.y, 10, centre.x, centre.y, 300);
    pool.addColorStop(0, 'rgba(255, 150, 80, 0.26)');
    pool.addColorStop(0.5, 'rgba(255, 130, 70, 0.08)');
    pool.addColorStop(1, 'rgba(255, 130, 70, 0)');
    ctx.fillStyle = pool;
    ctx.fillRect(FLOOR.x, FLOOR.y, FLOOR.w, FLOOR.h);

    // Copper nobody rides: runs along the grid with a diagonal jog, ending in a via
    for (let i = 0; i < 70; i += 1) {
      let x = Math.round((random() * 260 - 30) / 6) * 6;
      let y = Math.round((random() * 260 - 30) / 6) * 6;
      const line: Point3[] = [[x, y, 0]];
      const alongX = random() < 0.5;
      const first = 12 + Math.round(random() * 8) * 6;
      x += alongX ? first : 0;
      y += alongX ? 0 : first;
      line.push([x, y, 0]);
      const jog = (random() < 0.5 ? -1 : 1) * 6;
      x += alongX ? 6 : jog;
      y += alongX ? jog : 6;
      line.push([x, y, 0]);
      const second = 6 + Math.round(random() * 10) * 6;
      x += alongX ? second : 0;
      y += alongX ? 0 : second;
      line.push([x, y, 0]);
      isoStroke(ctx, VIEW, css(COPPER, 0.16 + random() * 0.22), 1.1, line);
      const end = isoPoint(VIEW, x, y);
      fillDisc(ctx, css(COPPER, 0.5), end.x, end.y, 1.7);
      fillDisc(ctx, '#170c08', end.x, end.y, 0.7);
    }
    // Small parts soldered down in rows
    for (let i = 0; i < 46; i += 1) {
      const x = random() * 250 - 25;
      const y = random() * 250 - 25;
      const long = random() < 0.5;
      const tone = random() < 0.3 ? css(COPPER, 0.55) : 'rgba(210, 190, 170, 0.22)';
      isoFill(ctx, VIEW, tone, [
        [x, y, 0],
        [x + (long ? 5 : 2.4), y, 0],
        [x + (long ? 5 : 2.4), y + (long ? 2.4 : 5), 0],
        [x, y + (long ? 2.4 : 5), 0],
      ]);
    }
    // The roads the jobs take: three lanes of bright copper each
    const roads: Route[] = [
      ROUTE_IN,
      ROUTE_GPU,
      ROUTE_OUT,
      ...RAM.rows.map((_, row) => ramRoute(row)),
    ];
    for (const road of roads) {
      isoStroke(ctx, VIEW, 'rgba(8, 4, 3, 0.7)', 9, floorLine(road));
      isoStroke(ctx, VIEW, css(COPPER, 0.5), 6.4, floorLine(road));
      isoStroke(ctx, VIEW, '#23130d', 4.2, floorLine(road));
      isoStroke(ctx, VIEW, css(mix(COPPER, [255, 220, 170], 0.3), 0.9), 1.4, floorLine(road));
    }
    // Capacitors: little drums standing about
    for (const [x, y] of [
      [58, 146],
      [66, 153],
      [140, 70],
      [132, 62],
      [128, 150],
      [36, 60],
      [200, 150],
      [146, 22],
    ] as const) {
      isoDisc(ctx, VIEW, 'rgba(0, 0, 0, 0.4)', x + 2, y + 2, 0, 4.4);
      isoCylinder(ctx, VIEW, x, y, 0, 3.6, 9, ALU);
      isoDisc(ctx, VIEW, css(ORANGE, 0.8), x, y, 9, 1.6);
    }
    // What each building stands in
    for (const [x, y, w, d] of [
      [CPU.x - 2, CPU.y - 2, CPU.size + 12, CPU.size + 12],
      [GPU.x, GPU.y, GPU.w + 8, GPU.d + 8],
      [RAM.x, RAM.rows[0], RAM.w + 6, 50],
      [VAULT.x, VAULT.y, VAULT.size + 7, VAULT.size + 7],
      [DOCK.x, DOCK.y, DOCK.w + 6, DOCK.d + 6],
    ] as const) {
      isoFill(ctx, VIEW, 'rgba(0, 0, 0, 0.38)', [
        [x, y, 0],
        [x + w, y, 0],
        [x + w, y + d, 0],
        [x, y + d, 0],
      ]);
    }
  });
}

function drawFan(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  z: number,
  radius: number,
  spin: number,
  blur: number,
  blade: Rgb,
): void {
  isoDisc(ctx, VIEW, '#0b0c12', x, y, z, radius);
  if (blur > 0.02) {
    isoDisc(ctx, VIEW, css(blade, 0.3 * blur), x, y, z, radius * 0.9);
  }
  for (let k = 0; k < 7; k += 1) {
    const from = spin + (k / 7) * Math.PI * 2;
    const to = from + 0.5;
    const inner = radius * 0.24;
    const outer = radius * 0.9;
    isoFill(ctx, VIEW, css(blade, 1 - blur * 0.55), [
      [x + Math.cos(from) * inner, y + Math.sin(from) * inner, z],
      [x + Math.cos(from + 0.18) * outer, y + Math.sin(from + 0.18) * outer, z],
      [x + Math.cos(to + 0.18) * outer, y + Math.sin(to + 0.18) * outer, z],
      [x + Math.cos(to) * inner, y + Math.sin(to) * inner, z],
    ]);
  }
  isoDisc(ctx, VIEW, '#1c1f2b', x, y, z, radius * 0.27);
  isoDisc(ctx, VIEW, css(blade), x, y, z, radius * 0.12);
}

interface Job {
  /** Which stretch of the trip it is on, how far along it, and how long it still waits indoors. */
  leg: number;
  along: number;
  wait: number;
  readonly row: number;
  readonly gold: boolean;
}

interface Coin {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
}

interface Thing {
  readonly depth: number;
  readonly draw: () => void;
}

const LEG_STOP = ['cpu', 'ram', 'cpu', 'gpu', 'vault'] as const;
const LEG_WAIT = [0.25, 0.22, 0.3, 0.34, 0] as const;

function build({ density, gaze }: Stage): Scene {
  const floor = paintFloor(density);
  const tealGlow = paintGlow(density, 30, TEAL);
  const hotGlow = paintGlow(density, 60, ORANGE);
  const goldGlow = paintGlow(density, 50, GOLD);
  const random = seeded(909);

  const jobs: Job[] = [
    { leg: 0, along: 30, wait: 0, row: 1, gold: false },
    { leg: 2, along: 10, wait: 0, row: 0, gold: false },
    { leg: 4, along: 8, wait: 0, row: 2, gold: false },
  ];
  const coins: Coin[] = [];
  const heat = { cpu: 0, gpu: 0, vault: 0, ram: [0, 0, 0, 0] };
  const gilt = { cpu: 0, gpu: 0, ram: 0 };
  /** How far each upgrade has risen: fourth memory block, taller cooler, the plant's light bar. */
  const built = [0, 0, 0];
  let level = 0;
  let stack = 4;
  let spawnIn = 0.6;
  let overAt = -100;
  let fanSpin = 0;
  let hover = '';
  let buildAt = -100;
  let buildSpot: Spot = { x: 0, y: 0 };
  let payAt = -100;

  function routeOf(job: Job): Route {
    if (job.leg === 0) {
      return ROUTE_IN;
    }
    if (job.leg === 1) {
      return ramRoute(job.row);
    }
    if (job.leg === 2) {
      return ramRoute(job.row).toReversed();
    }
    return job.leg === 3 ? ROUTE_GPU : ROUTE_OUT;
  }

  function overclock(now: number): number {
    const t = now - overAt;
    return t < 0 || t > 5.5 ? 0 : clamp(t / 0.4, 0, 1) * clamp((5.5 - t) / 0.8, 0, 1);
  }

  function spawn(gold: boolean): void {
    if (jobs.length < 12) {
      const rows = level >= 1 ? 4 : 3;
      jobs.push({ leg: 0, along: 0, wait: 0, row: Math.floor(random() * rows), gold });
    }
  }

  function arrive(job: Job, now: number): void {
    const stop = LEG_STOP[job.leg];
    if (stop === 'cpu') {
      heat.cpu = 1;
      gilt.cpu = job.gold ? 1 : gilt.cpu;
    } else if (stop === 'gpu') {
      heat.gpu = 1;
      gilt.gpu = job.gold ? 1 : gilt.gpu;
    } else if (stop === 'ram') {
      heat.ram[job.row] = 1;
      gilt.ram = job.gold ? 1 : gilt.ram;
    } else {
      heat.vault = 1;
      stack += job.gold ? 4 : 1;
      if (job.gold) {
        payAt = now;
      }
      for (let i = 0; i < (job.gold ? 16 : 3); i += 1) {
        const angle = random() * Math.PI * 2;
        const speed = 8 + random() * (job.gold ? 34 : 14);
        coins.push({
          x: VAULT.x + 12,
          y: VAULT.y + 12,
          z: 12,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          vz: 34 + random() * 30,
        });
      }
      if (stack > 13) {
        stack = 3;
      }
    }
  }

  return {
    step(dt: number, now: number): void {
      const over = overclock(now);
      const pace = 1 + over * 2.2;
      fanSpin += dt * (5 + over * 26 + heat.gpu * 4);
      spawnIn -= dt * pace;
      if (spawnIn <= 0) {
        spawn(false);
        spawnIn = 1.5;
      }
      for (let i = jobs.length - 1; i >= 0; i -= 1) {
        const job = jobs[i];
        if (!job) {
          continue;
        }
        if (job.wait > 0) {
          job.wait -= dt * pace;
          continue;
        }
        job.along += dt * 62 * pace;
        if (job.along >= routeLength(routeOf(job))) {
          arrive(job, now);
          if (job.leg >= 4) {
            jobs.splice(i, 1);
            continue;
          }
          job.wait = LEG_WAIT[job.leg] ?? 0.2;
          job.leg += 1;
          job.along = 0;
        }
      }
      for (let i = coins.length - 1; i >= 0; i -= 1) {
        const coin = coins[i];
        if (!coin) {
          continue;
        }
        coin.vz -= 120 * dt;
        coin.x += coin.vx * dt;
        coin.y += coin.vy * dt;
        coin.z += coin.vz * dt;
        if (coin.z < 0) {
          coins.splice(i, 1);
        }
      }
      const cool = Math.exp(-dt * 3.2);
      heat.cpu *= cool;
      heat.gpu *= cool;
      heat.vault *= cool;
      heat.ram = heat.ram.map((value) => value * cool);
      const fade = Math.exp(-dt * 1.4);
      gilt.cpu *= fade;
      gilt.gpu *= fade;
      gilt.ram *= fade;
      for (const [index, value] of built.entries()) {
        built[index] = level > index ? Math.min(1, value + dt * 2.2) : 0;
      }

      hover = '';
      const point = gaze.point;
      if (point) {
        const at = isoFloor(VIEW, point.x + gaze.x * 8, point.y + gaze.y * 5);
        const inside = (x: number, y: number, w: number, d: number): boolean =>
          at.x > x - 6 && at.x < x + w + 2 && at.y > y - 6 && at.y < y + d + 2;
        if (inside(CPU.x - 14, CPU.y - 14, CPU.size + 12, CPU.size + 12)) {
          hover = 'cpu';
        } else if (inside(GPU.x, GPU.y, GPU.w, GPU.d)) {
          hover = 'gpu';
        } else if (inside(RAM.x - 12, RAM.rows[0] - 12, RAM.w + 12, 54)) {
          hover = 'ram';
        } else if (inside(VAULT.x, VAULT.y, VAULT.size, VAULT.size)) {
          hover = 'vault';
        }
      }
    },

    draw(ctx: CanvasRenderingContext2D, now: number): void {
      const over = overclock(now);
      ctx.translate(-gaze.x * 8, -gaze.y * 5);
      drawLayer(ctx, floor, FLOOR.x, FLOOR.y);

      // Overclocked, the copper itself runs hot
      if (over > 0) {
        ctx.globalCompositeOperation = 'lighter';
        for (const road of [
          ROUTE_IN,
          ROUTE_GPU,
          ROUTE_OUT,
          ...RAM.rows.map((_, row) => ramRoute(row)),
        ]) {
          isoStroke(ctx, VIEW, css(ORANGE, 0.55 * over), 5, floorLine(road));
          ctx.setLineDash([3, 9]);
          ctx.lineDashOffset = -now * 90;
          isoStroke(ctx, VIEW, css([255, 240, 210], 0.9 * over), 1.6, floorLine(road));
          ctx.setLineDash([]);
        }
        const ring = (now - overAt) * 150;
        if (ring < 260) {
          ctx.lineWidth = 3;
          ctx.strokeStyle = css(ORANGE, clamp(1 - ring / 260, 0, 1));
          const centre = isoPoint(VIEW, 100, 100);
          ctx.beginPath();
          ctx.ellipse(centre.x, centre.y, ring * VIEW.across, ring * VIEW.down, 0, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.globalCompositeOperation = 'source-over';
      }
      if (hover !== '') {
        const [x, y, w, d] =
          hover === 'cpu'
            ? [CPU.x - 3, CPU.y - 3, CPU.size + 6, CPU.size + 6]
            : hover === 'gpu'
              ? [GPU.x - 2, GPU.y - 2, GPU.w + 4, GPU.d + 4]
              : hover === 'ram'
                ? [RAM.x - 2, RAM.rows[0] - 2, RAM.w + 4, 45]
                : [VAULT.x - 2, VAULT.y - 2, VAULT.size + 4, VAULT.size + 4];
        isoStroke(ctx, VIEW, css(TEAL, 0.9), 1.6, [
          [x, y, 0],
          [x + w, y, 0],
          [x + w, y + d, 0],
          [x, y + d, 0],
          [x, y, 0],
        ]);
      }

      const things: Thing[] = [];

      // Memory: four blocks of flats, the fourth one built on a click
      for (const [row, y] of RAM.rows.entries()) {
        things.push({
          depth: RAM.x + RAM.w / 2 + y,
          draw: () => {
            isoBox(ctx, VIEW, RAM.x - 1, y - 1, 0, RAM.w + 2, RAM.d + 2, 2, STEEL);
            const rise = row < 3 ? 1 : easeOutBack(built[0] ?? 0);
            if (rise <= 0.01) {
              return;
            }
            const h = RAM.h * rise;
            const lit = Math.max(heat.ram[row] ?? 0, hover === 'ram' ? 0.6 : 0, over * 0.7);
            isoBox(
              ctx,
              VIEW,
              RAM.x,
              y,
              2,
              RAM.w,
              RAM.d,
              h,
              gilt.ram > 0.05 && lit > 0.3
                ? tonesOf(mix(rgb('#1b8f86'), GOLD, gilt.ram))
                : RAM_TONES,
            );
            const face = y + RAM.d;
            isoFill(ctx, VIEW, css(GOLD, 0.9), [
              [RAM.x + 2, face, 2],
              [RAM.x + RAM.w - 2, face, 2],
              [RAM.x + RAM.w - 2, face, 4.2],
              [RAM.x + 2, face, 4.2],
            ]);
            for (let chip = 0; chip < 4; chip += 1) {
              const x0 = RAM.x + 4 + chip * 11;
              isoFill(ctx, VIEW, '#0a2624', [
                [x0, face, 2 + h * 0.3],
                [x0 + 8, face, 2 + h * 0.3],
                [x0 + 8, face, 2 + h * 0.8],
                [x0, face, 2 + h * 0.8],
              ]);
              const blink = Math.sin(now * (3 + chip) + row * 2.1 + chip) > 0.2 ? 0.45 : 0.12;
              isoFill(ctx, VIEW, css(mix(TEAL, [255, 255, 255], lit * 0.6), Math.max(blink, lit)), [
                [x0 + 1.5, face, 2 + h * 0.5],
                [x0 + 6.5, face, 2 + h * 0.5],
                [x0 + 6.5, face, 2 + h * 0.6],
                [x0 + 1.5, face, 2 + h * 0.6],
              ]);
            }
          },
        });
      }

      // The processor: socket, chip, and a cooling tower with a fan on top
      things.push({
        depth: CPU.x + CPU.y + CPU.size,
        draw: () => {
          const warm = Math.max(heat.cpu * 0.6, over);
          const fins = 5 + Math.round(3 * (built[1] ?? 0));
          isoBox(ctx, VIEW, CPU.x - 2, CPU.y - 2, 0, CPU.size + 4, CPU.size + 4, 3, STEEL);
          isoBox(
            ctx,
            VIEW,
            CPU.x + 3,
            CPU.y + 3,
            3,
            CPU.size - 6,
            CPU.size - 6,
            2.4,
            tonesOf(mix(rgb('#aab3c2'), GOLD, gilt.cpu)),
          );
          const core = isoPoint(VIEW, CPU.x + CPU.size / 2, CPU.y + CPU.size / 2, 6);
          drawGlow(ctx, hotGlow, core.x, core.y, 64, 0.25 + warm * 0.6);
          for (let fin = 0; fin < fins; fin += 1) {
            const tones = tonesOf(mix(rgb('#aab3c2'), ORANGE, warm * 0.45 * (1 - fin / fins)));
            isoBox(
              ctx,
              VIEW,
              CPU.x + 5,
              CPU.y + 5,
              7 + fin * 4,
              CPU.size - 10,
              CPU.size - 10,
              2.3,
              tones,
            );
          }
          const top = 7 + fins * 4;
          isoBox(ctx, VIEW, CPU.x + 6, CPU.y + 6, top, CPU.size - 12, CPU.size - 12, 4, GRAPHITE);
          drawFan(
            ctx,
            CPU.x + CPU.size / 2,
            CPU.y + CPU.size / 2,
            top + 4.2,
            12,
            fanSpin,
            clamp(over + heat.cpu * 0.3, 0, 1),
            ORANGE,
          );
        },
      });

      // The graphics plant: long and low, two fans in the roof and a light bar along the front
      things.push({
        depth: GPU.x + GPU.w / 2 + GPU.y + GPU.d,
        draw: () => {
          const lit = Math.max(
            heat.gpu,
            hover === 'gpu' ? 0.7 : 0,
            over * 0.8,
            (built[2] ?? 0) * 0.6,
          );
          isoBox(
            ctx,
            VIEW,
            GPU.x,
            GPU.y,
            0,
            GPU.w,
            GPU.d,
            GPU.h,
            tonesOf(mix(rgb('#3b4152'), GOLD, gilt.gpu * 0.7)),
          );
          isoBox(ctx, VIEW, GPU.x + 2, GPU.y + 2, GPU.h, GPU.w - 4, GPU.d - 4, 2.4, STEEL);
          const face = GPU.y + GPU.d;
          isoFill(ctx, VIEW, css(mix(TEAL, [255, 255, 255], lit * 0.5), 0.45 + lit * 0.55), [
            [GPU.x + 3, face, 3],
            [GPU.x + GPU.w - 3, face, 3],
            [GPU.x + GPU.w - 3, face, 4.6 + (built[2] ?? 0) * 2.4],
            [GPU.x + 3, face, 4.6 + (built[2] ?? 0) * 2.4],
          ]);
          const glowAt = isoPoint(VIEW, GPU.x + GPU.w / 2, face + 4, 2);
          drawGlow(ctx, tealGlow, glowAt.x, glowAt.y, 60, 0.2 + lit * 0.5);
          isoFill(ctx, VIEW, css(ORANGE), [
            [GPU.x + GPU.w, GPU.y + 3, 2],
            [GPU.x + GPU.w, GPU.y + GPU.d - 3, 2],
            [GPU.x + GPU.w, GPU.y + GPU.d - 3, 3.4],
            [GPU.x + GPU.w, GPU.y + 3, 3.4],
          ]);
          for (const x of [GPU.x + 16, GPU.x + 46]) {
            drawFan(
              ctx,
              x,
              GPU.y + GPU.d / 2,
              GPU.h + 2.6,
              10.5,
              -fanSpin * 1.1 + x,
              clamp(over + heat.gpu * 0.4, 0, 1),
              TEAL,
            );
          }
        },
      });

      // The dock, where jobs arrive
      things.push({
        depth: DOCK.x + DOCK.w / 2 + DOCK.y + DOCK.d / 2,
        draw: () => {
          isoBox(ctx, VIEW, DOCK.x, DOCK.y + 8, 0, DOCK.w, DOCK.d - 8, 3, STEEL);
          for (let stripe = 0; stripe < 4; stripe += 1) {
            const x = DOCK.x + 1 + stripe * 6.5;
            isoFill(ctx, VIEW, css(ORANGE, 0.9), [
              [x, DOCK.y + 8, 3.05],
              [x + 3, DOCK.y + 8, 3.05],
              [x + 3, DOCK.y + DOCK.d, 3.05],
              [x, DOCK.y + DOCK.d, 3.05],
            ]);
          }
          for (const x of [DOCK.x + 2, DOCK.x + DOCK.w - 4]) {
            isoBox(ctx, VIEW, x, DOCK.y + 9, 3, 2, 2, 12, GRAPHITE);
          }
          isoBox(ctx, VIEW, DOCK.x + 2, DOCK.y + 9, 15, DOCK.w - 4, 2, 2, GRAPHITE);
          const lamp = isoPoint(VIEW, DOCK.x + DOCK.w / 2, DOCK.y + 10, 18);
          drawGlow(ctx, hotGlow, lamp.x, lamp.y, 16, 0.5 + 0.4 * Math.sin(now * 5));
        },
      });

      // The vault and what the town has earned
      things.push({
        depth: VAULT.x + VAULT.y + VAULT.size,
        draw: () => {
          isoBox(ctx, VIEW, VAULT.x, VAULT.y, 0, VAULT.size, VAULT.size, 8, BRONZE);
          const centre = isoPoint(VIEW, VAULT.x + 12, VAULT.y + 12, 10);
          drawGlow(
            ctx,
            goldGlow,
            centre.x,
            centre.y,
            50,
            0.25 + heat.vault * 0.6 + (hover === 'vault' ? 0.3 : 0),
          );
          for (let coin = 0; coin < stack; coin += 1) {
            isoCylinder(
              ctx,
              VIEW,
              VAULT.x + 12,
              VAULT.y + 12,
              8 + coin * 1.7,
              6.5,
              1.5,
              coin % 2 === 0 ? COIN : COIN_DARK,
            );
          }
        },
      });

      for (const job of jobs) {
        if (job.wait > 0) {
          continue;
        }
        const route = routeOf(job);
        const at = routePoint(route, job.along);
        things.push({
          depth: at.x + at.y + 2,
          draw: () => {
            const size = job.gold ? 6 : 3.6;
            const colour = job.gold ? GOLD : TEAL;
            const tail = routePoint(route, job.along - 9);
            const head = isoPoint(VIEW, at.x, at.y, 1);
            const back = isoPoint(VIEW, tail.x, tail.y, 1);
            ctx.globalCompositeOperation = 'lighter';
            strokeLine(ctx, css(colour, 0.5), job.gold ? 4 : 2.4, back.x, back.y, head.x, head.y);
            ctx.globalCompositeOperation = 'source-over';
            drawGlow(
              ctx,
              job.gold ? goldGlow : tealGlow,
              head.x,
              head.y - 4,
              job.gold ? 34 : 18,
              0.8,
            );
            isoBox(
              ctx,
              VIEW,
              at.x - size / 2,
              at.y - size / 2,
              0.6,
              size,
              size,
              size,
              tonesOf(colour, 0.2),
            );
            if (job.gold) {
              // The key the job carries
              const y = head.y - 26 + Math.sin(now * 6) * 2;
              ctx.strokeStyle = css(GOLD);
              ctx.lineWidth = 2.4;
              ctx.lineCap = 'round';
              ctx.beginPath();
              ctx.arc(head.x - 5, y, 4, 0, Math.PI * 2);
              ctx.moveTo(head.x - 1, y);
              ctx.lineTo(head.x + 9, y);
              ctx.moveTo(head.x + 5, y);
              ctx.lineTo(head.x + 5, y + 4);
              ctx.moveTo(head.x + 9, y);
              ctx.lineTo(head.x + 9, y + 4);
              ctx.stroke();
            }
          },
        });
      }
      for (const coin of coins) {
        things.push({
          depth: coin.x + coin.y + 4,
          draw: () => {
            isoCylinder(ctx, VIEW, coin.x, coin.y, coin.z, 3.4, 1.2, COIN);
          },
        });
      }
      things.sort((a, b) => a.depth - b.depth);
      for (const thing of things) {
        thing.draw();
      }

      // Heat coming off the tower while it is pushed
      if (over > 0) {
        const top = isoPoint(VIEW, 100, 100, 40);
        ctx.globalCompositeOperation = 'lighter';
        for (let i = 0; i < 9; i += 1) {
          const t = (now * 0.9 + i / 9) % 1;
          const sway = Math.sin(now * 3 + i * 2.3) * 9;
          fillDisc(
            ctx,
            css(ORANGE, (1 - t) * 0.8 * over),
            top.x + sway + (i - 4) * 5,
            top.y - t * 60,
            1.6 + (1 - t) * 1.6,
          );
        }
        ctx.globalCompositeOperation = 'source-over';
      }
      // A big payout rings out from the vault
      const paid = pulse(now, payAt, 1.1);
      if (paid > 0) {
        const centre = isoPoint(VIEW, VAULT.x + 12, VAULT.y + 12, 8);
        const spread = (now - payAt) * 190;
        ctx.globalCompositeOperation = 'lighter';
        ctx.lineWidth = 3.5;
        ctx.strokeStyle = css(GOLD, paid);
        ctx.beginPath();
        ctx.ellipse(
          centre.x,
          centre.y,
          spread * VIEW.across,
          spread * VIEW.down,
          0,
          0,
          Math.PI * 2,
        );
        ctx.stroke();
        drawGlow(ctx, goldGlow, centre.x, centre.y - 10, 120, paid * 0.8);
        ctx.globalCompositeOperation = 'source-over';
      }
      // Something newly built glints
      const fresh = pulse(now, buildAt, 0.7);
      if (fresh > 0) {
        ctx.globalCompositeOperation = 'lighter';
        for (let i = 0; i < 8; i += 1) {
          const angle = (i / 8) * Math.PI * 2 + now;
          const reach = 16 + (now - buildAt) * 70;
          const x = buildSpot.x + Math.cos(angle) * reach;
          const y = buildSpot.y + Math.sin(angle) * reach * 0.6;
          strokeLine(ctx, css(TEAL, fresh), 1.6, x - 4, y, x + 4, y);
          strokeLine(ctx, css(TEAL, fresh), 1.6, x, y - 4, x, y + 4);
        }
        ctx.globalCompositeOperation = 'source-over';
      }
    },

    click(x: number, y: number, now: number): void {
      if (level < 3) {
        level += 1;
        buildAt = now;
        buildSpot =
          level === 1
            ? isoPoint(VIEW, RAM.x + RAM.w / 2, RAM.rows[3], 20)
            : level === 2
              ? isoPoint(VIEW, 100, 100, 40)
              : isoPoint(VIEW, GPU.x + GPU.w / 2, GPU.y + GPU.d, 6);
        return;
      }
      buildAt = now;
      buildSpot = { x, y };
      spawn(false);
    },

    move(index: number, now: number): void {
      if (index === 0) {
        overAt = now;
      } else {
        spawn(true);
      }
    },
  };
}

export const createPipelineCityScene = stageScene(build);
