import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  TOPOLOGY_EDGES,
  TOPOLOGY_NODES,
  type TopologyEdge,
  type TopologyNode,
} from '../../data/site';

interface MountTopologySeam {
  readonly mountTopology: (
    container: HTMLElement,
    nodes: readonly TopologyNode[],
    edges: readonly TopologyEdge[],
  ) => () => void;
}

interface MockCanvasContext {
  clearRect: ReturnType<typeof vi.fn>;
  beginPath: ReturnType<typeof vi.fn>;
  closePath: ReturnType<typeof vi.fn>;
  moveTo: ReturnType<typeof vi.fn>;
  lineTo: ReturnType<typeof vi.fn>;
  stroke: ReturnType<typeof vi.fn>;
  fill: ReturnType<typeof vi.fn>;
  arc: ReturnType<typeof vi.fn>;
  fillRect: ReturnType<typeof vi.fn>;
  strokeRect: ReturnType<typeof vi.fn>;
  fillText: ReturnType<typeof vi.fn>;
  measureText: ReturnType<typeof vi.fn>;
  save: ReturnType<typeof vi.fn>;
  restore: ReturnType<typeof vi.fn>;
  setTransform: ReturnType<typeof vi.fn>;
  scale: ReturnType<typeof vi.fn>;
  translate: ReturnType<typeof vi.fn>;
  setLineDash: ReturnType<typeof vi.fn>;
  roundRect: ReturnType<typeof vi.fn>;
  createRadialGradient: ReturnType<typeof vi.fn>;
  createLinearGradient: ReturnType<typeof vi.fn>;
  fillStyle: string;
  strokeStyle: string;
  lineWidth: number;
  globalAlpha: number;
  font: string;
  textAlign: string;
  textBaseline: string;
  shadowBlur: number;
  shadowColor: string;
}

function createMockCanvasContext(): MockCanvasContext {
  const gradient = { addColorStop: vi.fn() };
  return {
    clearRect: vi.fn(),
    beginPath: vi.fn(),
    closePath: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    stroke: vi.fn(),
    fill: vi.fn(),
    arc: vi.fn(),
    fillRect: vi.fn(),
    strokeRect: vi.fn(),
    fillText: vi.fn(),
    measureText: vi.fn(() => ({ width: 48 })),
    save: vi.fn(),
    restore: vi.fn(),
    setTransform: vi.fn(),
    scale: vi.fn(),
    translate: vi.fn(),
    setLineDash: vi.fn(),
    roundRect: vi.fn(),
    createRadialGradient: vi.fn(() => gradient),
    createLinearGradient: vi.fn(() => gradient),
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    globalAlpha: 1,
    font: '',
    textAlign: 'left',
    textBaseline: 'alphabetic',
    shadowBlur: 0,
    shadowColor: '',
  };
}

function makePointerEvent(
  type: string,
  init: { clientX?: number; clientY?: number; bubbles?: boolean } = {},
): Event {
  const EventCtor = typeof PointerEvent !== 'undefined' ? PointerEvent : MouseEvent;
  return new EventCtor(type, {
    bubbles: init.bubbles ?? true,
    cancelable: true,
    clientX: init.clientX ?? 0,
    clientY: init.clientY ?? 0,
  });
}

function findButtonByPattern(
  container: HTMLElement,
  pattern: RegExp,
): HTMLButtonElement | undefined {
  const buttons = Array.from(container.querySelectorAll<HTMLButtonElement>('button'));
  return buttons.find((btn) => pattern.test(btn.textContent ?? ''));
}

describe('mountTopology — Segment 01 interactive 3D Node Topology', () => {
  let mountTopology: MountTopologySeam['mountTopology'];
  const cleanups: Array<() => void> = [];
  let mockCtx: MockCanvasContext;
  let rafQueue: Map<number, FrameRequestCallback>;
  let nextRafId: number;
  let rafSpy: ReturnType<typeof vi.spyOn>;
  let cancelRafSpy: ReturnType<typeof vi.spyOn>;
  let originalResizeObserver: typeof ResizeObserver | undefined;

  beforeAll(async () => {
    const modulePath: string = './mountTopology';
    const mod = (await import(/* @vite-ignore */ modulePath)) as Partial<MountTopologySeam>;
    expect(mod.mountTopology).toBeTypeOf('function');
    mountTopology = mod.mountTopology as MountTopologySeam['mountTopology'];
  });

  function flushFrames(count: number, stepMs = 16): void {
    let now = stepMs;
    for (let i = 0; i < count; i += 1) {
      const pending = Array.from(rafQueue.entries());
      rafQueue.clear();
      for (const [, callback] of pending) {
        callback(now);
      }
      now += stepMs;
    }
  }

  function mountWithMockViewport(
    nodes: readonly TopologyNode[] = TOPOLOGY_NODES,
    edges: readonly TopologyEdge[] = TOPOLOGY_EDGES,
  ): { container: HTMLElement; canvas: HTMLCanvasElement; cleanup: () => void } {
    const container = document.createElement('div');
    document.body.append(container);

    const cleanup = mountTopology(container, nodes, edges);
    cleanups.push(() => {
      cleanup();
      container.remove();
    });

    const canvas = container.querySelector('canvas');
    expect(canvas).not.toBeNull();

    const canvasEl = canvas as HTMLCanvasElement;
    vi.spyOn(canvasEl, 'getBoundingClientRect').mockReturnValue({
      left: 0,
      top: 0,
      width: 800,
      height: 480,
      right: 800,
      bottom: 480,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    });
    Object.defineProperty(canvasEl, 'clientWidth', { configurable: true, value: 800 });
    Object.defineProperty(canvasEl, 'clientHeight', { configurable: true, value: 480 });
    if (typeof canvasEl.setPointerCapture !== 'function') {
      canvasEl.setPointerCapture = vi.fn();
    }
    if (typeof canvasEl.releasePointerCapture !== 'function') {
      canvasEl.releasePointerCapture = vi.fn();
    }

    return { container, canvas: canvasEl, cleanup };
  }

  beforeEach(() => {
    mockCtx = createMockCanvasContext();
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(
      mockCtx as unknown as CanvasRenderingContext2D,
    );

    rafQueue = new Map();
    nextRafId = 1;
    rafSpy = vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => {
      const id = nextRafId;
      nextRafId += 1;
      rafQueue.set(id, cb);
      return id;
    });
    cancelRafSpy = vi.spyOn(window, 'cancelAnimationFrame').mockImplementation((id) => {
      rafQueue.delete(id);
    });

    originalResizeObserver = globalThis.ResizeObserver;
    if (typeof globalThis.ResizeObserver === 'undefined') {
      globalThis.ResizeObserver = class {
        observe(): void {}
        unobserve(): void {}
        disconnect(): void {}
      };
    }
  });

  afterEach(() => {
    while (cleanups.length > 0) {
      const dispose = cleanups.pop();
      dispose?.();
    }
    vi.restoreAllMocks();
    if (originalResizeObserver === undefined) {
      delete (globalThis as { ResizeObserver?: typeof ResizeObserver }).ResizeObserver;
    } else {
      globalThis.ResizeObserver = originalResizeObserver;
    }
  });

  it('mounts the canvas, quick-select chips for all nodes, a Pulse control, and an initial inspector', () => {
    const { container, cleanup } = mountWithMockViewport();

    expect(typeof cleanup).toBe('function');
    expect(container.querySelector('canvas')).not.toBeNull();

    for (const node of TOPOLOGY_NODES) {
      const chip = findButtonByPattern(
        container,
        new RegExp(node.label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i'),
      );
      expect(chip, `expected quick-select chip for ${node.label}`).toBeDefined();
    }

    const pulseButton = findButtonByPattern(container, /pulse/i);
    expect(pulseButton).toBeDefined();

    // Initial inspector displays at least one topology node's description
    const initialText = container.textContent ?? '';
    expect(TOPOLOGY_NODES.some((node) => initialText.includes(node.description))).toBe(true);
  });

  it('updates the Node Inspector (badge, title, description, and public link) when clicking node chips', () => {
    const { container } = mountWithMockViewport();

    const ptcgNode = TOPOLOGY_NODES.find((node) => node.id === 'ptcg');
    const vaultNode = TOPOLOGY_NODES.find((node) => node.id === 'vaultwarden');
    expect(ptcgNode).toBeDefined();
    expect(vaultNode).toBeDefined();

    const ptcgChip = findButtonByPattern(container, /ptcg/i);
    const vaultChip = findButtonByPattern(container, /vaultwarden/i);
    expect(ptcgChip).toBeDefined();
    expect(vaultChip).toBeDefined();

    // Click PTCG chip -> inspector shows PTCG title, role/badge, description, and public ptcg.k-node.ch link
    ptcgChip?.click();
    expect(container.textContent).toContain(ptcgNode?.label ?? '');
    expect(container.textContent).toContain(ptcgNode?.description ?? '');
    expect(container.textContent).toContain(ptcgNode?.role ?? '');

    const ptcgLinks = Array.from(container.querySelectorAll<HTMLAnchorElement>('a[href]')).filter(
      (anchor) => /ptcg\.k-node\.ch/i.test(anchor.getAttribute('href') ?? ''),
    );
    expect(ptcgLinks.length).toBeGreaterThan(0);

    // Click Vaultwarden chip -> inspector switches to Vaultwarden and hides/removes the PTCG public link
    vaultChip?.click();
    expect(container.textContent).toContain(vaultNode?.label ?? '');
    expect(container.textContent).toContain(vaultNode?.description ?? '');
    expect(container.textContent).toContain(vaultNode?.role ?? '');
    expect(container.textContent).not.toContain(ptcgNode?.description ?? '');

    const visiblePtcgLinks = Array.from(
      container.querySelectorAll<HTMLAnchorElement>('a[href]'),
    ).filter(
      (anchor) => /ptcg\.k-node\.ch/i.test(anchor.getAttribute('href') ?? '') && !anchor.hidden,
    );
    expect(visiblePtcgLinks).toHaveLength(0);
  });

  it('updates the Node Inspector when clicking a projected node on the canvas', () => {
    const centerNode: TopologyNode = {
      id: 'center-node',
      label: 'Center Core',
      role: 'Central Router',
      kind: 'edge',
      status: 'online',
      position: [0, 0, 0],
      description: 'Unique center node description for canvas hit test.',
    };
    const sideNode: TopologyNode = {
      id: 'side-node',
      label: 'Side Peer',
      role: 'Worker Node',
      kind: 'compute',
      status: 'mesh',
      position: [2.2, 0, 0],
      description: 'Unique side node description for initial chip selection.',
    };
    const edges: readonly TopologyEdge[] = [
      { id: 'center-side', from: 'center-node', to: 'side-node', protocol: 'Mesh' },
    ];

    const { container, canvas } = mountWithMockViewport([centerNode, sideNode], edges);

    // Render at least one frame so projected positions are populated with the mocked 800x480 viewport
    flushFrames(2);

    // Select the side node via chip first
    const sideChip = findButtonByPattern(container, /side peer/i);
    expect(sideChip).toBeDefined();
    sideChip?.click();
    expect(container.textContent).toContain(sideNode.description);

    // Click at the exact canvas center (400, 240) where [0, 0, 0] always projects
    canvas.dispatchEvent(makePointerEvent('pointerdown', { clientX: 400, clientY: 240 }));
    canvas.dispatchEvent(makePointerEvent('pointerup', { clientX: 400, clientY: 240 }));
    canvas.dispatchEvent(new MouseEvent('click', { bubbles: true, clientX: 400, clientY: 240 }));

    expect(container.textContent).toContain(centerNode.label);
    expect(container.textContent).toContain(centerNode.description);
  });

  it('injects pulse packets without errors when the Pulse button is clicked', () => {
    const { container } = mountWithMockViewport();
    const pulseButton = findButtonByPattern(container, /pulse/i);
    expect(pulseButton).toBeDefined();

    // Baseline render before pulse
    flushFrames(1);
    const arcsBeforePulse = mockCtx.arc.mock.calls.length;
    mockCtx.arc.mockClear();

    expect(() => {
      pulseButton?.click();
      flushFrames(1);
    }).not.toThrow();

    // After triggering a pulse, additional packet arcs should be rendered on the canvas
    const arcsAfterPulse = mockCtx.arc.mock.calls.length;
    expect(arcsAfterPulse).toBeGreaterThan(arcsBeforePulse);

    // Advancing multiple frames completes cleanly
    expect(() => {
      flushFrames(10);
    }).not.toThrow();
  });

  it('supports dragging to orbit without errors and cancels requestAnimationFrame and listeners on cleanup', () => {
    const { container, canvas, cleanup } = mountWithMockViewport();

    expect(rafSpy).toHaveBeenCalled();

    // Simulate pointer drag across the canvas
    expect(() => {
      canvas.dispatchEvent(makePointerEvent('pointerdown', { clientX: 200, clientY: 200 }));
      window.dispatchEvent(makePointerEvent('pointermove', { clientX: 280, clientY: 160 }));
      canvas.dispatchEvent(makePointerEvent('pointermove', { clientX: 320, clientY: 140 }));
      window.dispatchEvent(makePointerEvent('pointerup', { clientX: 320, clientY: 140 }));
      canvas.dispatchEvent(makePointerEvent('pointerup', { clientX: 320, clientY: 140 }));
      flushFrames(2);
    }).not.toThrow();

    const rafCallsBeforeCleanup = rafSpy.mock.calls.length;

    expect(() => {
      cleanup();
    }).not.toThrow();

    expect(cancelRafSpy).toHaveBeenCalled();
    expect(rafQueue.size).toBe(0);

    // Further events after cleanup must not throw or schedule new animation frames
    expect(() => {
      canvas.dispatchEvent(makePointerEvent('pointerdown', { clientX: 100, clientY: 100 }));
      window.dispatchEvent(makePointerEvent('pointermove', { clientX: 150, clientY: 120 }));
      window.dispatchEvent(makePointerEvent('pointerup', { clientX: 150, clientY: 120 }));
      window.dispatchEvent(new Event('resize'));
      const pulseButton = findButtonByPattern(container, /pulse/i);
      pulseButton?.click();
    }).not.toThrow();

    expect(rafSpy.mock.calls.length).toBe(rafCallsBeforeCleanup);
  });
});
