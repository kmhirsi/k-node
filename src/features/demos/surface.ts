export const DEMO_W = 684;
export const DEMO_H = 334;

function surfaceResolution(): number {
  if (typeof window === 'undefined') {
    return 1.5;
  }
  const coarse = window.matchMedia?.('(pointer: coarse)').matches ?? false;
  return coarse || window.innerWidth < 768 ? 1.0 : 1.5;
}

export const MONO = '"JetBrains Mono", ui-monospace, monospace';
export const SANS = '"Space Grotesk", ui-sans-serif, system-ui, sans-serif';

export type PointerKind = 'move' | 'click' | 'leave';

/**
 * A demo that draws itself onto a canvas. The canvas is used as a texture on the 3D card
 * (or displayed directly in the no-WebGL fallback). Coordinates are in logical DEMO_W x DEMO_H px.
 */
export interface DemoSurface {
  readonly canvas: HTMLCanvasElement;
  update(timeMs: number): void;
  pointer(x: number, y: number, kind: PointerKind): void;
  triggerMove?(moveIndex: number): void;
  dispose(): void;
}

export type DemoFactory = () => DemoSurface;

export function createSurfaceCanvas(): {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D | null;
} {
  const resolution = surfaceResolution();
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(DEMO_W * resolution);
  canvas.height = Math.round(DEMO_H * resolution);
  let ctx: CanvasRenderingContext2D | null = null;
  try {
    ctx = canvas.getContext('2d');
  } catch {
    ctx = null;
  }
  ctx?.scale(resolution, resolution);
  return { canvas, ctx };
}

export function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function inRect(
  px: number,
  py: number,
  rect: { x: number; y: number; w: number; h: number },
): boolean {
  return px >= rect.x && px <= rect.x + rect.w && py >= rect.y && py <= rect.y + rect.h;
}
