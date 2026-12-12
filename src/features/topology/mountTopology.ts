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
import { type ProjectedNode, hitTestNode, projectTopology } from './projection';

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

export interface TopologyOptions {
  readonly onOpenUrl?: (url: string) => void;
}

function escapeHtml(text: string): string {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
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
    return renderServiceLogo(node.icon, 'w-5 h-5');
  }
  if (node.kind === 'you') {
    return '<span class="inline-block w-3.5 h-3.5 rounded-full border-2 border-[#f1f4f5] bg-[#111517]" aria-hidden="true"></span>';
  }
  return '<span class="inline-block w-3 h-3 rounded-full border border-[#2dd4bf] bg-[#0c181c]" aria-hidden="true"></span>';
}

function drawEdgeBand(
  targetCtx: CanvasRenderingContext2D,
  segments: ReadonlyArray<readonly [ProjectedNode<MazeNode>, ProjectedNode<MazeNode>]>,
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

  let originIdx = detectOriginIndexFromTimeZone(detectBrowserTimeZone());
  const detectedOriginIdx = originIdx;
  let maze: MazeGraph = buildInternetMaze(nodes, edges, originIdx);
  let targetId = initialCore.id;
  const disabledHops = new Set<string>();
  const transportLabel = detectTransportLabel();
  let realEdgeRttMs: number | null = null;

  container.innerHTML = `
    <div class="relative rounded-md border border-[#232c30] bg-[#111517] overflow-hidden">
      <div class="flex flex-wrap items-center justify-between gap-2 px-4 sm:px-5 py-3 border-b border-[#232c30] font-mono text-xs bg-[#0d1113]">
        <div class="flex items-center gap-2.5">
          ${renderServiceLogo('knode', 'w-4 h-4')}
          <span class="text-[#f1f4f5] font-medium">k-node topology</span>
          <span class="hidden xl:inline text-[#85939a]">· Drag to orbit · Click glowing hops to reroute</span>
        </div>
        <div class="flex items-center gap-2">
          <button
            type="button"
            data-topo-origin
            class="px-2.5 py-1 rounded border border-[#232c30] bg-[#111517] text-[#c5cfd4] hover:border-[#2dd4bf] hover:text-[#f1f4f5] transition cursor-pointer"
            title="Move visitor node to another internet region"
          >
            Origin: ${escapeHtml(maze.origin.code)}
          </button>
          <button
            type="button"
            data-topo-navigate
            class="px-2.5 py-1 rounded border border-[#14b8a6]/70 bg-[#14b8a6]/12 text-[#2dd4bf] hover:bg-[#14b8a6]/22 transition cursor-pointer font-medium"
          >
            Navigate
          </button>
        </div>
      </div>

      <div class="relative h-[340px] sm:h-[460px] lg:h-[520px] xl:h-[580px] 2xl:h-[660px] w-full bg-[#0a0d0f]">
        <canvas data-topo-canvas class="absolute inset-0 w-full h-full cursor-grab active:cursor-grabbing touch-pan-y"></canvas>
        <div
          data-topo-status
          class="pointer-events-none absolute top-3 left-3 sm:left-4 font-mono text-[11px] sm:text-xs text-[#2dd4bf] bg-[#0a0d0f]/85 px-2.5 py-1 rounded border border-[#232c30]"
        ></div>
        <div
          data-topo-metrics
          class="pointer-events-none absolute top-3 right-3 sm:right-4 font-mono text-[11px] sm:text-xs text-[#85939a] bg-[#0a0d0f]/85 px-2.5 py-1 rounded border border-[#232c30]"
        ></div>
      </div>

      <div class="px-4 sm:px-5 py-4 border-t border-[#232c30] bg-[#111517] space-y-1.5">
        <div class="flex flex-wrap items-center justify-between gap-2 font-mono text-xs">
          <div class="flex items-center gap-2.5 min-w-0">
            <span data-topo-icon class="inline-flex items-center shrink-0"></span>
            <span data-topo-badge class="text-[#2dd4bf] font-semibold tracking-wide shrink-0"></span>
            <span class="text-[#232c30]">·</span>
            <span data-topo-title class="text-[#f1f4f5] font-medium text-xs sm:text-sm truncate"></span>
          </div>
          <div data-topo-action class="shrink-0"></div>
        </div>
        <p data-topo-desc class="text-xs sm:text-sm text-[#c5cfd4] leading-relaxed"></p>
        <div data-topo-route class="font-mono text-[11px] sm:text-xs text-[#85939a] truncate pt-0.5"></div>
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
  let yaw = 0.28;
  let pitch = 0.18;
  let targetYaw = 0.28;
  let targetPitch = 0.18;
  let dragging = false;
  let dragDistance = 0;
  let lastX = 0;
  let lastY = 0;
  let width = 760;
  let height = 520;
  let lastProjected: Array<ProjectedNode<MazeNode>> = projectTopology(
    maze.nodes,
    { width, height },
    { yaw, pitch },
  );

  // Maze navigation & animation state
  let activePath: readonly string[] = [];
  let activePathSet = new Set<string>();
  let exploredLog: readonly ExploredHop[] = [];
  let navPhase: NavPhase = 'search';
  let searchCursor = 0;
  let lockSegIdx = 0;
  let lockSegT = 0;
  let lockedHops = 0;
  const edgeFlashes = new Map<string, number>();
  const nodeFlashes = new Map<string, number>();
  const ripples: Ripple[] = [];
  const streamPackets: number[] = [0.0, 0.25, 0.5, 0.75];
  let ambientPackets: AmbientPacket[] = [];

  function seedAmbientPackets(): void {
    const cloudEdges = maze.edges.filter((edge) => !edge.isPublicLeaf);
    if (cloudEdges.length === 0) {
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

  function updateMetricsBadge(): void {
    if (!metricsEl) {
      return;
    }
    const hops = Math.max(1, activePath.length - 1);
    const useMeasured = realEdgeRttMs !== null && originIdx === detectedOriginIdx;
    const displayRtt = useMeasured
      ? realEdgeRttMs
      : maze.origin.baseRttMs + hops * 2 + (targetId !== 'core' ? 2 : 0);
    metricsEl.textContent = `${maze.nodes.length} nodes · ${hops} hops · ${displayRtt} ms · ${transportLabel}`;
  }

  function updateRouteStrip(): void {
    if (!routeEl) {
      return;
    }
    const names = activePath.map((id) => maze.byId.get(id)?.label ?? id);
    routeEl.textContent = `route: ${names.join(' → ')}`;
  }

  function selectNode(id: string): void {
    const found = maze.byId.get(id);
    if (!found) {
      return;
    }
    activeId = found.id;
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
        badgeEl.textContent = `HOP ${String(hopIndex).padStart(2, '0')} // ACTIVE`;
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
        actionEl.innerHTML = `<a href="${escapeHtml(found.publicUrl)}" target="_blank" rel="noreferrer" class="text-[#2dd4bf] hover:text-[#f1f4f5] hover:underline">${escapeHtml(found.publicLabel)}</a>`;
      } else if (isOffline) {
        actionEl.innerHTML = '<span class="text-[#f87171]">Outage · Click to restore</span>';
      } else if (isTransitHop) {
        actionEl.innerHTML = '<span class="text-[#85939a]">Click hop to simulate reroute</span>';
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
    updateMetricsBadge();
    updateRouteStrip();

    if (animateWave && exploredLog.length > 0) {
      navPhase = 'search';
      searchCursor = 0;
      lockSegIdx = 0;
      lockSegT = 0;
      lockedHops = 0;
      ripples.push({ nodeId: 'you', age: 0 });
      if (statusEl) {
        statusEl.textContent = `NAVIGATING MAZE (${exploredLog.length} probes)...`;
      }
    } else {
      navPhase = 'steady';
      lockedHops = Math.max(0, activePath.length - 1);
      if (statusEl) {
        statusEl.textContent = `CONNECTED · ${lockedHops} HOPS`;
      }
    }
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
    updateMetricsBadge();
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
    width = parentRect && parentRect.width > 0 ? parentRect.width : 760;
    height = parentRect && parentRect.height > 0 ? parentRect.height : 520;
    if (ctx) {
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    lastProjected = projectTopology(maze.nodes, { width, height }, { yaw, pitch });
  }

  const hitPadForNode = (node: MazeNode): number => {
    if (node.kind !== 'cloud' || activePathSet.has(node.id) || disabledHops.has(node.id)) {
      return 14;
    }
    return 7;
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
    targetYaw += dx * 0.007;
    targetPitch = Math.max(-0.88, Math.min(0.88, targetPitch + dy * 0.007));
    lastX = e.clientX;
    lastY = e.clientY;
  };
  const onCanvasHover = (e: MouseEvent): void => {
    if (!canvas || dragging) {
      return;
    }
    const rect = canvas.getBoundingClientRect();
    const hit = hitTestNode(
      lastProjected,
      e.clientX - rect.left,
      e.clientY - rect.top,
      hitPadForNode,
    );
    hoveredId = hit?.id ?? null;
    if (hit) {
      if (hit.kind === 'app' && targetId !== hit.id) {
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
    const rect = canvas.getBoundingClientRect();
    const hit = hitTestNode(
      lastProjected,
      e.clientX - rect.left,
      e.clientY - rect.top,
      hitPadForNode,
    );
    if (!hit) {
      return;
    }
    if (hit.kind === 'app') {
      setRouteTarget(hit.id, true);
      selectNode(hit.id);
      if (hit.publicUrl) {
        openUrl(hit.publicUrl);
      }
      return;
    }
    if (hit.kind === 'core' || hit.kind === 'you') {
      setRouteTarget(initialCore.id, true);
      selectNode(hit.id);
      return;
    }
    if (hit.kind === 'cloud') {
      if (disabledHops.has(hit.id)) {
        disabledHops.delete(hit.id);
        startNavigation(true);
        selectNode(hit.id);
      } else if (activePathSet.has(hit.id)) {
        disabledHops.add(hit.id);
        startNavigation(true);
        selectNode(hit.id);
      } else {
        selectNode(hit.id);
      }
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
    targetYaw += dx * 0.009;
    targetPitch = Math.max(-0.88, Math.min(0.88, targetPitch + dy * 0.007));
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
    if (wasTap && canvas) {
      const rect = canvas.getBoundingClientRect();
      const hit = hitTestNode(
        lastProjected,
        e.clientX - rect.left,
        e.clientY - rect.top,
        hitPadForNode,
      );
      if (!hit) {
        return;
      }
      if (hit.kind === 'app') {
        setRouteTarget(hit.id, true);
        selectNode(hit.id);
      } else if (hit.kind === 'cloud' && (activePathSet.has(hit.id) || disabledHops.has(hit.id))) {
        if (disabledHops.has(hit.id)) {
          disabledHops.delete(hit.id);
        } else {
          disabledHops.add(hit.id);
        }
        startNavigation(true);
        selectNode(hit.id);
      } else {
        selectNode(hit.id);
      }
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
      originBtn.textContent = `Origin: ${maze.origin.code}`;
    }
    seedAmbientPackets();
    lastProjected = projectTopology(maze.nodes, { width, height }, { yaw, pitch });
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

  resize();

  let rafId = 0;
  let inView = true;
  let tabVisible = typeof document === 'undefined' ? true : !document.hidden;
  let running = false;
  let tClock = 0;

  function render(): void {
    if (!ctx) {
      return;
    }
    tClock += 0.016;
    if (!dragging && hoveredId === null) {
      targetYaw += 0.0016;
    }
    yaw += (targetYaw - yaw) * 0.08;
    pitch += (targetPitch - pitch) * 0.08;

    // Advance 2-phase maze navigation (search flood -> corridor lock-in -> steady stream)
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
        if (statusEl) {
          statusEl.textContent = 'LOCKING PATH...';
        }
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
          if (statusEl) {
            statusEl.textContent = `CONNECTED · ${lockedHops} HOPS`;
          }
        }
      }
    }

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

    ctx.clearRect(0, 0, width, height);

    lastProjected = projectTopology(maze.nodes, { width, height }, { yaw, pitch });
    const byId = new Map<string, ProjectedNode<MazeNode>>();
    for (const p of lastProjected) {
      byId.set(p.node.id, p);
    }

    // 1. Depth-banded background labyrinth edges
    const farEdges: Array<readonly [ProjectedNode<MazeNode>, ProjectedNode<MazeNode>]> = [];
    const midEdges: Array<readonly [ProjectedNode<MazeNode>, ProjectedNode<MazeNode>]> = [];
    const nearEdges: Array<readonly [ProjectedNode<MazeNode>, ProjectedNode<MazeNode>]> = [];

    for (const edge of maze.edges) {
      const pa = byId.get(edge.a);
      const pb = byId.get(edge.b);
      if (!pa || !pb) {
        continue;
      }
      const avgDepth = (pa.depth + pb.depth) * 0.5;
      if (edge.isPublicLeaf || avgDepth <= -35) {
        nearEdges.push([pa, pb]);
      } else if (avgDepth > 45) {
        farEdges.push([pa, pb]);
      } else {
        midEdges.push([pa, pb]);
      }
    }

    drawEdgeBand(ctx, farEdges, 'rgba(133, 147, 154, 0.08)', 0.75);
    drawEdgeBand(ctx, midEdges, 'rgba(133, 147, 154, 0.16)', 0.9);
    drawEdgeBand(ctx, nearEdges, 'rgba(148, 163, 184, 0.26)', 1.05);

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
      ctx.strokeStyle = `rgba(45, 212, 191, ${(intensity * 0.42).toFixed(3)})`;
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(pa.screenX, pa.screenY);
      ctx.lineTo(pb.screenX, pb.screenY);
      ctx.stroke();
    }

    // 3. Ambient internet traffic drifting through side corridors
    ctx.fillStyle = 'rgba(148, 163, 184, 0.42)';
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
      ctx.arc(px, py, 1.3, 0, Math.PI * 2);
      ctx.fill();
    }

    // 4. Solved Ariadne's thread through the labyrinth
    const visibleSegs =
      navPhase === 'steady'
        ? Math.max(0, activePath.length - 1)
        : navPhase === 'lock'
          ? lockedHops
          : 0;
    for (let i = 0; i < visibleSegs; i += 1) {
      const idA = activePath[i];
      const idB = activePath[i + 1];
      const pa = idA ? byId.get(idA) : undefined;
      const pb = idB ? byId.get(idB) : undefined;
      if (!pa || !pb) {
        continue;
      }
      ctx.strokeStyle = 'rgba(45, 212, 191, 0.2)';
      ctx.lineWidth = 5.4;
      ctx.beginPath();
      ctx.moveTo(pa.screenX, pa.screenY);
      ctx.lineTo(pb.screenX, pb.screenY);
      ctx.stroke();

      ctx.strokeStyle = '#2dd4bf';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(pa.screenX, pa.screenY);
      ctx.lineTo(pb.screenX, pb.screenY);
      ctx.stroke();
    }

    // Leading signal pulse during lock-in
    if (navPhase === 'lock' && lockSegIdx < activePath.length - 1) {
      const idA = activePath[lockSegIdx];
      const idB = activePath[lockSegIdx + 1];
      const pa = idA ? byId.get(idA) : undefined;
      const pb = idB ? byId.get(idB) : undefined;
      if (pa && pb) {
        const hx = pa.screenX + (pb.screenX - pa.screenX) * lockSegT;
        const hy = pa.screenY + (pb.screenY - pa.screenY) * lockSegT;

        ctx.strokeStyle = '#5eead4';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(pa.screenX, pa.screenY);
        ctx.lineTo(hx, hy);
        ctx.stroke();

        const headGlow = ctx.createRadialGradient(hx, hy, 1, hx, hy, 12);
        headGlow.addColorStop(0, '#f0fdfa');
        headGlow.addColorStop(0.45, 'rgba(45, 212, 191, 0.85)');
        headGlow.addColorStop(1, 'rgba(45, 212, 191, 0)');
        ctx.fillStyle = headGlow;
        ctx.beginPath();
        ctx.arc(hx, hy, 12, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Continuous teal telemetry packets along the solved corridor
    if (navPhase === 'steady' && activePath.length >= 2) {
      const segCount = activePath.length - 1;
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
        ctx.fillStyle = '#99f6e4';
        ctx.beginPath();
        ctx.arc(px, py, 2.5, 0, Math.PI * 2);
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
      ctx.strokeStyle = `rgba(45, 212, 191, ${(1 - rp.age) * 0.78})`;
      ctx.lineWidth = p.node.kind === 'core' ? 2.1 : 1.3;
      ctx.beginPath();
      ctx.arc(p.screenX, p.screenY, p.screenRadius + rp.age * maxR, 0, Math.PI * 2);
      ctx.stroke();
    }

    // 6. Nodes back-to-front
    for (const p of lastProjected) {
      const node = p.node;
      const pathIdx = activePath.indexOf(node.id);
      const isSolvedHop =
        node.kind === 'cloud' &&
        pathIdx > 0 &&
        (navPhase === 'steady' || (navPhase === 'lock' && pathIdx <= lockedHops));
      const isSelected = node.id === activeId;
      const isHovered = node.id === hoveredId;
      const isBlocked = disabledHops.has(node.id);
      const flash = nodeFlashes.get(node.id) ?? 0;

      if (node.kind === 'cloud') {
        if (isSolvedHop) {
          const r = Math.max(4.8, p.screenRadius * 1.35);
          ctx.fillStyle = '#0c181c';
          ctx.beginPath();
          ctx.arc(p.screenX, p.screenY, r, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = isHovered || isSelected ? '#f0fdfa' : '#2dd4bf';
          ctx.lineWidth = isHovered || isSelected ? 2.1 : 1.6;
          ctx.stroke();

          if (isHovered || isSelected) {
            ctx.font = '600 12px "JetBrains Mono", ui-monospace, monospace';
            ctx.fillStyle = '#f1f4f5';
            ctx.textAlign = 'center';
            ctx.fillText(
              `${String(pathIdx).padStart(2, '0')} · ${node.label}`,
              p.screenX,
              p.screenY - r - 8,
            );
          }
        } else if (isBlocked) {
          ctx.fillStyle = 'rgba(248, 113, 113, 0.25)';
          ctx.beginPath();
          ctx.arc(p.screenX, p.screenY, p.screenRadius + 2.2, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#f87171';
          ctx.lineWidth = 1.4;
          ctx.stroke();
        } else if (flash > 0.05) {
          ctx.fillStyle = `rgba(45, 212, 191, ${(0.25 + flash * 0.65).toFixed(2)})`;
          ctx.beginPath();
          ctx.arc(p.screenX, p.screenY, p.screenRadius * 0.95, 0, Math.PI * 2);
          ctx.fill();
        } else {
          const depthAlpha = Math.max(0.16, Math.min(0.62, 0.46 - p.depth / 460));
          ctx.fillStyle = isHovered ? '#cbd5e1' : `rgba(133, 147, 154, ${depthAlpha.toFixed(2)})`;
          ctx.beginPath();
          ctx.arc(
            p.screenX,
            p.screenY,
            isHovered ? p.screenRadius * 1.35 : p.screenRadius * 0.68,
            0,
            Math.PI * 2,
          );
          ctx.fill();
        }
        continue;
      }

      if (node.kind === 'you') {
        const orbR = isHovered ? p.screenRadius * 1.1 : p.screenRadius;
        const pulse = 1 + Math.sin(tClock * 2.8) * 0.14;
        const halo = ctx.createRadialGradient(
          p.screenX,
          p.screenY,
          orbR * 0.4,
          p.screenX,
          p.screenY,
          orbR * 2.3 * pulse,
        );
        halo.addColorStop(0, 'rgba(241, 244, 245, 0.24)');
        halo.addColorStop(1, 'rgba(241, 244, 245, 0)');
        ctx.fillStyle = halo;
        ctx.beginPath();
        ctx.arc(p.screenX, p.screenY, orbR * 2.3 * pulse, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#0e1316';
        ctx.beginPath();
        ctx.arc(p.screenX, p.screenY, orbR, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#f1f4f5';
        ctx.lineWidth = isHovered || isSelected ? 2.4 : 1.9;
        ctx.stroke();

        ctx.fillStyle = '#f1f4f5';
        ctx.beginPath();
        ctx.arc(p.screenX, p.screenY, 3.2, 0, Math.PI * 2);
        ctx.fill();

        ctx.font = '600 12px "JetBrains Mono", ui-monospace, monospace';
        ctx.fillStyle = '#f1f4f5';
        ctx.textAlign = 'center';
        ctx.fillText(node.label, p.screenX, p.screenY - orbR - 9);
        continue;
      }

      // Core k-node hub & 3 public app leaves
      const orbR = isHovered ? p.screenRadius * 1.12 : p.screenRadius;
      const isActiveTarget = node.kind === 'core' || targetId === node.id;
      if (isActiveTarget || isSelected || isHovered) {
        const glowRadius = orbR * (node.kind === 'core' ? 2.4 : 2.05);
        const glow = ctx.createRadialGradient(
          p.screenX,
          p.screenY,
          orbR * 0.45,
          p.screenX,
          p.screenY,
          glowRadius,
        );
        glow.addColorStop(
          0,
          node.kind === 'core' ? 'rgba(45, 212, 191, 0.34)' : 'rgba(45, 212, 191, 0.25)',
        );
        glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(p.screenX, p.screenY, glowRadius, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.fillStyle = '#111517';
      ctx.beginPath();
      ctx.arc(p.screenX, p.screenY, orbR, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle =
        node.kind === 'core' || isActiveTarget || isSelected || isHovered ? '#2dd4bf' : '#2d393e';
      ctx.lineWidth = node.kind === 'core' || isSelected || isHovered ? 2 : 1.35;
      ctx.beginPath();
      ctx.arc(p.screenX, p.screenY, orbR, 0, Math.PI * 2);
      ctx.stroke();

      const img = node.icon ? logoImages.get(node.icon) : undefined;
      if (img && img.complete && img.naturalWidth > 0) {
        const box = orbR * 1.24;
        const aspect = img.naturalWidth / img.naturalHeight;
        const drawW = aspect >= 1 ? box : box * aspect;
        const drawH = aspect >= 1 ? box / aspect : box;
        ctx.drawImage(img, p.screenX - drawW / 2, p.screenY - drawH / 2, drawW, drawH);
      }

      ctx.font = '500 12px "JetBrains Mono", ui-monospace, monospace';
      ctx.fillStyle =
        node.kind === 'core'
          ? '#2dd4bf'
          : isSelected || isHovered || isActiveTarget
            ? '#f1f4f5'
            : '#85939a';
      ctx.textAlign = 'center';
      const label = node.publicUrl ? `${node.label} ↗` : node.label;
      ctx.fillText(label, p.screenX, p.screenY - orbR - 10);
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
      { rootMargin: '120px 0px' },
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
