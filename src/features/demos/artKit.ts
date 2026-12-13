/**
 * Shared drawing kit for the illustrated card scenes: colour, seeded randomness, pre-painted
 * layers, the pointer-driven parallax and the print finish every scene ends with.
 */
import {
  DEMO_H,
  DEMO_W,
  type DemoFactory,
  type DemoSurface,
  type PointerKind,
  createSurfaceCanvas,
} from './surface';

export type Rgb = readonly [number, number, number];

export function clamp(value: number, low: number, high: number): number {
  return Math.min(high, Math.max(low, value));
}

export function lerp(from: number, to: number, t: number): number {
  return from + (to - from) * t;
}

export function smoothstep(edge0: number, edge1: number, value: number): number {
  const t = clamp((value - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

export function easeOutCubic(t: number): number {
  const u = 1 - clamp(t, 0, 1);
  return 1 - u * u * u;
}

/** Overshoots a little before it settles, like something with weight snapping into place. */
export function easeOutBack(t: number): number {
  const u = clamp(t, 0, 1) - 1;
  return 1 + 2.4 * u * u * u + 1.4 * u * u;
}

/** A 0..1..0 bump over `duration` seconds that starts at `start`; 0 outside it. */
export function pulse(now: number, start: number, duration: number): number {
  const t = (now - start) / duration;
  return t <= 0 || t >= 1 ? 0 : Math.sin(t * Math.PI);
}

/** Deterministic random numbers, so a scene paints the same stars and scratches every time. */
export function seeded(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d_2b_79_f5) >>> 0;
    let z = state;
    z = Math.imul(z ^ (z >>> 15), z | 1);
    z ^= z + Math.imul(z ^ (z >>> 7), z | 61);
    return ((z ^ (z >>> 14)) >>> 0) / 4_294_967_296;
  };
}

/** A repeatable number in 0..1 for three whole numbers, with no state to keep. */
export function scatter(a: number, b: number, c: number): number {
  let z =
    (Math.imul(a, 0x9e_37_79_b1) ^ Math.imul(b, 0x85_eb_ca_6b) ^ Math.imul(c, 0xc2_b2_ae_35)) >>> 0;
  z = Math.imul(z ^ (z >>> 15), z | 1);
  z ^= z + Math.imul(z ^ (z >>> 7), z | 61);
  return ((z ^ (z >>> 14)) >>> 0) / 4_294_967_296;
}

export function rgb(hex: string): Rgb {
  const value = Number.parseInt(hex.slice(1), 16);
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
}

export function css(colour: Rgb, alpha = 1): string {
  const [r, g, b] = colour;
  return alpha >= 1
    ? `rgb(${Math.round(r)}, ${Math.round(g)}, ${Math.round(b)})`
    : `rgba(${Math.round(r)}, ${Math.round(g)}, ${Math.round(b)}, ${alpha})`;
}

export function mix(from: Rgb, to: Rgb, t: number): Rgb {
  return [lerp(from[0], to[0], t), lerp(from[1], to[1], t), lerp(from[2], to[2], t)];
}

/** A picture painted once and then only copied, at the pixel density of the card's canvas. */
export interface Layer {
  readonly canvas: HTMLCanvasElement;
  readonly w: number;
  readonly h: number;
}

export function paintLayer(
  density: number,
  w: number,
  h: number,
  paint: (ctx: CanvasRenderingContext2D) => void,
): Layer | null {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(w * density));
  canvas.height = Math.max(1, Math.round(h * density));
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return null;
  }
  ctx.scale(density, density);
  paint(ctx);
  return { canvas, w, h };
}

export function drawLayer(
  ctx: CanvasRenderingContext2D,
  layer: Layer | null,
  x: number,
  y: number,
): void {
  if (layer) {
    ctx.drawImage(layer.canvas, x, y, layer.w, layer.h);
  }
}

/**
 * Draws a layer as wide as the scene that repeats sideways, slid left by `offset`. It is kept on
 * whole pixels of a canvas of the given density, so the two copies meet without a seam.
 */
export function drawRepeating(
  ctx: CanvasRenderingContext2D,
  layer: Layer | null,
  offset: number,
  y: number,
  density: number,
): void {
  const along = ((offset % DEMO_W) + DEMO_W) % DEMO_W;
  const x = -Math.round(along * density) / density;
  drawLayer(ctx, layer, x, y);
  drawLayer(ctx, layer, x + DEMO_W, y);
}

/** A soft round light, drawn additively wherever something glows. */
export function paintGlow(density: number, radius: number, colour: Rgb): Layer | null {
  return paintLayer(density, radius * 2, radius * 2, (ctx) => {
    const fade = ctx.createRadialGradient(radius, radius, 0, radius, radius, radius);
    fade.addColorStop(0, css(colour, 1));
    fade.addColorStop(0.25, css(colour, 0.55));
    fade.addColorStop(0.6, css(colour, 0.14));
    fade.addColorStop(1, css(colour, 0));
    ctx.fillStyle = fade;
    ctx.fillRect(0, 0, radius * 2, radius * 2);
  });
}

export function drawGlow(
  ctx: CanvasRenderingContext2D,
  glow: Layer | null,
  x: number,
  y: number,
  radius: number,
  alpha: number,
): void {
  if (!glow || alpha <= 0) {
    return;
  }
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = Math.min(1, alpha);
  ctx.drawImage(glow.canvas, x - radius, y - radius, radius * 2, radius * 2);
  ctx.restore();
}

/**
 * Where the viewer is looking, eased, as -1..1 on both axes. Scenes shift their layers against it
 * so the picture has depth. With nobody pointing at the card it drifts slowly on its own.
 */
export interface Gaze {
  readonly x: number;
  readonly y: number;
  /** The pointer in scene pixels, or null when it is not over the art. */
  readonly point: { readonly x: number; readonly y: number } | null;
  aim(x: number, y: number): void;
  release(): void;
  step(dtSec: number, nowSec: number): void;
}

export function createGaze(): Gaze {
  let x = 0;
  let y = 0;
  let point: { x: number; y: number } | null = null;
  return {
    get x(): number {
      return x;
    },
    get y(): number {
      return y;
    },
    get point(): { readonly x: number; readonly y: number } | null {
      return point;
    },
    aim(px: number, py: number): void {
      point = { x: clamp(px, 0, DEMO_W), y: clamp(py, 0, DEMO_H) };
    },
    release(): void {
      point = null;
    },
    step(dtSec: number, nowSec: number): void {
      const targetX = point ? (point.x / DEMO_W) * 2 - 1 : Math.sin(nowSec * 0.31) * 0.42;
      const targetY = point ? (point.y / DEMO_H) * 2 - 1 : Math.sin(nowSec * 0.23 + 1.3) * 0.3;
      const ease = 1 - Math.exp(-dtSec * (point ? 7 : 2.2));
      x += (targetX - x) * ease;
      y += (targetY - y) * ease;
    },
  };
}

/** The finish shared by every scene: darkened corners and a fixed print grain. */
export interface Finish {
  apply(ctx: CanvasRenderingContext2D, canvas: HTMLCanvasElement): void;
}

export function createFinish(density: number, grainStrength = 0.2): Finish {
  const vignette = paintLayer(density, DEMO_W, DEMO_H, (ctx) => {
    const shade = ctx.createRadialGradient(
      DEMO_W / 2,
      DEMO_H * 0.46,
      DEMO_H * 0.42,
      DEMO_W / 2,
      DEMO_H / 2,
      DEMO_W * 0.66,
    );
    shade.addColorStop(0, 'rgba(0, 0, 0, 0)');
    shade.addColorStop(1, 'rgba(0, 0, 0, 0.5)');
    ctx.fillStyle = shade;
    ctx.fillRect(0, 0, DEMO_W, DEMO_H);
  });

  const TILE = 180;
  const tile = document.createElement('canvas');
  tile.width = TILE;
  tile.height = TILE;
  const tileCtx = tile.getContext('2d');
  if (tileCtx) {
    const noise = tileCtx.createImageData(TILE, TILE);
    const random = seeded(7919);
    for (let i = 0; i < noise.data.length; i += 4) {
      // Two draws averaged: mostly mid grey, with the odd darker or lighter speck
      const value = 128 + (random() + random() - 1) * 120;
      noise.data[i] = value;
      noise.data[i + 1] = value;
      noise.data[i + 2] = value;
      noise.data[i + 3] = 255;
    }
    tileCtx.putImageData(noise, 0, 0);
  }

  let pattern: CanvasPattern | null = null;
  return {
    apply(ctx: CanvasRenderingContext2D, canvas: HTMLCanvasElement): void {
      drawLayer(ctx, vignette, 0, 0);
      if (!tileCtx || grainStrength <= 0) {
        return;
      }
      pattern ??= ctx.createPattern(tile, 'repeat');
      if (!pattern) {
        return;
      }
      ctx.save();
      // In device pixels, so the grain stays one pixel fine at any density
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalCompositeOperation = 'overlay';
      ctx.globalAlpha = grainStrength;
      ctx.fillStyle = pattern;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.restore();
    },
  };
}

/** Pixel density of a scene's canvas relative to its DEMO_W x DEMO_H drawing space. */
export function densityOf(canvas: HTMLCanvasElement): number {
  return canvas.width / DEMO_W;
}

/** Flat x, y pairs. */
export type Points = readonly number[];

export function tracePoly(ctx: CanvasRenderingContext2D, points: Points, close = true): void {
  ctx.beginPath();
  for (let i = 0; i + 1 < points.length; i += 2) {
    const x = points[i] ?? 0;
    const y = points[i + 1] ?? 0;
    if (i === 0) {
      ctx.moveTo(x, y);
    } else {
      ctx.lineTo(x, y);
    }
  }
  if (close) {
    ctx.closePath();
  }
}

export type Paint = string | CanvasGradient;

export function fillPoly(ctx: CanvasRenderingContext2D, paint: Paint, points: Points): void {
  tracePoly(ctx, points);
  ctx.fillStyle = paint;
  ctx.fill();
}

export function fillDisc(
  ctx: CanvasRenderingContext2D,
  paint: Paint,
  x: number,
  y: number,
  radius: number,
): void {
  ctx.fillStyle = paint;
  ctx.beginPath();
  ctx.arc(x, y, Math.max(0, radius), 0, Math.PI * 2);
  ctx.fill();
}

export function fillOval(
  ctx: CanvasRenderingContext2D,
  paint: Paint,
  x: number,
  y: number,
  rx: number,
  ry: number,
  turn = 0,
): void {
  ctx.fillStyle = paint;
  ctx.beginPath();
  ctx.ellipse(x, y, Math.max(0, rx), Math.max(0, ry), turn, 0, Math.PI * 2);
  ctx.fill();
}

/** A straight stroke with round ends. */
export function strokeLine(
  ctx: CanvasRenderingContext2D,
  paint: Paint,
  width: number,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
): void {
  ctx.strokeStyle = paint;
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.lineTo(x1, y1);
  ctx.stroke();
}

export function roundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

/** A path through a scene, as x, y pairs. */
export type Route = readonly (readonly [number, number])[];

export function routeLength(route: Route): number {
  let total = 0;
  for (let i = 1; i < route.length; i += 1) {
    const a = route[i - 1];
    const b = route[i];
    if (a && b) {
      total += Math.hypot(b[0] - a[0], b[1] - a[1]);
    }
  }
  return total;
}

/** The point `along` units into a route; it stops at the route's end. */
export function routePoint(
  route: Route,
  along: number,
): { readonly x: number; readonly y: number } {
  let left = Math.max(0, along);
  for (let i = 1; i < route.length; i += 1) {
    const a = route[i - 1];
    const b = route[i];
    if (!a || !b) {
      continue;
    }
    const span = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (left <= span || i === route.length - 1) {
      const t = span > 0 ? Math.min(1, left / span) : 0;
      return { x: lerp(a[0], b[0], t), y: lerp(a[1], b[1], t) };
    }
    left -= span;
  }
  const first = route[0];
  return { x: first?.[0] ?? 0, y: first?.[1] ?? 0 };
}

/** A top-to-bottom gradient from offset and colour pairs. */
export function fadeDown(
  ctx: CanvasRenderingContext2D,
  y0: number,
  y1: number,
  stops: readonly (readonly [number, string])[],
): CanvasGradient {
  const fade = ctx.createLinearGradient(0, y0, 0, y1);
  for (const [offset, colour] of stops) {
    fade.addColorStop(offset, colour);
  }
  return fade;
}

/** What a scene is given to build itself with. */
export interface Stage {
  readonly density: number;
  readonly gaze: Gaze;
}

/**
 * One illustrated scene. `step` advances it and always runs; `draw` paints it and only runs where
 * there is a canvas to paint on. Times are in seconds.
 */
export interface Scene {
  step(dt: number, now: number): void;
  draw(ctx: CanvasRenderingContext2D, now: number): void;
  /** The art was clicked or tapped at this point, in scene pixels. */
  click?(x: number, y: number, now: number): void;
  /** One of the card's two moves was played. */
  move?(index: number, now: number): void;
}

/** The longest step a scene is asked to take, so a slow device shows fewer frames, not slower ones. */
const LONGEST_STEP = 0.15;

/**
 * Turns a scene into the surface a card shows: it owns the canvas, the clock, the gaze and the
 * print finish, so a scene is only its own picture and behaviour.
 */
export function stageScene(build: (stage: Stage) => Scene, grain = 0.2): DemoFactory {
  return (resolution): DemoSurface => {
    const { canvas, ctx } = createSurfaceCanvas(resolution);
    const density = densityOf(canvas);
    const gaze = createGaze();
    const scene = build({ density, gaze });
    const finish = ctx ? createFinish(density, grain) : null;
    let lastMs = -1;
    let now = 0;
    return {
      canvas,
      update(timeMs: number): void {
        const dt = lastMs < 0 ? 0 : clamp((timeMs - lastMs) / 1000, 0, LONGEST_STEP);
        lastMs = timeMs;
        now = timeMs / 1000;
        gaze.step(dt, now);
        scene.step(dt, now);
        if (!ctx) {
          return;
        }
        ctx.save();
        scene.draw(ctx, now);
        ctx.restore();
        finish?.apply(ctx, canvas);
      },
      pointer(x: number, y: number, kind: PointerKind): void {
        if (kind === 'leave') {
          gaze.release();
          return;
        }
        gaze.aim(x, y);
        if (kind === 'click') {
          scene.click?.(x, y, now);
        }
      },
      triggerMove(index: number): void {
        scene.move?.(index, now);
      },
      dispose(): void {
        gaze.release();
      },
    };
  };
}
