import { SERVICE_LOGO_PATHS, type ServiceIconId, renderServiceLogo } from '../../components/logos';
import type { TopologyEdge, TopologyNode } from '../../data/site';
import { type ProjectedNode, hitTestNode, projectTopology } from './projection';

interface Packet {
  edge: TopologyEdge;
  t: number;
  speed: number;
  bright: boolean;
}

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

export function mountTopology(
  container: HTMLElement,
  nodes: readonly TopologyNode[],
  edges: readonly TopologyEdge[],
  options: TopologyOptions = {},
): () => void {
  const initialNode = nodes[0];
  if (!initialNode) {
    container.innerHTML = '';
    return () => {};
  }

  const openUrl =
    options.onOpenUrl ??
    ((url: string): void => {
      window.open(url, '_blank', 'noopener,noreferrer');
    });

  container.innerHTML = `
    <div class="relative rounded-md border border-[#232c30] bg-[#111517] overflow-hidden">
      <div class="flex flex-wrap items-center justify-between gap-2 px-4 sm:px-5 py-3 border-b border-[#232c30] font-mono text-xs bg-[#0d1113]">
        <div class="flex items-center gap-2.5">
          ${renderServiceLogo('knode', 'w-4 h-4')}
          <span class="text-[#f1f4f5] font-medium">k-node topology</span>
        </div>
        <span class="hidden sm:inline text-[#85939a]">Drag to orbit · Hover to inspect · Click to open</span>
        <span class="sm:hidden text-[#85939a]">Drag to orbit · Tap to inspect</span>
      </div>

      <div class="relative h-[340px] sm:h-[460px] lg:h-[520px] xl:h-[580px] 2xl:h-[660px] w-full bg-[#0a0d0f]">
        <canvas data-topo-canvas class="absolute inset-0 w-full h-full cursor-grab active:cursor-grabbing touch-pan-y"></canvas>
      </div>

      <div class="px-4 sm:px-5 py-4 border-t border-[#232c30] bg-[#111517] space-y-1.5">
        <div class="flex flex-wrap items-center justify-between gap-2 font-mono text-xs">
          <div class="flex items-center gap-2.5">
            <span data-topo-icon class="inline-flex items-center"></span>
            <span data-topo-badge class="text-[#2dd4bf] font-semibold tracking-wide"></span>
            <span class="text-[#232c30]">·</span>
            <span data-topo-title class="text-[#f1f4f5] font-medium text-xs sm:text-sm"></span>
          </div>
          <div data-topo-action></div>
        </div>
        <p data-topo-desc class="text-xs sm:text-sm text-[#c5cfd4] leading-relaxed"></p>
      </div>
    </div>
  `;

  const canvas = container.querySelector<HTMLCanvasElement>('[data-topo-canvas]');
  const iconEl = container.querySelector<HTMLElement>('[data-topo-icon]');
  const badgeEl = container.querySelector<HTMLElement>('[data-topo-badge]');
  const titleEl = container.querySelector<HTMLElement>('[data-topo-title]');
  const descEl = container.querySelector<HTMLElement>('[data-topo-desc]');
  const actionEl = container.querySelector<HTMLElement>('[data-topo-action]');
  const logoImages = preloadServiceLogos();

  let activeId = initialNode.id;
  let hoveredId: string | null = null;
  let yaw = 0.42;
  let pitch = 0.22;
  let targetYaw = 0.42;
  let targetPitch = 0.22;
  let dragging = false;
  let dragDistance = 0;
  let lastX = 0;
  let lastY = 0;
  let width = 760;
  let height = 520;
  let lastProjected: ProjectedNode[] = projectTopology(nodes, { width, height }, { yaw, pitch });

  let packets: Packet[] = edges.map((edge, idx) => ({
    edge,
    t: (idx * 0.17) % 1,
    speed: 0.005 + (idx % 3) * 0.0015,
    bright: false,
  }));

  function pulseEdgePackets(nodeId: string): void {
    for (const edge of edges) {
      if (edge[0] === nodeId || edge[1] === nodeId) {
        packets.push({ edge, t: 0, speed: 0.018, bright: true });
      }
    }
    if (packets.length > 36) {
      packets = packets.slice(-24);
    }
  }

  function selectNode(id: string, emitPulse = true): void {
    const found = nodes.find((n) => n.id === id);
    if (!found) {
      return;
    }
    const changed = activeId !== found.id;
    activeId = found.id;
    if (iconEl) {
      iconEl.innerHTML = renderServiceLogo(found.icon, 'w-5 h-5');
    }
    if (badgeEl) {
      badgeEl.textContent = found.badge;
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
      } else {
        actionEl.innerHTML = `<span class="text-[#85939a]">${escapeHtml(found.statusNote)}</span>`;
      }
    }
    if (emitPulse && changed) {
      pulseEdgePackets(found.id);
    }
  }

  selectNode(initialNode.id, false);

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
    lastProjected = projectTopology(nodes, { width, height }, { yaw, pitch });
  }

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
    targetPitch = Math.max(-0.95, Math.min(0.95, targetPitch + dy * 0.007));
    lastX = e.clientX;
    lastY = e.clientY;
  };
  const onCanvasHover = (e: MouseEvent): void => {
    if (!canvas || dragging) {
      return;
    }
    const rect = canvas.getBoundingClientRect();
    const hit = hitTestNode(lastProjected, e.clientX - rect.left, e.clientY - rect.top);
    hoveredId = hit?.id ?? null;
    if (hit) {
      selectNode(hit.id);
      canvas.style.cursor = hit.publicUrl ? 'pointer' : 'grab';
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
    const hit = hitTestNode(lastProjected, e.clientX - rect.left, e.clientY - rect.top);
    if (!hit) {
      return;
    }
    selectNode(hit.id);
    if (hit.publicUrl) {
      openUrl(hit.publicUrl);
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
    targetPitch = Math.max(-0.95, Math.min(0.95, targetPitch + dy * 0.007));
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
      const hit = hitTestNode(lastProjected, e.clientX - rect.left, e.clientY - rect.top);
      if (hit) {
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

  function render(): void {
    if (!ctx) {
      return;
    }
    if (!dragging && hoveredId === null) {
      targetYaw += 0.0022;
    }
    yaw += (targetYaw - yaw) * 0.08;
    pitch += (targetPitch - pitch) * 0.08;

    ctx.clearRect(0, 0, width, height);

    lastProjected = projectTopology(nodes, { width, height }, { yaw, pitch });
    const byId = new Map<string, ProjectedNode>();
    for (const p of lastProjected) {
      byId.set(p.node.id, p);
    }

    for (const [a, b] of edges) {
      const pa = byId.get(a);
      const pb = byId.get(b);
      if (!pa || !pb) {
        continue;
      }
      const isHighlighted = a === activeId || b === activeId;
      ctx.strokeStyle = isHighlighted ? 'rgba(45, 212, 191, 0.52)' : 'rgba(133, 147, 154, 0.18)';
      ctx.lineWidth = isHighlighted ? 1.7 : 1;
      ctx.beginPath();
      ctx.moveTo(pa.screenX, pa.screenY);
      ctx.lineTo(pb.screenX, pb.screenY);
      ctx.stroke();
    }

    for (const pk of packets) {
      pk.t += pk.speed;
      if (pk.t > 1) {
        pk.t = 0;
        pk.bright = false;
      }
      const pa = byId.get(pk.edge[0]);
      const pb = byId.get(pk.edge[1]);
      if (!pa || !pb) {
        continue;
      }
      const px = pa.screenX + (pb.screenX - pa.screenX) * pk.t;
      const py = pa.screenY + (pb.screenY - pa.screenY) * pk.t;
      ctx.fillStyle = pk.bright ? '#99f6e4' : '#14b8a6';
      ctx.beginPath();
      ctx.arc(px, py, pk.bright ? 2.9 : 1.9, 0, Math.PI * 2);
      ctx.fill();
    }

    for (const p of lastProjected) {
      const isSelected = p.node.id === activeId;
      const isHovered = p.node.id === hoveredId;
      const orbR = isHovered ? p.screenRadius * 1.12 : p.screenRadius;

      if (isSelected || isHovered) {
        const glowRadius = orbR * 2.1;
        const glow = ctx.createRadialGradient(
          p.screenX,
          p.screenY,
          orbR * 0.5,
          p.screenX,
          p.screenY,
          glowRadius,
        );
        glow.addColorStop(0, 'rgba(45, 212, 191, 0.28)');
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

      ctx.strokeStyle = isSelected || isHovered ? '#2dd4bf' : '#2d393e';
      ctx.lineWidth = isSelected || isHovered ? 2 : 1.3;
      ctx.beginPath();
      ctx.arc(p.screenX, p.screenY, orbR, 0, Math.PI * 2);
      ctx.stroke();

      const img = logoImages.get(p.node.icon);
      if (img && img.complete && img.naturalWidth > 0) {
        const box = orbR * 1.24;
        const aspect = img.naturalWidth / img.naturalHeight;
        const drawW = aspect >= 1 ? box : box * aspect;
        const drawH = aspect >= 1 ? box / aspect : box;
        ctx.drawImage(img, p.screenX - drawW / 2, p.screenY - drawH / 2, drawW, drawH);
      }

      ctx.font = '500 12px "JetBrains Mono", ui-monospace, monospace';
      ctx.fillStyle = isSelected || isHovered ? '#f1f4f5' : '#85939a';
      ctx.textAlign = 'center';
      const label = isHovered && p.node.publicUrl ? `${p.node.label} ↗` : p.node.label;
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
    running = false;
    if (rafId !== 0) {
      window.cancelAnimationFrame(rafId);
      rafId = 0;
    }
    visibilityObserver?.disconnect();
    document.removeEventListener('visibilitychange', onVisibilityChange);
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
