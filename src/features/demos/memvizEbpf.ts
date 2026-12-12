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

interface RamSlot {
  kind: 'app' | 'data' | 'free';
  fill: number;
  targetFill: number;
  flash: number;
}

const SLOT_COUNT = 12;
const RAM_X = 28;
const RAM_Y = 74;
const RAM_W = DEMO_W - 56;
const RAM_H = 152;

function slotRect(idx: number): { x: number; y: number; w: number; h: number } {
  const pad = 16;
  const gap = 8;
  const innerW = RAM_W - pad * 2;
  const slotW = (innerW - gap * (SLOT_COUNT - 1)) / SLOT_COUNT;
  return {
    x: RAM_X + pad + idx * (slotW + gap),
    y: RAM_Y + 20,
    w: slotW,
    h: RAM_H - 40,
  };
}

export const createMemvizEbpfSurface: DemoFactory = (): DemoSurface => {
  const { canvas, ctx } = createSurfaceCanvas();
  let lastTimeMs = 0;
  let tickAccum = 0;
  let eventCount = 0;
  let hoveredIdx = -1;
  let statusText = '+ ALLOCATED BLOCK';
  let statusColor = '#34d399';
  let burstUntil = -10;

  const slots: RamSlot[] = Array.from({ length: SLOT_COUNT }, (_, i) => {
    if (i < 3) {
      return { kind: 'app', fill: 1, targetFill: 1, flash: 0 };
    }
    if (i < 8) {
      return { kind: 'data', fill: 1, targetFill: 1, flash: i === 7 ? 0.6 : 0 };
    }
    return { kind: 'free', fill: 0, targetFill: 0, flash: 0 };
  });

  function mutateMemory(action?: 'alloc' | 'surge' | 'free'): void {
    eventCount += 1;
    const freeIndices = slots
      .map((s, idx) => (s.kind === 'free' ? idx : -1))
      .filter((idx) => idx >= 0);
    const dataIndices = slots
      .map((s, idx) => (s.kind === 'data' ? idx : -1))
      .filter((idx) => idx >= 0);

    const chosen =
      action ??
      (freeIndices.length <= 2
        ? 'free'
        : dataIndices.length <= 2
          ? 'alloc'
          : eventCount % 3 === 0
            ? 'free'
            : 'alloc');

    if (chosen === 'surge') {
      let added = 0;
      for (const idx of freeIndices.slice(0, 3)) {
        const s = slots[idx];
        if (s) {
          s.kind = 'data';
          s.targetFill = 1;
          s.flash = 1;
          added += 1;
        }
      }
      statusText = added > 0 ? `+ MEMORY SURGE (+${added})` : 'MEMORY FULL!';
      statusColor = '#fbbf24';
    } else if (chosen === 'alloc' && freeIndices.length > 0) {
      const idx = freeIndices[0]!;
      const s = slots[idx];
      if (s) {
        s.kind = 'data';
        s.targetFill = 1;
        s.flash = 1;
      }
      statusText = '+ ALLOCATED BLOCK';
      statusColor = '#34d399';
    } else if (dataIndices.length > 0) {
      const idx = dataIndices[dataIndices.length - 1]!;
      const s = slots[idx];
      if (s) {
        s.kind = 'free';
        s.targetFill = 0;
        s.flash = 0.9;
      }
      statusText = '− FREED MEMORY';
      statusColor = '#5eead4';
    }
  }

  function draw(timeMs: number): void {
    const dt =
      lastTimeMs > 0 ? Math.min(0.06, Math.max(0.001, (timeMs - lastTimeMs) / 1000)) : 0.016;
    lastTimeMs = timeMs;
    const tSec = timeMs / 1000;
    const burst = tSec < burstUntil;

    tickAccum += dt * (burst ? 2.4 : 0.85);
    if (tickAccum >= 1) {
      tickAccum = 0;
      mutateMemory();
    }

    for (const s of slots) {
      s.fill += (s.targetFill - s.fill) * Math.min(1, dt * 8);
      s.flash = Math.max(0, s.flash - dt * 1.4);
    }

    if (!ctx) {
      return;
    }

    const bg = ctx.createLinearGradient(0, 0, 0, DEMO_H);
    bg.addColorStop(0, '#061d16');
    bg.addColorStop(1, '#040b09');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, DEMO_W, DEMO_H);

    // Top Header: LIVE MEMORY + Big Used Percentage
    const usedCount = slots.filter((s) => s.kind !== 'free').length;
    const usedPct = Math.round((usedCount / SLOT_COUNT) * 100);

    ctx.textBaseline = 'alphabetic';
    ctx.textAlign = 'left';
    ctx.fillStyle = '#a7f3d0';
    ctx.font = `700 14px ${MONO}`;
    ctx.fillText('LIVE RAM MEMORY', RAM_X, 42);

    ctx.textAlign = 'right';
    ctx.fillStyle = '#ffffff';
    ctx.font = `700 22px ${SANS}`;
    ctx.fillText(`${usedPct}% USED`, RAM_X + RAM_W, 44);

    // Stylized RAM Stick PCB Housing
    roundRect(ctx, RAM_X, RAM_Y, RAM_W, RAM_H, 14);
    ctx.fillStyle = '#091b16';
    ctx.fill();
    ctx.strokeStyle = burst ? '#6ee7b7' : 'rgba(52, 211, 153, 0.45)';
    ctx.lineWidth = burst ? 2.4 : 1.8;
    ctx.stroke();

    // Metallic Gold RAM Edge Connector Pins along the bottom of the stick!
    const pinY = RAM_Y + RAM_H;
    for (let px = RAM_X + 24; px < RAM_X + RAM_W - 24; px += 18) {
      // Classic RAM stick center notch gap
      if (px > DEMO_W / 2 - 22 && px < DEMO_W / 2 + 10) {
        continue;
      }
      ctx.fillStyle = '#d4a138';
      roundRect(ctx, px, pinY, 10, 14, 2);
      ctx.fill();
    }

    // 12 Large Animated Tactile Memory Blocks inside the RAM module
    slots.forEach((slot, idx) => {
      const r = slotRect(idx);
      const isHover = idx === hoveredIdx;

      // Empty slot recess
      roundRect(ctx, r.x, r.y, r.w, r.h, 7);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.045)';
      ctx.fill();
      ctx.strokeStyle = isHover ? '#ffffff' : 'rgba(148, 163, 184, 0.2)';
      ctx.lineWidth = isHover ? 2 : 1.2;
      ctx.stroke();

      // Animated rising filled memory block
      if (slot.fill > 0.03) {
        const fh = r.h * slot.fill;
        const fy = r.y + (r.h - fh);
        const baseColor = slot.kind === 'app' ? '#2dd4bf' : '#34d399';
        const grad = ctx.createLinearGradient(r.x, fy, r.x, r.y + r.h);
        grad.addColorStop(0, slot.flash > 0.25 ? '#fef08a' : baseColor);
        grad.addColorStop(1, slot.kind === 'app' ? '#0f766e' : '#059669');

        roundRect(ctx, r.x + 2, fy + 2, r.w - 4, Math.max(8, fh - 4), 5);
        ctx.fillStyle = grad;
        ctx.fill();
      }
    });

    // Bottom Row: Simple 3-Dot Color Key (left) + Live Event Pill (right)
    const legendY = 286;
    const keys = [
      { label: 'App', color: '#2dd4bf', x: RAM_X },
      { label: 'Data', color: '#34d399', x: RAM_X + 92 },
      { label: 'Free', color: '#334155', x: RAM_X + 194 },
    ] as const;

    ctx.textBaseline = 'middle';
    for (const k of keys) {
      ctx.fillStyle = k.color;
      roundRect(ctx, k.x, legendY - 7, 14, 14, 4);
      ctx.fill();
      ctx.textAlign = 'left';
      ctx.fillStyle = '#e2e8f0';
      ctx.font = `600 14px ${SANS}`;
      ctx.fillText(k.label, k.x + 22, legendY + 1);
    }

    // Crisp right-side live action pill
    ctx.font = `700 13px ${MONO}`;
    const pillW = ctx.measureText(statusText).width + 28;
    const pillX = RAM_X + RAM_W - pillW;
    roundRect(ctx, pillX, legendY - 17, pillW, 34, 9);
    ctx.fillStyle = 'rgba(16, 185, 129, 0.14)';
    ctx.fill();
    ctx.strokeStyle = statusColor;
    ctx.lineWidth = 1.6;
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.fillStyle = statusColor;
    ctx.fillText(statusText, pillX + pillW / 2, legendY + 1);
  }

  function triggerMove(moveIndex: number): void {
    burstUntil = lastTimeMs / 1000 + 1.8;
    mutateMemory(moveIndex === 0 ? 'alloc' : 'surge');
    draw(lastTimeMs);
  }

  draw(0);

  return {
    canvas,
    update: draw,
    triggerMove,
    pointer(x: number, y: number, kind: PointerKind): void {
      if (kind === 'leave') {
        hoveredIdx = -1;
        return;
      }
      hoveredIdx = -1;
      for (let i = 0; i < SLOT_COUNT; i += 1) {
        if (inRect(x, y, slotRect(i))) {
          hoveredIdx = i;
          break;
        }
      }
      if (kind === 'click') {
        if (hoveredIdx >= 3) {
          const s = slots[hoveredIdx];
          if (s) {
            if (s.kind === 'free') {
              s.kind = 'data';
              s.targetFill = 1;
              s.flash = 1;
              statusText = '+ ALLOCATED BLOCK';
              statusColor = '#34d399';
            } else {
              s.kind = 'free';
              s.targetFill = 0;
              s.flash = 0.9;
              statusText = '− FREED MEMORY';
              statusColor = '#5eead4';
            }
          }
        } else {
          mutateMemory('alloc');
        }
      }
    },
    dispose(): void {
      /* nothing to release */
    },
  };
};
