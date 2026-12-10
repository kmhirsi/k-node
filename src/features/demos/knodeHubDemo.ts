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

interface HubNode {
  readonly id: string;
  readonly label: string;
  readonly sub: string;
  readonly x: number;
  readonly y: number;
  readonly latencyMs: number;
}

const HUB = { x: 342, y: 162, r: 42 };
const NODE_W = 148;
const NODE_H = 48;

const SERVICE_NODES: readonly HubNode[] = [
  { id: 'ptcg', label: 'PTCG SIM', sub: 'ptcg.k-node.ch', x: 102, y: 74, latencyMs: 12 },
  { id: 'wg', label: 'WIREGUARD', sub: 'Private VPN', x: 102, y: 162, latencyMs: 14 },
  { id: 'rustdesk', label: 'RUSTDESK', sub: 'ed25519 Relay', x: 102, y: 250, latencyMs: 19 },
  { id: 'vault', label: 'VAULT', sub: 'Auto-TLS Vault', x: 582, y: 74, latencyMs: 8 },
  { id: 'beszel', label: 'BESZEL', sub: 'Live Telemetry', x: 582, y: 162, latencyMs: 6 },
  { id: 'gpu', label: 'GPU MESH', sub: 'Tailscale Home', x: 582, y: 250, latencyMs: 11 },
];

export const createKnodeHubSurface: DemoFactory = (): DemoSurface => {
  const { canvas, ctx } = createSurfaceCanvas();
  let lastTimeMs = 0;
  let selectedIdx = 5;
  let tlsWaveStart = -10;
  let gpuBurstUntil = -10;

  function draw(timeMs: number): void {
    lastTimeMs = timeMs;
    if (!ctx) {
      return;
    }
    const tSec = timeMs / 1000;
    const tlsAge = tSec - tlsWaveStart;
    const gpuBurst = tSec < gpuBurstUntil;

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

    // Concentric orbital rings around center hub
    ctx.strokeStyle = 'rgba(45, 212, 191, 0.1)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(HUB.x, HUB.y, 74, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([4, 6]);
    ctx.beginPath();
    ctx.arc(HUB.x, HUB.y, 108, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    // Expanding TLS-1.3 handshake ring
    if (tlsAge >= 0 && tlsAge < 1.3) {
      const r = HUB.r + tlsAge * 210;
      ctx.save();
      ctx.globalAlpha = Math.max(0, 1 - tlsAge / 1.3);
      ctx.strokeStyle = '#5eead4';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(HUB.x, HUB.y, r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Clean edges from Hub rim -> inner edge of each satellite card (ZERO text overlap!)
    SERVICE_NODES.forEach((node, idx) => {
      const isLeft = node.x < HUB.x;
      const endX = isLeft ? node.x + NODE_W / 2 : node.x - NODE_W / 2;
      const endY = node.y;
      const dx = endX - HUB.x;
      const dy = endY - HUB.y;
      const dist = Math.hypot(dx, dy) || 1;
      const startX = HUB.x + (dx / dist) * HUB.r;
      const startY = HUB.y + (dy / dist) * HUB.r;

      const isGpu = node.id === 'gpu';
      const isSelected = idx === selectedIdx;
      ctx.strokeStyle =
        isGpu && gpuBurst
          ? '#5eead4'
          : isSelected
            ? 'rgba(45, 212, 191, 0.78)'
            : 'rgba(45, 212, 191, 0.28)';
      ctx.lineWidth = isGpu && gpuBurst ? 2.6 : isSelected ? 2 : 1.3;
      ctx.beginPath();
      ctx.moveTo(startX, startY);
      ctx.lineTo(endX, endY);
      ctx.stroke();

      const count = isGpu && gpuBurst ? 3 : 1;
      for (let p = 0; p < count; p += 1) {
        const u = (tSec * (isGpu && gpuBurst ? 1.8 : 0.6) + idx * 0.17 + p * 0.33) % 1;
        const px = startX + (endX - startX) * u;
        const py = startY + (endY - startY) * u;
        ctx.fillStyle = isGpu && gpuBurst ? '#f0fdfa' : '#2dd4bf';
        ctx.beginPath();
        ctx.arc(px, py, isGpu && gpuBurst ? 3.5 : 2.8, 0, Math.PI * 2);
        ctx.fill();
      }
    });

    // Center Caddy Auto-TLS Hub (true 1:1 circle!)
    const aura = ctx.createRadialGradient(HUB.x, HUB.y, 12, HUB.x, HUB.y, 76);
    aura.addColorStop(0, 'rgba(45, 212, 191, 0.34)');
    aura.addColorStop(1, 'rgba(45, 212, 191, 0)');
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.arc(HUB.x, HUB.y, 76, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#0c181d';
    ctx.beginPath();
    ctx.arc(HUB.x, HUB.y, HUB.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#2dd4bf';
    ctx.lineWidth = 2.4;
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.fillStyle = '#f1f4f5';
    ctx.font = `700 13px ${MONO}`;
    ctx.fillText('k-node', HUB.x, HUB.y - 2);
    ctx.fillStyle = '#5eead4';
    ctx.font = `600 9.5px ${MONO}`;
    ctx.fillText('CADDY TLS', HUB.x, HUB.y + 14);

    // 6 Clean Symmetric Satellite Cards
    SERVICE_NODES.forEach((node, idx) => {
      const active = idx === selectedIdx || (node.id === 'gpu' && gpuBurst);
      const rx = node.x - NODE_W / 2;
      const ry = node.y - NODE_H / 2;
      roundRect(ctx, rx, ry, NODE_W, NODE_H, 7);
      ctx.fillStyle = active ? 'rgba(20, 184, 166, 0.22)' : 'rgba(13, 22, 26, 0.96)';
      ctx.fill();
      ctx.strokeStyle = active ? '#5eead4' : 'rgba(45, 212, 191, 0.34)';
      ctx.lineWidth = active ? 1.8 : 1.1;
      ctx.stroke();

      // Live green status LED
      ctx.fillStyle = active ? '#5eead4' : '#34d399';
      ctx.beginPath();
      ctx.arc(rx + 13, ry + 17, 3.2, 0, Math.PI * 2);
      ctx.fill();

      ctx.textAlign = 'left';
      ctx.fillStyle = active ? '#ffffff' : '#ecfdf5';
      ctx.font = `700 11px ${MONO}`;
      ctx.fillText(node.label, rx + 23, ry + 20.5);

      ctx.textAlign = 'right';
      ctx.fillStyle = '#2dd4bf';
      ctx.font = `600 9.5px ${MONO}`;
      ctx.fillText(`${node.latencyMs}ms`, rx + NODE_W - 10, ry + 20.5);

      ctx.textAlign = 'left';
      ctx.fillStyle = '#94a3b8';
      ctx.font = `500 9.5px ${MONO}`;
      ctx.fillText(node.sub, rx + 23, ry + 37);
    });

    // Top & Bottom Telemetry Bars
    const sel = SERVICE_NODES[selectedIdx] ?? SERVICE_NODES[0]!;
    ctx.textAlign = 'left';
    ctx.fillStyle = '#5eead4';
    ctx.font = `700 10.5px ${MONO}`;
    ctx.fillText(`EDGE // ${sel.label} · ${sel.latencyMs}ms RTT · TLS 1.3`, 28, 26);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#94a3b8';
    ctx.font = `600 9.5px ${MONO}`;
    ctx.fillText('CLICK NODE TO PING', DEMO_W - 28, 26);

    ctx.textAlign = 'left';
    ctx.fillStyle = 'rgba(148, 163, 184, 0.8)';
    ctx.font = `600 9.5px ${MONO}`;
    ctx.fillText('INFOMANIAK VPS · 6/6 CONTAINERS ONLINE · ZERO OPEN HOME PORTS', 28, DEMO_H - 14);
  }

  function triggerMove(moveIndex: number): void {
    const tSec = lastTimeMs / 1000;
    if (moveIndex === 0) {
      tlsWaveStart = tSec;
    } else {
      selectedIdx = 5;
      gpuBurstUntil = tSec + 2.2;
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
      SERVICE_NODES.forEach((node, idx) => {
        if (
          inRect(x, y, { x: node.x - NODE_W / 2, y: node.y - NODE_H / 2, w: NODE_W, h: NODE_H })
        ) {
          selectedIdx = idx;
          tlsWaveStart = lastTimeMs / 1000;
        }
      });
    },
    dispose(): void {
      /* nothing to release */
    },
  };
};
