import { SERVICE_LOGO_PATHS, type ServiceIconId, renderServiceLogo } from '../../components/logos';
import type { TopologyEdge, TopologyNode } from '../../data/site';
import {
  type ExploredHop,
  type MazeGraph,
  type MazeNode,
  VISITOR_ORIGINS,
  buildInternetMaze,
  detectOriginIndexFromTimeZone,
  solveMazeRoute,
} from './internetMaze';
import {
  type ProjectedNode,
  type ProjectionView,
  hitTestNode,
  projectTopology,
} from './projection';

interface AmbientPacket {
  a: string;
  b: string;
  t: number;
  speed: number;
}

interface Ripple {
  nodeId: string;
  age: number;
}

type NavPhase = 'search' | 'lock' | 'steady';

type Projected = ProjectedNode<MazeNode>;
type Segment = readonly [Projected, Projected];

interface LabelBox {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

interface Orb {
  readonly id: string;
  readonly x: number;
  readonly y: number;
  readonly r: number;
}

interface PendingLabel {
  readonly orb: Orb;
  readonly text: string;
  readonly color: string;
  readonly weight: number;
  readonly priority: number;
}

export interface DeckProgress {
  readonly discovered: number;
  readonly total: number;
}

export interface TopologyOptions {
  readonly onOpenUrl?: (url: string) => void;
  /** Called when the visitor picks the Project Deck node on the canvas. */
  readonly onOpenDeck?: () => void;
  /** Live Project Deck collection progress, shown on the deck node. */
  readonly getDeckProgress?: () => DeckProgress;
}

const INK = '#f1f4f5';
const TEAL = '#2dd4bf';
const CANVAS_BG = '#0a0c0d';
const ORB_FILL = '#0e1316';
const MUTED = '#85939a';
const OUTAGE = '#f87171';
const LABEL_FONT = '"JetBrains Mono", ui-monospace, monospace';
const LABEL_H = 14;

function escapeHtml(text: string): string {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

function pad2(value: number): string {
  return String(value).padStart(2, '0');
}

/** Leaves hang off the edge node: the public apps and the Project Deck. */
function isLeaf(node: MazeNode): boolean {
  return node.kind === 'app' || node.kind === 'deck';
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function preloadServiceLogos(): Map<ServiceIconId, HTMLImageElement> {
  const images = new Map<ServiceIconId, HTMLImageElement>();
  if (typeof Image === 'undefined') {
    return images;
  }
  for (const [key, src] of Object.entries(SERVICE_LOGO_PATHS) as Array<[ServiceIconId, string]>) {
    const img = new Image();
    img.src = src;
    images.set(key, img);
  }
  return images;
}

function detectBrowserTimeZone(): string | undefined {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone;
  } catch {
    return undefined;
  }
}

function detectTransportLabel(): string {
  try {
    const navEntries = performance.getEntriesByType?.('navigation');
    const first = navEntries?.[0] as PerformanceNavigationTiming | undefined;
    const proto = first?.nextHopProtocol?.toLowerCase();
    if (proto?.startsWith('h3')) {
      return 'HTTP/3 · TLS 1.3';
    }
    if (proto === 'h2') {
      return 'HTTP/2 · TLS 1.3';
    }
  } catch {
    // Fallback below when navigation timing is unavailable.
  }
  return 'TLS 1.3';
}

function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

function measureEdgeRttMs(onMeasured: (ms: number) => void): () => void {
  if (
    typeof window === 'undefined' ||
    typeof fetch !== 'function' ||
    !window.location.protocol.startsWith('http')
  ) {
    return () => {};
  }
  const controller = new AbortController();
  const start = performance.now();
  fetch('/logos/k-node.svg', {
    method: 'HEAD',
    cache: 'no-store',
    signal: controller.signal,
  })
    .then((res) => {
      if (!res.ok) {
        return;
      }
      const elapsed = Math.max(1, Math.round(performance.now() - start));
      onMeasured(elapsed);
    })
    .catch(() => {
      // Ignore offline/aborted probes; fallback estimate remains displayed.
    });
  return () => {
    controller.abort();
  };
}

function renderNodeGlyphHtml(node: MazeNode): string {
  if (node.icon) {
    return renderServiceLogo(node.icon, 'w-4 h-4');
  }
  if (node.kind === 'deck') {
    return '<span class="inline-block w-[10px] h-[14px] rounded-[2px] border-[1.5px] border-[#f1f4f5] -rotate-6" aria-hidden="true"></span>';
  }
  if (node.kind === 'you') {
    return '<span class="ring-node" aria-hidden="true"></span>';
  }
  return '<span class="ring-node" data-state="dim" aria-hidden="true"></span>';
}

function drawSegments(
  targetCtx: CanvasRenderingContext2D,
  segments: readonly Segment[],
  strokeStyle: string,
  lineWidth: number,
): void {
  if (segments.length === 0) {
    return;
  }
  targetCtx.strokeStyle = strokeStyle;
  targetCtx.lineWidth = lineWidth;
  targetCtx.beginPath();
  for (const [pa, pb] of segments) {
    targetCtx.moveTo(pa.screenX, pa.screenY);
    targetCtx.lineTo(pb.screenX, pb.screenY);
  }
  targetCtx.stroke();
}

function traceRoundedRect(
  targetCtx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  targetCtx.beginPath();
  targetCtx.moveTo(x + r, y);
  targetCtx.arcTo(x + w, y, x + w, y + h, r);
  targetCtx.arcTo(x + w, y + h, x, y + h, r);
  targetCtx.arcTo(x, y + h, x, y, r);
  targetCtx.arcTo(x, y, x + w, y, r);
  targetCtx.closePath();
}

/** Two stacked cards: the Project Deck node reads as a deck, not as another host. */
function drawDeckGlyph(
  targetCtx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  stroke: string,
  lineWidth: number,
): void {
  const w = r * 1.22;
  const h = w * 1.4;
  const layers: ReadonlyArray<readonly [number, number]> = [
    [0.26, 0.5],
    [-0.1, 1],
  ];
  for (const [angle, alpha] of layers) {
    targetCtx.save();
    targetCtx.translate(x, y);
    targetCtx.rotate(angle);
    targetCtx.globalAlpha = alpha;
    traceRoundedRect(targetCtx, -w / 2, -h / 2, w, h, w * 0.16);
    targetCtx.fillStyle = ORB_FILL;
    targetCtx.fill();
    targetCtx.strokeStyle = stroke;
    targetCtx.lineWidth = lineWidth;
    targetCtx.stroke();
    targetCtx.restore();
  }
  targetCtx.save();
  targetCtx.translate(x, y);
  targetCtx.rotate(-0.1);
  targetCtx.fillStyle = TEAL;
  targetCtx.beginPath();
  targetCtx.arc(0, 0, Math.max(1.6, w * 0.13), 0, Math.PI * 2);
  targetCtx.fill();
  targetCtx.restore();
}

function boxesOverlap(a: LabelBox, b: LabelBox): boolean {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

function boxHitsOrb(box: LabelBox, orb: Orb): boolean {
  const nearestX = clamp(orb.x, box.x, box.x + box.w);
  const nearestY = clamp(orb.y, box.y, box.y + box.h);
  return Math.hypot(orb.x - nearestX, orb.y - nearestY) < orb.r + 2;
}

/**
 * Picks a spot for a node label: above, below, right, then left of its orb, kept inside the canvas
 * and clear of labels already placed and of the other labelled orbs. On a narrow phone canvas the
 * hub and its leaves sit close together, so a fixed "above" position makes the labels collide.
 */
function placeLabel(
  orb: Orb,
  textWidth: number,
  bounds: { readonly width: number; readonly height: number },
  taken: readonly LabelBox[],
  orbs: readonly Orb[],
  sideFirst: boolean,
): LabelBox {
  const gap = 7;
  const above: readonly [number, number] = [orb.x - textWidth / 2, orb.y - orb.r - gap - LABEL_H];
  const below: readonly [number, number] = [orb.x - textWidth / 2, orb.y + orb.r + gap];
  const right: readonly [number, number] = [orb.x + orb.r + gap, orb.y - LABEL_H / 2];
  const left: readonly [number, number] = [orb.x - orb.r - gap - textWidth, orb.y - LABEL_H / 2];
  // When the route runs down the screen (phones) the free room is beside a node, not above it.
  const candidates = sideFirst ? [right, left, above, below] : [above, below, right, left];
  let fallback: LabelBox | null = null;
  for (const [cx, cy] of candidates) {
    const box: LabelBox = {
      x: clamp(cx, 6, Math.max(6, bounds.width - 6 - textWidth)),
      y: clamp(cy, 6, Math.max(6, bounds.height - 6 - LABEL_H)),
      w: textWidth,
      h: LABEL_H,
    };
    fallback ??= box;
    const blocked =
      taken.some((other) => boxesOverlap(box, other)) ||
      orbs.some((other) => boxHitsOrb(box, other));
    if (!blocked) {
      return box;
    }
  }
  return fallback ?? { x: orb.x, y: orb.y, w: textWidth, h: LABEL_H };
}

export function mountTopology(
  container: HTMLElement,
  nodes: readonly TopologyNode[],
  edges: readonly TopologyEdge[],
  options: TopologyOptions = {},
): () => void {
  const initialCore = nodes[0];
  if (!initialCore) {
    container.innerHTML = '';
    return () => {};
  }
  const coreId = initialCore.id;

  const openUrl =
    options.onOpenUrl ??
    ((url: string): void => {
      window.open(url, '_blank', 'noopener,noreferrer');
    });
  const deckProgress = (): DeckProgress =>
    options.getDeckProgress?.() ?? { discovered: 0, total: 0 };

  let originIdx = detectOriginIndexFromTimeZone(detectBrowserTimeZone());
  const detectedOriginIdx = originIdx;
  let maze: MazeGraph = buildInternetMaze(nodes, edges, originIdx);
  let targetId = initialCore.id;
  const disabledHops = new Set<string>();
  const transportLabel = detectTransportLabel();
  const reduceMotion = prefersReducedMotion();
  let realEdgeRttMs: number | null = null;

  /*
   * No frame, toolbar or pills: the canvas is the hero's backdrop on wide screens and a plain band
   * on narrow ones, and every annotation is type set straight onto the page.
   */
  container.innerHTML = `
    <div class="relative h-[460px] lg:absolute lg:inset-0 lg:h-auto">
      <canvas data-topo-canvas class="absolute inset-0 w-full h-full cursor-grab active:cursor-grabbing touch-pan-y"></canvas>
    </div>

    <div class="shell relative lg:absolute lg:inset-0 pointer-events-none flex flex-col lg:justify-between gap-8 pt-4 pb-10 lg:py-10">
      <div class="w-full font-mono text-[11px] leading-[18px]">
        <div class="flex flex-wrap items-baseline justify-between lg:justify-end gap-x-5 gap-y-1">
          <span data-topo-status class="uppercase tracking-[0.08em] text-[#2dd4bf]"></span>
          <span data-topo-metrics class="order-last lg:order-none basis-full lg:basis-auto text-[#c5cfd4] tabular-nums"></span>
          <button type="button" data-topo-navigate class="text-btn pointer-events-auto uppercase tracking-[0.08em]">
            Retrace
          </button>
        </div>
        <div data-topo-route class="trace mt-3 lg:mt-5"></div>
      </div>

      <div class="w-full lg:w-[24rem] lg:self-end border-t border-[#232c30] pt-3">
        <div class="flex items-center gap-2.5 font-mono text-[11px] leading-[18px]">
          <span data-topo-icon class="inline-flex items-center shrink-0"></span>
          <span data-topo-badge class="text-[#2dd4bf] font-semibold tracking-[0.08em]"></span>
        </div>
        <div data-topo-title class="mt-1.5 text-[15px] leading-snug font-medium text-[#f1f4f5]"></div>
        <p data-topo-desc class="mt-1 min-h-[4.25rem] text-sm text-[#c5cfd4] leading-relaxed"></p>
        <div class="mt-2 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 font-mono text-[11px] leading-[18px]">
          <div data-topo-action class="pointer-events-auto min-w-0"></div>
          <button
            type="button"
            data-topo-origin
            class="text-btn pointer-events-auto"
            title="Move the visitor node to another region"
          >
            origin ${escapeHtml(maze.origin.code)}
          </button>
        </div>
        <div class="mt-3 hidden lg:block font-mono text-[11px] leading-[18px] text-[#85939a]">
          Drag to orbit · pick a lit hop to cut it
        </div>
      </div>
    </div>
  `;

  const canvas = container.querySelector<HTMLCanvasElement>('[data-topo-canvas]');
  const iconEl = container.querySelector<HTMLElement>('[data-topo-icon]');
  const badgeEl = container.querySelector<HTMLElement>('[data-topo-badge]');
  const titleEl = container.querySelector<HTMLElement>('[data-topo-title]');
  const descEl = container.querySelector<HTMLElement>('[data-topo-desc]');
  const actionEl = container.querySelector<HTMLElement>('[data-topo-action]');
  const routeEl = container.querySelector<HTMLElement>('[data-topo-route]');
  const statusEl = container.querySelector<HTMLElement>('[data-topo-status]');
  const metricsEl = container.querySelector<HTMLElement>('[data-topo-metrics]');
  const originBtn = container.querySelector<HTMLButtonElement>('[data-topo-origin]');
  const navigateBtn = container.querySelector<HTMLButtonElement>('[data-topo-navigate]');
  const logoImages = preloadServiceLogos();

  let activeId = initialCore.id;
  let hoveredId: string | null = null;
  // The scene rests at the yaw the visitor left it at and only sways around it, so the route keeps
  // reading left (you) to right (k-node) instead of spinning away.
  let restYaw = 0.28;
  let restPitch = 0.18;
  let yaw = 0.28;
  let pitch = 0.18;
  let swayClock = 0;
  let dragging = false;
  let dragDistance = 0;
  let lastX = 0;
  let lastY = 0;
  let width = 760;
  let height = 520;
  // False until the canvas has a real layout box (always false in jsdom): the scene then keeps the
  // classic centred framing instead of the hero framing.
  let measured = false;
  let view: ProjectionView = {};
  let sceneScale = 1;
  // Phones frame the scene a quarter turn round: the route runs from the visitor at the top down
  // to k-node and the Project Deck, towards the section it leads to.
  let portrait = false;

  function computeView(): void {
    const base = clamp(Math.min(width / 500, height / 320), 0.68, 1.85);
    portrait = measured && width < 640;
    if (!measured) {
      view = {};
      sceneScale = base;
      return;
    }
    if (portrait) {
      const desired = clamp(Math.min(width / 300, height / 410), 0.6, 2);
      view = { centerX: 0.5, centerY: 0.5, zoom: desired / base, portrait: true };
      sceneScale = desired;
      return;
    }
    if (width < 1024) {
      const desired = clamp(Math.min(width / 440, height / 290), 0.6, 2.8);
      view = { zoom: desired / base };
      sceneScale = desired;
      return;
    }
    // Wide screens: the name owns the lower left of the hero, the route line map runs along the
    // top and the node caption sits bottom right, so the mesh is framed in what is left over.
    const stripBottom = 150;
    const captionTop = height - 215;
    const desired = clamp(
      Math.min((width * 0.7) / 407, (captionTop - stripBottom) / 150),
      0.9,
      3.2,
    );
    view = {
      centerX: 0.6,
      centerY: (stripBottom + captionTop) / 2 / height,
      zoom: desired / base,
    };
    sceneScale = desired;
  }

  function project(): Projected[] {
    return projectTopology(maze.nodes, { width, height }, { yaw, pitch }, view);
  }

  let lastProjected: Projected[] = project();

  // Maze navigation & animation state
  let activePath: readonly string[] = [];
  let activePathSet = new Set<string>();
  let exploredLog: readonly ExploredHop[] = [];
  let navPhase: NavPhase = 'search';
  let searchCursor = 0;
  let lockSegIdx = 0;
  let lockSegT = 0;
  let lockedHops = 0;
  let traceRows: HTMLElement[] = [];
  let traceLit = -1;
  const edgeFlashes = new Map<string, number>();
  const nodeFlashes = new Map<string, number>();
  const ripples: Ripple[] = [];
  const streamPackets: number[] = [0.0, 0.25, 0.5, 0.75];
  let ambientPackets: AmbientPacket[] = [];

  function seedAmbientPackets(): void {
    const cloudEdges = maze.edges.filter((edge) => !edge.isPublicLeaf);
    if (cloudEdges.length === 0 || reduceMotion) {
      ambientPackets = [];
      return;
    }
    const count = Math.min(34, cloudEdges.length);
    ambientPackets = Array.from({ length: count }, (_, idx) => {
      const edge = cloudEdges[(idx * 7) % cloudEdges.length];
      return {
        a: edge?.a ?? coreId,
        b: edge?.b ?? coreId,
        t: (idx * 0.19) % 1,
        speed: 0.0038 + (idx % 5) * 0.001,
      };
    });
  }

  function isEdgeRttMeasured(): boolean {
    return realEdgeRttMs !== null && originIdx === detectedOriginIdx;
  }

  function routeRttMs(): number {
    const hops = Math.max(1, activePath.length - 1);
    if (realEdgeRttMs !== null && originIdx === detectedOriginIdx) {
      return realEdgeRttMs;
    }
    return maze.origin.baseRttMs + hops * 2 + (targetId !== coreId ? 2 : 0);
  }

  function updateMetrics(): void {
    if (!metricsEl) {
      return;
    }
    const hops = Math.max(1, activePath.length - 1);
    // The transit hops are a drawing, not a real traceroute. Only the edge round trip is timed.
    const rtt = `${routeRttMs()} ms ${isEdgeRttMeasured() ? 'measured' : 'estimated'}`;
    metricsEl.textContent = `${hops} simulated hops · ${rtt} · ${transportLabel}`;
  }

  /** How many rows of the readout are confirmed: the visitor alone while probing, then hop by hop. */
  function litHopCount(): number {
    if (navPhase === 'steady') {
      return activePath.length - 1;
    }
    return navPhase === 'lock' ? lockedHops : 0;
  }

  function syncTrace(): void {
    const lit = litHopCount();
    if (lit === traceLit) {
      return;
    }
    traceLit = lit;
    const lastIdx = traceRows.length - 1;
    traceRows.forEach((row, idx) => {
      if (idx > lit) {
        row.dataset['state'] = 'pending';
      } else {
        row.dataset['state'] = idx === lastIdx && navPhase === 'steady' ? 'last' : 'done';
      }
      row.dataset['link'] = idx < lit ? 'lit' : 'idle';
    });
  }

  function syncTraceActive(): void {
    traceRows.forEach((row, idx) => {
      row.dataset['active'] = String(activePath[idx] === activeId);
    });
  }

  /**
   * Readout of the solved route: one entry per hop, confirmed as the route locks on the canvas.
   * CSS lays it out as a list on phones and as a line map on wide screens.
   */
  function renderTrace(): void {
    if (!routeEl) {
      return;
    }
    const lastIdx = Math.max(1, activePath.length - 1);
    const total = routeRttMs();
    routeEl.innerHTML = activePath
      .map((id, idx) => {
        const label = maze.byId.get(id)?.label ?? id;
        const rtt = idx === 0 ? '—' : `${Math.max(1, Math.round((total * idx) / lastIdx))} ms`;
        return `<div class="trace-hop" data-state="pending"><span class="ring-node"></span><span class="trace-idx">${pad2(idx)}</span><span class="trace-label">${escapeHtml(label)}</span><span class="trace-ms">${rtt}</span></div>`;
      })
      .join('');
    traceRows = Array.from(routeEl.querySelectorAll<HTMLElement>('.trace-hop'));
    traceLit = -1;
    syncTrace();
    syncTraceActive();
  }

  function setStatus(text: string): void {
    if (statusEl) {
      statusEl.textContent = text;
    }
  }

  function selectNode(id: string): void {
    const found = maze.byId.get(id);
    if (!found) {
      return;
    }
    activeId = found.id;
    syncTraceActive();
    const hopIndex = activePath.indexOf(found.id);
    const isTransitHop = found.kind === 'cloud' && hopIndex > 0;
    const isOffline = disabledHops.has(found.id);

    if (iconEl) {
      iconEl.innerHTML = renderNodeGlyphHtml(found);
    }
    if (badgeEl) {
      if (isOffline) {
        badgeEl.textContent = 'NODE // OFFLINE';
      } else if (isTransitHop) {
        badgeEl.textContent = `HOP ${pad2(hopIndex)} // ACTIVE`;
      } else {
        badgeEl.textContent = found.badge;
      }
    }
    if (titleEl) {
      titleEl.textContent = found.title;
    }
    if (descEl) {
      descEl.textContent = found.description;
    }
    if (actionEl) {
      if (found.publicUrl && found.publicLabel) {
        actionEl.innerHTML = `<a href="${escapeHtml(found.publicUrl)}" target="_blank" rel="noreferrer" class="text-btn !text-[#2dd4bf]">${escapeHtml(found.publicLabel)}</a>`;
      } else if (found.kind === 'deck') {
        const progress = deckProgress();
        const pulled =
          progress.total > 0
            ? ` · ${pad2(progress.discovered)} / ${pad2(progress.total)} pulled`
            : '';
        actionEl.innerHTML = `<a href="#projects" class="text-btn !text-[#2dd4bf]">Open a pack ↓</a><span class="text-[#85939a]">${pulled}</span>`;
      } else if (isOffline) {
        actionEl.innerHTML =
          '<span class="text-[#f87171]">Outage · pick it again to restore</span>';
      } else if (isTransitHop) {
        actionEl.innerHTML =
          '<span class="text-[#85939a]">Pick this hop to cut it and force a reroute</span>';
      } else {
        actionEl.innerHTML = `<span class="text-[#85939a]">${escapeHtml(found.statusNote)}</span>`;
      }
    }
  }

  function startNavigation(animateWave = true): void {
    const solution = solveMazeRoute(maze, targetId, disabledHops);
    if (solution.clearedOutages) {
      disabledHops.clear();
    }
    activePath = solution.path;
    activePathSet = new Set(activePath);
    exploredLog = solution.exploredEdges;
    edgeFlashes.clear();
    nodeFlashes.clear();

    if (animateWave && exploredLog.length > 0) {
      navPhase = 'search';
      searchCursor = 0;
      lockSegIdx = 0;
      lockSegT = 0;
      lockedHops = 0;
      ripples.push({ nodeId: 'you', age: 0 });
      setStatus(`Probing · ${exploredLog.length} links`);
    } else {
      navPhase = 'steady';
      lockedHops = Math.max(0, activePath.length - 1);
      setStatus('Route locked');
    }
    updateMetrics();
    renderTrace();
  }

  function setRouteTarget(nextTargetId: string, animateWave: boolean): void {
    if (targetId === nextTargetId && !animateWave) {
      return;
    }
    targetId = nextTargetId;
    startNavigation(animateWave);
  }

  seedAmbientPackets();
  startNavigation(true);
  selectNode(initialCore.id);

  const abortRttProbe = measureEdgeRttMs((ms) => {
    realEdgeRttMs = ms;
    updateMetrics();
    renderTrace();
  });

  let ctx: CanvasRenderingContext2D | null = null;
  try {
    ctx = canvas?.getContext('2d') ?? null;
  } catch {
    ctx = null;
  }

  function resize(): void {
    if (!canvas) {
      return;
    }
    const parentRect = canvas.parentElement?.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    measured = Boolean(parentRect && parentRect.width > 0 && parentRect.height > 0);
    width = parentRect && parentRect.width > 0 ? parentRect.width : 760;
    height = parentRect && parentRect.height > 0 ? parentRect.height : 520;
    if (ctx) {
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    computeView();
    lastProjected = project();
  }

  const hitPadForNode = (node: MazeNode): number => {
    if (node.kind !== 'cloud' || activePathSet.has(node.id) || disabledHops.has(node.id)) {
      return 14;
    }
    return 7;
  };

  const hitAt = (clientX: number, clientY: number): MazeNode | null => {
    if (!canvas) {
      return null;
    }
    const rect = canvas.getBoundingClientRect();
    return hitTestNode(lastProjected, clientX - rect.left, clientY - rect.top, hitPadForNode);
  };

  const toggleHopOutage = (id: string): void => {
    if (disabledHops.has(id)) {
      disabledHops.delete(id);
    } else {
      disabledHops.add(id);
    }
    startNavigation(true);
    selectNode(id);
  };

  /**
   * Turns the scene by a drag: `across` is the horizontal drag, `along` the vertical one. In the
   * portrait framing the picture is a quarter turn round, so the two rotation axes swap.
   */
  const orbitBy = (across: number, along: number): void => {
    if (portrait) {
      restPitch -= across;
      restYaw = clamp(restYaw + along, -0.6, 1.16);
    } else {
      restYaw += across;
      restPitch = clamp(restPitch + along, -0.88, 0.88);
    }
  };

  const onMouseDown = (e: MouseEvent): void => {
    dragging = true;
    dragDistance = 0;
    lastX = e.clientX;
    lastY = e.clientY;
  };
  const onMouseUp = (): void => {
    dragging = false;
  };
  const onWindowMove = (e: MouseEvent): void => {
    if (!dragging) {
      return;
    }
    const dx = e.clientX - lastX;
    const dy = e.clientY - lastY;
    dragDistance += Math.hypot(dx, dy);
    orbitBy(dx * 0.007, dy * 0.007);
    lastX = e.clientX;
    lastY = e.clientY;
  };
  const onCanvasHover = (e: MouseEvent): void => {
    if (!canvas || dragging) {
      return;
    }
    const hit = hitAt(e.clientX, e.clientY);
    hoveredId = hit?.id ?? null;
    if (hit) {
      if (isLeaf(hit) && targetId !== hit.id) {
        setRouteTarget(hit.id, false);
      }
      selectNode(hit.id);
      const isInteractive =
        hit.kind !== 'cloud' || activePathSet.has(hit.id) || disabledHops.has(hit.id);
      canvas.style.cursor = isInteractive ? 'pointer' : 'grab';
    } else {
      canvas.style.cursor = 'grab';
    }
  };
  const onCanvasLeave = (): void => {
    hoveredId = null;
    if (canvas) {
      canvas.style.cursor = 'grab';
    }
  };
  const onCanvasClick = (e: MouseEvent): void => {
    if (!canvas || dragDistance >= 6) {
      return;
    }
    const hit = hitAt(e.clientX, e.clientY);
    if (!hit) {
      return;
    }
    if (isLeaf(hit)) {
      setRouteTarget(hit.id, true);
      selectNode(hit.id);
      if (hit.publicUrl) {
        openUrl(hit.publicUrl);
      } else if (hit.kind === 'deck') {
        options.onOpenDeck?.();
      }
      return;
    }
    if (hit.kind === 'core' || hit.kind === 'you') {
      setRouteTarget(initialCore.id, true);
      selectNode(hit.id);
      return;
    }
    if (disabledHops.has(hit.id) || activePathSet.has(hit.id)) {
      toggleHopOutage(hit.id);
    } else {
      selectNode(hit.id);
    }
  };

  let touchPointerId = -1;
  let touchStartX = 0;
  let touchStartY = 0;
  let touchLocked = false;
  let touchMoved = 0;

  const onPointerDown = (e: PointerEvent): void => {
    if (e.pointerType !== 'touch') {
      return;
    }
    touchPointerId = e.pointerId;
    touchStartX = e.clientX;
    touchStartY = e.clientY;
    lastX = e.clientX;
    lastY = e.clientY;
    touchLocked = false;
    touchMoved = 0;
  };
  const onPointerMove = (e: PointerEvent): void => {
    if (e.pointerType !== 'touch' || e.pointerId !== touchPointerId) {
      return;
    }
    const dxTotal = e.clientX - touchStartX;
    const dyTotal = e.clientY - touchStartY;
    touchMoved = Math.max(touchMoved, Math.hypot(dxTotal, dyTotal));
    if (!touchLocked) {
      if (Math.abs(dyTotal) > 12 && Math.abs(dyTotal) > Math.abs(dxTotal)) {
        touchPointerId = -1;
        dragging = false;
        return;
      }
      if (Math.abs(dxTotal) > 10 && Math.abs(dxTotal) >= Math.abs(dyTotal) * 1.1) {
        touchLocked = true;
        dragging = true;
        canvas?.setPointerCapture?.(e.pointerId);
      } else {
        return;
      }
    }
    const dx = e.clientX - lastX;
    const dy = e.clientY - lastY;
    orbitBy(dx * 0.009, dy * 0.007);
    lastX = e.clientX;
    lastY = e.clientY;
  };
  const onPointerUp = (e: PointerEvent): void => {
    if (e.pointerType !== 'touch' || e.pointerId !== touchPointerId) {
      return;
    }
    const wasTap = !touchLocked && touchMoved < 16;
    touchPointerId = -1;
    touchLocked = false;
    dragging = false;
    if (canvas?.hasPointerCapture?.(e.pointerId)) {
      canvas.releasePointerCapture?.(e.pointerId);
    }
    if (!wasTap) {
      return;
    }
    const hit = hitAt(e.clientX, e.clientY);
    if (!hit) {
      return;
    }
    // A tap only routes and describes the node: the caption carries the link, so a stray touch
    // while scrolling never opens a new tab or jumps the page.
    if (isLeaf(hit)) {
      setRouteTarget(hit.id, true);
      selectNode(hit.id);
    } else if (hit.kind === 'cloud' && (activePathSet.has(hit.id) || disabledHops.has(hit.id))) {
      toggleHopOutage(hit.id);
    } else {
      selectNode(hit.id);
    }
  };
  const onPointerCancel = (e: PointerEvent): void => {
    if (e.pointerId === touchPointerId) {
      touchPointerId = -1;
      touchLocked = false;
      dragging = false;
    }
  };

  const onOriginCycle = (): void => {
    originIdx = (originIdx + 1) % VISITOR_ORIGINS.length;
    disabledHops.clear();
    maze = buildInternetMaze(nodes, edges, originIdx);
    if (originBtn) {
      originBtn.textContent = `origin ${maze.origin.code}`;
    }
    seedAmbientPackets();
    lastProjected = project();
    startNavigation(true);
    selectNode('you');
  };

  const onNavigateClick = (): void => {
    startNavigation(true);
  };

  originBtn?.addEventListener('click', onOriginCycle);
  navigateBtn?.addEventListener('click', onNavigateClick);
  canvas?.addEventListener('mousedown', onMouseDown);
  canvas?.addEventListener('mousemove', onCanvasHover);
  canvas?.addEventListener('mouseleave', onCanvasLeave);
  canvas?.addEventListener('click', onCanvasClick);
  canvas?.addEventListener('pointerdown', onPointerDown);
  canvas?.addEventListener('pointermove', onPointerMove);
  window.addEventListener('pointerup', onPointerUp);
  window.addEventListener('pointercancel', onPointerCancel);
  window.addEventListener('mouseup', onMouseUp);
  window.addEventListener('mousemove', onWindowMove);
  window.addEventListener('resize', resize);

  // The hero's height follows its text, so the canvas box can change without a window resize.
  let sizeObserver: ResizeObserver | null = null;
  if (typeof ResizeObserver !== 'undefined' && canvas?.parentElement) {
    sizeObserver = new ResizeObserver(resize);
    sizeObserver.observe(canvas.parentElement);
  }

  resize();

  let rafId = 0;
  let inView = true;
  let tabVisible = typeof document === 'undefined' ? true : !document.hidden;
  let running = false;
  let tClock = 0;

  function advanceNavigation(): void {
    if (navPhase === 'search') {
      const stepRate = Math.max(4, Math.ceil(exploredLog.length / 38));
      for (let k = 0; k < stepRate && searchCursor < exploredLog.length; k += 1) {
        const hop = exploredLog[searchCursor];
        searchCursor += 1;
        if (hop) {
          edgeFlashes.set(hop.key, 1);
          nodeFlashes.set(hop.to, 1);
        }
      }
      if (searchCursor >= exploredLog.length) {
        navPhase = 'lock';
        lockSegIdx = 0;
        lockSegT = 0;
        lockedHops = 0;
        setStatus('Locking route');
      }
    } else if (navPhase === 'lock') {
      lockSegT += 0.14;
      if (lockSegT >= 1) {
        lockSegT = 0;
        lockSegIdx += 1;
        lockedHops = lockSegIdx;
        const hitNodeId = activePath[lockSegIdx];
        if (hitNodeId) {
          ripples.push({ nodeId: hitNodeId, age: 0 });
        }
        if (lockSegIdx >= activePath.length - 1) {
          navPhase = 'steady';
          lockedHops = Math.max(0, activePath.length - 1);
          setStatus('Route locked');
        }
      }
    }
    syncTrace();

    for (const [key, intensity] of edgeFlashes.entries()) {
      const next = intensity - 0.026;
      if (next <= 0.01) {
        edgeFlashes.delete(key);
      } else {
        edgeFlashes.set(key, next);
      }
    }
    for (const [key, intensity] of nodeFlashes.entries()) {
      const next = intensity - 0.032;
      if (next <= 0.01) {
        nodeFlashes.delete(key);
      } else {
        nodeFlashes.set(key, next);
      }
    }
  }

  function render(): void {
    if (!ctx) {
      return;
    }
    tClock += 0.016;
    if (!dragging && hoveredId === null && !reduceMotion) {
      swayClock += 0.016;
    }
    const sway = Math.sin(swayClock * 0.21) * 0.2;
    yaw += (restYaw + (portrait ? 0 : sway) - yaw) * 0.08;
    pitch += (restPitch + (portrait ? sway : 0) - pitch) * 0.08;

    advanceNavigation();

    ctx.clearRect(0, 0, width, height);

    lastProjected = project();
    const byId = new Map<string, Projected>();
    for (const p of lastProjected) {
      byId.set(p.node.id, p);
    }
    const compact = width < 640;

    // 1. Mesh links, banded by depth so the labyrinth reads as a volume
    const farEdges: Segment[] = [];
    const midEdges: Segment[] = [];
    const nearEdges: Segment[] = [];
    const leafEdges: Segment[] = [];

    for (const edge of maze.edges) {
      const pa = byId.get(edge.a);
      const pb = byId.get(edge.b);
      if (!pa || !pb) {
        continue;
      }
      if (edge.isPublicLeaf) {
        leafEdges.push([pa, pb]);
        continue;
      }
      const avgDepth = ((pa.depth + pb.depth) * 0.5) / sceneScale;
      if (avgDepth <= -24) {
        nearEdges.push([pa, pb]);
      } else if (avgDepth > 30) {
        farEdges.push([pa, pb]);
      } else {
        midEdges.push([pa, pb]);
      }
    }

    drawSegments(ctx, farEdges, 'rgba(133, 147, 154, 0.09)', 0.75);
    drawSegments(ctx, midEdges, 'rgba(133, 147, 154, 0.17)', 0.9);
    drawSegments(ctx, nearEdges, 'rgba(160, 174, 181, 0.3)', 1);
    // What the hub serves hangs off it on plain white links, as in the K2.4 mark.
    drawSegments(ctx, leafEdges, 'rgba(241, 244, 245, 0.34)', 1.1);

    // 2. Search wavefront flashes exploring dead ends
    for (const [key, intensity] of edgeFlashes.entries()) {
      const edge = maze.edgeByKey.get(key);
      if (!edge) {
        continue;
      }
      const pa = byId.get(edge.a);
      const pb = byId.get(edge.b);
      if (!pa || !pb) {
        continue;
      }
      ctx.strokeStyle = `rgba(45, 212, 191, ${(intensity * 0.5).toFixed(3)})`;
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(pa.screenX, pa.screenY);
      ctx.lineTo(pb.screenX, pb.screenY);
      ctx.stroke();
    }

    // 3. Ambient traffic drifting through side corridors
    ctx.fillStyle = 'rgba(160, 174, 181, 0.5)';
    const edgeCount = maze.edges.length;
    for (let i = 0; i < ambientPackets.length; i += 1) {
      const pk = ambientPackets[i];
      if (!pk) {
        continue;
      }
      pk.t += pk.speed;
      if (pk.t > 1 && edgeCount > 0) {
        const nextEdge = maze.edges[Math.floor((tClock * 97 + i * 13) % edgeCount)];
        if (nextEdge) {
          pk.a = nextEdge.a;
          pk.b = nextEdge.b;
        }
        pk.t = 0;
      }
      const pa = byId.get(pk.a);
      const pb = byId.get(pk.b);
      if (!pa || !pb) {
        continue;
      }
      const px = pa.screenX + (pb.screenX - pa.screenX) * pk.t;
      const py = pa.screenY + (pb.screenY - pa.screenY) * pk.t;
      ctx.beginPath();
      ctx.arc(px, py, 1.2, 0, Math.PI * 2);
      ctx.fill();
    }

    // 4. The solved route: one teal thread through the mesh
    const visibleSegs = litHopCount();
    const routeSegs: Segment[] = [];
    for (let i = 0; i < visibleSegs; i += 1) {
      const idA = activePath[i];
      const idB = activePath[i + 1];
      const pa = idA ? byId.get(idA) : undefined;
      const pb = idB ? byId.get(idB) : undefined;
      if (pa && pb) {
        routeSegs.push([pa, pb]);
      }
    }
    ctx.lineCap = 'round';
    drawSegments(ctx, routeSegs, 'rgba(45, 212, 191, 0.16)', 6);
    drawSegments(ctx, routeSegs, TEAL, 1.9);

    // Leading signal while the route locks in
    if (navPhase === 'lock' && lockSegIdx < activePath.length - 1) {
      const idA = activePath[lockSegIdx];
      const idB = activePath[lockSegIdx + 1];
      const pa = idA ? byId.get(idA) : undefined;
      const pb = idB ? byId.get(idB) : undefined;
      if (pa && pb) {
        const hx = pa.screenX + (pb.screenX - pa.screenX) * lockSegT;
        const hy = pa.screenY + (pb.screenY - pa.screenY) * lockSegT;

        ctx.strokeStyle = '#5eead4';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(pa.screenX, pa.screenY);
        ctx.lineTo(hx, hy);
        ctx.stroke();

        ctx.strokeStyle = 'rgba(45, 212, 191, 0.55)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(hx, hy, 8, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = '#f0fdfa';
        ctx.beginPath();
        ctx.arc(hx, hy, 3, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.lineCap = 'butt';

    // Packets streaming along the locked route
    if (navPhase === 'steady' && activePath.length >= 2 && !reduceMotion) {
      const segCount = activePath.length - 1;
      ctx.fillStyle = '#99f6e4';
      for (let s = 0; s < streamPackets.length; s += 1) {
        const prevT = streamPackets[s] ?? 0;
        const nextT = (prevT + 0.0036) % 1;
        streamPackets[s] = nextT;
        const totalPos = nextT * segCount;
        const seg = Math.min(segCount - 1, Math.floor(totalPos));
        const u = totalPos - seg;
        const idA = activePath[seg];
        const idB = activePath[seg + 1];
        const pa = idA ? byId.get(idA) : undefined;
        const pb = idB ? byId.get(idB) : undefined;
        if (!pa || !pb) {
          continue;
        }
        const px = pa.screenX + (pb.screenX - pa.screenX) * u;
        const py = pa.screenY + (pb.screenY - pa.screenY) * u;
        ctx.beginPath();
        ctx.arc(px, py, 2.3, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // 5. Hop arrival ripples
    for (let i = ripples.length - 1; i >= 0; i -= 1) {
      const rp = ripples[i];
      if (!rp) {
        continue;
      }
      rp.age += 0.028;
      if (rp.age >= 1) {
        ripples.splice(i, 1);
        continue;
      }
      const p = byId.get(rp.nodeId);
      if (!p) {
        continue;
      }
      const maxR = p.node.kind === 'core' ? 48 : p.node.kind === 'you' ? 36 : 18;
      ctx.strokeStyle = `rgba(45, 212, 191, ${((1 - rp.age) * 0.78).toFixed(3)})`;
      ctx.lineWidth = p.node.kind === 'core' ? 1.8 : 1.2;
      ctx.beginPath();
      ctx.arc(p.screenX, p.screenY, p.screenRadius + rp.age * maxR, 0, Math.PI * 2);
      ctx.stroke();
    }

    // 6. Nodes back-to-front. Labels are collected here and placed afterwards.
    const orbs: Orb[] = [];
    const labels: PendingLabel[] = [];
    const progress = deckProgress();

    for (const p of lastProjected) {
      const node = p.node;
      const pathIdx = activePath.indexOf(node.id);
      const isSelected = node.id === activeId;
      const isHovered = node.id === hoveredId;

      if (node.kind === 'cloud') {
        const isSolvedHop = pathIdx > 0 && pathIdx <= visibleSegs;
        const flash = nodeFlashes.get(node.id) ?? 0;

        if (isSolvedHop) {
          // Route hops are the hollow white rings of the K2.4 mark.
          const r = Math.max(4.4, p.screenRadius * 1.15);
          const lit = isHovered || isSelected;
          ctx.fillStyle = CANVAS_BG;
          ctx.beginPath();
          ctx.arc(p.screenX, p.screenY, r, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = lit ? TEAL : INK;
          ctx.lineWidth = lit ? 2.2 : 1.7;
          ctx.stroke();

          ctx.textBaseline = 'alphabetic';
          if (lit) {
            ctx.font = `600 12px ${LABEL_FONT}`;
            ctx.fillStyle = INK;
            ctx.textAlign = 'center';
            ctx.fillText(`${pad2(pathIdx)} · ${node.label}`, p.screenX, p.screenY - r - 8);
          } else if (!compact) {
            ctx.font = `500 10px ${LABEL_FONT}`;
            ctx.fillStyle = MUTED;
            ctx.textAlign = 'left';
            ctx.fillText(pad2(pathIdx), p.screenX + r + 4, p.screenY - r - 2);
          }
        } else if (disabledHops.has(node.id)) {
          const r = p.screenRadius + 2.4;
          ctx.fillStyle = CANVAS_BG;
          ctx.beginPath();
          ctx.arc(p.screenX, p.screenY, r, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = OUTAGE;
          ctx.lineWidth = 1.5;
          ctx.stroke();
          const arm = r * 0.5;
          ctx.beginPath();
          ctx.moveTo(p.screenX - arm, p.screenY - arm);
          ctx.lineTo(p.screenX + arm, p.screenY + arm);
          ctx.moveTo(p.screenX + arm, p.screenY - arm);
          ctx.lineTo(p.screenX - arm, p.screenY + arm);
          ctx.stroke();
        } else if (flash > 0.05) {
          ctx.fillStyle = `rgba(45, 212, 191, ${(0.25 + flash * 0.65).toFixed(2)})`;
          ctx.beginPath();
          ctx.arc(p.screenX, p.screenY, p.screenRadius * 0.95, 0, Math.PI * 2);
          ctx.fill();
        } else {
          const depth = p.depth / sceneScale;
          const depthAlpha = clamp(0.44 - depth / 300, 0.16, 0.72);
          if (isHovered) {
            ctx.fillStyle = '#cbd5e1';
            ctx.beginPath();
            ctx.arc(p.screenX, p.screenY, p.screenRadius * 1.35, 0, Math.PI * 2);
            ctx.fill();
          } else if (depth < -24) {
            // Nearest transit nodes are drawn as small rings, the far ones as dust.
            ctx.fillStyle = CANVAS_BG;
            ctx.beginPath();
            ctx.arc(p.screenX, p.screenY, p.screenRadius * 0.78, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = `rgba(160, 174, 181, ${depthAlpha.toFixed(2)})`;
            ctx.lineWidth = 1;
            ctx.stroke();
          } else {
            ctx.fillStyle = `rgba(133, 147, 154, ${depthAlpha.toFixed(2)})`;
            ctx.beginPath();
            ctx.arc(p.screenX, p.screenY, p.screenRadius * 0.62, 0, Math.PI * 2);
            ctx.fill();
          }
        }
        continue;
      }

      if (node.kind === 'you') {
        const orbR = Math.max(7, p.screenRadius * (isHovered ? 0.74 : 0.66));
        // A stroke-only sonar ring instead of a glow: the visitor node is where the probe starts.
        const beat = (tClock * 0.45) % 1;
        ctx.strokeStyle = `rgba(241, 244, 245, ${((1 - beat) * 0.3).toFixed(3)})`;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(p.screenX, p.screenY, orbR + 3 + beat * 16, 0, Math.PI * 2);
        ctx.stroke();

        ctx.fillStyle = CANVAS_BG;
        ctx.beginPath();
        ctx.arc(p.screenX, p.screenY, orbR, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = INK;
        ctx.lineWidth = isHovered || isSelected ? 2.6 : 2.1;
        ctx.stroke();

        const orb: Orb = { id: node.id, x: p.screenX, y: p.screenY, r: orbR };
        orbs.push(orb);
        labels.push({ orb, text: node.label, color: INK, weight: 600, priority: 2 });
        continue;
      }

      // The k-node hub and what it serves: three public apps and the Project Deck
      const isCore = node.kind === 'core';
      const isActiveTarget = isCore || targetId === node.id;
      const emphasised = isActiveTarget || isSelected || isHovered;
      const orbR = p.screenRadius * (isHovered ? 1.1 : 1);
      const orb: Orb = { id: node.id, x: p.screenX, y: p.screenY, r: orbR };
      orbs.push(orb);

      if (node.kind === 'deck') {
        drawDeckGlyph(
          ctx,
          p.screenX,
          p.screenY,
          orbR,
          emphasised ? TEAL : INK,
          emphasised ? 1.8 : 1.4,
        );
        const count =
          progress.total > 0 ? ` ${pad2(progress.discovered)}/${pad2(progress.total)}` : '';
        labels.push({
          orb,
          text: `${node.label}${count} ↓`,
          color: emphasised ? INK : MUTED,
          weight: 500,
          priority: targetId === node.id ? 1 : 3,
        });
        continue;
      }

      ctx.fillStyle = ORB_FILL;
      ctx.beginPath();
      ctx.arc(p.screenX, p.screenY, orbR, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = emphasised ? TEAL : '#3a474d';
      ctx.lineWidth = isCore ? 2.2 : emphasised ? 1.8 : 1.3;
      ctx.stroke();

      if (isCore) {
        // The one live node: a hairline halo ring with a short arc sweeping around it.
        const haloR = orbR + 7;
        ctx.strokeStyle = 'rgba(45, 212, 191, 0.22)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(p.screenX, p.screenY, haloR, 0, Math.PI * 2);
        ctx.stroke();
        const sweep = reduceMotion ? -Math.PI / 2 : tClock * 0.9;
        ctx.strokeStyle = TEAL;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(p.screenX, p.screenY, haloR, sweep, sweep + 0.9);
        ctx.stroke();
      }

      const img = node.icon ? logoImages.get(node.icon) : undefined;
      if (img && img.complete && img.naturalWidth > 0) {
        const box = orbR * 1.24;
        const aspect = img.naturalWidth / img.naturalHeight;
        const drawW = aspect >= 1 ? box : box * aspect;
        const drawH = aspect >= 1 ? box / aspect : box;
        ctx.drawImage(img, p.screenX - drawW / 2, p.screenY - drawH / 2, drawW, drawH);
      }

      labels.push({
        orb: isCore ? { ...orb, r: orbR + 7 } : orb,
        text: node.publicUrl ? `${node.label} ↗` : node.label,
        color: isCore ? TEAL : emphasised ? INK : MUTED,
        weight: isCore ? 600 : 500,
        priority: isCore ? 0 : targetId === node.id ? 1 : 3,
      });
    }

    // 7. Labels for the visitor, the hub and its leaves, most important first
    labels.sort((a, b) => a.priority - b.priority);
    const taken: LabelBox[] = [];
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    for (const label of labels) {
      ctx.font = `${label.weight} 12px ${LABEL_FONT}`;
      const box = placeLabel(
        label.orb,
        ctx.measureText(label.text).width,
        { width, height },
        taken,
        orbs.filter((other) => other.id !== label.orb.id),
        portrait,
      );
      taken.push(box);
      ctx.fillStyle = label.color;
      ctx.fillText(label.text, box.x, box.y + 1);
    }

    if (running) {
      rafId = window.requestAnimationFrame(render);
    } else {
      rafId = 0;
    }
  }

  function syncLoop(): void {
    const shouldRun = Boolean(ctx) && inView && tabVisible;
    if (shouldRun && !running) {
      running = true;
      rafId = window.requestAnimationFrame(render);
    } else if (!shouldRun && running) {
      running = false;
      if (rafId !== 0) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
    }
  }

  let visibilityObserver: IntersectionObserver | null = null;
  if (typeof IntersectionObserver !== 'undefined') {
    visibilityObserver = new IntersectionObserver(
      (entries) => {
        const entry = entries[entries.length - 1];
        if (entry) {
          inView = entry.isIntersecting;
          syncLoop();
        }
      },
      // Negative margin: a sliver of the hero left under the nav is not worth a redraw every frame
      // while the visitor is working in the section below.
      { rootMargin: '-96px 0px' },
    );
    visibilityObserver.observe(container);
  }

  const onVisibilityChange = (): void => {
    tabVisible = !document.hidden;
    syncLoop();
  };
  document.addEventListener('visibilitychange', onVisibilityChange);

  syncLoop();

  return () => {
    abortRttProbe();
    running = false;
    if (rafId !== 0) {
      window.cancelAnimationFrame(rafId);
      rafId = 0;
    }
    visibilityObserver?.disconnect();
    sizeObserver?.disconnect();
    document.removeEventListener('visibilitychange', onVisibilityChange);
    originBtn?.removeEventListener('click', onOriginCycle);
    navigateBtn?.removeEventListener('click', onNavigateClick);
    canvas?.removeEventListener('mousedown', onMouseDown);
    canvas?.removeEventListener('mousemove', onCanvasHover);
    canvas?.removeEventListener('mouseleave', onCanvasLeave);
    canvas?.removeEventListener('click', onCanvasClick);
    canvas?.removeEventListener('pointerdown', onPointerDown);
    canvas?.removeEventListener('pointermove', onPointerMove);
    window.removeEventListener('pointerup', onPointerUp);
    window.removeEventListener('pointercancel', onPointerCancel);
    window.removeEventListener('mouseup', onMouseUp);
    window.removeEventListener('mousemove', onWindowMove);
    window.removeEventListener('resize', resize);
  };
}
