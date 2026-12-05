import type { TopologyEdge, TopologyNode } from '../../data/site';
import { hitTestNode, projectTopology, type ProjectedNode } from './projection';

interface TopologyPacket {
  edgeIndex: number;
  progress: number;
  speed: number;
  direction: 1 | -1;
  highVisibility: boolean;
  color: string;
}

interface NodePalette {
  readonly fill: string;
  readonly glow: string;
  readonly badgeClass: string;
}

const MAX_PITCH = 1.15;
const DRAG_SENSITIVITY = 0.008;
const DRAG_THRESHOLD_SQ = 25;
const AUTO_ORBIT_SPEED = 0.14;
const MAX_PACKETS = 64;
const DEFAULT_WIDTH = 640;
const DEFAULT_HEIGHT = 380;

const KIND_PALETTES: Record<TopologyNode['kind'], NodePalette> = {
  edge: {
    fill: '#38bdf8',
    glow: 'rgba(56, 189, 248, 0.55)',
    badgeClass: 'border-sky-400/35 bg-sky-400/15 text-sky-200',
  },
  service: {
    fill: '#2dd4bf',
    glow: 'rgba(45, 212, 191, 0.5)',
    badgeClass: 'border-teal-400/35 bg-teal-400/15 text-teal-200',
  },
  network: {
    fill: '#a78bfa',
    glow: 'rgba(167, 139, 250, 0.5)',
    badgeClass: 'border-violet-400/35 bg-violet-400/15 text-violet-200',
  },
  compute: {
    fill: '#f59e0b',
    glow: 'rgba(245, 158, 11, 0.5)',
    badgeClass: 'border-amber-400/35 bg-amber-400/15 text-amber-200',
  },
};

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function getExposureLabel(node: TopologyNode): string {
  if (node.exposure) {
    return node.exposure;
  }
  if (node.publicUrl) {
    return 'Public HTTPS';
  }
  if (node.status === 'mesh') {
    return 'Private Mesh';
  }
  if (node.kind === 'edge') {
    return 'Public Edge';
  }
  if (node.kind === 'network') {
    return 'Private Tunnel';
  }
  return 'Internal Service';
}

function createAmbientPackets(edges: readonly TopologyEdge[]): TopologyPacket[] {
  return edges.map((_, index) => ({
    edgeIndex: index,
    progress: (index * 0.27) % 1,
    speed: 0.22 + (index % 3) * 0.05,
    direction: index % 2 === 0 ? 1 : -1,
    highVisibility: false,
    color: '#7dd3fc',
  }));
}

function getEventClientCoords(event: Event): { clientX: number; clientY: number } {
  const pointerLike = event as Partial<MouseEvent>;
  return {
    clientX: typeof pointerLike.clientX === 'number' ? pointerLike.clientX : 0,
    clientY: typeof pointerLike.clientY === 'number' ? pointerLike.clientY : 0,
  };
}

export function mountTopology(
  container: HTMLElement,
  nodes: readonly TopologyNode[],
  edges: readonly TopologyEdge[],
): () => void {
  const nodeById = new Map<string, TopologyNode>(nodes.map((node) => [node.id, node]));
  let selectedNodeId: string | null = nodes[0]?.id ?? null;
  let hoveredNodeId: string | null = null;
  let pulseCount = 0;

  const chipsMarkup = nodes
    .map((node) => {
      const palette = KIND_PALETTES[node.kind];
      return `
        <button
          type="button"
          data-topology-chip="${escapeHtml(node.id)}"
          aria-pressed="${node.id === selectedNodeId ? 'true' : 'false'}"
          class="inline-flex items-center gap-2 rounded-full border border-slate-800 bg-slate-950/75 px-3 py-1.5 font-mono text-xs text-slate-300 transition hover:border-sky-400/40 hover:text-white aria-pressed:border-sky-400/60 aria-pressed:bg-sky-400/15 aria-pressed:text-sky-100"
        >
          <span
            class="h-2 w-2 rounded-full"
            style="background-color: ${palette.fill}; box-shadow: 0 0 8px ${palette.glow};"
            aria-hidden="true"
          ></span>
          <span>${escapeHtml(node.label)}</span>
        </button>
      `;
    })
    .join('');

  container.innerHTML = `
    <div
      class="obsidian-surface overflow-hidden rounded-2xl"
      data-topology-root
      data-active-packets="0"
    >
      <div class="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800/80 px-5 py-4 sm:px-6">
        <div>
          <p class="font-mono text-xs tracking-wider text-sky-300 uppercase">Node Topology</p>
          <p class="mt-0.5 text-sm text-slate-300">
            Interactive 3D infrastructure graph for k-node.ch
          </p>
        </div>
        <div class="flex flex-wrap items-center gap-2">
          <span class="rounded-full border border-slate-800 bg-slate-950/70 px-3 py-1 font-mono text-xs text-slate-400">
            ${String(nodes.length)} nodes
          </span>
          <span class="rounded-full border border-slate-800 bg-slate-950/70 px-3 py-1 font-mono text-xs text-slate-400">
            ${String(edges.length)} links
          </span>
          <button
            type="button"
            data-topology-pulse
            data-pulse-count="0"
            class="inline-flex items-center gap-1.5 rounded-full border border-sky-400/40 bg-sky-400/15 px-3.5 py-1 font-mono text-xs font-medium text-sky-100 transition hover:border-sky-300/70 hover:bg-sky-400/25 active:scale-95"
          >
            <span class="h-1.5 w-1.5 rounded-full bg-sky-300" aria-hidden="true"></span>
            <span>Pulse</span>
          </button>
        </div>
      </div>

      <div class="relative border-b border-slate-800/80 bg-[#04070f]">
        <canvas
          data-topology-canvas
          class="block h-[320px] w-full cursor-grab touch-none select-none active:cursor-grabbing sm:h-[380px]"
          aria-label="Interactive 3D k-node.ch node topology"
        ></canvas>
        <p class="pointer-events-none absolute right-4 bottom-3 rounded-full border border-slate-800/80 bg-slate-950/75 px-3 py-1 font-mono text-[11px] text-slate-400">
          Drag to orbit &middot; Click node to inspect
        </p>
      </div>

      <div class="space-y-4 px-5 py-4 sm:px-6">
        <div
          role="group"
          aria-label="Topology nodes"
          class="flex flex-wrap items-center gap-2"
        >
          ${chipsMarkup}
        </div>

        <section
          data-topology-inspector
          aria-live="polite"
          class="rounded-xl border border-slate-800/80 bg-slate-950/70 p-4"
        >
          <div class="flex flex-wrap items-start justify-between gap-3">
            <div class="space-y-1">
              <div class="flex flex-wrap items-center gap-2">
                <span
                  data-inspector-badge
                  class="rounded-full border px-2.5 py-0.5 font-mono text-[11px]"
                ></span>
                <span
                  data-inspector-status
                  class="rounded-full border border-slate-800 bg-slate-900/80 px-2 py-0.5 font-mono text-[11px] text-slate-400"
                ></span>
              </div>
              <h3 data-inspector-title class="text-base font-semibold text-white"></h3>
              <p data-inspector-role class="font-mono text-xs text-slate-400"></p>
            </div>
            <div data-inspector-link-slot></div>
          </div>
          <p data-inspector-description class="mt-2.5 text-sm leading-relaxed text-slate-300"></p>
          <div data-inspector-links class="mt-3 flex flex-wrap gap-1.5"></div>
        </section>
      </div>
    </div>
  `;

  const rootEl = container.querySelector<HTMLElement>('[data-topology-root]');
  const canvas = container.querySelector<HTMLCanvasElement>('[data-topology-canvas]');
  const pulseButton = container.querySelector<HTMLButtonElement>('[data-topology-pulse]');
  const chipButtons = Array.from(
    container.querySelectorAll<HTMLButtonElement>('[data-topology-chip]'),
  );
  const badgeEl = container.querySelector<HTMLElement>('[data-inspector-badge]');
  const statusEl = container.querySelector<HTMLElement>('[data-inspector-status]');
  const titleEl = container.querySelector<HTMLElement>('[data-inspector-title]');
  const roleEl = container.querySelector<HTMLElement>('[data-inspector-role]');
  const descriptionEl = container.querySelector<HTMLElement>('[data-inspector-description]');
  const linkSlotEl = container.querySelector<HTMLElement>('[data-inspector-link-slot]');
  const connectedLinksEl = container.querySelector<HTMLElement>('[data-inspector-links]');

  const rotation = { yaw: 0.35, pitch: -0.22 };
  const viewport = { width: DEFAULT_WIDTH, height: DEFAULT_HEIGHT };
  let projected: ProjectedNode[] = [];
  const packets: TopologyPacket[] = createAmbientPackets(edges);

  const reducedMotion =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const syncDataset = (): void => {
    if (canvas) {
      canvas.dataset['yaw'] = rotation.yaw.toFixed(3);
      canvas.dataset['pitch'] = rotation.pitch.toFixed(3);
    }
    if (rootEl) {
      rootEl.dataset['activePackets'] = String(packets.length);
    }
  };

  const updateInspector = (): void => {
    const selected = selectedNodeId !== null ? (nodeById.get(selectedNodeId) ?? null) : null;

    for (const chip of chipButtons) {
      const isSelected = chip.dataset['topologyChip'] === selectedNodeId;
      chip.setAttribute('aria-pressed', isSelected ? 'true' : 'false');
    }

    if (!selected) {
      if (badgeEl) badgeEl.textContent = 'No node selected';
      if (statusEl) statusEl.textContent = '';
      if (titleEl) titleEl.textContent = 'Empty Topology';
      if (roleEl) roleEl.textContent = '';
      if (descriptionEl) descriptionEl.textContent = 'No services are configured in this graph.';
      if (linkSlotEl) linkSlotEl.innerHTML = '';
      if (connectedLinksEl) connectedLinksEl.innerHTML = '';
      return;
    }

    const palette = KIND_PALETTES[selected.kind];
    if (badgeEl) {
      badgeEl.textContent = getExposureLabel(selected);
      badgeEl.className = `rounded-full border px-2.5 py-0.5 font-mono text-[11px] ${palette.badgeClass}`;
    }
    if (statusEl) {
      statusEl.textContent = `${selected.kind} · ${selected.status}`;
    }
    if (titleEl) {
      titleEl.textContent = selected.label;
    }
    if (roleEl) {
      roleEl.textContent = selected.role;
    }
    if (descriptionEl) {
      descriptionEl.textContent = selected.description;
    }

    if (linkSlotEl) {
      linkSlotEl.innerHTML = '';
      if (selected.publicUrl) {
        const anchor = document.createElement('a');
        anchor.href = selected.publicUrl;
        anchor.target = '_blank';
        anchor.rel = 'noopener noreferrer';
        anchor.dataset['inspectorLink'] = 'true';
        anchor.className =
          'inline-flex items-center gap-1 rounded-full border border-sky-400/40 bg-sky-400/15 px-3 py-1 font-mono text-xs text-sky-200 transition hover:bg-sky-400/25';
        anchor.textContent = `${selected.publicUrl.replace(/^https?:\/\//, '')} ↗`;
        linkSlotEl.append(anchor);
      }
    }

    if (connectedLinksEl) {
      const relatedEdges = edges.filter(
        (edge) => edge.from === selected.id || edge.to === selected.id,
      );
      connectedLinksEl.innerHTML = relatedEdges
        .map((edge) => {
          const peerId = edge.from === selected.id ? edge.to : edge.from;
          const peerLabel = nodeById.get(peerId)?.label ?? peerId;
          return `<span class="rounded-full border border-slate-800 bg-slate-900/70 px-2.5 py-0.5 font-mono text-[11px] text-slate-300">${escapeHtml(edge.protocol)} &rarr; ${escapeHtml(peerLabel)}</span>`;
        })
        .join('');
    }
  };

  const injectPulse = (focusNodeId: string | null, broadcastAll: boolean): void => {
    if (edges.length === 0) {
      return;
    }

    for (let index = 0; index < edges.length; index += 1) {
      const edge = edges[index];
      if (!edge) continue;

      const isConnected =
        focusNodeId !== null && (edge.from === focusNodeId || edge.to === focusNodeId);

      if (!broadcastAll && !isConnected) {
        continue;
      }

      if (packets.length >= MAX_PACKETS) {
        break;
      }

      const direction: 1 | -1 = focusNodeId !== null && edge.to === focusNodeId ? -1 : 1;
      packets.push({
        edgeIndex: index,
        progress: 0,
        speed: isConnected ? 0.95 : 0.72,
        direction,
        highVisibility: true,
        color: isConnected ? '#f8fafc' : '#38bdf8',
      });
    }

    syncDataset();
  };

  const selectNode = (nodeId: string, emitSubtlePulse: boolean): void => {
    if (!nodeById.has(nodeId)) {
      return;
    }
    selectedNodeId = nodeId;
    updateInspector();
    if (emitSubtlePulse) {
      injectPulse(nodeId, false);
    }
  };

  const updateViewportSize = (): void => {
    if (!canvas) {
      return;
    }
    const rect = canvas.getBoundingClientRect();
    viewport.width = rect.width > 0 ? rect.width : DEFAULT_WIDTH;
    viewport.height = rect.height > 0 ? rect.height : DEFAULT_HEIGHT;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const targetWidth = Math.round(viewport.width * dpr);
    const targetHeight = Math.round(viewport.height * dpr);
    if (canvas.width !== targetWidth || canvas.height !== targetHeight) {
      canvas.width = targetWidth;
      canvas.height = targetHeight;
    }
  };

  const drawFrame = (): void => {
    updateViewportSize();
    projected = projectTopology(nodes, viewport, rotation);
    syncDataset();

    if (!canvas) {
      return;
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return;
    }

    const dpr = canvas.width / Math.max(1, viewport.width);
    ctx.save();
    ctx.scale(dpr, dpr);

    // Clear with subtle radial obsidian backdrop
    ctx.clearRect(0, 0, viewport.width, viewport.height);
    const bgGrad = ctx.createRadialGradient(
      viewport.width * 0.5,
      viewport.height * 0.48,
      20,
      viewport.width * 0.5,
      viewport.height * 0.5,
      Math.max(viewport.width, viewport.height) * 0.65,
    );
    bgGrad.addColorStop(0, 'rgba(56, 189, 248, 0.08)');
    bgGrad.addColorStop(0.55, 'rgba(15, 23, 42, 0.25)');
    bgGrad.addColorStop(1, 'rgba(4, 7, 15, 0)');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, viewport.width, viewport.height);

    // Faint equatorial reference ellipse
    ctx.save();
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.1)';
    ctx.lineWidth = 1;
    const eqRadiusX = Math.min(viewport.width, viewport.height) * 0.38;
    const eqRadiusY =
      Math.min(viewport.width, viewport.height) *
      0.16 *
      Math.max(0.25, Math.abs(Math.cos(rotation.pitch)));
    ctx.beginPath();
    if (typeof ctx.ellipse === 'function') {
      ctx.ellipse(
        viewport.width * 0.5,
        viewport.height * 0.5,
        eqRadiusX,
        eqRadiusY,
        0,
        0,
        Math.PI * 2,
      );
    } else if (eqRadiusX > 0 && eqRadiusY > 0) {
      ctx.translate(viewport.width * 0.5, viewport.height * 0.5);
      ctx.scale(1, eqRadiusY / eqRadiusX);
      ctx.arc(0, 0, eqRadiusX, 0, Math.PI * 2);
    }
    ctx.stroke();
    ctx.restore();

    const projectedById = new Map<string, ProjectedNode>(
      projected.map((item) => [item.node.id, item]),
    );

    // Draw edges
    for (const edge of edges) {
      const from = projectedById.get(edge.from);
      const to = projectedById.get(edge.to);
      if (!from || !to) continue;

      const isSelectedEdge =
        selectedNodeId !== null && (edge.from === selectedNodeId || edge.to === selectedNodeId);

      ctx.beginPath();
      ctx.moveTo(from.x, from.y);
      ctx.lineTo(to.x, to.y);
      ctx.strokeStyle = isSelectedEdge ? 'rgba(56, 189, 248, 0.65)' : 'rgba(148, 163, 184, 0.22)';
      ctx.lineWidth = isSelectedEdge ? 1.8 : 1.1;
      ctx.stroke();
    }

    // Draw animated packets
    for (const packet of packets) {
      const edge = edges[packet.edgeIndex];
      if (!edge) continue;
      const from = projectedById.get(edge.from);
      const to = projectedById.get(edge.to);
      if (!from || !to) continue;

      const t = packet.direction === 1 ? packet.progress : 1 - packet.progress;
      const px = from.x + (to.x - from.x) * t;
      const py = from.y + (to.y - from.y) * t;
      const packetRadius = packet.highVisibility ? 4.2 : 2.2;

      if (packet.highVisibility) {
        const trailT = clamp(t - packet.direction * 0.09, 0, 1);
        const tx = from.x + (to.x - from.x) * trailT;
        const ty = from.y + (to.y - from.y) * trailT;

        ctx.beginPath();
        ctx.moveTo(tx, ty);
        ctx.lineTo(px, py);
        ctx.strokeStyle = 'rgba(125, 211, 252, 0.85)';
        ctx.lineWidth = 2.6;
        ctx.stroke();

        const halo = ctx.createRadialGradient(px, py, 0, px, py, 14);
        halo.addColorStop(0, 'rgba(248, 250, 252, 0.95)');
        halo.addColorStop(0.4, 'rgba(56, 189, 248, 0.65)');
        halo.addColorStop(1, 'rgba(56, 189, 248, 0)');
        ctx.fillStyle = halo;
        ctx.beginPath();
        ctx.arc(px, py, 14, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.fillStyle = packet.color;
      ctx.beginPath();
      ctx.arc(px, py, packetRadius, 0, Math.PI * 2);
      ctx.fill();
    }

    // Draw nodes back-to-front (projected is already depth-sorted)
    for (const item of projected) {
      const { node, x, y, radius } = item;
      const palette = KIND_PALETTES[node.kind];
      const isSelected = node.id === selectedNodeId;
      const isHovered = node.id === hoveredNodeId;

      // Outer glow
      const glowRadius = radius * (isSelected ? 3.2 : isHovered ? 2.6 : 2.1);
      const glow = ctx.createRadialGradient(x, y, radius * 0.2, x, y, glowRadius);
      glow.addColorStop(0, palette.glow);
      glow.addColorStop(1, 'rgba(5, 7, 13, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(x, y, glowRadius, 0, Math.PI * 2);
      ctx.fill();

      // Selection ring
      if (isSelected) {
        ctx.strokeStyle = '#e0f2fe';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(x, y, radius + 4.5, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Node core
      ctx.fillStyle = palette.fill;
      ctx.beginPath();
      ctx.arc(x, y, radius, 0, Math.PI * 2);
      ctx.fill();

      // Subtle specular center
      ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
      ctx.beginPath();
      ctx.arc(x - radius * 0.28, y - radius * 0.28, radius * 0.32, 0, Math.PI * 2);
      ctx.fill();

      // Label pill for legibility
      ctx.font = `${isSelected ? '600 ' : ''}11px ui-monospace, SFMono-Regular, Menlo, monospace`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      const labelY = y + radius + 7;
      const metrics = ctx.measureText(node.label);
      const pillW = metrics.width + 10;
      const pillH = 16;

      ctx.fillStyle = isSelected ? 'rgba(14, 116, 144, 0.45)' : 'rgba(5, 7, 13, 0.72)';
      if (typeof ctx.roundRect === 'function') {
        ctx.beginPath();
        ctx.roundRect(x - pillW * 0.5, labelY - 2, pillW, pillH, 4);
        ctx.fill();
      } else {
        ctx.fillRect(x - pillW * 0.5, labelY - 2, pillW, pillH);
      }

      ctx.fillStyle = isSelected ? '#f0f9ff' : '#cbd5e1';
      ctx.fillText(node.label, x, labelY);
    }

    ctx.restore();
  };

  // Pointer drag and hit-test state
  let isDragging = false;
  let didDrag = false;
  let dragStartX = 0;
  let dragStartY = 0;
  let dragStartYaw = rotation.yaw;
  let dragStartPitch = rotation.pitch;

  const toCanvasPoint = (event: Event): { x: number; y: number } => {
    const { clientX, clientY } = getEventClientCoords(event);
    if (!canvas) {
      return { x: clientX, y: clientY };
    }
    const rect = canvas.getBoundingClientRect();
    return {
      x: clientX - rect.left,
      y: clientY - rect.top,
    };
  };

  const onPointerDown = (event: Event): void => {
    const { clientX, clientY } = getEventClientCoords(event);
    isDragging = true;
    didDrag = false;
    dragStartX = clientX;
    dragStartY = clientY;
    dragStartYaw = rotation.yaw;
    dragStartPitch = rotation.pitch;

    const pointerId = (event as Partial<PointerEvent>).pointerId;
    if (canvas && typeof pointerId === 'number' && typeof canvas.setPointerCapture === 'function') {
      try {
        canvas.setPointerCapture(pointerId);
      } catch {
        // Synthetic pointer events in tests may not have an active pointerId.
      }
    }
  };

  const onPointerMove = (event: Event): void => {
    if (isDragging) {
      const { clientX, clientY } = getEventClientCoords(event);
      const dx = clientX - dragStartX;
      const dy = clientY - dragStartY;
      if (dx * dx + dy * dy > DRAG_THRESHOLD_SQ) {
        didDrag = true;
      }
      rotation.yaw = dragStartYaw + dx * DRAG_SENSITIVITY;
      rotation.pitch = clamp(dragStartPitch + dy * DRAG_SENSITIVITY, -MAX_PITCH, MAX_PITCH);
      drawFrame();
      return;
    }

    if (canvas && event.target === canvas) {
      const point = toCanvasPoint(event);
      const hit = hitTestNode(projected, point.x, point.y);
      hoveredNodeId = hit?.id ?? null;
      canvas.style.cursor = hit ? 'pointer' : 'grab';
    }
  };

  const onPointerUp = (event: Event): void => {
    if (!isDragging) {
      return;
    }
    isDragging = false;

    const pointerId = (event as Partial<PointerEvent>).pointerId;
    if (
      canvas &&
      typeof pointerId === 'number' &&
      typeof canvas.releasePointerCapture === 'function'
    ) {
      try {
        canvas.releasePointerCapture(pointerId);
      } catch {
        // Ignore if pointer capture was not active.
      }
    }
  };

  const onCanvasClick = (event: Event): void => {
    if (didDrag) {
      didDrag = false;
      return;
    }
    const point = toCanvasPoint(event);
    const hit = hitTestNode(projected, point.x, point.y);
    if (hit) {
      selectNode(hit.id, true);
    }
  };

  const onChipClick = (event: Event): void => {
    const target = event.currentTarget;
    if (target instanceof HTMLButtonElement && target.dataset['topologyChip']) {
      selectNode(target.dataset['topologyChip'], true);
    }
  };

  const onPulseClick = (): void => {
    pulseCount += 1;
    if (pulseButton) {
      pulseButton.dataset['pulseCount'] = String(pulseCount);
    }
    injectPulse(selectedNodeId, true);
    drawFrame();
  };

  const onResize = (): void => {
    updateViewportSize();
    drawFrame();
  };

  // Attach listeners
  canvas?.addEventListener('pointerdown', onPointerDown);
  canvas?.addEventListener('pointermove', onPointerMove);
  canvas?.addEventListener('click', onCanvasClick);
  window.addEventListener('pointermove', onPointerMove);
  window.addEventListener('pointerup', onPointerUp);
  window.addEventListener('pointercancel', onPointerUp);
  window.addEventListener('resize', onResize);
  pulseButton?.addEventListener('click', onPulseClick);
  for (const chip of chipButtons) {
    chip.addEventListener('click', onChipClick);
  }

  let resizeObserver: ResizeObserver | null = null;
  if (canvas && typeof ResizeObserver !== 'undefined') {
    resizeObserver = new ResizeObserver(() => {
      updateViewportSize();
      drawFrame();
    });
    resizeObserver.observe(canvas);
  }

  // Initial render and animation loop
  updateInspector();
  updateViewportSize();
  drawFrame();

  let disposed = false;
  let rafId: number | null = null;
  let lastTimestamp: number | null = null;

  const tick = (timestamp: number): void => {
    if (disposed) {
      return;
    }

    const dt = lastTimestamp === null ? 0.016 : clamp((timestamp - lastTimestamp) / 1000, 0, 0.05);
    lastTimestamp = timestamp;

    if (!isDragging && !reducedMotion) {
      rotation.yaw += AUTO_ORBIT_SPEED * dt;
    }

    for (let i = packets.length - 1; i >= 0; i -= 1) {
      const packet = packets[i];
      if (!packet) continue;
      packet.progress += packet.speed * dt;
      if (packet.progress >= 1) {
        if (packet.highVisibility) {
          packets.splice(i, 1);
        } else {
          packet.progress %= 1;
        }
      }
    }

    drawFrame();
    rafId = window.requestAnimationFrame(tick);
  };

  rafId = window.requestAnimationFrame(tick);

  return () => {
    if (disposed) {
      return;
    }
    disposed = true;

    if (rafId !== null) {
      window.cancelAnimationFrame(rafId);
      rafId = null;
    }

    resizeObserver?.disconnect();
    canvas?.removeEventListener('pointerdown', onPointerDown);
    canvas?.removeEventListener('pointermove', onPointerMove);
    canvas?.removeEventListener('click', onCanvasClick);
    window.removeEventListener('pointermove', onPointerMove);
    window.removeEventListener('pointerup', onPointerUp);
    window.removeEventListener('pointercancel', onPointerUp);
    window.removeEventListener('resize', onResize);
    pulseButton?.removeEventListener('click', onPulseClick);
    for (const chip of chipButtons) {
      chip.removeEventListener('click', onChipClick);
    }

    container.innerHTML = '';
  };
}
