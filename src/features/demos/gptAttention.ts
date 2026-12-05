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

export interface AttentionArc {
  readonly fromIndex: number;
  readonly toIndex: number;
  readonly weight: number;
}

interface TopKCandidate {
  readonly token: string;
  readonly baseProb: number;
}

const ATTENTION_TOKENS: readonly string[] = ['<bos>', 'Khalil', 'builds', '200M', 'GPT', 'models'];

const ATTENTION_MATRIX: readonly (readonly number[])[] = [
  [1.0],
  [0.32, 0.68],
  [0.12, 0.56, 0.32],
  [0.06, 0.16, 0.38, 0.4],
  [0.05, 0.22, 0.24, 0.18, 0.31],
  [0.04, 0.16, 0.21, 0.15, 0.34, 0.1],
];

const NEXT_TOKEN_CANDIDATES: readonly TopKCandidate[] = [
  { token: 'locally', baseProb: 0.54 },
  { token: 'fast', baseProb: 0.29 },
  { token: 'live', baseProb: 0.17 },
];

export function computeAttentionArcs(tokenIndex: number): AttentionArc[] {
  const clamped = Math.max(0, Math.min(ATTENTION_MATRIX.length - 1, tokenIndex));
  const row = ATTENTION_MATRIX[clamped] ?? [1.0];
  return row.map((weight, toIndex) => ({
    fromIndex: clamped,
    toIndex,
    weight,
  }));
}

interface NetNode {
  readonly x: number;
  readonly y: number;
}

interface NetEdge {
  readonly fromLayer: number;
  readonly fromIdx: number;
  readonly toIdx: number;
  readonly baseWeight: number;
  readonly phase: number;
}

const LAYER_X: readonly number[] = [72, 214, 356, 476];
const LAYER_COUNTS: readonly number[] = [4, 5, 4, 3];
const LAYER_LABELS: readonly string[] = ['EMBED', 'ATTN', 'FFN', 'LOGITS'];

const NET_LAYERS: readonly (readonly NetNode[])[] = LAYER_COUNTS.map((count, lIdx) => {
  const x = LAYER_X[lIdx] ?? 72;
  const top = count === 3 ? 52 : 40;
  const bottom = count === 3 ? 138 : 150;
  const step = count > 1 ? (bottom - top) / (count - 1) : 0;
  return Array.from({ length: count }, (_, i) => ({ x, y: top + i * step }));
});

const NET_EDGES: readonly NetEdge[] = (() => {
  const edges: NetEdge[] = [];
  for (let l = 0; l < NET_LAYERS.length - 1; l += 1) {
    const fromCount = LAYER_COUNTS[l] ?? 0;
    const toCount = LAYER_COUNTS[l + 1] ?? 0;
    const candidates: NetEdge[] = [];
    for (let i = 0; i < fromCount; i += 1) {
      for (let j = 0; j < toCount; j += 1) {
        const seed = Math.sin((l + 1) * 31.7 + (i + 1) * 17.3 + (j + 1) * 43.1) * 43758.5453;
        const frac = seed - Math.floor(seed);
        const baseWeight = 0.16 + frac * 0.84;
        candidates.push({
          fromLayer: l,
          fromIdx: i,
          toIdx: j,
          baseWeight,
          phase: (((i * 0.27 + j * 0.41 + l * 0.33) % 1) + 1) % 1,
        });
      }
    }
    // Keep a sparse, readable mesh: top 2 outgoing edges per node + ensure every target has >= 2 inputs
    const kept = new Set<NetEdge>();
    for (let i = 0; i < fromCount; i += 1) {
      const out = candidates
        .filter((e) => e.fromIdx === i)
        .toSorted((a, b) => b.baseWeight - a.baseWeight);
      for (const e of out.slice(0, 2)) {
        kept.add(e);
      }
    }
    for (let j = 0; j < toCount; j += 1) {
      const inc = candidates
        .filter((e) => e.toIdx === j)
        .toSorted((a, b) => b.baseWeight - a.baseWeight);
      for (const e of inc.slice(0, 2)) {
        kept.add(e);
      }
    }
    edges.push(...kept);
  }
  return edges;
})();

const PAD = 20;
const GAP = 6;
const NEXT_SLOT_W = 112;
const TOKENS_TOTAL_W = DEMO_W - PAD * 2 - NEXT_SLOT_W - 14;
const TOKEN_W = (TOKENS_TOTAL_W - GAP * (ATTENTION_TOKENS.length - 1)) / ATTENTION_TOKENS.length;
const TOKEN_Y = 272;
const TOKEN_H = 42;
const BASELINE = 258;

function tokenRect(i: number): { x: number; y: number; w: number; h: number } {
  return { x: PAD + i * (TOKEN_W + GAP), y: TOKEN_Y, w: TOKEN_W, h: TOKEN_H };
}

const NEXT_SLOT_RECT = {
  x: DEMO_W - PAD - NEXT_SLOT_W,
  y: TOKEN_Y,
  w: NEXT_SLOT_W,
  h: TOKEN_H,
};

type AttackMode = 'idle' | 'attention' | 'next-token';

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function drawBackdrop(c: CanvasRenderingContext2D, pulse: number): void {
  const bg = c.createLinearGradient(0, 0, 0, DEMO_H);
  bg.addColorStop(0, '#180c2e');
  bg.addColorStop(0.55, '#100820');
  bg.addColorStop(1, '#090512');
  c.fillStyle = bg;
  c.fillRect(0, 0, DEMO_W, DEMO_H);

  const aura = c.createRadialGradient(270, 108, 12, 270, 108, 290);
  aura.addColorStop(0, `rgba(168, 85, 247, ${0.24 + pulse * 0.1})`);
  aura.addColorStop(0.55, 'rgba(107, 52, 181, 0.1)');
  aura.addColorStop(1, 'rgba(9, 5, 18, 0)');
  c.fillStyle = aura;
  c.fillRect(0, 0, DEMO_W, DEMO_H);

  c.strokeStyle = 'rgba(216, 180, 254, 0.045)';
  c.lineWidth = 1;
  for (let x = 24; x < DEMO_W; x += 36) {
    c.beginPath();
    c.moveTo(x, 0);
    c.lineTo(x, DEMO_H);
    c.stroke();
  }
  for (let y = 24; y < DEMO_H; y += 36) {
    c.beginPath();
    c.moveTo(0, y);
    c.lineTo(DEMO_W, y);
    c.stroke();
  }
}

function drawLightningEdge(
  c: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  boltSeed: number,
  intensity: number,
  glowColor: string,
  coreColor: string,
): void {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;
  const segments = 5;

  const buildPath = (): void => {
    c.beginPath();
    c.moveTo(x1, y1);
    for (let s = 1; s < segments; s += 1) {
      const t = s / segments;
      const jitter = Math.sin(boltSeed * 19.3 + s * 7.7) * (3.2 * intensity);
      c.lineTo(x1 + dx * t + nx * jitter, y1 + dy * t + ny * jitter);
    }
    c.lineTo(x2, y2);
  };

  c.save();
  c.lineCap = 'round';
  c.lineJoin = 'round';
  c.strokeStyle = glowColor;
  c.globalAlpha = Math.min(0.95, 0.4 + intensity * 0.55);
  c.lineWidth = 3.2 + intensity * 2.8;
  buildPath();
  c.stroke();

  c.strokeStyle = coreColor;
  c.globalAlpha = Math.min(1, 0.55 + intensity * 0.45);
  c.lineWidth = 1.1 + intensity * 1.1;
  buildPath();
  c.stroke();
  c.restore();
}

function drawNeuralNet(
  c: CanvasRenderingContext2D,
  tSec: number,
  attackElapsed: number,
  active: number,
  mode: AttackMode,
  sampledIndex: number,
): void {
  const isNextBurst = mode === 'next-token' && attackElapsed < 1.1;
  const isAttnBurst = mode === 'attention' && attackElapsed < 1.8;
  // Snappy high-speed forward-pass lightning cascade across layers 0 -> 3 (~0.48s)
  const wavePos = isNextBurst ? (attackElapsed / 0.48) * 3.3 : -1;

  // Periodic calm idle lightning cascade every ~1.45s so the network stays uncluttered yet snappy
  const idleCycle = (tSec % 1.45) / 0.46;
  const idleWavePos = !isNextBurst && idleCycle <= 3.1 ? idleCycle : -1;
  const idleCycleId = Math.floor(tSec / 1.45);

  c.save();
  c.font = `600 10.5px ${MONO}`;
  c.textAlign = 'center';
  c.textBaseline = 'alphabetic';
  for (let l = 0; l < LAYER_X.length; l += 1) {
    const lx = LAYER_X[l] ?? 0;
    const lbl = LAYER_LABELS[l] ?? '';
    const layerLit = isNextBurst && Math.abs(wavePos - l) < 0.65;
    c.fillStyle = layerLit ? '#f5d0fe' : 'rgba(216, 180, 254, 0.56)';
    c.fillText(lbl, lx, 26);
  }
  c.restore();

  const nodeGlow: number[][] = LAYER_COUNTS.map((cnt) => Array.from({ length: cnt }, () => 0.14));
  const crackleTick = Math.floor(tSec * 28);

  // Pass 1: Clean structural weight mesh at rest
  for (const edge of NET_EDGES) {
    const fromNode = NET_LAYERS[edge.fromLayer]?.[edge.fromIdx];
    const toNode = NET_LAYERS[edge.fromLayer + 1]?.[edge.toIdx];
    if (!fromNode || !toNode) {
      continue;
    }
    const tokenBias = 0.5 + 0.5 * Math.sin(active * 1.45 + edge.fromIdx * 1.1 + edge.toIdx * 1.7);
    const dynamicW = clamp01(edge.baseWeight * 0.65 + tokenBias * 0.35);

    c.strokeStyle = `rgba(192, 132, 252, ${0.06 + dynamicW * 0.22})`;
    c.lineWidth = 0.7 + dynamicW * 1.15;
    c.beginPath();
    c.moveTo(fromNode.x, fromNode.y);
    c.lineTo(toNode.x, toNode.y);
    c.stroke();
  }

  // Pass 2: Snappy lightning-style weight discharges along active pathways
  for (const edge of NET_EDGES) {
    const fromNode = NET_LAYERS[edge.fromLayer]?.[edge.fromIdx];
    const toNode = NET_LAYERS[edge.fromLayer + 1]?.[edge.toIdx];
    if (!fromNode || !toNode) {
      continue;
    }

    const tokenBias = 0.5 + 0.5 * Math.sin(active * 1.45 + edge.fromIdx * 1.1 + edge.toIdx * 1.7);
    const dynamicW = clamp01(edge.baseWeight * 0.65 + tokenBias * 0.35);
    const isWinnerEdge = edge.fromLayer === 2 && edge.toIdx === sampledIndex;

    let flash = 0;
    if (isNextBurst) {
      const dist = Math.abs(wavePos - (edge.fromLayer + 0.45));
      if (dist < 0.55 && (dynamicW > 0.46 || isWinnerEdge)) {
        flash = Math.pow(1 - dist / 0.55, 1.8) * (isWinnerEdge ? 1 : dynamicW);
      }
    } else if (isAttnBurst && edge.fromLayer === 0) {
      const pulse = Math.pow(Math.max(0, Math.sin(attackElapsed * 14 + edge.phase * 6.28)), 4);
      if (dynamicW > 0.58) {
        flash = pulse * dynamicW * 0.9;
      }
    } else if (idleWavePos >= 0) {
      const pathPick = Math.sin(
        idleCycleId * 11.3 + edge.fromIdx * 3.7 + edge.toIdx * 5.9 + edge.fromLayer * 2.1,
      );
      const dist = Math.abs(idleWavePos - (edge.fromLayer + 0.45));
      if (dist < 0.45 && dynamicW > 0.62 && pathPick > 0.25) {
        flash = Math.pow(1 - dist / 0.45, 2) * dynamicW * 0.85;
      }
    }

    if (flash > 0.08) {
      const tealStrike = isWinnerEdge && mode === 'next-token';
      const boltSeed = crackleTick + edge.fromLayer * 13 + edge.fromIdx * 7 + edge.toIdx * 3;
      drawLightningEdge(
        c,
        fromNode.x,
        fromNode.y,
        toNode.x,
        toNode.y,
        boltSeed,
        flash,
        tealStrike ? '#2dd4bf' : '#c084fc',
        tealStrike ? '#f0fdfa' : '#ffffff',
      );

      const fromArr = nodeGlow[edge.fromLayer];
      if (fromArr && edge.fromIdx < fromArr.length) {
        fromArr[edge.fromIdx] = Math.min(1, (fromArr[edge.fromIdx] ?? 0) + flash * 0.55);
      }
      const toArr = nodeGlow[edge.fromLayer + 1];
      if (toArr && edge.toIdx < toArr.length) {
        toArr[edge.toIdx] = Math.min(1, (toArr[edge.toIdx] ?? 0) + flash * 0.85);
      }
    }
  }

  // Draw neurons with crisp flash halos when struck
  NET_LAYERS.forEach((layer, lIdx) => {
    layer.forEach((node, nIdx) => {
      const baseGlow = nodeGlow[lIdx]?.[nIdx] ?? 0.14;
      const isLogitWinner = lIdx === 3 && nIdx === sampledIndex && mode === 'next-token';
      const glow = clamp01(baseGlow + (isLogitWinner && attackElapsed >= 0.42 ? 0.65 : 0));
      const radius = lIdx === 3 ? 6.2 : 4.8;

      if (glow > 0.22) {
        const halo = c.createRadialGradient(node.x, node.y, 1, node.x, node.y, radius * 3.1);
        halo.addColorStop(
          0,
          isLogitWinner
            ? `rgba(94, 234, 212, ${0.65 * glow})`
            : `rgba(233, 213, 255, ${0.62 * glow})`,
        );
        halo.addColorStop(1, 'rgba(168, 85, 247, 0)');
        c.fillStyle = halo;
        c.beginPath();
        c.arc(node.x, node.y, radius * 3.1, 0, Math.PI * 2);
        c.fill();
      }

      c.fillStyle = isLogitWinner
        ? '#2dd4bf'
        : glow > 0.62
          ? '#ffffff'
          : glow > 0.34
            ? '#e879f9'
            : '#7e22ce';
      c.beginPath();
      c.arc(node.x, node.y, radius, 0, Math.PI * 2);
      c.fill();

      c.strokeStyle = glow > 0.5 ? '#ffffff' : 'rgba(233, 213, 255, 0.72)';
      c.lineWidth = 1.2;
      c.stroke();
    });
  });

  // Right-side Top-k Logits probability bars aligned with Layer 3 nodes
  const barX = 500;
  const barW = 164;
  const barH = 26;
  const logitsLayer = NET_LAYERS[3] ?? [];
  const sampleLocked = mode === 'next-token' && attackElapsed >= 0.45;

  NEXT_TOKEN_CANDIDATES.forEach((cand, idx) => {
    const node = logitsLayer[idx];
    if (!node) {
      return;
    }
    const by = node.y - barH / 2;
    const isWinner = idx === sampledIndex;

    const jitter = Math.sin(tSec * 2.2 + idx * 2.1 + active) * 0.025;
    const prob = clamp01(
      isWinner && sampleLocked ? Math.max(0.64, cand.baseProb + 0.14) : cand.baseProb + jitter,
    );

    roundRect(c, barX, by, barW, barH, 6);
    c.fillStyle = isWinner && sampleLocked ? 'rgba(45, 212, 191, 0.16)' : 'rgba(26, 13, 46, 0.85)';
    c.fill();
    c.strokeStyle = isWinner && sampleLocked ? '#5eead4' : 'rgba(192, 132, 252, 0.3)';
    c.lineWidth = isWinner && sampleLocked ? 1.6 : 1;
    c.stroke();

    const fillW = Math.max(8, (barW - 4) * prob);
    roundRect(c, barX + 2, by + 2, fillW, barH - 4, 4);
    const fillGrad = c.createLinearGradient(barX, by, barX + fillW, by);
    if (isWinner && sampleLocked) {
      fillGrad.addColorStop(0, 'rgba(45, 212, 191, 0.38)');
      fillGrad.addColorStop(1, 'rgba(168, 85, 247, 0.55)');
    } else {
      fillGrad.addColorStop(0, 'rgba(139, 92, 246, 0.28)');
      fillGrad.addColorStop(1, 'rgba(192, 132, 252, 0.45)');
    }
    c.fillStyle = fillGrad;
    c.fill();

    c.textBaseline = 'middle';
    c.font = `${isWinner && sampleLocked ? 700 : 500} 13px ${MONO}`;
    c.textAlign = 'left';
    c.fillStyle = isWinner && sampleLocked ? '#f0fdfa' : '#f3e8ff';
    c.fillText(cand.token, barX + 9, node.y + 0.5);

    c.textAlign = 'right';
    c.font = `600 12px ${MONO}`;
    c.fillStyle = isWinner && sampleLocked ? '#5eead4' : '#d8b4fe';
    c.fillText(`${Math.round(prob * 100)}%`, barX + barW - 8, node.y + 0.5);
  });
}

export const createGptAttentionSurface: DemoFactory = (): DemoSurface => {
  const { canvas, ctx } = createSurfaceCanvas();
  let active = 4;
  let lastTimeMs = 0;
  let mode: AttackMode = 'idle';
  let attackStartMs = -10000;
  let sampledIndex = 0;
  let sampleCycle = 0;
  let hoverToken = -1;

  function drawAttentionAndTokens(
    c: CanvasRenderingContext2D,
    tSec: number,
    attackElapsed: number,
  ): void {
    const centers = ATTENTION_TOKENS.map((_, i) => tokenRect(i).x + TOKEN_W / 2);
    const isAttnSweep = mode === 'attention' && attackElapsed < 1.8;

    const displayActive =
      isAttnSweep && hoverToken < 0
        ? Math.min(ATTENTION_TOKENS.length - 1, 1 + Math.floor(attackElapsed / 0.28))
        : active;

    c.strokeStyle = 'rgba(192, 132, 252, 0.2)';
    c.lineWidth = 1;
    c.beginPath();
    c.moveTo(PAD, BASELINE);
    c.lineTo(PAD + TOKENS_TOTAL_W, BASELINE);
    c.stroke();

    const crackleTick = Math.floor(tSec * 24);
    const sweepStepAge = isAttnSweep ? (attackElapsed % 0.28) / 0.28 : 1;
    const sweepFlash = isAttnSweep ? Math.pow(1 - sweepStepAge, 2) : 0;

    for (const arc of computeAttentionArcs(displayActive)) {
      const x1 = centers[arc.fromIndex] ?? 0;
      const x2 = centers[arc.toIndex] ?? 0;
      const mid = (x1 + x2) / 2;
      const span = Math.abs(x1 - x2);
      const height = Math.min(72, Math.max(22, span * 0.24));
      const ctrlY = BASELINE - height * 2;
      const self = arc.toIndex === arc.fromIndex;
      const alpha = clamp01(Math.max(0.28, arc.weight * 1.65) + sweepFlash * 0.3);

      c.save();
      c.globalAlpha = alpha;
      c.strokeStyle = self ? '#f0abfc' : '#c084fc';
      c.lineWidth = 1.6 + arc.weight * 6.5;
      c.beginPath();
      c.moveTo(x1, BASELINE);
      c.quadraticCurveTo(mid, ctrlY, x2, BASELINE);
      c.stroke();

      // Snappy white-hot lightning core along strong arcs during Self-Attention sweep
      if (isAttnSweep && arc.weight >= 0.16 && sweepFlash > 0.12) {
        c.globalAlpha = Math.min(1, sweepFlash * 1.15);
        c.strokeStyle = '#ffffff';
        c.lineWidth = 1.1 + arc.weight * 2.2;
        c.beginPath();
        const segs = 7;
        for (let s = 0; s <= segs; s += 1) {
          const u = s / segs;
          const inv = 1 - u;
          const px = inv * inv * x1 + 2 * inv * u * mid + u * u * x2;
          const py = inv * inv * BASELINE + 2 * inv * u * ctrlY + u * u * BASELINE;
          const jitter =
            s === 0 || s === segs ? 0 : Math.sin(crackleTick * 17 + arc.toIndex * 9 + s * 5) * 2.6;
          if (s === 0) {
            c.moveTo(px, py);
          } else {
            c.lineTo(px, py + jitter);
          }
        }
        c.stroke();
      }

      c.globalAlpha = alpha;
      c.fillStyle = self ? '#f5d0fe' : '#d8b4fe';
      c.beginPath();
      c.arc(x2, BASELINE, 3 + arc.weight * 5, 0, Math.PI * 2);
      c.fill();
      c.restore();

      if (arc.weight >= 0.18) {
        c.fillStyle = isAttnSweep ? '#ffffff' : '#e9d5ff';
        c.font = `600 13px ${MONO}`;
        c.textAlign = 'center';
        c.textBaseline = 'alphabetic';
        c.fillText(`${Math.round(arc.weight * 100)}%`, mid, BASELINE - height - 5);
      }
    }

    ATTENTION_TOKENS.forEach((token, i) => {
      const r = tokenRect(i);
      const isActive = i === displayActive;
      const isPast = i < displayActive;

      roundRect(c, r.x, r.y, r.w, r.h, 7);
      c.fillStyle = isActive
        ? 'rgba(168, 85, 247, 0.34)'
        : isPast
          ? 'rgba(30, 16, 54, 0.9)'
          : 'rgba(18, 10, 32, 0.85)';
      c.fill();
      c.strokeStyle = isActive
        ? '#e879f9'
        : isPast
          ? 'rgba(192, 132, 252, 0.42)'
          : 'rgba(139, 92, 246, 0.22)';
      c.lineWidth = isActive ? 2 : 1.2;
      c.stroke();

      c.fillStyle = isActive ? '#ffffff' : isPast ? '#e9d5ff' : '#7c6a96';
      c.font = `${isActive ? 700 : 500} 15px ${MONO}`;
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText(token, r.x + r.w / 2, r.y + r.h / 2 + 1);
    });

    const sampleLocked = mode === 'next-token' && attackElapsed >= 0.45;
    const sampleFlash =
      mode === 'next-token' && attackElapsed >= 0.45 && attackElapsed < 1.05
        ? 1 - (attackElapsed - 0.45) / 0.6
        : 0;
    const winner = NEXT_TOKEN_CANDIDATES[sampledIndex] ?? NEXT_TOKEN_CANDIDATES[0];

    c.save();
    roundRect(c, NEXT_SLOT_RECT.x, NEXT_SLOT_RECT.y, NEXT_SLOT_RECT.w, NEXT_SLOT_RECT.h, 7);
    if (!sampleLocked) {
      c.setLineDash([4, 4]);
    }
    c.fillStyle = sampleLocked
      ? `rgba(45, 212, 191, ${0.18 + sampleFlash * 0.3})`
      : 'rgba(168, 85, 247, 0.12)';
    c.fill();
    c.strokeStyle = sampleLocked ? '#5eead4' : 'rgba(216, 180, 254, 0.45)';
    c.lineWidth = sampleLocked ? 2 : 1.3;
    c.stroke();
    c.setLineDash([]);

    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.font = `700 15px ${MONO}`;
    c.fillStyle = sampleLocked ? '#f0fdfa' : '#d8b4fe';
    c.fillText(
      sampleLocked ? (winner?.token ?? 'locally') : '→ next?',
      NEXT_SLOT_RECT.x + NEXT_SLOT_RECT.w / 2,
      NEXT_SLOT_RECT.y + NEXT_SLOT_RECT.h / 2 + 1,
    );
    c.restore();
  }

  function draw(timeMs: number): void {
    lastTimeMs = timeMs;
    if (!ctx) {
      return;
    }
    const tSec = timeMs / 1000;
    const attackElapsed = Math.max(0, (timeMs - attackStartMs) / 1000);
    const pulse = 0.5 + 0.5 * Math.sin(tSec * 2.1);

    drawBackdrop(ctx, pulse);
    drawNeuralNet(ctx, tSec, attackElapsed, active, mode, sampledIndex);
    drawAttentionAndTokens(ctx, tSec, attackElapsed);
  }

  function triggerMove(moveIndex: number): void {
    attackStartMs = lastTimeMs;
    if (moveIndex === 0) {
      mode = 'attention';
      hoverToken = -1;
    } else {
      mode = 'next-token';
      active = ATTENTION_TOKENS.length - 1;
      sampledIndex = sampleCycle % NEXT_TOKEN_CANDIDATES.length;
      sampleCycle += 1;
    }
    draw(lastTimeMs);
  }

  draw(0);

  return {
    canvas,
    update: draw,
    triggerMove,
    pointer(x: number, y: number, kind: PointerKind): void {
      if (kind === 'leave') {
        hoverToken = -1;
        return;
      }
      if (kind === 'click' && inRect(x, y, NEXT_SLOT_RECT)) {
        triggerMove(1);
        return;
      }
      for (let i = 0; i < ATTENTION_TOKENS.length; i += 1) {
        if (inRect(x, y, tokenRect(i))) {
          hoverToken = i;
          active = i;
          return;
        }
      }
    },
    dispose(): void {
      /* nothing to release */
    },
  };
};
