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

// 1. Rust CPU Sim (Processor-Sim-in-Rust) — Cycle-exact Gantt + RAW Forwarding Arcs
interface PipeRow {
  readonly label: string;
  readonly stages: readonly string[];
  readonly startCycle: number;
}

const PIPE_ROWS: readonly PipeRow[] = [
  { label: 'LD  R1,[R0]', stages: ['F', 'D', 'R', 'I', 'E', 'E', 'C'], startCycle: 0 },
  { label: 'ADD R2,R1,R3', stages: ['F', 'D', 'R', '·', '·', 'I', 'E', 'C'], startCycle: 1 },
  { label: 'MUL R4,R2,R5', stages: ['F', 'D', 'R', '·', '·', '·', 'I', 'E', 'C'], startCycle: 2 },
  { label: 'SUB R6,R3,R0', stages: ['F', 'D', 'R', 'I', 'E', 'C'], startCycle: 2 },
  { label: 'ST  R4,[R6]', stages: ['F', 'D', 'R', '·', '·', '·', 'I', 'E', 'C'], startCycle: 3 },
];

const STAGE_COLORS: Record<string, string> = {
  F: '#38bdf8',
  D: '#818cf8',
  R: '#fbbf24',
  I: '#fb923c',
  E: '#f97316',
  C: '#4ade80',
};

export const createRustCpuSimSurface: DemoFactory = (): DemoSurface => {
  const { canvas, ctx } = createSurfaceCanvas();
  let lastTimeMs = 0;
  let activeCycle = 5;
  let manualCycle: number | null = null;
  let phaseLabel: 'PROPAGATE' | 'LATCH' = 'PROPAGATE';
  let fastUntil = -10;

  function draw(timeMs: number): void {
    lastTimeMs = timeMs;
    if (!ctx) {
      return;
    }
    const tSec = timeMs / 1000;
    const fast = tSec < fastUntil;
    if (manualCycle === null) {
      activeCycle = Math.floor(tSec * (fast ? 6 : 1.7)) % 12;
      phaseLabel = Math.floor(tSec * (fast ? 12 : 3.4)) % 2 === 0 ? 'PROPAGATE' : 'LATCH';
    } else {
      activeCycle = manualCycle;
    }

    const bg = ctx.createLinearGradient(0, 0, 0, DEMO_H);
    bg.addColorStop(0, '#1a0c05');
    bg.addColorStop(1, '#0b0503');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, DEMO_W, DEMO_H);

    ctx.fillStyle = '#fed7aa';
    ctx.font = `700 11px ${MONO}`;
    ctx.textAlign = 'left';
    ctx.fillText('RUST OOO SUPERSCALAR · CS-470', 22, 25);
    ctx.textAlign = 'right';
    ctx.fillStyle = phaseLabel === 'LATCH' ? '#4ade80' : '#fbbf24';
    ctx.fillText(
      `CYCLE C${String(activeCycle).padStart(2, '0')} · ${phaseLabel}()`,
      DEMO_W - 22,
      25,
    );

    const gridX = 148;
    const colW = 43;
    const rowTop = 58;
    const rowH = 46;

    // Active cycle column highlight
    roundRect(ctx, gridX + activeCycle * colW - 2, 40, colW + 4, 248, 6);
    ctx.fillStyle = 'rgba(251, 146, 60, 0.16)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(251, 191, 36, 0.62)';
    ctx.lineWidth = 1.4;
    ctx.stroke();

    // Cycle headers
    for (let c = 0; c < 12; c += 1) {
      ctx.textAlign = 'center';
      ctx.font = `600 9.5px ${MONO}`;
      ctx.fillStyle = c === activeCycle ? '#fde047' : '#a8a29e';
      ctx.fillText(`C${c}`, gridX + c * colW + colW / 2, 53);
    }

    PIPE_ROWS.forEach((row, rIdx) => {
      const y = rowTop + 8 + rIdx * rowH;
      ctx.textAlign = 'left';
      ctx.fillStyle = '#ffedd5';
      ctx.font = `600 11px ${MONO}`;
      ctx.fillText(row.label, 20, y + 21);

      row.stages.forEach((st, sIdx) => {
        const c = row.startCycle + sIdx;
        if (c >= 12) {
          return;
        }
        const x = gridX + c * colW + 3;
        const color = STAGE_COLORS[st] ?? '#78716c';
        const isCurrent = c === activeCycle;
        const past = c <= activeCycle;
        roundRect(ctx, x, y + 3, colW - 6, 28, 4);
        ctx.fillStyle =
          st === '·'
            ? 'rgba(255,255,255,0.06)'
            : isCurrent
              ? color
              : past
                ? `${color}4a`
                : `${color}22`;
        ctx.fill();
        ctx.strokeStyle =
          isCurrent && st !== '·'
            ? '#ffffff'
            : st !== '·'
              ? `${color}${past ? 'cc' : '66'}`
              : 'rgba(255,255,255,0.16)';
        ctx.lineWidth = isCurrent ? 1.6 : 1;
        ctx.stroke();
        ctx.textAlign = 'center';
        ctx.fillStyle = isCurrent && st !== '·' ? '#0c0503' : past ? '#fff7ed' : '#d6d3d1';
        ctx.font = `700 11px ${MONO}`;
        ctx.fillText(st, x + (colW - 6) / 2, y + 21);
      });
    });

    // Crisp amber RAW data-forwarding arrows (LD R1 -> ADD R2 -> MUL R4)
    const deps: ReadonlyArray<readonly [number, number, number, number]> = [
      [0, 5, 1, 6], // LD E -> ADD I
      [1, 7, 2, 8], // ADD E -> MUL I
      [2, 9, 4, 9], // MUL E -> ST I
    ];
    ctx.strokeStyle = 'rgba(253, 224, 71, 0.72)';
    ctx.lineWidth = 1.6;
    for (const [r1, c1, r2, c2] of deps) {
      const x1 = gridX + c1 * colW + colW / 2;
      const y1 = rowTop + 8 + r1 * rowH + 31;
      const x2 = gridX + c2 * colW + colW / 2;
      const y2 = rowTop + 8 + r2 * rowH + 3;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.quadraticCurveTo((x1 + x2) / 2, (y1 + y2) / 2, x2, y2);
      ctx.stroke();
    }

    ctx.textAlign = 'left';
    ctx.fillStyle = '#fdba74';
    ctx.font = `600 10px ${MONO}`;
    ctx.fillText('F Fetch · D Decode · R Rename · I Issue · E Exec · C Commit', 22, 314);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#fde047';
    ctx.fillText('RAW BYPASS ↘', DEMO_W - 22, 314);
  }

  function triggerMove(moveIndex: number): void {
    manualCycle = null;
    if (moveIndex === 0) {
      phaseLabel = 'PROPAGATE';
      activeCycle = (activeCycle + 1) % 12;
    } else {
      phaseLabel = 'LATCH';
      fastUntil = lastTimeMs / 1000 + 2.0;
    }
    draw(lastTimeMs);
  }

  draw(0);

  return {
    canvas,
    update: draw,
    triggerMove,
    pointer(x: number, _y: number, kind: PointerKind): void {
      if (kind === 'leave') {
        manualCycle = null;
        return;
      }
      if ((kind === 'move' || kind === 'click') && x >= 148 && x <= 148 + 12 * 43) {
        manualCycle = Math.max(0, Math.min(11, Math.floor((x - 148) / 43)));
      }
    },
    dispose(): void {
      /* nothing to release */
    },
  };
};

// 2. MicroBench (MicroservicesBench) — Balanced Header, KPI Gauges & 100% Stacked Top-Down Bar
interface BenchProfile {
  readonly name: string;
  readonly ipc: number;
  readonly mpki: number;
  readonly kernelPct: number;
  readonly topdown: readonly {
    readonly label: string;
    readonly pct: number;
    readonly color: string;
  }[];
}

const BENCH_PROFILES: readonly BenchProfile[] = [
  {
    name: 'SOCIAL NETWORK',
    ipc: 0.74,
    mpki: 28.4,
    kernelPct: 38,
    topdown: [
      { label: 'Frontend Bound (I-Cache)', pct: 41, color: '#fbbf24' },
      { label: 'Backend Bound (Mem)', pct: 31, color: '#fb923c' },
      { label: 'Retiring (Useful)', pct: 21, color: '#34d399' },
      { label: 'Bad Speculation', pct: 7, color: '#f87171' },
    ],
  },
  {
    name: 'MEDIA SERVICE',
    ipc: 0.91,
    mpki: 19.2,
    kernelPct: 29,
    topdown: [
      { label: 'Backend Bound (Mem)', pct: 39, color: '#fb923c' },
      { label: 'Frontend Bound (I-Cache)', pct: 28, color: '#fbbf24' },
      { label: 'Retiring (Useful)', pct: 27, color: '#34d399' },
      { label: 'Bad Speculation', pct: 6, color: '#f87171' },
    ],
  },
];

export const createMicroBenchSurface: DemoFactory = (): DemoSurface => {
  const { canvas, ctx } = createSurfaceCanvas();
  let lastTimeMs = 0;
  let profileIdx = 0;
  let sweepStart = -10;

  function draw(timeMs: number): void {
    lastTimeMs = timeMs;
    if (!ctx) {
      return;
    }
    const tSec = timeMs / 1000;
    const prof = BENCH_PROFILES[profileIdx] ?? BENCH_PROFILES[0]!;
    const pulse = Math.sin(tSec * 2.8) * 0.02;
    const sweep = tSec - sweepStart >= 0 && tSec - sweepStart < 0.8 ? (tSec - sweepStart) / 0.8 : 1;

    const bg = ctx.createLinearGradient(0, 0, 0, DEMO_H);
    bg.addColorStop(0, '#061a14');
    bg.addColorStop(1, '#040b09');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, DEMO_W, DEMO_H);

    // Workload switcher tabs + balanced right badge
    BENCH_PROFILES.forEach((p, idx) => {
      const active = idx === profileIdx;
      const rx = 20 + idx * 168;
      roundRect(ctx, rx, 14, 158, 28, 5);
      ctx.fillStyle = active ? 'rgba(16, 185, 129, 0.28)' : 'rgba(255,255,255,0.04)';
      ctx.fill();
      ctx.strokeStyle = active ? '#6ee7b7' : 'rgba(52, 211, 153, 0.26)';
      ctx.stroke();
      ctx.fillStyle = active ? '#ecfdf5' : '#94a3b8';
      ctx.font = `700 10px ${MONO}`;
      ctx.textAlign = 'center';
      ctx.fillText(p.name, rx + 79, 32);
    });
    ctx.textAlign = 'right';
    ctx.fillStyle = '#6ee7b7';
    ctx.font = `600 10px ${MONO}`;
    ctx.fillText('DEATHSTARBENCH · PERF STAT', DEMO_W - 22, 32);

    // KPI Cards with mini visual fill gauges
    const kpis = [
      {
        label: 'IPC (MAX 4.0)',
        val: (prof.ipc + pulse).toFixed(2),
        frac: (prof.ipc + pulse) / 2,
        color: '#34d399',
      },
      {
        label: 'I-CACHE MPKI',
        val: (prof.mpki - pulse * 10).toFixed(1),
        frac: prof.mpki / 40,
        color: '#fbbf24',
      },
      {
        label: 'USER / KERNEL',
        val: `${100 - prof.kernelPct}/${prof.kernelPct}%`,
        frac: prof.kernelPct / 100,
        color: '#2dd4bf',
      },
    ];
    kpis.forEach((k, i) => {
      const kx = 20 + i * 218;
      roundRect(ctx, kx, 54, 206, 68, 7);
      ctx.fillStyle = 'rgba(10, 26, 21, 0.92)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(52, 211, 153, 0.3)';
      ctx.stroke();
      ctx.textAlign = 'left';
      ctx.fillStyle = '#94a3b8';
      ctx.font = `600 9.5px ${MONO}`;
      ctx.fillText(k.label, kx + 12, 72);
      ctx.fillStyle = k.color;
      ctx.font = `700 21px ${MONO}`;
      ctx.fillText(k.val, kx + 12, 99);
      roundRect(ctx, kx + 12, 108, 182, 5, 2.5);
      ctx.fillStyle = 'rgba(255,255,255,0.08)';
      ctx.fill();
      roundRect(ctx, kx + 12, 108, 182 * Math.min(1, k.frac), 5, 2.5);
      ctx.fillStyle = k.color;
      ctx.fill();
    });

    // 100% Stacked Top-Down Pipeline Composition Bar
    ctx.fillStyle = '#a7f3d0';
    ctx.font = `700 10px ${MONO}`;
    ctx.textAlign = 'left';
    ctx.fillText('TOPDOWN PIPELINE BREAKDOWN (100% SLOTS)', 22, 142);

    const stackW = DEMO_W - 44;
    let cursorX = 22;
    prof.topdown.forEach((seg) => {
      const sw = stackW * (seg.pct / 100) * sweep;
      ctx.fillStyle = seg.color;
      ctx.fillRect(cursorX, 150, Math.max(2, sw - 2), 14);
      cursorX += sw;
    });

    // Detailed horizontal breakdown rows (true 0..50% labeled scale)
    prof.topdown.forEach((row, idx) => {
      const y = 180 + idx * 34;
      ctx.fillStyle = '#d1fae5';
      ctx.font = `500 10.5px ${MONO}`;
      ctx.textAlign = 'left';
      ctx.fillText(row.label, 22, y + 10);
      ctx.textAlign = 'right';
      ctx.fillStyle = row.color;
      ctx.font = `700 10.5px ${MONO}`;
      ctx.fillText(`${row.pct}%`, DEMO_W - 22, y + 10);

      roundRect(ctx, 22, y + 16, stackW, 9, 4);
      ctx.fillStyle = 'rgba(255,255,255,0.06)';
      ctx.fill();
      roundRect(ctx, 22, y + 16, stackW * (row.pct / 100) * sweep, 9, 4);
      ctx.fillStyle = row.color;
      ctx.fill();
    });
  }

  function triggerMove(moveIndex: number): void {
    if (moveIndex === 0) {
      sweepStart = lastTimeMs / 1000;
    } else {
      profileIdx = (profileIdx + 1) % BENCH_PROFILES.length;
      sweepStart = lastTimeMs / 1000;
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
      if (inRect(x, y, { x: 20, y: 14, w: 158, h: 28 })) {
        profileIdx = 0;
        sweepStart = lastTimeMs / 1000;
      } else if (inRect(x, y, { x: 188, y: 14, w: 158, h: 28 })) {
        profileIdx = 1;
        sweepStart = lastTimeMs / 1000;
      } else {
        triggerMove(1);
      }
    },
    dispose(): void {
      /* nothing to release */
    },
  };
};

// 3. XDP Filter (OS-Lab0) — Clean Non-Overlapping 3-Stage Kernel Data Plane
interface NetPacket {
  t: number; // 0..1 across active segment
  stage: 'in' | 'out';
  proto: 'TCP' | 'ICMP' | 'UDP' | 'BAD';
  verdict: 'PASS' | 'TX' | 'DROP';
}

export const createXdpFilterSurface: DemoFactory = (): DemoSurface => {
  const { canvas, ctx } = createSurfaceCanvas();
  let lastTimeMs = 0;
  let strictDrop = true;
  let burstUntil = -10;
  let parseFlashUntil = -10;
  const stats = { pass: 1420, tx: 612, drop: 284 };

  const packets: NetPacket[] = [
    { t: 0.48, stage: 'in', proto: 'TCP', verdict: 'PASS' },
    { t: 0.18, stage: 'out', proto: 'ICMP', verdict: 'TX' },
    { t: 0.56, stage: 'out', proto: 'BAD', verdict: 'DROP' },
    { t: 0.86, stage: 'out', proto: 'UDP', verdict: 'PASS' },
  ];

  function draw(timeMs: number): void {
    const dt =
      lastTimeMs > 0 ? Math.min(0.06, Math.max(0.001, (timeMs - lastTimeMs) / 1000)) : 0.016;
    lastTimeMs = timeMs;
    const tSec = timeMs / 1000;
    const burst = tSec < burstUntil;
    const parseFlash = tSec < parseFlashUntil;

    const rate = burst ? 1.45 : 0.72;
    for (const p of packets) {
      p.t += dt * rate * (p.stage === 'in' ? 1.15 : 0.72);
      if (p.t >= 1) {
        p.t = 0;
        if (p.stage === 'in') {
          p.stage = 'out';
          if (p.verdict === 'PASS') {
            stats.pass += 1;
          } else if (p.verdict === 'TX') {
            stats.tx += 1;
          } else {
            stats.drop += 1;
          }
        } else {
          // Only enter the ingress pipe if no other packet is currently on it
          const ingressBusy = packets.some((other) => other !== p && other.stage === 'in');
          if (!ingressBusy) {
            p.stage = 'in';
          }
          const r = Math.floor((tSec * 97 + stats.pass + stats.tx) % 4);
          const protos: readonly NetPacket['proto'][] = ['TCP', 'ICMP', 'UDP', 'BAD'];
          p.proto = protos[r] ?? 'TCP';
          p.verdict = p.proto === 'BAD' && strictDrop ? 'DROP' : p.proto === 'ICMP' ? 'TX' : 'PASS';
        }
      }
    }

    if (!ctx) {
      return;
    }

    const bg = ctx.createLinearGradient(0, 0, 0, DEMO_H);
    bg.addColorStop(0, '#051a14');
    bg.addColorStop(1, '#030b09');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, DEMO_W, DEMO_H);

    // Header
    ctx.fillStyle = '#6ee7b7';
    ctx.font = `700 10.5px ${MONO}`;
    ctx.textAlign = 'left';
    ctx.fillText('NIC DRIVER → EBPF/XDP HOOK (ZERO SK_BUFF)', 20, 24);
    ctx.textAlign = 'right';
    ctx.fillStyle = strictDrop ? '#f87171' : '#34d399';
    ctx.fillText(
      strictDrop ? 'POLICY: DROP BAD [CLICK]' : 'POLICY: PASS ALL [CLICK]',
      DEMO_W - 20,
      24,
    );

    // Strict 3-column layout:
    // Left NIC RX Box: x=20..124 | In-flight gap: 124..220 | Center xdp_prog(): x=220..364
    // Out-flight gap: 364..476 | Right Verdict Boxes: x=476..664
    const nicRect = { x: 20, y: 118, w: 104, h: 106 };
    const hookRect = { x: 222, y: 98, w: 146, h: 146 };
    const laneY = { PASS: 86, TX: 171, DROP: 256 } as const;
    const verdictCards: readonly {
      readonly key: 'PASS' | 'TX' | 'DROP';
      readonly title: string;
      readonly sub: string;
      readonly count: number;
      readonly color: string;
    }[] = [
      {
        key: 'PASS',
        title: 'XDP_PASS',
        sub: '→ Kernel Stack',
        count: stats.pass,
        color: '#34d399',
      },
      { key: 'TX', title: 'XDP_TX', sub: '→ Bounce NIC', count: stats.tx, color: '#2dd4bf' },
      {
        key: 'DROP',
        title: 'XDP_DROP',
        sub: '→ Wire Discard',
        count: stats.drop,
        color: '#f87171',
      },
    ];

    // Ingress conduit (NIC -> Hook)
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.42)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(nicRect.x + nicRect.w, 171);
    ctx.lineTo(hookRect.x, 171);
    ctx.stroke();

    // Egress curved conduits (Hook -> Verdict Cards)
    for (const vc of verdictCards) {
      const ty = laneY[vc.key];
      ctx.strokeStyle = `${vc.color}66`;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(hookRect.x + hookRect.w, 171);
      ctx.bezierCurveTo(418, 171, 424, ty, 476, ty);
      ctx.stroke();
    }

    // Left: NIC RX Ring card
    roundRect(ctx, nicRect.x, nicRect.y, nicRect.w, nicRect.h, 8);
    ctx.fillStyle = 'rgba(9, 25, 21, 0.96)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.45)';
    ctx.lineWidth = 1.3;
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.fillStyle = '#e2e8f0';
    ctx.font = `700 11px ${MONO}`;
    ctx.fillText('NIC RX', nicRect.x + nicRect.w / 2, nicRect.y + 24);
    ctx.fillStyle = '#94a3b8';
    ctx.font = `600 9px ${MONO}`;
    ctx.fillText('eth0 · 10GbE', nicRect.x + nicRect.w / 2, nicRect.y + 42);
    for (let r = 0; r < 4; r += 1) {
      const active = Math.floor(tSec * 7) % 4 === r;
      roundRect(ctx, nicRect.x + 14, nicRect.y + 54 + r * 11, nicRect.w - 28, 7, 2);
      ctx.fillStyle = active ? '#2dd4bf' : 'rgba(148, 163, 184, 0.22)';
      ctx.fill();
    }

    // Center: xdp_prog() eBPF Chip
    roundRect(ctx, hookRect.x, hookRect.y, hookRect.w, hookRect.h, 9);
    ctx.fillStyle = parseFlash ? 'rgba(45, 212, 191, 0.28)' : 'rgba(8, 28, 22, 0.98)';
    ctx.fill();
    ctx.strokeStyle = parseFlash ? '#5eead4' : '#34d399';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffffff';
    ctx.font = `700 13px ${MONO}`;
    ctx.fillText('xdp_prog()', hookRect.x + hookRect.w / 2, hookRect.y + 30);
    ctx.fillStyle = '#6ee7b7';
    ctx.font = `600 9.5px ${MONO}`;
    ctx.fillText('VERIFIER SAFE · C', hookRect.x + hookRect.w / 2, hookRect.y + 48);

    // Header byte strip inside chip (ETH | IPv6 | L4)
    const headers = ['ETH', 'IPv6', 'L4'];
    headers.forEach((h, i) => {
      const hx = hookRect.x + 12 + i * 42;
      roundRect(ctx, hx, hookRect.y + 64, 38, 28, 4);
      ctx.fillStyle = parseFlash ? 'rgba(94, 234, 212, 0.34)' : 'rgba(52, 211, 153, 0.16)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(110, 231, 183, 0.5)';
      ctx.stroke();
      ctx.fillStyle = '#ecfdf5';
      ctx.font = `700 9.5px ${MONO}`;
      ctx.fillText(h, hx + 19, hookRect.y + 81.5);
    });

    ctx.fillStyle = burst ? '#fde047' : '#5eead4';
    ctx.font = `700 12px ${MONO}`;
    ctx.fillText(`${burst ? '14.8' : '9.4'} Mpps`, hookRect.x + hookRect.w / 2, hookRect.y + 124);

    // Right: 3 Clean Dedicated Verdict Counter Boxes
    for (const vc of verdictCards) {
      const cy = laneY[vc.key];
      const rx = 476;
      const ry = cy - 30;
      roundRect(ctx, rx, ry, 188, 60, 7);
      ctx.fillStyle = 'rgba(7, 20, 17, 0.96)';
      ctx.fill();
      ctx.strokeStyle = `${vc.color}88`;
      ctx.lineWidth = 1.4;
      ctx.stroke();

      ctx.textAlign = 'left';
      ctx.fillStyle = vc.color;
      ctx.font = `700 11.5px ${MONO}`;
      ctx.fillText(vc.title, rx + 12, ry + 24);
      ctx.fillStyle = '#94a3b8';
      ctx.font = `500 9.5px ${MONO}`;
      ctx.fillText(vc.sub, rx + 12, ry + 44);

      ctx.textAlign = 'right';
      ctx.fillStyle = '#f1f5f9';
      ctx.font = `700 14px ${MONO}`;
      ctx.fillText(String(vc.count), rx + 176, ry + 34);
    }

    // In-flight packets strictly confined to the gaps between columns (ZERO text overlap!)
    for (const p of packets) {
      let px = 0;
      let py = 171;
      let col = '#e2e8f0';
      if (p.stage === 'in') {
        px = nicRect.x + nicRect.w + 18 + p.t * (hookRect.x - (nicRect.x + nicRect.w) - 36);
        py = 171;
      } else {
        const u = p.t;
        const x0 = hookRect.x + hookRect.w + 18;
        const x3 = 476 - 18;
        const ty = laneY[p.verdict];
        px = x0 + u * (x3 - x0);
        const ease = u * u * (3 - 2 * u);
        py = 171 + (ty - 171) * ease;
        col = p.verdict === 'PASS' ? '#34d399' : p.verdict === 'TX' ? '#2dd4bf' : '#f87171';
      }
      roundRect(ctx, px - 21, py - 11, 42, 22, 5);
      ctx.fillStyle = '#071310';
      ctx.fill();
      ctx.strokeStyle = col;
      ctx.lineWidth = 1.6;
      ctx.stroke();
      ctx.fillStyle = col;
      ctx.font = `700 9px ${MONO}`;
      ctx.textAlign = 'center';
      ctx.fillText(p.proto, px, py + 3.5);
    }

    // Footer
    ctx.textAlign = 'left';
    ctx.fillStyle = '#a7f3d0';
    ctx.font = `600 10px ${MONO}`;
    ctx.fillText('BPF_MAP_TYPE_PERCPU_ARRAY · bpffs PINNED · LIBBPF', 20, DEMO_H - 12);
  }

  function triggerMove(moveIndex: number): void {
    const tSec = lastTimeMs / 1000;
    if (moveIndex === 0) {
      parseFlashUntil = tSec + 1.4;
    } else {
      burstUntil = tSec + 2.0;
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
        strictDrop = !strictDrop;
      }
    },
    dispose(): void {
      /* nothing to release */
    },
  };
};
