import {
  DEMO_H,
  DEMO_W,
  type DemoFactory,
  type DemoSurface,
  MONO,
  type PointerKind,
  SANS,
  createSurfaceCanvas,
  roundRect,
} from './surface';

interface CpuStep {
  readonly label: string;
  readonly eq: string;
  readonly result: string;
  readonly memIdx: number;
  readonly memVal: number;
}

const STEPS: readonly CpuStep[] = [
  { label: 'LOAD 4', eq: 'A = 4', result: '4', memIdx: 0, memVal: 4 },
  { label: 'ADD 10', eq: '4 + 10', result: '= 14', memIdx: 2, memVal: 14 },
  { label: 'DOUBLE', eq: '14 × 2', result: '= 28', memIdx: 3, memVal: 28 },
];

export const createMinicpuSurface: DemoFactory = (): DemoSurface => {
  const { canvas, ctx } = createSurfaceCanvas();
  let lastTimeMs = 0;
  let stepIdx = 1;
  let stepAccum = 0;
  let pulsePhase = 0.4;
  let turboUntil = -10;
  let litMem = 2;
  const memory = [4, 10, 14, 28];

  function advance(): void {
    stepIdx = (stepIdx + 1) % STEPS.length;
    const st = STEPS[stepIdx];
    if (st) {
      memory[st.memIdx] = st.memVal;
      litMem = st.memIdx;
    }
    pulsePhase = 0;
  }

  function draw(timeMs: number): void {
    const dt =
      lastTimeMs > 0 ? Math.min(0.06, Math.max(0.001, (timeMs - lastTimeMs) / 1000)) : 0.016;
    lastTimeMs = timeMs;
    const tSec = timeMs / 1000;
    const turbo = tSec < turboUntil;

    stepAccum += dt * (turbo ? 2.8 : 0.65);
    pulsePhase = Math.min(1, pulsePhase + dt * (turbo ? 3.2 : 0.85));
    if (stepAccum >= 1) {
      stepAccum = 0;
      advance();
    }

    if (!ctx) {
      return;
    }

    const activeStep = STEPS[stepIdx] ?? STEPS[0]!;

    const bg = ctx.createLinearGradient(0, 0, DEMO_W, DEMO_H);
    bg.addColorStop(0, '#1c0d05');
    bg.addColorStop(1, '#0b0503');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, DEMO_W, DEMO_H);

    // Center chip warm aura
    const chipCx = 342;
    const chipCy = 176;
    const aura = ctx.createRadialGradient(chipCx, chipCy, 24, chipCx, chipCy, 190);
    aura.addColorStop(0, turbo ? 'rgba(251, 191, 36, 0.28)' : 'rgba(234, 88, 12, 0.22)');
    aura.addColorStop(1, 'rgba(11, 5, 3, 0)');
    ctx.fillStyle = aura;
    ctx.fillRect(0, 0, DEMO_W, DEMO_H);

    // Top clean 3-column headers
    ctx.textBaseline = 'alphabetic';
    ctx.font = `700 15px ${MONO}`;
    ctx.textAlign = 'center';
    ctx.fillStyle = '#fed7aa';
    ctx.fillText('1. CODE', 96, 36);
    ctx.fillStyle = turbo ? '#fde047' : '#fbbf24';
    ctx.fillText(turbo ? '2. CPU · TURBO' : '2. CPU CHIP', chipCx, 36);
    ctx.fillStyle = '#5eead4';
    ctx.fillText('3. MEMORY', 586, 36);

    // Wide illuminated copper buses: CODE -> CPU -> MEMORY
    const drawPipe = (x1: number, x2: number, y: number, orbFrac: number, color: string): void => {
      ctx.strokeStyle = 'rgba(251, 146, 60, 0.35)';
      ctx.lineWidth = 6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(x1, y);
      ctx.lineTo(x2, y);
      ctx.stroke();

      // Traveling signal orb
      const ox = x1 + (x2 - x1) * orbFrac;
      const g = ctx.createRadialGradient(ox, y, 2, ox, y, 13);
      g.addColorStop(0, '#ffffff');
      g.addColorStop(0.45, color);
      g.addColorStop(1, 'rgba(251, 191, 36, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(ox, y, 13, 0, Math.PI * 2);
      ctx.fill();
    };

    const inPhase = Math.min(1, pulsePhase * 2);
    const outPhase = Math.max(0, Math.min(1, (pulsePhase - 0.5) * 2));
    drawPipe(172, 232, chipCy, inPhase, '#fbbf24');
    drawPipe(452, 506, chipCy, outPhase, '#5eead4');

    // Left: 3 Big Clear Instruction Pills
    STEPS.forEach((st, idx) => {
      const active = idx === stepIdx;
      const rx = 24;
      const ry = 68 + idx * 78;
      const rw = 148;
      const rh = 60;

      roundRect(ctx, rx, ry, rw, rh, 11);
      ctx.fillStyle = active ? 'rgba(234, 88, 12, 0.32)' : 'rgba(26, 13, 7, 0.9)';
      ctx.fill();
      ctx.strokeStyle = active ? '#fbbf24' : 'rgba(251, 146, 60, 0.28)';
      ctx.lineWidth = active ? 2.4 : 1.3;
      ctx.stroke();

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = active ? '#ffffff' : '#d6d3d1';
      ctx.font = `700 16px ${SANS}`;
      ctx.fillText(st.label, rx + rw / 2, ry + rh / 2 + 1);
    });

    // Center Hero: Iconic Stylized Microchip with Metallic Gold Pins
    const chipW = 204;
    const chipH = 204;
    const chipX = chipCx - chipW / 2;
    const chipY = chipCy - chipH / 2;

    // Gold pins along all 4 sides of the silicon chip
    ctx.fillStyle = '#d99b38';
    for (let p = 0; p < 6; p += 1) {
      const off = 28 + p * 29;
      ctx.fillRect(chipX + off - 4, chipY - 12, 8, 12);
      ctx.fillRect(chipX + off - 4, chipY + chipH, 8, 12);
      ctx.fillRect(chipX - 12, chipY + off - 4, 12, 8);
      ctx.fillRect(chipX + chipW, chipY + off - 4, 12, 8);
    }

    // Chip outer package
    roundRect(ctx, chipX, chipY, chipW, chipH, 16);
    ctx.fillStyle = '#180c06';
    ctx.fill();
    ctx.strokeStyle = turbo ? '#fde047' : '#f97316';
    ctx.lineWidth = 3;
    ctx.stroke();

    // Inner glowing silicon core window
    roundRect(ctx, chipX + 18, chipY + 18, chipW - 36, chipH - 36, 10);
    ctx.fillStyle = turbo ? 'rgba(251, 191, 36, 0.18)' : 'rgba(234, 88, 12, 0.14)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(253, 186, 116, 0.42)';
    ctx.lineWidth = 1.4;
    ctx.stroke();

    // Huge unmistakable live math equation right on the chip die!
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#fed7aa';
    ctx.font = `700 14px ${MONO}`;
    ctx.fillText('ALU', chipCx, chipCy - 48);

    ctx.fillStyle = '#ffffff';
    ctx.font = `700 32px ${SANS}`;
    ctx.fillText(activeStep.eq, chipCx, chipCy - 2);

    ctx.fillStyle = '#fde047';
    ctx.font = `700 26px ${SANS}`;
    ctx.fillText(activeStep.result, chipCx, chipCy + 42);

    // Right: 2x2 Grid of 4 Large Glowing Memory Cubes (clean decimal numbers!)
    memory.forEach((val, idx) => {
      const col = idx % 2;
      const row = Math.floor(idx / 2);
      const bx = 510 + col * 80;
      const by = 96 + row * 84;
      const hot = idx === litMem;

      roundRect(ctx, bx, by, 70, 72, 12);
      ctx.fillStyle = hot ? 'rgba(45, 212, 191, 0.24)' : 'rgba(24, 13, 8, 0.92)';
      ctx.fill();
      ctx.strokeStyle = hot ? '#5eead4' : 'rgba(251, 146, 60, 0.34)';
      ctx.lineWidth = hot ? 2.4 : 1.4;
      ctx.stroke();

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = hot ? '#ffffff' : '#fed7aa';
      ctx.font = `700 24px ${SANS}`;
      ctx.fillText(String(val), bx + 35, by + 37);
    });
  }

  function triggerMove(moveIndex: number): void {
    if (moveIndex === 0) {
      advance();
    } else {
      turboUntil = lastTimeMs / 1000 + 2.2;
    }
    draw(lastTimeMs);
  }

  draw(0);

  return {
    canvas,
    update: draw,
    triggerMove,
    pointer(_x: number, _y: number, kind: PointerKind): void {
      if (kind === 'click') {
        advance();
      }
    },
    dispose(): void {
      /* nothing to release */
    },
  };
};
