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

// 1. Rust CPU Sim — Clean 4-Station CPU Assembly Line
interface StationDef {
  readonly label: string;
  readonly color: string;
  readonly icon: 'fetch' | 'decode' | 'run' | 'done';
}

const STATIONS: readonly StationDef[] = [
  { label: 'FETCH', color: '#38bdf8', icon: 'fetch' },
  { label: 'DECODE', color: '#a78bfa', icon: 'decode' },
  { label: 'RUN', color: '#fb923c', icon: 'run' },
  { label: 'DONE', color: '#4ade80', icon: 'done' },
];

const BLOCK_SPECS: readonly { readonly label: string; readonly color: string }[] = [
  { label: 'LOAD', color: '#38bdf8' },
  { label: 'ADD', color: '#fbbf24' },
  { label: 'CALC', color: '#fb923c' },
  { label: 'SAVE', color: '#4ade80' },
];

function drawStationIcon(
  ctx: CanvasRenderingContext2D,
  kind: StationDef['icon'],
  cx: number,
  cy: number,
  color: string,
): void {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = 2.4;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if (kind === 'fetch') {
    // Downward inbox arrow
    ctx.beginPath();
    ctx.moveTo(cx, cy - 12);
    ctx.lineTo(cx, cy + 7);
    ctx.moveTo(cx - 7, cy + 1);
    ctx.lineTo(cx, cy + 8);
    ctx.lineTo(cx + 7, cy + 1);
    ctx.moveTo(cx - 11, cy + 13);
    ctx.lineTo(cx + 11, cy + 13);
    ctx.stroke();
  } else if (kind === 'decode') {
    // Clean gear ring
    for (let i = 0; i < 6; i += 1) {
      const a = (i * Math.PI) / 3;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * 8, cy + Math.sin(a) * 8);
      ctx.lineTo(cx + Math.cos(a) * 13, cy + Math.sin(a) * 13);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.arc(cx, cy, 7.5, 0, Math.PI * 2);
    ctx.stroke();
  } else if (kind === 'run') {
    // Crisp lightning bolt
    ctx.beginPath();
    ctx.moveTo(cx + 3, cy - 14);
    ctx.lineTo(cx - 8, cy + 1);
    ctx.lineTo(cx + 1, cy + 1);
    ctx.lineTo(cx - 3, cy + 14);
    ctx.lineTo(cx + 8, cy - 1);
    ctx.lineTo(cx - 1, cy - 1);
    ctx.closePath();
    ctx.fill();
  } else {
    // Clean checkmark
    ctx.beginPath();
    ctx.moveTo(cx - 10, cy + 1);
    ctx.lineTo(cx - 3, cy + 8);
    ctx.lineTo(cx + 11, cy - 8);
    ctx.stroke();
  }
  ctx.restore();
}

export const createRustCpuSimSurface: DemoFactory = (): DemoSurface => {
  const { canvas, ctx } = createSurfaceCanvas();
  let lastTimeMs = 0;
  let conveyorPos = 0;
  let cycleCount = 8;
  let turboUntil = -10;
  let stepFlashUntil = -10;

  function draw(timeMs: number): void {
    const dt =
      lastTimeMs > 0 ? Math.min(0.06, Math.max(0.001, (timeMs - lastTimeMs) / 1000)) : 0.016;
    lastTimeMs = timeMs;
    const tSec = timeMs / 1000;
    const turbo = tSec < turboUntil;
    const stepFlash = tSec < stepFlashUntil;

    const prevInt = Math.floor(conveyorPos);
    conveyorPos += dt * (turbo ? 2.6 : 0.72);
    const nextInt = Math.floor(conveyorPos);
    if (nextInt > prevInt) {
      cycleCount += nextInt - prevInt;
    }

    if (!ctx) {
      return;
    }

    const bg = ctx.createLinearGradient(0, 0, 0, DEMO_H);
    bg.addColorStop(0, '#1c0d05');
    bg.addColorStop(1, '#0b0503');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, DEMO_W, DEMO_H);

    // Subtle warm center glow
    const glow = ctx.createRadialGradient(DEMO_W / 2, 168, 20, DEMO_W / 2, 168, 280);
    glow.addColorStop(0, turbo ? 'rgba(251, 191, 36, 0.2)' : 'rgba(234, 88, 12, 0.14)');
    glow.addColorStop(1, 'rgba(11, 5, 3, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, DEMO_W, DEMO_H);

    // Clean minimal top header
    ctx.textBaseline = 'alphabetic';
    ctx.textAlign = 'left';
    ctx.fillStyle = '#fed7aa';
    ctx.font = `700 13.5px ${MONO}`;
    ctx.fillText('CPU PIPELINE', 24, 34);

    ctx.textAlign = 'right';
    ctx.fillStyle = turbo ? '#fde047' : '#fbbf24';
    ctx.font = `700 14px ${MONO}`;
    ctx.fillText(
      turbo ? `TURBO · CYCLE ${cycleCount}` : `CYCLE ${String(cycleCount).padStart(2, '0')}`,
      DEMO_W - 24,
      34,
    );

    // Layout for 4 spacious assembly-line stations
    const stW = 140;
    const stH = 192;
    const gap = 24;
    const startX = (DEMO_W - (4 * stW + 3 * gap)) / 2;
    const stY = 86;
    const trackY = stY + 132;

    const stationCenterX = (i: number): number => startX + i * (stW + gap) + stW / 2;

    // Illuminated horizontal conveyor belt running through all 4 stations
    roundRect(ctx, 18, trackY - 11, DEMO_W - 36, 22, 11);
    ctx.fillStyle = 'rgba(251, 146, 60, 0.14)';
    ctx.fill();
    ctx.strokeStyle = turbo ? 'rgba(253, 224, 71, 0.55)' : 'rgba(251, 146, 60, 0.36)';
    ctx.lineWidth = 1.4;
    ctx.stroke();

    // Animated chevron ticks sliding right along the conveyor belt
    const beltShift = (conveyorPos * 36) % 28;
    ctx.strokeStyle = turbo ? 'rgba(253, 224, 71, 0.55)' : 'rgba(253, 186, 116, 0.34)';
    ctx.lineWidth = 2;
    for (let x = 26 + beltShift; x < DEMO_W - 30; x += 28) {
      ctx.beginPath();
      ctx.moveTo(x - 4, trackY - 5);
      ctx.lineTo(x + 2, trackY);
      ctx.lineTo(x - 4, trackY + 5);
      ctx.stroke();
    }

    // Draw the 4 big glowing stations
    STATIONS.forEach((st, idx) => {
      const x = startX + idx * (stW + gap);
      const pulse = 0.5 + 0.5 * Math.sin(tSec * (turbo ? 9 : 3.5) - idx * 1.2);

      roundRect(ctx, x, stY, stW, stH, 12);
      ctx.fillStyle = 'rgba(24, 12, 6, 0.9)';
      ctx.fill();
      ctx.strokeStyle = stepFlash ? '#fde047' : `${st.color}${pulse > 0.65 ? 'dd' : '77'}`;
      ctx.lineWidth = stepFlash ? 2.2 : 1.6;
      ctx.stroke();

      // Station icon + bold readable name at top
      drawStationIcon(ctx, st.icon, x + stW / 2, stY + 38, st.color);

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#fff7ed';
      ctx.font = `700 15px ${MONO}`;
      ctx.fillText(st.label, x + stW / 2, stY + 76);
    });

    // Golden shortcut handoff arc (RUN -> DECODE) pulsing when an instruction passes its result
    const handoffPulse = Math.max(0, Math.sin(conveyorPos * Math.PI * 2));
    if (handoffPulse > 0.25) {
      const xRun = stationCenterX(2);
      const xDec = stationCenterX(1);
      ctx.save();
      ctx.strokeStyle = `rgba(253, 224, 71, ${(handoffPulse * 0.9).toFixed(2)})`;
      ctx.lineWidth = 3;
      ctx.setLineDash([7, 5]);
      ctx.beginPath();
      ctx.moveTo(xRun, stY - 4);
      ctx.quadraticCurveTo((xRun + xDec) / 2, stY - 48, xDec, stY - 4);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.fillStyle = '#fde047';
      ctx.font = `700 12px ${MONO}`;
      ctx.textAlign = 'center';
      ctx.fillText('FAST HANDOFF', (xRun + xDec) / 2, stY - 26);
      ctx.restore();
    }

    // 4 Colorful Instruction Blocks continuously entering & gliding through all 4 stations!
    const stepFrac = conveyorPos % 1;
    const ease =
      stepFrac < 0.72 ? (stepFrac / 0.72) * (stepFrac / 0.72) * (3 - 2 * (stepFrac / 0.72)) : 1;
    const baseCycle = Math.floor(conveyorPos);

    for (let slot = -1; slot < 4; slot += 1) {
      const spec = BLOCK_SPECS[(baseCycle + 400 - slot) % BLOCK_SPECS.length] ?? BLOCK_SPECS[0]!;
      const progressPos = slot + ease;
      if (progressPos < -0.45 || progressPos > 3.75) {
        continue;
      }

      const bx = stationCenterX(0) + progressPos * (stW + gap);
      const fadeIn = progressPos < 0 ? Math.max(0, (progressPos + 0.45) / 0.45) : 1;
      const fadeOut = progressPos > 3.15 ? Math.max(0, 1 - (progressPos - 3.15) / 0.6) : 1;

      ctx.save();
      ctx.globalAlpha = fadeIn * fadeOut;
      const bw = 100;
      const bh = 46;
      roundRect(ctx, bx - bw / 2, trackY - bh / 2, bw, bh, 10);
      ctx.fillStyle = '#180c06';
      ctx.fill();
      ctx.strokeStyle = spec.color;
      ctx.lineWidth = 2.6;
      ctx.stroke();

      roundRect(ctx, bx - bw / 2 + 3, trackY - bh / 2 + 3, bw - 6, bh - 6, 7);
      ctx.fillStyle = `${spec.color}3c`;
      ctx.fill();

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#ffffff';
      ctx.font = `700 16px ${SANS}`;
      ctx.fillText(spec.label, bx, trackY + 1);
      ctx.restore();
    }
  }

  function triggerMove(moveIndex: number): void {
    const tSec = lastTimeMs / 1000;
    if (moveIndex === 0) {
      conveyorPos += 1;
      cycleCount += 1;
      stepFlashUntil = tSec + 0.5;
    } else {
      turboUntil = tSec + 2.2;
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
        triggerMove(0);
      }
    },
    dispose(): void {
      /* nothing to release */
    },
  };
};

// 2. MicroBench — Glowing Speedometer Gauge + 3 Plain-English Bottleneck Bars
interface AppProfile {
  readonly name: string;
  readonly speedPct: number;
  readonly bars: readonly {
    readonly label: string;
    readonly pct: number;
    readonly color: string;
  }[];
}

const APP_PROFILES: readonly AppProfile[] = [
  {
    name: 'SOCIAL APP',
    speedPct: 68,
    bars: [
      { label: 'Active Work', pct: 28, color: '#34d399' },
      { label: 'Loading Code', pct: 41, color: '#fbbf24' },
      { label: 'Waiting on RAM', pct: 31, color: '#fb923c' },
    ],
  },
  {
    name: 'VIDEO APP',
    speedPct: 89,
    bars: [
      { label: 'Active Work', pct: 46, color: '#34d399' },
      { label: 'Loading Code', pct: 21, color: '#fbbf24' },
      { label: 'Waiting on RAM', pct: 33, color: '#fb923c' },
    ],
  },
];

const TAB_A_RECT = { x: 24, y: 18, w: 148, h: 34 };
const TAB_B_RECT = { x: 184, y: 18, w: 148, h: 34 };

export const createMicroBenchSurface: DemoFactory = (): DemoSurface => {
  const { canvas, ctx } = createSurfaceCanvas();
  let lastTimeMs = 0;
  let profileIdx = 0;
  let smoothSpeed = 68;
  const smoothBars = [28, 41, 31];
  let pulseUntil = -10;

  function draw(timeMs: number): void {
    const dt =
      lastTimeMs > 0 ? Math.min(0.06, Math.max(0.001, (timeMs - lastTimeMs) / 1000)) : 0.016;
    lastTimeMs = timeMs;
    const tSec = timeMs / 1000;
    const prof = APP_PROFILES[profileIdx] ?? APP_PROFILES[0]!;
    const pulsing = tSec < pulseUntil;

    const lerp = Math.min(1, dt * 6);
    smoothSpeed += (prof.speedPct - smoothSpeed) * lerp;
    prof.bars.forEach((b, i) => {
      smoothBars[i] = (smoothBars[i] ?? b.pct) + (b.pct - (smoothBars[i] ?? b.pct)) * lerp;
    });

    if (!ctx) {
      return;
    }

    const bg = ctx.createLinearGradient(0, 0, 0, DEMO_H);
    bg.addColorStop(0, '#071d16');
    bg.addColorStop(1, '#040c0a');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, DEMO_W, DEMO_H);

    // Top-left 2 clean App Switcher Tabs
    [TAB_A_RECT, TAB_B_RECT].forEach((r, idx) => {
      const p = APP_PROFILES[idx]!;
      const active = idx === profileIdx;
      roundRect(ctx, r.x, r.y, r.w, r.h, 8);
      ctx.fillStyle = active ? 'rgba(16, 185, 129, 0.28)' : 'rgba(255, 255, 255, 0.05)';
      ctx.fill();
      ctx.strokeStyle = active ? '#6ee7b7' : 'rgba(52, 211, 153, 0.25)';
      ctx.lineWidth = active ? 1.8 : 1.1;
      ctx.stroke();

      ctx.fillStyle = active ? '#ffffff' : '#94a3b8';
      ctx.font = `700 13px ${MONO}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(p.name, r.x + r.w / 2, r.y + r.h / 2 + 0.5);
    });

    // Left Hero: Glowing Speedometer Arc Gauge
    const gx = 182;
    const gy = 204;
    const gr = 104;
    const startAng = Math.PI * 0.78;
    const sweepTotal = Math.PI * 1.44;
    const jitter = Math.sin(tSec * (pulsing ? 12 : 2.6)) * (pulsing ? 2.4 : 0.8);
    const livePct = Math.max(10, Math.min(99, smoothSpeed + jitter));
    const endAng = startAng + sweepTotal * (livePct / 100);

    // Gauge radial aura
    const aura = ctx.createRadialGradient(gx, gy, 16, gx, gy, gr + 26);
    aura.addColorStop(0, 'rgba(52, 211, 153, 0.2)');
    aura.addColorStop(1, 'rgba(4, 12, 10, 0)');
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.arc(gx, gy, gr + 26, 0, Math.PI * 2);
    ctx.fill();

    // Track arc
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.09)';
    ctx.lineWidth = 18;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(gx, gy, gr, startAng, startAng + sweepTotal);
    ctx.stroke();

    // Active speed arc
    const arcGrad = ctx.createLinearGradient(gx - gr, gy, gx + gr, gy);
    arcGrad.addColorStop(0, '#fbbf24');
    arcGrad.addColorStop(0.55, '#2dd4bf');
    arcGrad.addColorStop(1, '#34d399');
    ctx.strokeStyle = arcGrad;
    ctx.lineWidth = 18;
    ctx.beginPath();
    ctx.arc(gx, gy, gr, startAng, endAng);
    ctx.stroke();

    // Bright tip beacon on the speedometer arc
    const tipX = gx + Math.cos(endAng) * gr;
    const tipY = gy + Math.sin(endAng) * gr;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(tipX, tipY, 7, 0, Math.PI * 2);
    ctx.fill();

    // Center giant percentage readout
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffffff';
    ctx.font = `700 44px ${SANS}`;
    ctx.fillText(`${Math.round(livePct)}%`, gx, gy - 4);

    ctx.fillStyle = '#6ee7b7';
    ctx.font = `700 14.5px ${MONO}`;
    ctx.fillText('CPU SPEED', gx, gy + 36);

    // Right Zone: 3 Big Plain-English Bottleneck Bars
    const bx = 342;
    const bw = DEMO_W - bx - 28;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = '#a7f3d0';
    ctx.font = `700 14.5px ${MONO}`;
    ctx.fillText('WHERE CPU TIME GOES', bx, 84);

    prof.bars.forEach((bar, idx) => {
      const y = 114 + idx * 68;
      const val = smoothBars[idx] ?? bar.pct;

      ctx.textAlign = 'left';
      ctx.fillStyle = '#ecfdf5';
      ctx.font = `700 17px ${SANS}`;
      ctx.fillText(bar.label, bx, y);

      ctx.textAlign = 'right';
      ctx.fillStyle = bar.color;
      ctx.font = `700 16px ${MONO}`;
      ctx.fillText(`${Math.round(val)}%`, bx + bw, y);

      roundRect(ctx, bx, y + 12, bw, 24, 7);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.07)';
      ctx.fill();

      roundRect(ctx, bx, y + 12, Math.max(18, (bw * val) / 100), 24, 7);
      ctx.fillStyle = bar.color;
      ctx.fill();
    });
  }

  function triggerMove(moveIndex: number): void {
    const tSec = lastTimeMs / 1000;
    if (moveIndex === 0) {
      pulseUntil = tSec + 1.4;
    } else {
      profileIdx = (profileIdx + 1) % APP_PROFILES.length;
      pulseUntil = tSec + 0.8;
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
      if (inRect(x, y, TAB_A_RECT)) {
        profileIdx = 0;
      } else if (inRect(x, y, TAB_B_RECT)) {
        profileIdx = 1;
      } else {
        triggerMove(1);
      }
    },
    dispose(): void {
      /* nothing to release */
    },
  };
};

// 3. XDP Filter — Glowing Cyber Firewall Shield Blocking Bad Traffic
interface TrafficOrb {
  x: number;
  y: number;
  laneOffset: number;
  speed: number;
  bad: boolean;
  bounced: boolean;
  vx: number;
  vy: number;
  alpha: number;
}

interface Spark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
}

const SHIELD_X = 322;
const SHIELD_Y = 168;
const SHIELD_R = 64;

export const createXdpFilterSurface: DemoFactory = (): DemoSurface => {
  const { canvas, ctx } = createSurfaceCanvas();
  let lastTimeMs = 0;
  let shieldOn = true;
  let burstUntil = -10;
  let scanUntil = -10;
  let safeCount = 1420;
  let blockedCount = 284;
  let spawnAccum = 0;
  let seq = 0;

  const orbs: TrafficOrb[] = [
    {
      x: 96,
      y: 146,
      laneOffset: -22,
      speed: 165,
      bad: false,
      bounced: false,
      vx: 0,
      vy: 0,
      alpha: 1,
    },
    {
      x: 196,
      y: 192,
      laneOffset: 24,
      speed: 175,
      bad: true,
      bounced: false,
      vx: 0,
      vy: 0,
      alpha: 1,
    },
    {
      x: 438,
      y: 146,
      laneOffset: -22,
      speed: 175,
      bad: false,
      bounced: false,
      vx: 0,
      vy: 0,
      alpha: 1,
    },
    {
      x: 24,
      y: 168,
      laneOffset: 0,
      speed: 160,
      bad: false,
      bounced: false,
      vx: 0,
      vy: 0,
      alpha: 1,
    },
  ];
  const sparks: Spark[] = [];

  function spawnSparkBurst(x: number, y: number): void {
    for (let i = 0; i < 6; i += 1) {
      const ang = Math.PI * 0.65 + (i / 5) * Math.PI * 0.7;
      const spd = 70 + (i % 3) * 35;
      sparks.push({ x, y, vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd, age: 0 });
    }
  }

  function draw(timeMs: number): void {
    const dt =
      lastTimeMs > 0 ? Math.min(0.06, Math.max(0.001, (timeMs - lastTimeMs) / 1000)) : 0.016;
    lastTimeMs = timeMs;
    const tSec = timeMs / 1000;
    const burst = tSec < burstUntil;
    const scanning = tSec < scanUntil;

    spawnAccum += dt * (burst ? 4.8 : 2.1);
    if (spawnAccum >= 1 && orbs.length < 14) {
      spawnAccum = 0;
      seq += 1;
      const bad = seq % 3 === 0;
      const lanes = [-36, -12, 14, 36] as const;
      const laneOffset = lanes[seq % lanes.length] ?? 0;
      orbs.push({
        x: 16,
        y: SHIELD_Y + laneOffset,
        laneOffset,
        speed: (burst ? 260 : 168) + (seq % 3) * 18,
        bad,
        bounced: false,
        vx: 0,
        vy: 0,
        alpha: 1,
      });
    }

    for (let i = orbs.length - 1; i >= 0; i -= 1) {
      const o = orbs[i]!;
      if (o.bounced) {
        o.x += o.vx * dt;
        o.y += o.vy * dt;
        o.vy += 260 * dt;
        o.alpha = Math.max(0, o.alpha - dt * 1.9);
        if (o.alpha <= 0.02 || o.y > DEMO_H + 20) {
          orbs.splice(i, 1);
        }
        continue;
      }

      const prevX = o.x;
      o.x += o.speed * dt;
      // Gently funnel safe traffic toward the Safe portal on the right
      if (o.x > SHIELD_X + 20) {
        o.y += (118 - o.y) * Math.min(1, dt * 4.2);
      }

      if (prevX < SHIELD_X - SHIELD_R + 12 && o.x >= SHIELD_X - SHIELD_R + 12) {
        if (o.bad && shieldOn) {
          o.bounced = true;
          o.vx = -95;
          o.vy = o.laneOffset < 0 ? -90 : 70;
          blockedCount += 1;
          spawnSparkBurst(o.x, o.y);
        }
      }

      if (o.x >= 505) {
        safeCount += 1;
        orbs.splice(i, 1);
      }
    }

    for (let i = sparks.length - 1; i >= 0; i -= 1) {
      const s = sparks[i]!;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.age += dt;
      if (s.age > 0.5) {
        sparks.splice(i, 1);
      }
    }

    if (!ctx) {
      return;
    }

    const bg = ctx.createLinearGradient(0, 0, 0, DEMO_H);
    bg.addColorStop(0, '#051c15');
    bg.addColorStop(1, '#030b09');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, DEMO_W, DEMO_H);

    // Top clean toggle status
    ctx.textBaseline = 'alphabetic';
    ctx.textAlign = 'right';
    ctx.fillStyle = shieldOn ? '#34d399' : '#f87171';
    ctx.font = `700 14.5px ${MONO}`;
    ctx.fillText(shieldOn ? '● SHIELD ACTIVE' : '○ SHIELD OFF', DEMO_W - 24, 34);

    // Soft traffic stream lane guides
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.18)';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(20, SHIELD_Y);
    ctx.lineTo(SHIELD_X - SHIELD_R, SHIELD_Y);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(52, 211, 153, 0.32)';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(SHIELD_X + SHIELD_R, SHIELD_Y);
    ctx.bezierCurveTo(430, SHIELD_Y, 442, 118, 502, 118);
    ctx.stroke();

    // Center Hero: Big Glowing Hexagonal Cyber Shield
    const shieldColor = shieldOn ? (scanning ? '#99f6e4' : '#34d399') : '#64748b';
    const aura = ctx.createRadialGradient(SHIELD_X, SHIELD_Y, 16, SHIELD_X, SHIELD_Y, 116);
    aura.addColorStop(0, shieldOn ? 'rgba(52, 211, 153, 0.36)' : 'rgba(100, 116, 139, 0.12)');
    aura.addColorStop(1, 'rgba(3, 11, 9, 0)');
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.arc(SHIELD_X, SHIELD_Y, 116, 0, Math.PI * 2);
    ctx.fill();

    // Expanding scan ring when Move 0 triggers
    if (scanning) {
      const frac = 1 - (scanUntil - tSec) / 1.2;
      ctx.save();
      ctx.globalAlpha = Math.max(0, 1 - frac);
      ctx.strokeStyle = '#5eead4';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(SHIELD_X, SHIELD_Y, SHIELD_R + frac * 70, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Draw Hexagon Shield body
    ctx.beginPath();
    for (let i = 0; i < 6; i += 1) {
      const a = (i * Math.PI) / 3 - Math.PI / 6;
      const hx = SHIELD_X + Math.cos(a) * SHIELD_R;
      const hy = SHIELD_Y + Math.sin(a) * SHIELD_R;
      if (i === 0) {
        ctx.moveTo(hx, hy);
      } else {
        ctx.lineTo(hx, hy);
      }
    }
    ctx.closePath();
    ctx.fillStyle = shieldOn ? 'rgba(8, 34, 26, 0.96)' : 'rgba(15, 23, 30, 0.9)';
    ctx.fill();
    ctx.strokeStyle = shieldColor;
    ctx.lineWidth = shieldOn ? 3.4 : 2;
    ctx.stroke();

    // Classic shield emblem cleanly centered inside hexagon
    ctx.save();
    ctx.translate(SHIELD_X, SHIELD_Y);
    ctx.beginPath();
    ctx.moveTo(0, -28);
    ctx.lineTo(24, -18);
    ctx.lineTo(21, 8);
    ctx.quadraticCurveTo(0, 27, 0, 27);
    ctx.quadraticCurveTo(0, 27, -21, 8);
    ctx.lineTo(-24, -18);
    ctx.closePath();
    ctx.fillStyle = shieldOn ? 'rgba(52, 211, 153, 0.26)' : 'rgba(148, 163, 184, 0.14)';
    ctx.fill();
    ctx.strokeStyle = shieldColor;
    ctx.lineWidth = 2.8;
    ctx.stroke();
    ctx.restore();

    // Clean bold FIREWALL label clearly below the hexagon (zero overlap!)
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = shieldOn ? '#ecfdf5' : '#94a3b8';
    ctx.font = `700 15px ${MONO}`;
    ctx.fillText('FIREWALL', SHIELD_X, SHIELD_Y + SHIELD_R + 28);

    // Right side: ONLY 2 big, ultra-readable outcome counters (SAFE & BLOCKED)
    const drawCounterBox = (y: number, title: string, value: number, color: string): void => {
      const rx = 496;
      const rw = 166;
      const rh = 76;
      roundRect(ctx, rx, y, rw, rh, 12);
      ctx.fillStyle = 'rgba(8, 22, 18, 0.96)';
      ctx.fill();
      ctx.strokeStyle = `${color}aa`;
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = color;
      ctx.font = `700 13.5px ${MONO}`;
      ctx.fillText(title, rx + 16, y + 25);

      ctx.fillStyle = '#ffffff';
      ctx.font = `700 24px ${SANS}`;
      ctx.fillText(value.toLocaleString('en-US'), rx + 16, y + 53);
    };

    drawCounterBox(80, '✓ SAFE', safeCount, '#34d399');
    drawCounterBox(182, '✕ BLOCKED', blockedCount, '#f87171');

    // Draw flying traffic orbs (smooth emerald pills for safe, spiky red diamonds for bad)
    for (const o of orbs) {
      ctx.save();
      ctx.globalAlpha = o.alpha;
      if (o.bad) {
        ctx.translate(o.x, o.y);
        ctx.rotate(Math.PI / 4);
        roundRect(ctx, -9, -9, 18, 18, 3);
        ctx.fillStyle = '#ef4444';
        ctx.fill();
        ctx.strokeStyle = '#fecaca';
        ctx.lineWidth = 1.8;
        ctx.stroke();
      } else {
        const g = ctx.createRadialGradient(o.x, o.y, 2, o.x, o.y, 14);
        g.addColorStop(0, '#a7f3d0');
        g.addColorStop(0.55, '#34d399');
        g.addColorStop(1, 'rgba(52, 211, 153, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(o.x, o.y, 14, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#ecfdf5';
        ctx.beginPath();
        ctx.arc(o.x, o.y, 5.5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // Crisp red shield-deflection sparks
    for (const s of sparks) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, 1 - s.age / 0.5);
      ctx.fillStyle = '#fca5a5';
      ctx.beginPath();
      ctx.arc(s.x, s.y, 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  function triggerMove(moveIndex: number): void {
    const tSec = lastTimeMs / 1000;
    if (moveIndex === 0) {
      shieldOn = true;
      scanUntil = tSec + 1.2;
    } else {
      burstUntil = tSec + 2.1;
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
        shieldOn = !shieldOn;
      }
    },
    dispose(): void {
      /* nothing to release */
    },
  };
};
