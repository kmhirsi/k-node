export const DEMO_W = 684;
export const DEMO_H = 334;

function surfaceResolution(): number {
  if (typeof window === 'undefined') {
    return 1.5;
  }
  const coarse = window.matchMedia?.('(pointer: coarse)').matches ?? false;
  return coarse || window.innerWidth < 768 ? 1.0 : 1.5;
}

export type PointerKind = 'move' | 'click' | 'leave';

/**
 * The art of a Project Card: a scene that draws itself onto a canvas. The canvas is used as a
 * texture on the 3D card (or displayed directly in the no-WebGL fallback). Coordinates are in
 * logical DEMO_W x DEMO_H px.
 */
export interface DemoSurface {
  readonly canvas: HTMLCanvasElement;
  update(timeMs: number): void;
  pointer(x: number, y: number, kind: PointerKind): void;
  triggerMove?(moveIndex: number): void;
  dispose(): void;
}

/**
 * Makes the art of one card. `resolution` is canvas pixels per scene pixel; left out, it is the one
 * that suits the device. The booster wrapper asks for more, to print a scene large.
 */
export type DemoFactory = (resolution?: number) => DemoSurface;

export function createSurfaceCanvas(resolution = surfaceResolution()): {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D | null;
} {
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
