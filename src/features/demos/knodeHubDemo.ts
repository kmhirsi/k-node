import {
  DEMO_H,
  DEMO_W,
  type DemoFactory,
  type DemoSurface,
  MONO,
  type PointerKind,
  createSurfaceCanvas,
  inRect,
  roundRect,
} from './surface';

interface PublicAppNode {
  readonly id: string;
  readonly label: string;
  readonly sub: string;
  readonly x: number;
  readonly y: number;
  readonly latencyMs: number;
}

interface MiniRouter {
  readonly x: number;
  readonly y: number;
}

const HUB = { x: 382, y: 162, r: 40 };
const NODE_W = 172;
const NODE_H = 50;

const PUBLIC_APPS: readonly PublicAppNode[] = [
  { id: 'ptcg', label: 'PTCG SIM', sub: 'ptcg.k-node.ch', x: 568, y: 74, latencyMs: 12 },
  { id: 'budget', label: 'BUDGET PWA', sub: 'budget.k-node.ch', x: 568, y: 162, latencyMs: 9 },
  {
    id: 'pipelinecity',
    label: 'PIPELINE CITY',
    sub: 'pipelinecity.k-node.ch',
    x: 568,
    y: 250,
    latencyMs: 11,
  },
];

// Compact 2D internet labyrinth on the left feeding into k-node's Auto-TLS edge
const MAZE_ROUTERS: readonly MiniRouter[] = [
  { x: 54, y: 162 }, // 0: YOU
  { x: 112, y: 86 }, // 1
  { x: 118, y: 152 }, // 2
  { x: 110, y: 234 }, // 3
  { x: 178, y: 66 }, // 4
  { x: 184, y: 126 }, // 5
  { x: 174, y: 196 }, // 6
  { x: 182, y: 256 }, // 7
  { x: 248, y: 88 }, // 8
  { x: 244, y: 162 }, // 9
  { x: 252, y: 232 }, // 10
  { x: 308, y: 118 }, // 11
  { x: 306, y: 204 }, // 12
];

const MAZE_EDGES: ReadonlyArray<readonly [number, number]> = [
  [0, 1],
  [0, 2],
  [0, 3],
  [1, 4],
  [1, 5],
  [2, 5],
  [2, 6],
  [3, 6],
  [3, 7],
  [4, 8],
  [5, 8],
  [5, 9],
  [6, 9],
  [6, 10],
  [7, 10],
  [8, 11],
  [9, 11],
  [9, 12],
  [10, 12],
];

const ROUTE_PRESETS: ReadonlyArray<readonly number[]> = [
  [0, 1, 5, 8, 11],
  [0, 2, 6, 9, 11],
  [0, 3, 6, 10, 12],
];

export const createKnodeHubSurface: DemoFactory = (): DemoSurface => {
  const { canvas, ctx } = createSurfaceCanvas();
  let lastTimeMs = 0;
  let selectedIdx = 0;
  let routeIdx = 0;
  let tlsWaveStart = -10;
  let searchWaveStart = -10;

  function draw(timeMs: number): void {
    lastTimeMs = timeMs;
    if (!ctx) {
      return;
    }
    const tSec = timeMs / 1000;
    const tlsAge = tSec - tlsWaveStart;
    const searchAge = tSec - searchWaveStart;

    const bg = ctx.createLinearGradient(0, 0, 0, DEMO_H);
    bg.addColorStop(0, '#07191e');
    bg.addColorStop(1, '#040a0c');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, DEMO_W, DEMO_H);

    // Subtle hairline grid
    ctx.strokeStyle = 'rgba(45, 212, 191, 0.045)';
    ctx.lineWidth = 1;
    for (let x = 24; x < DEMO_W; x += 36) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, DEMO_H);
      ctx.stroke();
    }
    for (let y = 24; y < DEMO_H; y += 36) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(DEMO_W, y);
      ctx.stroke();
    }

    // Surrounding internet labyrinth edges (left half)
    ctx.strokeStyle = 'rgba(133, 147, 154, 0.22)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (const [a, b] of MAZE_EDGES) {
      const ra = MAZE_ROUTERS[a];
      const rb = MAZE_ROUTERS[b];
      if (!ra || !rb) {
        continue;
      }
      ctx.moveTo(ra.x, ra.y);
      ctx.lineTo(rb.x, rb.y);
    }
    const exitTop = MAZE_ROUTERS[11];
    const exitBot = MAZE_ROUTERS[12];
    if (exitTop) {
      ctx.moveTo(exitTop.x, exitTop.y);
      ctx.lineTo(HUB.x - HUB.r, HUB.y);
    }
    if (exitBot) {
      ctx.moveTo(exitBot.x, exitBot.y);
      ctx.lineTo(HUB.x - HUB.r, HUB.y);
    }
    ctx.stroke();

    // Brief maze-exploration shimmer across dead-end corridors on navigate trigger
    if (searchAge >= 0 && searchAge < 1.1) {
      const alpha = Math.max(0, 1 - searchAge / 1.1) * 0.48;
      ctx.strokeStyle = `rgba(45, 212, 191, ${alpha.toFixed(3)})`;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      for (const [a, b] of MAZE_EDGES) {
        const ra = MAZE_ROUTERS[a];
        const rb = MAZE_ROUTERS[b];
        if (!ra || !rb) {
          continue;
        }
        ctx.moveTo(ra.x, ra.y);
        ctx.lineTo(rb.x, rb.y);
      }
      ctx.stroke();
    }

    // Active solved corridor through the internet maze -> k-node hub
    const activeRoute = ROUTE_PRESETS[routeIdx % ROUTE_PRESETS.length] ?? ROUTE_PRESETS[0] ?? [];
    const routePoints: Array<{ x: number; y: number }> = [];
    for (const idx of activeRoute) {
      const r = MAZE_ROUTERS[idx];
      if (r) {
        routePoints.push(r);
      }
    }
    routePoints.push({ x: HUB.x - HUB.r, y: HUB.y });

    if (routePoints.length >= 2) {
      ctx.strokeStyle = 'rgba(45, 212, 191, 0.25)';
      ctx.lineWidth = 5;
      ctx.beginPath();
      for (let i = 0; i < routePoints.length; i += 1) {
        const pt = routePoints[i];
        if (!pt) {
          continue;
        }
        if (i === 0) {
          ctx.moveTo(pt.x, pt.y);
        } else {
          ctx.lineTo(pt.x, pt.y);
        }
      }
      ctx.stroke();

      ctx.strokeStyle = '#2dd4bf';
      ctx.lineWidth = 1.9;
      ctx.stroke();

      // Animated packet traversing the solved maze corridor
      const segCount = routePoints.length - 1;
      for (let p = 0; p < 2; p += 1) {
        const pos = ((tSec * 0.48 + p * 0.5) % 1) * segCount;
        const seg = Math.min(segCount - 1, Math.floor(pos));
        const u = pos - seg;
        const pa = routePoints[seg];
        const pb = routePoints[seg + 1];
        if (!pa || !pb) {
          continue;
        }
        ctx.fillStyle = '#99f6e4';
        ctx.beginPath();
        ctx.arc(pa.x + (pb.x - pa.x) * u, pa.y + (pb.y - pa.y) * u, 2.7, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Maze router dots & YOU origin beacon
    const activeRouterSet = new Set<number>(activeRoute);
    MAZE_ROUTERS.forEach((router, idx) => {
      if (idx === 0) {
        ctx.fillStyle = '#0c181d';
        ctx.beginPath();
        ctx.arc(router.x, router.y, 13, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#f1f4f5';
        ctx.lineWidth = 1.8;
        ctx.stroke();

        ctx.fillStyle = '#f1f4f5';
        ctx.beginPath();
        ctx.arc(router.x, router.y, 2.8, 0, Math.PI * 2);
        ctx.fill();

        ctx.textAlign = 'center';
        ctx.fillStyle = '#f1f4f5';
        ctx.font = `700 10px ${MONO}`;
        ctx.fillText('YOU', router.x, router.y - 18);
        return;
      }

      const onPath = activeRouterSet.has(idx);
      ctx.fillStyle = onPath ? '#0c181d' : 'rgba(133, 147, 154, 0.45)';
      ctx.beginPath();
      ctx.arc(router.x, router.y, onPath ? 4.2 : 2.6, 0, Math.PI * 2);
      ctx.fill();
      if (onPath) {
        ctx.strokeStyle = '#2dd4bf';
        ctx.lineWidth = 1.4;
        ctx.stroke();
      }
    });

    // Expanding TLS-1.3 handshake ring
    if (tlsAge >= 0 && tlsAge < 1.3) {
      const r = HUB.r + tlsAge * 190;
      ctx.save();
      ctx.globalAlpha = Math.max(0, 1 - tlsAge / 1.3);
      ctx.strokeStyle = '#5eead4';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(HUB.x, HUB.y, r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Edges from Hub -> 3 public apps
    PUBLIC_APPS.forEach((app, idx) => {
      const endX = app.x - NODE_W / 2;
      const endY = app.y;
      const dx = endX - HUB.x;
      const dy = endY - HUB.y;
      const dist = Math.hypot(dx, dy) || 1;
      const startX = HUB.x + (dx / dist) * HUB.r;
      const startY = HUB.y + (dy / dist) * HUB.r;

      const isSelected = idx === selectedIdx;
      ctx.strokeStyle = isSelected ? 'rgba(45, 212, 191, 0.85)' : 'rgba(45, 212, 191, 0.28)';
      ctx.lineWidth = isSelected ? 2 : 1.25;
      ctx.beginPath();
      ctx.moveTo(startX, startY);
      ctx.lineTo(endX, endY);
      ctx.stroke();

      const u = (tSec * (isSelected ? 1.15 : 0.6) + idx * 0.29) % 1;
      ctx.fillStyle = isSelected ? '#f0fdfa' : '#2dd4bf';
      ctx.beginPath();
      ctx.arc(
        startX + (endX - startX) * u,
        startY + (endY - startY) * u,
        isSelected ? 3.1 : 2.3,
        0,
        Math.PI * 2,
      );
      ctx.fill();
    });

    // Center Auto-TLS Hub
    const aura = ctx.createRadialGradient(HUB.x, HUB.y, 12, HUB.x, HUB.y, 70);
    aura.addColorStop(0, 'rgba(45, 212, 191, 0.34)');
    aura.addColorStop(1, 'rgba(45, 212, 191, 0)');
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.arc(HUB.x, HUB.y, 70, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#0c181d';
    ctx.beginPath();
    ctx.arc(HUB.x, HUB.y, HUB.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#2dd4bf';
    ctx.lineWidth = 2.3;
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.fillStyle = '#f1f4f5';
    ctx.font = `700 13px ${MONO}`;
    ctx.fillText('k-node', HUB.x, HUB.y - 2);
    ctx.fillStyle = '#5eead4';
    ctx.font = `600 9.5px ${MONO}`;
    ctx.fillText('AUTO-TLS', HUB.x, HUB.y + 14);

    // 3 Public App Cards
    PUBLIC_APPS.forEach((app, idx) => {
      const active = idx === selectedIdx;
      const rx = app.x - NODE_W / 2;
      const ry = app.y - NODE_H / 2;
      roundRect(ctx, rx, ry, NODE_W, NODE_H, 7);
      ctx.fillStyle = active ? 'rgba(20, 184, 166, 0.22)' : 'rgba(13, 22, 26, 0.96)';
      ctx.fill();
      ctx.strokeStyle = active ? '#5eead4' : 'rgba(45, 212, 191, 0.34)';
      ctx.lineWidth = active ? 1.8 : 1.1;
      ctx.stroke();

      ctx.fillStyle = active ? '#5eead4' : '#34d399';
      ctx.beginPath();
      ctx.arc(rx + 13, ry + 17, 3.2, 0, Math.PI * 2);
      ctx.fill();

      ctx.textAlign = 'left';
      ctx.fillStyle = active ? '#ffffff' : '#ecfdf5';
      ctx.font = `700 11px ${MONO}`;
      ctx.fillText(app.label, rx + 23, ry + 20.5);

      ctx.textAlign = 'right';
      ctx.fillStyle = '#2dd4bf';
      ctx.font = `600 9.5px ${MONO}`;
      ctx.fillText(`${app.latencyMs}ms`, rx + NODE_W - 10, ry + 20.5);

      ctx.textAlign = 'left';
      ctx.fillStyle = '#94a3b8';
      ctx.font = `500 9.5px ${MONO}`;
      ctx.fillText(app.sub, rx + 23, ry + 37.5);
    });

    // Top & Bottom Telemetry Bars
    const sel = PUBLIC_APPS[selectedIdx] ?? PUBLIC_APPS[0];
    if (sel) {
      ctx.textAlign = 'left';
      ctx.fillStyle = '#5eead4';
      ctx.font = `700 10.5px ${MONO}`;
      ctx.fillText(`ROUTE // YOU → K-NODE → ${sel.label} · ${sel.latencyMs}ms · TLS 1.3`, 28, 26);
    }
    ctx.textAlign = 'right';
    ctx.fillStyle = '#94a3b8';
    ctx.font = `600 9.5px ${MONO}`;
    ctx.fillText('CLICK APP TO ROUTE', DEMO_W - 28, 26);

    ctx.textAlign = 'left';
    ctx.fillStyle = 'rgba(148, 163, 184, 0.8)';
    ctx.font = `600 9.5px ${MONO}`;
    ctx.fillText('PUBLIC EDGE ROUTING · ISOLATED CONTAINERS · AUTO-TLS', 28, DEMO_H - 14);
  }

  function triggerMove(moveIndex: number): void {
    const tSec = lastTimeMs / 1000;
    if (moveIndex === 0) {
      tlsWaveStart = tSec;
    } else {
      routeIdx = (routeIdx + 1) % ROUTE_PRESETS.length;
      searchWaveStart = tSec;
      tlsWaveStart = tSec + 0.35;
    }
    draw(lastTimeMs);
  }

  draw(0);

  return {
    canvas,
    update: draw,
    triggerMove,
    pointer(x: number, y: number, kind: PointerKind): void {
      if (kind !== 'click') {
        return;
      }
      PUBLIC_APPS.forEach((app, idx) => {
        if (inRect(x, y, { x: app.x - NODE_W / 2, y: app.y - NODE_H / 2, w: NODE_W, h: NODE_H })) {
          selectedIdx = idx;
          routeIdx = idx % ROUTE_PRESETS.length;
          searchWaveStart = lastTimeMs / 1000;
          tlsWaveStart = lastTimeMs / 1000;
        }
      });
    },
    dispose(): void {
      /* nothing to release */
    },
  };
};
