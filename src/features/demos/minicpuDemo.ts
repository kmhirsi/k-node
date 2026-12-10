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

interface Instr {
  readonly op: string;
  readonly dst: number;
  readonly src: string;
  readonly apply: (regs: number[], ram: number[]) => number;
}

const PROGRAM: readonly Instr[] = [
  {
    op: 'MOV R0, #0x04',
    dst: 0,
    src: 'IMM',
    apply: (r) => {
      r[0] = 4;
      return 0;
    },
  },
  {
    op: 'MOV R1, #0x0A',
    dst: 1,
    src: 'IMM',
    apply: (r) => {
      r[1] = 10;
      return 1;
    },
  },
  {
    op: 'ADD R2, R0, R1',
    dst: 2,
    src: 'ALU',
    apply: (r) => {
      r[2] = ((r[0] ?? 0) + (r[1] ?? 0)) & 0xff;
      return 2;
    },
  },
  {
    op: 'SHL R3, R2, #1',
    dst: 3,
    src: 'ALU',
    apply: (r) => {
      r[3] = ((r[2] ?? 0) << 1) & 0xff;
      return 3;
    },
  },
  {
    op: 'STR R3, [0x02]',
    dst: 3,
    src: 'RAM',
    apply: (r, m) => {
      m[2] = r[3] ?? 0;
      return 2;
    },
  },
  {
    op: 'ADD R0, R0, #1',
    dst: 0,
    src: 'ALU',
    apply: (r) => {
      r[0] = ((r[0] ?? 0) + 1) & 0xff;
      return 0;
    },
  },
  { op: 'JMP 0x08', dst: 0, src: 'PC', apply: () => 0 },
];

const IMEM_RECT = { x: 14, y: 18, w: 186, h: 276 };
const CPU_RECT = { x: 244, y: 18, w: 196, h: 276 };
const RAM_RECT = { x: 486, y: 18, w: 184, h: 276 };

export const createMinicpuSurface: DemoFactory = (): DemoSurface => {
  const { canvas, ctx } = createSurfaceCanvas();
  let lastTimeMs = 0;
  let pc = 2;
  let cycle = 7;
  let stepAccum = 0;
  let pulsePhase = 0;
  let turboUntil = -10;
  let lastWriteRam = 2;
  const regs = [4, 10, 14, 28];
  const ram = [0x12, 0x00, 0x1c, 0x40, 0x08, 0xff, 0x24, 0x05, 0x3a, 0x11, 0x00, 0x7c];

  function stepCycle(): void {
    const instr = PROGRAM[pc % PROGRAM.length];
    if (instr) {
      const idx = instr.apply(regs, ram);
      if (instr.src === 'RAM') {
        lastWriteRam = idx;
      }
    }
    pc = (pc + 1) % PROGRAM.length;
    cycle += 1;
    pulsePhase = 0;
  }

  function draw(timeMs: number): void {
    const dt =
      lastTimeMs > 0 ? Math.min(0.06, Math.max(0.001, (timeMs - lastTimeMs) / 1000)) : 0.016;
    lastTimeMs = timeMs;
    const tSec = timeMs / 1000;
    const turbo = tSec < turboUntil;

    stepAccum += dt * (turbo ? 4.2 : 0.92);
    pulsePhase = Math.min(1, pulsePhase + dt * (turbo ? 4.5 : 1.3));
    if (stepAccum >= 1) {
      stepAccum = 0;
      stepCycle();
    }

    if (!ctx) {
      return;
    }

    const bg = ctx.createLinearGradient(0, 0, DEMO_W, DEMO_H);
    bg.addColorStop(0, '#1a0c05');
    bg.addColorStop(1, '#0b0503');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, DEMO_W, DEMO_H);

    // Labeled Interconnect Buses (IMEM -> CPU -> RAM)
    const drawBus = (x1: number, x2: number, y: number, label: string, phase: number): void => {
      ctx.strokeStyle = turbo ? '#fbbf24' : 'rgba(251, 146, 60, 0.55)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(x1, y);
      ctx.lineTo(x2, y);
      ctx.stroke();

      // Arrow head pointing right
      ctx.fillStyle = turbo ? '#fde047' : '#fb923c';
      ctx.beginPath();
      ctx.moveTo(x2 - 1, y);
      ctx.lineTo(x2 - 8, y - 4.5);
      ctx.lineTo(x2 - 8, y + 4.5);
      ctx.closePath();
      ctx.fill();

      // Traveling signal pulse
      const px = x1 + (x2 - x1 - 6) * phase;
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(px, y, 3.6, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#fdba74';
      ctx.font = `700 8px ${MONO}`;
      ctx.textAlign = 'center';
      ctx.fillText(label, (x1 + x2) / 2, y - 9);
    };

    drawBus(IMEM_RECT.x + IMEM_RECT.w, CPU_RECT.x, 108, 'IR', pulsePhase);
    drawBus(IMEM_RECT.x + IMEM_RECT.w, CPU_RECT.x, 196, 'PC', (pulsePhase + 0.5) % 1);
    drawBus(CPU_RECT.x + CPU_RECT.w, RAM_RECT.x, 108, 'ADDR', (pulsePhase + 0.25) % 1);
    drawBus(CPU_RECT.x + CPU_RECT.w, RAM_RECT.x, 196, 'DATA', (pulsePhase + 0.75) % 1);

    // 1. InstructionMemory (7 evenly spaced rows)
    roundRect(ctx, IMEM_RECT.x, IMEM_RECT.y, IMEM_RECT.w, IMEM_RECT.h, 8);
    ctx.fillStyle = 'rgba(22, 12, 7, 0.96)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(251, 146, 60, 0.44)';
    ctx.lineWidth = 1.3;
    ctx.stroke();

    ctx.fillStyle = '#fdba74';
    ctx.font = `700 10.5px ${MONO}`;
    ctx.textAlign = 'left';
    ctx.fillText('InstructionMemory', IMEM_RECT.x + 12, IMEM_RECT.y + 21);

    PROGRAM.forEach((inst, idx) => {
      const y = IMEM_RECT.y + 34 + idx * 33;
      const active = idx === pc;
      roundRect(ctx, IMEM_RECT.x + 10, y, IMEM_RECT.w - 20, 26, 4);
      ctx.fillStyle = active ? 'rgba(234, 88, 12, 0.4)' : 'rgba(255, 255, 255, 0.035)';
      ctx.fill();
      ctx.strokeStyle = active ? '#fbbf24' : 'rgba(251, 146, 60, 0.16)';
      ctx.lineWidth = active ? 1.5 : 1;
      ctx.stroke();

      ctx.fillStyle = active ? '#fef3c7' : '#d6d3d1';
      ctx.font = `${active ? 700 : 500} 10px ${MONO}`;
      ctx.fillText(
        `${active ? '▸' : ' '} ${String(idx * 4).padStart(2, '0')} ${inst.op}`,
        IMEM_RECT.x + 14,
        y + 16.5,
      );
    });

    // 2. SISDProcessor (Pipeline Stage Ribbon + ALU + Registers)
    roundRect(ctx, CPU_RECT.x, CPU_RECT.y, CPU_RECT.w, CPU_RECT.h, 8);
    ctx.fillStyle = 'rgba(28, 14, 7, 0.96)';
    ctx.fill();
    ctx.strokeStyle = turbo ? '#fde047' : '#f97316';
    ctx.lineWidth = 1.6;
    ctx.stroke();

    ctx.fillStyle = '#ffedd5';
    ctx.font = `700 10.5px ${MONO}`;
    ctx.fillText('SISDProcessor', CPU_RECT.x + 12, CPU_RECT.y + 21);

    // 4-step F-D-E-M phase indicator
    const phaseIdx = Math.min(3, Math.floor(pulsePhase * 4));
    const phaseNames = ['FET', 'DEC', 'ALU', 'MEM'];
    phaseNames.forEach((pName, idx) => {
      const px = CPU_RECT.x + 12 + idx * 44;
      const lit = idx === phaseIdx;
      roundRect(ctx, px, CPU_RECT.y + 32, 40, 20, 4);
      ctx.fillStyle = lit ? '#f97316' : 'rgba(255,255,255,0.05)';
      ctx.fill();
      ctx.fillStyle = lit ? '#120804' : '#a8a29e';
      ctx.font = `700 9px ${MONO}`;
      ctx.textAlign = 'center';
      ctx.fillText(pName, px + 20, CPU_RECT.y + 45.5);
    });

    // ALU execution unit
    roundRect(ctx, CPU_RECT.x + 14, CPU_RECT.y + 62, CPU_RECT.w - 28, 62, 7);
    ctx.fillStyle = turbo ? 'rgba(251, 191, 36, 0.22)' : 'rgba(234, 88, 12, 0.2)';
    ctx.fill();
    ctx.strokeStyle = '#fb923c';
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.fillStyle = '#fbbf24';
    ctx.font = `700 11px ${MONO}`;
    ctx.fillText('ALU · EXECUTE', CPU_RECT.x + CPU_RECT.w / 2, CPU_RECT.y + 84);
    const activeOp = PROGRAM[pc]?.op ?? 'NOP';
    ctx.fillStyle = '#ffffff';
    ctx.font = `600 11px ${MONO}`;
    ctx.fillText(activeOp, CPU_RECT.x + CPU_RECT.w / 2, CPU_RECT.y + 106);

    // Registers R0–R3 (generous padding inside CPU box)
    ctx.textAlign = 'left';
    ctx.fillStyle = '#fdba74';
    ctx.font = `600 9.5px ${MONO}`;
    ctx.fillText('REGISTER FILE', CPU_RECT.x + 14, CPU_RECT.y + 144);
    const activeDst = PROGRAM[pc]?.dst ?? -1;
    regs.forEach((val, idx) => {
      const col = idx % 2;
      const row = Math.floor(idx / 2);
      const rx = CPU_RECT.x + 12 + col * 88;
      const ry = CPU_RECT.y + 154 + row * 56;
      const hot = idx === activeDst;
      roundRect(ctx, rx, ry, 84, 46, 5);
      ctx.fillStyle = hot ? 'rgba(251, 146, 60, 0.28)' : 'rgba(255, 255, 255, 0.045)';
      ctx.fill();
      ctx.strokeStyle = hot ? '#fbbf24' : 'rgba(251, 146, 60, 0.28)';
      ctx.stroke();
      ctx.fillStyle = '#fdba74';
      ctx.font = `600 9.5px ${MONO}`;
      ctx.fillText(`R${idx}`, rx + 8, ry + 16);
      ctx.fillStyle = '#ffffff';
      ctx.font = `700 14px ${MONO}`;
      ctx.fillText(`0x${val.toString(16).toUpperCase().padStart(2, '0')}`, rx + 8, ry + 36);
    });

    // 3. WorkingMemory (4x3 grid neatly centered inside RAM box)
    roundRect(ctx, RAM_RECT.x, RAM_RECT.y, RAM_RECT.w, RAM_RECT.h, 8);
    ctx.fillStyle = 'rgba(22, 12, 7, 0.96)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(251, 146, 60, 0.44)';
    ctx.lineWidth = 1.3;
    ctx.stroke();

    ctx.fillStyle = '#fdba74';
    ctx.font = `700 10.5px ${MONO}`;
    ctx.fillText('WorkingMemory', RAM_RECT.x + 12, RAM_RECT.y + 21);

    ram.forEach((byte, idx) => {
      const col = idx % 3;
      const row = Math.floor(idx / 3);
      const cx = RAM_RECT.x + 12 + col * 56;
      const cy = RAM_RECT.y + 36 + row * 56;
      const hot = idx === lastWriteRam;
      roundRect(ctx, cx, cy, 50, 46, 5);
      ctx.fillStyle = hot ? 'rgba(45, 212, 191, 0.22)' : 'rgba(255, 255, 255, 0.04)';
      ctx.fill();
      ctx.strokeStyle = hot ? '#2dd4bf' : 'rgba(251, 146, 60, 0.22)';
      ctx.stroke();
      ctx.fillStyle = '#a8a29e';
      ctx.font = `500 8.5px ${MONO}`;
      ctx.fillText(`0x${idx.toString(16).padStart(2, '0')}`, cx + 6, cy + 15);
      ctx.fillStyle = hot ? '#5eead4' : '#ffedd5';
      ctx.font = `700 12.5px ${MONO}`;
      ctx.fillText(byte.toString(16).toUpperCase().padStart(2, '0'), cx + 6, cy + 35);
    });

    // Bottom clock bar
    ctx.fillStyle = 'rgba(254, 215, 170, 0.85)';
    ctx.font = `600 10px ${MONO}`;
    ctx.textAlign = 'left';
    ctx.fillText(
      `CLK CYCLE #${String(cycle).padStart(3, '0')} · PC=0x${(pc * 4).toString(16).padStart(2, '0')}`,
      16,
      DEMO_H - 12,
    );
    ctx.textAlign = 'right';
    ctx.fillStyle = turbo ? '#fde047' : '#fdba74';
    ctx.fillText(turbo ? 'TURBO CLOCK ACTIVE' : 'CLICK CHIP TO STEP', DEMO_W - 16, DEMO_H - 12);
  }

  function triggerMove(moveIndex: number): void {
    if (moveIndex === 0) {
      stepCycle();
    } else {
      turboUntil = lastTimeMs / 1000 + 2.1;
    }
    draw(lastTimeMs);
  }

  draw(0);

  return {
    canvas,
    update: draw,
    triggerMove,
    pointer(x: number, y: number, kind: PointerKind): void {
      if (
        kind === 'click' &&
        (inRect(x, y, CPU_RECT) || inRect(x, y, IMEM_RECT) || inRect(x, y, RAM_RECT))
      ) {
        stepCycle();
      }
    },
    dispose(): void {
      /* nothing to release */
    },
  };
};
