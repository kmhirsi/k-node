import {
  DEMO_H,
  DEMO_W,
  type DemoFactory,
  type DemoSurface,
  MONO,
  type PointerKind,
  SANS,
  createSurfaceCanvas,
  inRect,
  roundRect,
} from './surface';

export interface AttentionArc {
  readonly fromIndex: number;
  readonly toIndex: number;
  readonly weight: number;
}

interface NextWordOption {
  readonly word: string;
  readonly prob: number;
}

const SENTENCE_WORDS: readonly string[] = ['The', 'robot', 'loves', 'to'];

const ATTENTION_MATRIX: readonly (readonly number[])[] = [
  [1.0],
  [0.24, 0.76],
  [0.1, 0.62, 0.28],
  [0.08, 0.44, 0.32, 0.16],
];

const NEXT_WORDS: readonly NextWordOption[] = [
  { word: 'build', prob: 0.62 },
  { word: 'learn', prob: 0.25 },
  { word: 'explore', prob: 0.13 },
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

const PAD_X = 24;
const WORD_GAP = 10;
const NEXT_W = 148;
const WORDS_AREA_W = DEMO_W - PAD_X * 2 - NEXT_W - 28;
const WORD_W = (WORDS_AREA_W - WORD_GAP * (SENTENCE_WORDS.length - 1)) / SENTENCE_WORDS.length;
const WORD_Y = 250;
const WORD_H = 54;
const ARC_BASE_Y = 236;

function wordRect(i: number): { x: number; y: number; w: number; h: number } {
  return { x: PAD_X + i * (WORD_W + WORD_GAP), y: WORD_Y, w: WORD_W, h: WORD_H };
}

const NEXT_SLOT_RECT = {
  x: DEMO_W - PAD_X - NEXT_W,
  y: WORD_Y,
  w: NEXT_W,
  h: WORD_H,
};

type Mode = 'idle' | 'attention' | 'predict';

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

export const createGptAttentionSurface: DemoFactory = (): DemoSurface => {
  const { canvas, ctx } = createSurfaceCanvas();
  let active = 3;
  let hoverIdx = -1;
  let lastTimeMs = 0;
  let mode: Mode = 'idle';
  let triggerStartMs = -10000;
  let pickedIdx = 0;
  let pickCycle = 0;

  function draw(timeMs: number): void {
    lastTimeMs = timeMs;
    if (!ctx) {
      return;
    }

    const tSec = timeMs / 1000;
    const elapsed = Math.max(0, (timeMs - triggerStartMs) / 1000);
    const isSweep = mode === 'attention' && elapsed < 1.6;
    const isPredict = mode === 'predict' && elapsed < 2.2;
    const locked = isPredict && elapsed >= 0.35;

    const displayActive =
      isSweep && hoverIdx < 0
        ? Math.min(SENTENCE_WORDS.length - 1, Math.floor(elapsed / 0.38))
        : active;

    // Soft deep-violet backdrop
    const bg = ctx.createLinearGradient(0, 0, 0, DEMO_H);
    bg.addColorStop(0, '#1a0d33');
    bg.addColorStop(1, '#0a0514');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, DEMO_W, DEMO_H);

    const aura = ctx.createRadialGradient(260, 170, 20, 260, 170, 290);
    aura.addColorStop(0, 'rgba(168, 85, 247, 0.24)');
    aura.addColorStop(1, 'rgba(10, 5, 20, 0)');
    ctx.fillStyle = aura;
    ctx.fillRect(0, 0, DEMO_W, DEMO_H);

    // Subtle top-left title
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = '#e9d5ff';
    ctx.font = `700 15px ${MONO}`;
    ctx.fillText('WORD ATTENTION', PAD_X, 36);

    // Top-right clean "NEXT WORD" prediction panel
    const panelX = 456;
    const panelY = 20;
    const panelW = 204;
    const panelH = 158;
    roundRect(ctx, panelX, panelY, panelW, panelH, 12);
    ctx.fillStyle = 'rgba(20, 10, 38, 0.9)';
    ctx.fill();
    ctx.strokeStyle = locked ? '#5eead4' : 'rgba(192, 132, 252, 0.38)';
    ctx.lineWidth = locked ? 2 : 1.3;
    ctx.stroke();

    ctx.textAlign = 'left';
    ctx.fillStyle = locked ? '#5eead4' : '#e9d5ff';
    ctx.font = `700 12px ${MONO}`;
    ctx.fillText('NEXT WORD GUESS', panelX + 14, panelY + 24);

    NEXT_WORDS.forEach((opt, idx) => {
      const by = panelY + 38 + idx * 38;
      const bw = panelW - 28;
      const bh = 30;
      const winner = idx === pickedIdx;
      const lit = winner && locked;
      const liveProb = clamp01(
        lit ? Math.max(0.68, opt.prob + 0.14) : opt.prob + Math.sin(tSec * 2 + idx * 1.9) * 0.02,
      );

      roundRect(ctx, panelX + 14, by, bw, bh, 7);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.05)';
      ctx.fill();

      roundRect(ctx, panelX + 14, by, Math.max(14, bw * liveProb), bh, 7);
      ctx.fillStyle = lit ? 'rgba(45, 212, 191, 0.42)' : 'rgba(168, 85, 247, 0.34)';
      ctx.fill();

      if (lit) {
        roundRect(ctx, panelX + 14, by, bw, bh, 7);
        ctx.strokeStyle = '#5eead4';
        ctx.lineWidth = 1.6;
        ctx.stroke();
      }

      ctx.textBaseline = 'middle';
      ctx.textAlign = 'left';
      ctx.fillStyle = lit ? '#ffffff' : '#f3e8ff';
      ctx.font = `700 14px ${SANS}`;
      ctx.fillText(opt.word, panelX + 24, by + bh / 2);

      ctx.textAlign = 'right';
      ctx.fillStyle = lit ? '#99f6e4' : '#d8b4fe';
      ctx.font = `700 13px ${MONO}`;
      ctx.fillText(`${Math.round(liveProb * 100)}%`, panelX + 14 + bw - 10, by + bh / 2);
    });

    // Smooth glowing attention arcs above the sentence
    const centers = SENTENCE_WORDS.map((_, i) => wordRect(i).x + WORD_W / 2);
    const arcs = computeAttentionArcs(displayActive);
    let strongest: AttentionArc | null = null;
    for (const arc of arcs) {
      if (arc.toIndex !== arc.fromIndex && (!strongest || arc.weight > strongest.weight)) {
        strongest = arc;
      }
    }

    // Baseline under arcs
    ctx.strokeStyle = 'rgba(192, 132, 252, 0.22)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(PAD_X, ARC_BASE_Y);
    ctx.lineTo(PAD_X + WORDS_AREA_W, ARC_BASE_Y);
    ctx.stroke();

    for (const arc of arcs) {
      const x1 = centers[arc.fromIndex] ?? 0;
      const x2 = centers[arc.toIndex] ?? 0;
      const isSelf = arc.toIndex === arc.fromIndex;
      if (isSelf) {
        ctx.fillStyle = '#e879f9';
        ctx.beginPath();
        ctx.arc(x1, ARC_BASE_Y, 6, 0, Math.PI * 2);
        ctx.fill();
        continue;
      }

      const midX = (x1 + x2) / 2;
      const span = Math.abs(x1 - x2);
      const peakH = Math.min(138, Math.max(46, span * 0.46));
      const ctrlY = ARC_BASE_Y - peakH * 2;
      const isStrongest = arc === strongest;

      ctx.save();
      ctx.strokeStyle = isStrongest ? '#e879f9' : 'rgba(192, 132, 252, 0.52)';
      ctx.lineWidth = 2 + arc.weight * 8;
      ctx.lineCap = 'round';
      ctx.globalAlpha = clamp01(0.32 + arc.weight * 1.15);
      ctx.beginPath();
      ctx.moveTo(x1, ARC_BASE_Y);
      ctx.quadraticCurveTo(midX, ctrlY, x2, ARC_BASE_Y);
      ctx.stroke();

      // Luminous traveling spark along the strongest focus arc
      if (isStrongest) {
        const u = (tSec * 0.85) % 1;
        const inv = 1 - u;
        const sx = inv * inv * x1 + 2 * inv * u * midX + u * u * x2;
        const sy = inv * inv * ARC_BASE_Y + 2 * inv * u * ctrlY + u * u * ARC_BASE_Y;
        ctx.globalAlpha = 1;
        const spark = ctx.createRadialGradient(sx, sy, 1, sx, sy, 14);
        spark.addColorStop(0, '#ffffff');
        spark.addColorStop(0.45, '#f0abfc');
        spark.addColorStop(1, 'rgba(240, 171, 252, 0)');
        ctx.fillStyle = spark;
        ctx.beginPath();
        ctx.arc(sx, sy, 14, 0, Math.PI * 2);
        ctx.fill();

        // Single clean percentage badge at peak of strongest arc
        const badgeText = `${Math.round(arc.weight * 100)}% focus`;
        ctx.font = `700 14px ${MONO}`;
        const tw = ctx.measureText(badgeText).width + 20;
        const py = ARC_BASE_Y - peakH - 26;
        roundRect(ctx, midX - tw / 2, py, tw, 26, 7);
        ctx.fillStyle = '#2d1457';
        ctx.fill();
        ctx.strokeStyle = '#e879f9';
        ctx.lineWidth = 1.6;
        ctx.stroke();
        ctx.fillStyle = '#ffffff';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(badgeText, midX, py + 13.5);
      }

      // Endpoint anchor dot
      ctx.globalAlpha = 1;
      ctx.fillStyle = isStrongest ? '#f5d0fe' : '#c084fc';
      ctx.beginPath();
      ctx.arc(x2, ARC_BASE_Y, 4 + arc.weight * 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Glowing drop beam from Next Word panel into prediction slot
    const slotCenterX = NEXT_SLOT_RECT.x + NEXT_SLOT_RECT.w / 2;
    ctx.strokeStyle = locked ? '#5eead4' : 'rgba(94, 234, 212, 0.32)';
    ctx.lineWidth = locked ? 3 : 2;
    ctx.setLineDash(locked ? [] : [6, 5]);
    ctx.beginPath();
    ctx.moveTo(slotCenterX, panelY + panelH + 4);
    ctx.lineTo(slotCenterX, NEXT_SLOT_RECT.y - 6);
    ctx.stroke();
    ctx.setLineDash([]);

    // Small downward arrowhead into the prediction slot
    ctx.fillStyle = locked ? '#5eead4' : 'rgba(94, 234, 212, 0.55)';
    ctx.beginPath();
    ctx.moveTo(slotCenterX, NEXT_SLOT_RECT.y - 3);
    ctx.lineTo(slotCenterX - 6, NEXT_SLOT_RECT.y - 12);
    ctx.lineTo(slotCenterX + 6, NEXT_SLOT_RECT.y - 12);
    ctx.closePath();
    ctx.fill();

    // Big clean sentence word tiles
    SENTENCE_WORDS.forEach((word, i) => {
      const r = wordRect(i);
      const isActive = i === displayActive;
      const isPast = i < displayActive;

      roundRect(ctx, r.x, r.y, r.w, r.h, 10);
      ctx.fillStyle = isActive
        ? 'rgba(168, 85, 247, 0.36)'
        : isPast
          ? 'rgba(36, 18, 66, 0.92)'
          : 'rgba(20, 11, 36, 0.85)';
      ctx.fill();
      ctx.strokeStyle = isActive
        ? '#f0abfc'
        : isPast
          ? 'rgba(192, 132, 252, 0.45)'
          : 'rgba(139, 92, 246, 0.25)';
      ctx.lineWidth = isActive ? 2.4 : 1.4;
      ctx.stroke();

      ctx.fillStyle = isActive ? '#ffffff' : '#e9d5ff';
      ctx.font = `700 18px ${SANS}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(word, r.x + r.w / 2, r.y + r.h / 2 + 1);
    });

    // Predicted next-word slot
    const winner = NEXT_WORDS[pickedIdx] ?? NEXT_WORDS[0];
    ctx.save();
    roundRect(ctx, NEXT_SLOT_RECT.x, NEXT_SLOT_RECT.y, NEXT_SLOT_RECT.w, NEXT_SLOT_RECT.h, 10);
    if (!locked) {
      ctx.setLineDash([6, 5]);
    }
    ctx.fillStyle = locked ? 'rgba(45, 212, 191, 0.28)' : 'rgba(45, 212, 191, 0.1)';
    ctx.fill();
    ctx.strokeStyle = locked ? '#5eead4' : 'rgba(94, 234, 212, 0.55)';
    ctx.lineWidth = locked ? 2.5 : 1.6;
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.fillStyle = locked ? '#ffffff' : '#99f6e4';
    ctx.font = `700 18px ${SANS}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(
      locked ? (winner?.word ?? 'build') : 'next ?',
      NEXT_SLOT_RECT.x + NEXT_SLOT_RECT.w / 2,
      NEXT_SLOT_RECT.y + NEXT_SLOT_RECT.h / 2 + 1,
    );
    ctx.restore();
  }

  function triggerMove(moveIndex: number): void {
    triggerStartMs = lastTimeMs;
    if (moveIndex === 0) {
      mode = 'attention';
      hoverIdx = -1;
    } else {
      mode = 'predict';
      active = SENTENCE_WORDS.length - 1;
      pickedIdx = pickCycle % NEXT_WORDS.length;
      pickCycle += 1;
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
        hoverIdx = -1;
        return;
      }
      if (kind === 'click' && inRect(x, y, NEXT_SLOT_RECT)) {
        triggerMove(1);
        return;
      }
      for (let i = 0; i < SENTENCE_WORDS.length; i += 1) {
        if (inRect(x, y, wordRect(i))) {
          hoverIdx = i;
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
