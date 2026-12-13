import { DEMO_H, DEMO_W, type DemoFactory, type DemoSurface } from './surface';

export type DemoCleanup = () => void;

export interface DemoRegistry {
  register(demoId: string, factory: DemoFactory): void;
  has(demoId: string): boolean;
  /**
   * Creates a canvas-backed surface (used as a texture on the 3D cards). `resolution` is canvas
   * pixels per scene pixel; left out, it is the one that suits the device.
   */
  create(demoId: string, resolution?: number): DemoSurface | null;
  /** Mounts the surface into a plain DOM container (no-WebGL fallback). */
  mount(demoId: string, container: HTMLElement): DemoCleanup;
}

export function createDemoRegistry(): DemoRegistry {
  const entries = new Map<string, DemoFactory>();

  function create(demoId: string, resolution?: number): DemoSurface | null {
    return entries.get(demoId)?.(resolution) ?? null;
  }

  return {
    register(demoId: string, factory: DemoFactory): void {
      entries.set(demoId, factory);
    },
    has(demoId: string): boolean {
      return entries.has(demoId);
    },
    create,
    mount(demoId: string, container: HTMLElement): DemoCleanup {
      const surface = create(demoId);
      if (!surface) {
        container.innerHTML = `
          <div class="rounded bg-[#0a0c0d] border border-[#232c30] p-4 text-center font-mono text-xs text-[#85939a]">
            Interactive demo slot ready (${demoId})
          </div>
        `;
        return () => {};
      }

      const canvas = surface.canvas;
      canvas.className = 'w-full h-auto block rounded border border-[#232c30]';
      canvas.style.aspectRatio = `${DEMO_W} / ${DEMO_H}`;
      container.replaceChildren(canvas);

      const toLogical = (e: MouseEvent): { x: number; y: number } => {
        const rect = canvas.getBoundingClientRect();
        return {
          x: ((e.clientX - rect.left) / Math.max(1, rect.width)) * DEMO_W,
          y: ((e.clientY - rect.top) / Math.max(1, rect.height)) * DEMO_H,
        };
      };
      const onMove = (e: MouseEvent): void => {
        const p = toLogical(e);
        surface.pointer(p.x, p.y, 'move');
      };
      const onClick = (e: MouseEvent): void => {
        const p = toLogical(e);
        surface.pointer(p.x, p.y, 'click');
      };
      const onLeave = (): void => {
        surface.pointer(0, 0, 'leave');
      };
      canvas.addEventListener('mousemove', onMove);
      canvas.addEventListener('click', onClick);
      canvas.addEventListener('mouseleave', onLeave);

      let rafId = 0;
      const loop = (t: number): void => {
        surface.update(t);
        rafId = window.requestAnimationFrame(loop);
      };
      rafId = window.requestAnimationFrame(loop);

      return () => {
        window.cancelAnimationFrame(rafId);
        canvas.removeEventListener('mousemove', onMove);
        canvas.removeEventListener('click', onClick);
        canvas.removeEventListener('mouseleave', onLeave);
        surface.dispose();
      };
    },
  };
}
