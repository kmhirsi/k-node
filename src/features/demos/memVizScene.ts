/**
 * MemViz eBPF: a process's address space as a wall of honeycomb, watched by a mechanical tracer
 * bee. The heap is honey rising from the bottom. Mapped regions are runs of capped cells that
 * appear from the top down, leave holes when they are unmapped, and are refilled where they fit.
 * The bee flies to every call as it happens.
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
  easeOutBack,
  fillDisc,
  fillOval,
  fillPoly,
  paintGlow,
  paintLayer,
  pulse,
  rgb,
  seeded,
  stageScene,
  strokeLine,
} from './artKit';
import { DEMO_H, DEMO_W } from './surface';

const TEAL = rgb('#5eead4');
const AMBER = rgb('#ffb62e');
const CORAL = rgb('#ff7a5c');

const RADIUS = 19;
const WIDTH = Math.sqrt(3) * RADIUS;
const PITCH = RADIUS * 1.5;
const COLS = 22;
/** Rows the mapped regions may use, from the top down. */
const MAP_ROWS = 6;
const MAP_CELLS = MAP_ROWS * COLS;
/** The heap fills from this row upwards, and never higher than HEAP_MOST cells. */
const HEAP_ROW = 11;
const HEAP_MOST = COLS * 4 - 3;
/** Where the first row of cells sits. */
const TOP = 10;
const TINTS: readonly Rgb[] = [rgb('#2fcfb4'), rgb('#59d98a'), rgb('#2aa9c9')];

interface Spot {
  readonly x: number;
  readonly y: number;
}

function centreOf(col: number, row: number): Spot {
  return { x: (col + (row % 2 === 0 ? 0 : 0.5)) * WIDTH - 4, y: row * PITCH + TOP };
}

function mapCentre(address: number): Spot {
  return centreOf(address % COLS, Math.floor(address / COLS));
}

function heapCentre(cell: number): Spot {
  return centreOf(cell % COLS, HEAP_ROW - Math.floor(cell / COLS));
}

/** The grid cell under a point: its row and column, which may lie outside the comb. */
function cellAt(x: number, y: number): { readonly col: number; readonly row: number } {
  const row = Math.round((y - TOP) / PITCH);
  return { row, col: Math.round((x + 4) / WIDTH - (row % 2 === 0 ? 0 : 0.5)) };
}

function traceHex(ctx: CanvasRenderingContext2D, x: number, y: number, radius: number): void {
  ctx.beginPath();
  for (let corner = 0; corner < 6; corner += 1) {
    const angle = (corner * Math.PI) / 3 - Math.PI / 2;
    const px = x + Math.cos(angle) * radius;
    const py = y + Math.sin(angle) * radius;
    if (corner === 0) {
      ctx.moveTo(px, py);
    } else {
      ctx.lineTo(px, py);
    }
  }
  ctx.closePath();
}

const COMB = { x: -8, y: -6, w: DEMO_W + 16, h: DEMO_H + 12 } as const;

/** The empty comb: wax walls lit from the middle, every cell a dark hollow. */
function paintComb(density: number): Layer | null {
  return paintLayer(density, COMB.w, COMB.h, (ctx) => {
    ctx.translate(-COMB.x, -COMB.y);
    const random = seeded(77);
    const wax = ctx.createRadialGradient(342, 300, 30, 342, 230, 470);
    wax.addColorStop(0, '#c9962a');
    wax.addColorStop(0.45, '#6e5519');
    wax.addColorStop(1, '#17170b');
    ctx.fillStyle = wax;
    ctx.fillRect(COMB.x, COMB.y, COMB.w, COMB.h);
    for (let row = -1; row <= HEAP_ROW + 1; row += 1) {
      for (let col = -1; col <= COLS; col += 1) {
        const { x, y } = centreOf(col, row);
        const hollow = ctx.createRadialGradient(x - 2, y - 3, 1, x, y, RADIUS);
        const depth = random();
        hollow.addColorStop(0, '#020d0a');
        hollow.addColorStop(0.7, depth < 0.5 ? '#071e15' : '#0a281c');
        hollow.addColorStop(1, depth < 0.2 ? '#0a2a1e' : '#123d2c');
        traceHex(ctx, x, y, RADIUS - 2.6);
        ctx.fillStyle = hollow;
        ctx.fill();
        // Light catches the lower inside wall
        ctx.strokeStyle = 'rgba(255, 214, 120, 0.22)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(x + (RADIUS - 3.4) * 0.866, y + (RADIUS - 3.4) * 0.5);
        ctx.lineTo(x, y + RADIUS - 3.4);
        ctx.lineTo(x - (RADIUS - 3.4) * 0.866, y + (RADIUS - 3.4) * 0.5);
        ctx.stroke();
      }
    }
  });
}

const SPRITE = { w: WIDTH + 4, h: RADIUS * 2 + 4 } as const;

function paintHoney(density: number): Layer | null {
  return paintLayer(density, SPRITE.w, SPRITE.h, (ctx) => {
    const x = SPRITE.w / 2;
    const y = SPRITE.h / 2;
    const honey = ctx.createLinearGradient(0, y - RADIUS, 0, y + RADIUS);
    honey.addColorStop(0, '#ffd15a');
    honey.addColorStop(0.5, '#ffac1c');
    honey.addColorStop(1, '#c96a00');
    traceHex(ctx, x, y, RADIUS - 2.2);
    ctx.fillStyle = honey;
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 244, 200, 0.75)';
    ctx.lineWidth = 1.6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(x, y, RADIUS - 6.4, Math.PI * 1.08, Math.PI * 1.5);
    ctx.stroke();
    fillDisc(ctx, 'rgba(255, 250, 225, 0.8)', x + 3.6, y - 5, 1.3);
  });
}

function paintCap(density: number, tint: Rgb): Layer | null {
  return paintLayer(density, SPRITE.w, SPRITE.h, (ctx) => {
    const x = SPRITE.w / 2;
    const y = SPRITE.h / 2;
    traceHex(ctx, x, y, RADIUS - 2);
    ctx.fillStyle = css(tint);
    ctx.fill();
    const shade = ctx.createLinearGradient(0, y - RADIUS, 0, y + RADIUS);
    shade.addColorStop(0, 'rgba(255, 255, 255, 0.3)');
    shade.addColorStop(0.5, 'rgba(255, 255, 255, 0)');
    shade.addColorStop(1, 'rgba(0, 30, 30, 0.4)');
    ctx.fillStyle = shade;
    ctx.fill();
    traceHex(ctx, x, y, RADIUS - 6.5);
    ctx.fillStyle = 'rgba(0, 40, 36, 0.22)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(235, 255, 250, 0.55)';
    ctx.lineWidth = 1;
    ctx.stroke();
  });
}

function drawSprite(
  ctx: CanvasRenderingContext2D,
  sprite: Layer | null,
  at: Spot,
  scale: number,
): void {
  if (sprite && scale > 0.02) {
    ctx.drawImage(
      sprite.canvas,
      at.x - (sprite.w * scale) / 2,
      at.y - (sprite.h * scale) / 2,
      sprite.w * scale,
      sprite.h * scale,
    );
  }
}

/** The tracer: copper abdomen, green thorax, one big lens for an eye. Drawn facing right. */
function drawBee(
  ctx: CanvasRenderingContext2D,
  now: number,
  lens: number,
  lensGlow: Layer | null,
): void {
  // Wings, caught twice so they read as a blur
  for (const [sweep, alpha] of [
    [Math.sin(now * 46) * 0.5, 0.3],
    [Math.sin(now * 46 + 2.1) * 0.5, 0.2],
  ] as const) {
    for (const [dx, lean] of [
      [-3, -0.95],
      [5, -0.6],
    ] as const) {
      ctx.save();
      ctx.translate(dx, -8);
      ctx.rotate(lean + sweep);
      fillOval(ctx, `rgba(215, 255, 244, ${alpha})`, -15, 0, 17, 6.5);
      ctx.strokeStyle = `rgba(235, 255, 250, ${alpha + 0.2})`;
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.ellipse(-15, 0, 17, 6.5, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }
  // Legs
  for (const [x, reach] of [
    [-5, -4],
    [1, 2],
    [7, 7],
  ] as const) {
    ctx.strokeStyle = '#0c241c';
    ctx.lineWidth = 1.6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x, 8);
    ctx.lineTo(x + reach * 0.5, 15);
    ctx.lineTo(x + reach, 19);
    ctx.stroke();
  }
  // Abdomen: banded copper, ending in the probe
  ctx.save();
  ctx.translate(-22, 5);
  ctx.rotate(0.22);
  strokeLine(ctx, '#d9e6e0', 1.6, -16, 0, -27, 2);
  fillDisc(ctx, css(TEAL), -27, 2, 1.8);
  ctx.beginPath();
  ctx.ellipse(0, 0, 19, 12.5, 0, 0, Math.PI * 2);
  ctx.fillStyle = '#d9822f';
  ctx.fill();
  ctx.save();
  ctx.clip();
  ctx.fillStyle = '#16251f';
  ctx.fillRect(-12, -14, 6, 28);
  ctx.fillRect(0, -14, 6, 28);
  ctx.fillStyle = 'rgba(40, 12, 0, 0.36)';
  ctx.fillRect(-22, 3, 44, 12);
  ctx.fillStyle = 'rgba(255, 236, 200, 0.5)';
  ctx.fillRect(-22, -10, 44, 2.4);
  ctx.restore();
  ctx.restore();
  // Thorax and head
  fillDisc(ctx, '#1d5d46', 0, 0, 11.5);
  fillDisc(ctx, 'rgba(4, 30, 22, 0.45)', 1, 3.5, 9.5);
  fillDisc(ctx, '#1d5d46', -0.5, -1, 9.5);
  ctx.strokeStyle = 'rgba(190, 255, 230, 0.55)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.arc(0, 0, 8, Math.PI * 1.1, Math.PI * 1.65);
  ctx.stroke();
  fillDisc(ctx, '#f5c84c', -3, 1, 2.2);
  fillDisc(ctx, '#1d5d46', -3, 1, 1);
  fillDisc(ctx, '#27765a', 15, -2, 9.5);
  fillDisc(ctx, 'rgba(4, 30, 22, 0.35)', 15.5, 1.5, 7.6);
  // Antennae
  ctx.strokeStyle = '#0c241c';
  ctx.lineWidth = 1.4;
  for (const [reach, rise] of [
    [9, -15],
    [14, -12],
  ] as const) {
    ctx.beginPath();
    ctx.moveTo(15, -10);
    ctx.quadraticCurveTo(16 + reach * 0.3, rise - 3, 15 + reach, rise);
    ctx.stroke();
    fillDisc(ctx, css(TEAL), 15 + reach, rise, 1.6);
  }
  // The lens
  fillDisc(ctx, '#d9e6e0', 19.5, -2.5, 7);
  fillDisc(ctx, '#04201a', 19.5, -2.5, 5.8);
  fillDisc(ctx, css(TEAL, 0.55 + lens * 0.45), 20, -2.5, 3.6 + lens * 0.8);
  fillDisc(ctx, '#ffffff', 21.6, -4.4, 1.2);
  drawGlow(ctx, lensGlow, 20, -2.5, 16 + lens * 16, 0.5 + lens * 0.5);
}

interface Region {
  readonly start: number;
  length: number;
  readonly tint: number;
}

interface Ring {
  readonly x: number;
  readonly y: number;
  readonly at: number;
  readonly colour: Rgb;
}

const BEE_SIZE = 1.9;
const SURGE_SECONDS = 6;
const TRACE_SECONDS = 4.5;

function build({ density, gaze }: Stage): Scene {
  const comb = paintComb(density);
  const honey = paintHoney(density);
  const caps = TINTS.map((tint) => paintCap(density, tint));
  const tealGlow = paintGlow(density, 30, TEAL);
  const amberGlow = paintGlow(density, 40, AMBER);
  const random = seeded(31_337);

  /** Which region owns each mapped address, or 0; and when each address last changed. */
  const owner = new Int16Array(MAP_CELLS);
  const changed = new Float32Array(MAP_CELLS).fill(-100);
  /** The tint an address had before it was freed, so the cap can be seen leaving. */
  const ghost = new Int8Array(MAP_CELLS);
  const regions = new Map<number, Region>();
  let nextId = 1;
  let heapTarget = COLS + 9;
  let heap = heapTarget;
  let eventIn = 0.5;
  let surgeAt = -100;
  let traceAt = -100;
  let hover = 0;
  const rings: Ring[] = [];
  const probes: { readonly address: number; readonly at: number }[] = [];
  const bee = { x: 380, y: 150, vx: 0, facing: 1, lens: 0 };
  let beeGoal: Spot = { x: 380, y: 150 };
  const motes = Array.from({ length: 12 }, () => ({
    x: random() * DEMO_W,
    y: random() * DEMO_H,
    drift: 4 + random() * 8,
    phase: random() * 6.3,
  }));

  /** The first free run of `length` addresses at or after `from`, or -1. */
  function findRoom(length: number, from: number): number {
    let run = 0;
    for (let address = from; address < MAP_CELLS; address += 1) {
      run = owner[address] === 0 ? run + 1 : 0;
      if (run === length) {
        return address - length + 1;
      }
    }
    return -1;
  }

  function claim(start: number, length: number, id: number, now: number, gap: number): void {
    for (let i = 0; i < length; i += 1) {
      owner[start + i] = id;
      changed[start + i] = now + i * gap;
      if (now - traceAt < TRACE_SECONDS) {
        probes.push({ address: start + i, at: now + i * gap });
      }
    }
  }

  function note(at: Spot, colour: Rgb, now: number): void {
    rings.push({ x: at.x, y: at.y, at: now, colour });
    beeGoal = at;
  }

  function mmap(length: number, now: number, from = 0, gap = 0.035): number {
    const start = findRoom(length, from);
    if (start === -1) {
      return -1;
    }
    const id = nextId;
    nextId += 1;
    regions.set(id, { start, length, tint: id % TINTS.length });
    claim(start, length, id, now, gap);
    note(mapCentre(start), TEAL, now);
    return id;
  }

  function munmap(id: number, now: number): void {
    const region = regions.get(id);
    if (!region) {
      return;
    }
    for (let i = 0; i < region.length; i += 1) {
      owner[region.start + i] = 0;
      ghost[region.start + i] = region.tint;
      changed[region.start + i] = now + i * 0.025;
    }
    regions.delete(id);
    note(mapCentre(region.start), CORAL, now);
  }

  /** Grows a region in place when the addresses after it are free; otherwise moves it. */
  function mremap(id: number, now: number): void {
    const region = regions.get(id);
    if (!region) {
      return;
    }
    const extra = 2 + Math.floor(random() * 3);
    const end = region.start + region.length;
    let free = 0;
    while (free < extra && end + free < MAP_CELLS && owner[end + free] === 0) {
      free += 1;
    }
    if (free === extra) {
      claim(end, extra, id, now, 0.05);
      region.length += extra;
      note(mapCentre(end), TEAL, now);
      return;
    }
    munmap(id, now);
    mmap(region.length + extra, now + 0.15);
  }

  function anyRegion(): number {
    const ids = [...regions.keys()];
    return ids[Math.floor(random() * ids.length)] ?? 0;
  }

  function mapped(): number {
    let total = 0;
    for (const region of regions.values()) {
      total += region.length;
    }
    return total;
  }

  function brk(cells: number, now: number): void {
    heapTarget = clamp(heapTarget + cells, 8, HEAP_MOST);
    note(heapCentre(Math.floor(heapTarget)), AMBER, now);
  }

  function happen(now: number): void {
    const fill = mapped() / MAP_CELLS;
    const roll = random();
    if (fill < 0.3 || (fill < 0.56 && roll < 0.42)) {
      const length = 3 + Math.floor(random() * 7);
      if (mmap(length, now, Math.floor(random() * MAP_CELLS * 0.85)) === -1) {
        mmap(length, now);
      }
    } else if (fill >= 0.56 || roll < 0.7) {
      munmap(anyRegion(), now);
    } else if (roll < 0.85) {
      brk(Math.round((random() - 0.4) * 18), now);
    } else {
      mremap(anyRegion(), now);
    }
  }

  // The process has been running for a while when the card is first seen
  for (let i = 0; i < 13; i += 1) {
    mmap(3 + Math.floor(random() * 7), -50, Math.floor(random() * MAP_CELLS * 0.85));
  }
  for (let i = 0; i < 3; i += 1) {
    munmap(anyRegion(), -50);
  }
  rings.length = 0;

  function regionAt(x: number, y: number): number {
    const { col, row } = cellAt(x, y);
    if (row < 0 || row >= MAP_ROWS || col < 0 || col >= COLS) {
      return 0;
    }
    return owner[row * COLS + col] ?? 0;
  }

  return {
    step(dt, now): void {
      const surging = now - surgeAt < SURGE_SECONDS;
      eventIn -= dt;
      if (eventIn <= 0) {
        eventIn = (surging ? 0.28 : 0.75) + random() * 0.5;
        happen(now);
      }
      if (!surging && now - surgeAt < SURGE_SECONDS + 0.2 && heapTarget > COLS * 2) {
        // The surge is over: the heap gives most of it back
        heapTarget = COLS + 7;
      }
      heap += (heapTarget - heap) * (1 - Math.exp(-dt * (surging ? 2.2 : 1.4)));

      const point = gaze.point;
      hover = point ? regionAt(point.x + gaze.x * 5, point.y + gaze.y * 3) : 0;
      const goal = point ?? beeGoal;
      const side = goal.x > DEMO_W - 90 ? -1 : 1;
      const targetX = clamp(goal.x - side * 84 + Math.sin(now * 1.3) * 6, 70, DEMO_W - 70);
      const targetY = clamp(goal.y - 46 + Math.sin(now * 2.1) * 5, 52, DEMO_H - 60);
      const ease = 1 - Math.exp(-dt * (point ? 6 : 3.2));
      const before = bee.x;
      bee.x += (targetX - bee.x) * ease;
      bee.y += (targetY - bee.y) * ease;
      bee.vx = dt > 0 ? (bee.x - before) / dt : 0;
      if (Math.abs(goal.x - bee.x) > 14) {
        bee.facing = goal.x > bee.x ? 1 : -1;
      }
      const lit = now - traceAt < TRACE_SECONDS ? 1 : point ? 0.6 : 0.2;
      bee.lens += (lit - bee.lens) * (1 - Math.exp(-dt * 8));

      while (rings.length > 0 && now - (rings[0]?.at ?? now) > 1) {
        rings.shift();
      }
      while (probes.length > 0 && now - (probes[0]?.at ?? now) > 0.5) {
        probes.shift();
      }
      for (const mote of motes) {
        mote.y -= mote.drift * dt;
        if (mote.y < -4) {
          mote.y = DEMO_H + 4;
        }
      }
    },

    draw(ctx, now): void {
      const panX = -gaze.x * 5;
      const panY = -gaze.y * 3;
      const surging = now - surgeAt < SURGE_SECONDS;
      drawLayer(ctx, comb, COMB.x + panX, COMB.y + panY);
      ctx.save();
      ctx.translate(panX, panY);

      // The heap: honey, row on row from the bottom, the newest cell still filling
      const full = Math.floor(heap);
      for (let cell = 0; cell <= full && cell < HEAP_MOST + COLS; cell += 1) {
        const at = heapCentre(cell);
        drawSprite(ctx, honey, at, cell < full ? 1 : heap - full);
      }
      const brim = heapCentre(Math.max(0, full - Math.floor(COLS / 2)));
      drawGlow(ctx, amberGlow, 342, brim.y + 26, 320, surging ? 0.5 : 0.3);
      if (surging) {
        for (let bubble = 0; bubble < 9; bubble += 1) {
          const rise = (now * (0.5 + bubble * 0.07) + bubble * 0.37) % 1;
          const bx = ((bubble * 83.7) % DEMO_W) + Math.sin(now * 3 + bubble) * 4;
          fillDisc(
            ctx,
            `rgba(255, 246, 210, ${(1 - rise) * 0.7})`,
            bx,
            DEMO_H - rise * (DEMO_H - brim.y),
            1.5 + (bubble % 3),
          );
        }
      }

      // Mapped regions: capped cells that pop in one after another, and shrink away when freed
      for (let address = 0; address < MAP_CELLS; address += 1) {
        const id = owner[address] ?? 0;
        const since = now - (changed[address] ?? -100);
        if (id !== 0) {
          const grown = since <= 0 ? 0 : since < 0.28 ? easeOutBack(since / 0.28) : 1;
          const region = regions.get(id);
          drawSprite(ctx, caps[region?.tint ?? 0] ?? null, mapCentre(address), grown);
        } else if (since < 0.22) {
          const left = since <= 0 ? 1 : 1 - since / 0.22;
          drawSprite(ctx, caps[ghost[address] ?? 0] ?? null, mapCentre(address), left);
        }
      }

      // The region under the lens is outlined, cell by cell
      const held = regions.get(hover);
      if (held) {
        ctx.strokeStyle = 'rgba(240, 255, 250, 0.95)';
        ctx.lineWidth = 1.8;
        for (let i = 0; i < held.length; i += 1) {
          const at = mapCentre(held.start + i);
          traceHex(ctx, at.x, at.y, RADIUS - 2);
          ctx.stroke();
        }
        const first = mapCentre(held.start);
        const last = mapCentre(held.start + held.length - 1);
        drawGlow(ctx, tealGlow, first.x, first.y, 26, 0.8);
        drawGlow(ctx, tealGlow, last.x, last.y, 26, 0.8);
      }

      for (const ring of rings) {
        const t = now - ring.at;
        if (t > 0) {
          ctx.strokeStyle = css(ring.colour, (1 - t) * 0.9);
          ctx.lineWidth = 2;
          traceHex(ctx, ring.x, ring.y, RADIUS + t * 40);
          ctx.stroke();
        }
      }

      // Pollen in the air
      for (const mote of motes) {
        fillDisc(
          ctx,
          `rgba(255, 226, 150, ${0.25 + Math.sin(now * 1.4 + mote.phase) * 0.15})`,
          mote.x + Math.sin(now * 0.7 + mote.phase) * 6,
          mote.y,
          1.2,
        );
      }
      ctx.restore();

      // While a trace runs, a thread of light ties the lens to every page as it is mapped
      const lensX = bee.x + bee.facing * 20 * BEE_SIZE;
      const lensY = bee.y - 2.5 * BEE_SIZE;
      for (const probe of probes) {
        const t = now - probe.at;
        if (t > 0) {
          const at = mapCentre(probe.address);
          strokeLine(
            ctx,
            css(TEAL, (1 - t / 0.5) * 0.8),
            1.4,
            lensX,
            lensY,
            at.x + panX,
            at.y + panY,
          );
        }
      }
      const tracing = now - traceAt;
      if (tracing < 1.4) {
        ctx.strokeStyle = css(TEAL, (1 - tracing / 1.4) * 0.7);
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.arc(lensX, lensY, 12 + tracing * 240, 0, Math.PI * 2);
        ctx.stroke();
      }
      // The lens's cone of light on whatever it is looking at
      const look = gaze.point ?? beeGoal;
      const reach = Math.hypot(look.x - lensX, look.y - lensY);
      if (reach > 8) {
        const nx = (look.y - lensY) / reach;
        const ny = -(look.x - lensX) / reach;
        const cone = ctx.createLinearGradient(lensX, lensY, look.x, look.y);
        cone.addColorStop(0, css(TEAL, 0.1 + bee.lens * 0.34));
        cone.addColorStop(1, css(TEAL, 0));
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        fillPoly(ctx, cone, [
          lensX,
          lensY,
          look.x + nx * 22,
          look.y + ny * 22,
          look.x - nx * 22,
          look.y - ny * 22,
        ]);
        ctx.restore();
      }

      // The bee and its shadow on the comb
      fillOval(ctx, 'rgba(0, 10, 6, 0.36)', bee.x + 14, bee.y + 44, 52, 15);
      ctx.save();
      ctx.translate(bee.x, bee.y);
      ctx.scale(bee.facing * BEE_SIZE, BEE_SIZE);
      ctx.rotate(clamp(bee.vx * 0.0011 * bee.facing, -0.3, 0.3) + Math.sin(now * 2.6) * 0.04);
      drawBee(ctx, now, bee.lens + pulse(now, traceAt, 0.5), tealGlow);
      ctx.restore();
    },

    click(x, y, now): void {
      const { col, row } = cellAt(x + gaze.x * 5, y + gaze.y * 3);
      if (row >= MAP_ROWS + 1) {
        // Down in the heap a tap moves the break to where it landed
        const cells = (HEAP_ROW - row) * COLS + clamp(col, 0, COLS - 1) + 1;
        brk(cells - heapTarget, now);
        return;
      }
      if (row < 0 || row >= MAP_ROWS || col < 0 || col >= COLS) {
        return;
      }
      const address = row * COLS + col;
      const id = owner[address] ?? 0;
      if (id !== 0) {
        munmap(id, now);
        return;
      }
      // An empty cell is mapped, with as many of the free cells after it as it can take
      let length = 1;
      const wanted = 4 + Math.floor(random() * 6);
      while (length < wanted && address + length < MAP_CELLS && owner[address + length] === 0) {
        length += 1;
      }
      mmap(length, now, address);
    },

    move(index, now): void {
      if (index === 0) {
        // Trace mmap: one large mapping, followed page by page
        traceAt = now;
        const length = 11 + Math.floor(random() * 5);
        if (mmap(length, now + 0.2, 0, 0.07) === -1) {
          munmap(anyRegion(), now);
          munmap(anyRegion(), now);
          mmap(8, now + 0.3, 0, 0.07);
        }
        eventIn = 1.6;
        return;
      }
      // Heap Surge: the break shoots up while the mappings above it churn into fragments
      surgeAt = now;
      heapTarget = HEAP_MOST;
      note(heapCentre(HEAP_MOST - 11), AMBER, now);
      for (let i = 0; i < 4; i += 1) {
        munmap(anyRegion(), now + i * 0.1);
      }
      eventIn = 0.3;
    },
  };
}

export const createMemVizScene = stageScene(build);
