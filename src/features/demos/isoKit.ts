/**
 * Isometric drawing for the diorama scenes: a floor seen from above and to one side, lit from the
 * left. Floor x runs down to the right, floor y down to the left, z straight up; whatever has the
 * larger x + y is nearer the viewer.
 */
import { type Paint, type Rgb, css, mix } from './artKit';

export interface IsoView {
  /** Where the floor's origin lands on screen. */
  readonly x: number;
  readonly y: number;
  /** Screen pixels per floor unit sideways and downwards, and per unit of height. */
  readonly across: number;
  readonly down: number;
  readonly up: number;
}

export interface Spot {
  readonly x: number;
  readonly y: number;
}

export type Point3 = readonly [number, number, number];

export function isoPoint(view: IsoView, x: number, y: number, z = 0): Spot {
  return {
    x: view.x + (x - y) * view.across,
    y: view.y + (x + y) * view.down - z * view.up,
  };
}

/** The floor point under a screen point. */
export function isoFloor(view: IsoView, sx: number, sy: number): Spot {
  const u = (sx - view.x) / view.across;
  const v = (sy - view.y) / view.down;
  return { x: (u + v) / 2, y: (v - u) / 2 };
}

function isoPath(ctx: CanvasRenderingContext2D, view: IsoView, points: readonly Point3[]): void {
  ctx.beginPath();
  for (const [i, [x, y, z]] of points.entries()) {
    const spot = isoPoint(view, x, y, z);
    if (i === 0) {
      ctx.moveTo(spot.x, spot.y);
    } else {
      ctx.lineTo(spot.x, spot.y);
    }
  }
}

export function isoFill(
  ctx: CanvasRenderingContext2D,
  view: IsoView,
  paint: Paint,
  points: readonly Point3[],
): void {
  isoPath(ctx, view, points);
  ctx.closePath();
  ctx.fillStyle = paint;
  ctx.fill();
}

export function isoStroke(
  ctx: CanvasRenderingContext2D,
  view: IsoView,
  paint: Paint,
  width: number,
  points: readonly Point3[],
): void {
  isoPath(ctx, view, points);
  ctx.strokeStyle = paint;
  ctx.lineWidth = width;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.stroke();
}

/** The three tones of a lit solid, and the light caught along its top edges. */
export interface Tones {
  readonly top: string;
  readonly left: string;
  readonly right: string;
  readonly edge: string;
}

const WHITE: Rgb = [255, 255, 255];
const DARK: Rgb = [8, 8, 16];

export function tonesOf(base: Rgb, lift = 0): Tones {
  return {
    top: css(mix(base, WHITE, 0.2 + lift)),
    left: css(mix(base, DARK, 0.14 - lift * 0.4)),
    right: css(mix(base, DARK, 0.46 - lift * 0.4)),
    edge: css(mix(base, WHITE, 0.6), 0.75),
  };
}

/** A box with its far corner at (x, y, z): the top and the two sides that face the viewer. */
export function isoBox(
  ctx: CanvasRenderingContext2D,
  view: IsoView,
  x: number,
  y: number,
  z: number,
  w: number,
  d: number,
  h: number,
  tones: Tones,
): void {
  const top = z + h;
  isoFill(ctx, view, tones.left, [
    [x, y + d, z],
    [x + w, y + d, z],
    [x + w, y + d, top],
    [x, y + d, top],
  ]);
  isoFill(ctx, view, tones.right, [
    [x + w, y + d, z],
    [x + w, y, z],
    [x + w, y, top],
    [x + w, y + d, top],
  ]);
  isoFill(ctx, view, tones.top, [
    [x, y + d, top],
    [x + w, y + d, top],
    [x + w, y, top],
    [x, y, top],
  ]);
  isoStroke(ctx, view, tones.edge, 1, [
    [x, y + d, top],
    [x + w, y + d, top],
    [x + w, y, top],
  ]);
}

/** A circle lying flat at height z. */
export function isoDisc(
  ctx: CanvasRenderingContext2D,
  view: IsoView,
  paint: Paint,
  x: number,
  y: number,
  z: number,
  radius: number,
): void {
  const centre = isoPoint(view, x, y, z);
  ctx.fillStyle = paint;
  ctx.beginPath();
  ctx.ellipse(
    centre.x,
    centre.y,
    radius * view.across * Math.SQRT2,
    radius * view.down * Math.SQRT2,
    0,
    0,
    Math.PI * 2,
  );
  ctx.fill();
}

/** An upright cylinder standing at height z. */
export function isoCylinder(
  ctx: CanvasRenderingContext2D,
  view: IsoView,
  x: number,
  y: number,
  z: number,
  radius: number,
  h: number,
  tones: Tones,
): void {
  const foot = isoPoint(view, x, y, z);
  const head = isoPoint(view, x, y, z + h);
  const rx = radius * view.across * Math.SQRT2;
  const ry = radius * view.down * Math.SQRT2;
  ctx.fillStyle = tones.right;
  ctx.beginPath();
  ctx.ellipse(foot.x, foot.y, rx, ry, 0, 0, Math.PI);
  ctx.lineTo(head.x - rx, head.y);
  ctx.lineTo(head.x + rx, head.y);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = tones.left;
  ctx.beginPath();
  ctx.ellipse(foot.x, foot.y, rx, ry, 0, Math.PI * 0.5, Math.PI);
  ctx.lineTo(head.x - rx, head.y);
  ctx.lineTo(head.x, head.y);
  ctx.lineTo(foot.x, foot.y + ry);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = tones.top;
  ctx.beginPath();
  ctx.ellipse(head.x, head.y, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
}

/** An outlined circle lying flat at height z. */
export function isoRing(
  ctx: CanvasRenderingContext2D,
  view: IsoView,
  paint: Paint,
  width: number,
  x: number,
  y: number,
  z: number,
  radius: number,
): void {
  const centre = isoPoint(view, x, y, z);
  ctx.strokeStyle = paint;
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.ellipse(
    centre.x,
    centre.y,
    Math.max(0, radius) * view.across * Math.SQRT2,
    Math.max(0, radius) * view.down * Math.SQRT2,
    0,
    0,
    Math.PI * 2,
  );
  ctx.stroke();
}

/** A rectangle on a wall that looks down-left: constant y, between x0..x1 and z0..z1. */
export function faceLeft(y: number, x0: number, x1: number, z0: number, z1: number): Point3[] {
  return [
    [x0, y, z0],
    [x1, y, z0],
    [x1, y, z1],
    [x0, y, z1],
  ];
}

/** The same on a wall that looks down-right: constant x, between y0..y1 and z0..z1. */
export function faceRight(x: number, y0: number, y1: number, z0: number, z1: number): Point3[] {
  return [
    [x, y0, z0],
    [x, y1, z0],
    [x, y1, z1],
    [x, y0, z1],
  ];
}

/** A rectangle lying flat at height z. */
export function faceTop(z: number, x0: number, y0: number, x1: number, y1: number): Point3[] {
  return [
    [x0, y0, z],
    [x1, y0, z],
    [x1, y1, z],
    [x0, y1, z],
  ];
}
