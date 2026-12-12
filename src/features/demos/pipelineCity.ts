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

interface DataOrb {
  route: 0 | 1 | 2;
  t: number;
  speed: number;
  color: string;
  value: number;
}

interface CashPop {
  x: number;
  y: number;
  text: string;
  age: number;
  color: string;
}

const BOARD = { x: 18, y: 16, w: DEMO_W - 36, h: DEMO_H - 32 };

// Only 4 big, unmistakable, directly-clickable PC hardware pieces!
const CPU_RECT = { x: 44, y: 100, w: 174, h: 184 };
const RAM_RECT = { x: 268, y: 66, w: 148, h: 102 };
const GPU_RECT = { x: 462, y: 66, w: 178, h: 112 };
const FAN_CENTER = { x: 448, y: 244, r: 46 };

type Pt = readonly [number, number];

const TRACKS: readonly (readonly Pt[])[] = [
  // 0: CPU -> RAM (clean overhead corridor)
  [
    [131, 100],
    [131, 82],
    [268, 82],
  ],
  // 1: RAM -> GPU (short direct horizontal bridge)
  [
    [416, 118],
    [462, 118],
  ],
  // 2: CPU -> GPU (routed cleanly BELOW RAM so orbs never cross a module!)
  [
    [218, 194],
    [438, 194],
    [438, 152],
    [462, 152],
  ],
];

function sampleTrack(pts: readonly Pt[], t: number): Pt {
  const clamped = Math.max(0, Math.min(1, t));
  let total = 0;
  const lens: number[] = [];
  for (let i = 0; i < pts.length - 1; i += 1) {
    const a = pts[i]!;
    const b = pts[i + 1]!;
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    lens.push(len);
    total += len;
  }
  let target = clamped * total;
  for (let i = 0; i < lens.length; i += 1) {
    const seg = lens[i] ?? 0;
    const a = pts[i]!;
    const b = pts[i + 1]!;
    if (target <= seg || i === lens.length - 1) {
      const f = seg > 0 ? target / seg : 0;
      return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f];
    }
    target -= seg;
  }
  return pts[pts.length - 1] ?? [0, 0];
}

export const createPipelineCitySurface: DemoFactory = (): DemoSurface => {
  const { canvas, ctx } = createSurfaceCanvas();
  let lastTimeMs = 0;
  let cash = 1280;
  let cpuLv = 2;
  let ramLv = 2;
  let gpuLv = 2;
  let overclockUntil = -10;
  let jackpotUntil = -10;
  let hoverPart: 'cpu' | 'ram' | 'gpu' | null = null;
  let fanAngle = 0;
  let spawnAccum = 0;

  const orbs: DataOrb[] = [
    { route: 0, t: 0.35, speed: 0.72, color: '#fbbf24', value: 55 },
    { route: 1, t: 0.55, speed: 0.85, color: '#2dd4bf', value: 80 },
    { route: 2, t: 0.2, speed: 0.68, color: '#fb923c', value: 110 },
  ];
  const pops: CashPop[] = [];

  function pushPop(text: string, color: string): void {
    if (pops.length >= 3) {
      pops.shift();
    }
    pops.push({ x: DEMO_W - 44, y: 66, text, age: 0, color });
  }

  function upgrade(part: 'cpu' | 'ram' | 'gpu'): void {
    if (part === 'cpu') {
      cpuLv = (cpuLv % 3) + 1;
      pushPop(`CPU LV.${cpuLv}!`, '#fbbf24');
    } else if (part === 'ram') {
      ramLv = (ramLv % 3) + 1;
      pushPop(`RAM LV.${ramLv}!`, '#fb923c');
    } else {
      gpuLv = (gpuLv % 3) + 1;
      pushPop(`GPU LV.${gpuLv}!`, '#5eead4');
    }
  }

  function draw(timeMs: number): void {
    const dt =
      lastTimeMs > 0 ? Math.min(0.06, Math.max(0.001, (timeMs - lastTimeMs) / 1000)) : 0.016;
    lastTimeMs = timeMs;
    const tSec = timeMs / 1000;
    const overclock = tSec < overclockUntil;
    const jackpot = tSec < jackpotUntil;

    const speedMult = (overclock ? 2.1 : 1) * (0.75 + (cpuLv + ramLv + gpuLv) * 0.1);
    fanAngle += dt * (overclock ? 15 : 6.2);

    spawnAccum += dt * (jackpot ? 3.8 : overclock ? 2.6 : 1.4);
    if (spawnAccum >= 1 && orbs.length < 10) {
      spawnAccum = 0;
      const route = (Math.floor(tSec * 11 + orbs.length) % 3) as 0 | 1 | 2;
      const palette = ['#fbbf24', '#2dd4bf', '#fb923c'];
      orbs.push({
        route,
        t: 0,
        speed: 0.65 + route * 0.1,
        color: jackpot ? '#fde047' : (palette[route] ?? '#fbbf24'),
        value: (40 + cpuLv * 20 + gpuLv * 25) * (jackpot ? 2 : 1),
      });
    }

    for (let i = orbs.length - 1; i >= 0; i -= 1) {
      const o = orbs[i]!;
      o.t += dt * o.speed * speedMult;
      if (o.t >= 1) {
        cash += o.value;
        if (o.route === 2 || jackpot) {
          pushPop(`+$${o.value}`, jackpot ? '#fde047' : '#4ade80');
        }
        orbs.splice(i, 1);
      }
    }

    for (let i = pops.length - 1; i >= 0; i -= 1) {
      const p = pops[i]!;
      p.age += dt;
      p.y -= dt * 20;
      if (p.age > 0.9) {
        pops.splice(i, 1);
      }
    }

    if (!ctx) {
      return;
    }

    // Warm obsidian backdrop
    const bg = ctx.createLinearGradient(0, 0, DEMO_W, DEMO_H);
    bg.addColorStop(0, '#1a0c06');
    bg.addColorStop(1, '#090504');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, DEMO_W, DEMO_H);

    // Sleek full-canvas PC Motherboard PCB
    roundRect(ctx, BOARD.x, BOARD.y, BOARD.w, BOARD.h, 14);
    ctx.fillStyle = '#0e1411';
    ctx.fill();
    ctx.strokeStyle = overclock ? '#fbbf24' : 'rgba(234, 88, 12, 0.45)';
    ctx.lineWidth = overclock ? 2.4 : 1.6;
    ctx.stroke();

    // Gold PCB corner mounting screws
    for (const [sx, sy] of [
      [BOARD.x + 14, BOARD.y + 14],
      [BOARD.x + BOARD.w - 14, BOARD.y + 14],
      [BOARD.x + 14, BOARD.y + BOARD.h - 14],
      [BOARD.x + BOARD.w - 14, BOARD.y + BOARD.h - 14],
    ] as const) {
      ctx.fillStyle = '#d4a138';
      ctx.beginPath();
      ctx.arc(sx, sy, 4.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#0e1411';
      ctx.beginPath();
      ctx.arc(sx, sy, 1.8, 0, Math.PI * 2);
      ctx.fill();
    }

    // Top bar inside motherboard: Rig label (left) + Big Glowing Earnings Counter (right)
    ctx.textBaseline = 'alphabetic';
    ctx.textAlign = 'left';
    ctx.fillStyle = overclock ? '#fde047' : '#fdba74';
    ctx.font = `700 14px ${MONO}`;
    ctx.fillText(overclock ? '⚡ PC RIG · OVERCLOCK' : 'CUSTOM PC RIG', 48, 52);

    ctx.textAlign = 'right';
    ctx.fillStyle = '#4ade80';
    ctx.font = `700 24px ${SANS}`;
    ctx.fillText(`$${cash.toLocaleString('en-US')}`, DEMO_W - 44, 54);

    // Copper cooling heatpipe from CPU & GPU to the spinning Fan
    ctx.strokeStyle = 'rgba(217, 119, 6, 0.45)';
    ctx.lineWidth = 7;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(CPU_RECT.x + CPU_RECT.w, 242);
    ctx.lineTo(FAN_CENTER.x - FAN_CENTER.r, 242);
    ctx.moveTo(548, GPU_RECT.y + GPU_RECT.h);
    ctx.lineTo(548, 242);
    ctx.lineTo(FAN_CENTER.x + FAN_CENTER.r, 242);
    ctx.stroke();

    // Wide Illuminated Copper Data Highways
    for (const track of TRACKS) {
      ctx.beginPath();
      track.forEach((pt, idx) => {
        if (idx === 0) {
          ctx.moveTo(pt[0], pt[1]);
        } else {
          ctx.lineTo(pt[0], pt[1]);
        }
      });
      ctx.strokeStyle = overclock ? 'rgba(251, 191, 36, 0.55)' : 'rgba(249, 115, 22, 0.38)';
      ctx.lineWidth = 6;
      ctx.lineJoin = 'round';
      ctx.stroke();
    }

    // 1. CPU Socket (Left Hero)
    roundRect(ctx, CPU_RECT.x, CPU_RECT.y, CPU_RECT.w, CPU_RECT.h, 12);
    ctx.fillStyle = hoverPart === 'cpu' ? 'rgba(251, 191, 36, 0.2)' : 'rgba(26, 15, 10, 0.96)';
    ctx.fill();
    ctx.strokeStyle = overclock || hoverPart === 'cpu' ? '#fbbf24' : '#ea580c';
    ctx.lineWidth = 2.4;
    ctx.stroke();

    ctx.textAlign = 'left';
    ctx.fillStyle = '#fef3c7';
    ctx.font = `700 14px ${MONO}`;
    ctx.fillText(`CPU · LV.${cpuLv}`, CPU_RECT.x + 14, CPU_RECT.y + 26);

    // 2x2 Big Glowing CPU Core Tiles (no tiny letters!)
    for (let i = 0; i < 4; i += 1) {
      const col = i % 2;
      const row = Math.floor(i / 2);
      const cx = CPU_RECT.x + 16 + col * 72;
      const cy = CPU_RECT.y + 42 + row * 62;
      const enabled = i < cpuLv + 1;
      const wave = Math.floor(tSec * (overclock ? 9 : 4)) % 4 === i;
      roundRect(ctx, cx, cy, 62, 52, 8);
      ctx.fillStyle = !enabled
        ? 'rgba(255, 255, 255, 0.04)'
        : wave
          ? overclock
            ? '#fbbf24'
            : '#f97316'
          : 'rgba(234, 88, 12, 0.28)';
      ctx.fill();
      ctx.strokeStyle = enabled ? 'rgba(253, 186, 116, 0.55)' : 'rgba(255, 255, 255, 0.1)';
      ctx.lineWidth = 1.4;
      ctx.stroke();
    }

    // 2. RAM Bank (Top Center — 3 Tall Glowing Memory Sticks)
    roundRect(ctx, RAM_RECT.x, RAM_RECT.y, RAM_RECT.w, RAM_RECT.h, 12);
    ctx.fillStyle = hoverPart === 'ram' ? 'rgba(251, 146, 60, 0.2)' : 'rgba(22, 16, 13, 0.96)';
    ctx.fill();
    ctx.strokeStyle = hoverPart === 'ram' ? '#fdba74' : 'rgba(251, 146, 60, 0.55)';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.textAlign = 'left';
    ctx.fillStyle = '#fed7aa';
    ctx.font = `700 13.5px ${MONO}`;
    ctx.fillText(`RAM · LV.${ramLv}`, RAM_RECT.x + 14, RAM_RECT.y + 24);

    for (let s = 0; s < 3; s += 1) {
      const active = s < ramLv;
      const sx = RAM_RECT.x + 17 + s * 42;
      roundRect(ctx, sx, RAM_RECT.y + 34, 30, 56, 5);
      ctx.fillStyle = active ? 'rgba(249, 115, 22, 0.24)' : 'rgba(255, 255, 255, 0.04)';
      ctx.fill();
      ctx.strokeStyle = active ? '#fb923c' : 'rgba(255, 255, 255, 0.14)';
      ctx.stroke();
      if (active) {
        const barH = 16 + (Math.sin(tSec * 4.5 + s * 1.8) * 0.5 + 0.5) * 32;
        roundRect(ctx, sx + 5, RAM_RECT.y + 86 - barH, 20, barH, 3);
        ctx.fillStyle = '#fb923c';
        ctx.fill();
      }
    }

    // 3. GPU Card (Top Right — Sleek Electric-Teal Graphics Unit)
    roundRect(ctx, GPU_RECT.x, GPU_RECT.y, GPU_RECT.w, GPU_RECT.h, 12);
    ctx.fillStyle = hoverPart === 'gpu' ? 'rgba(45, 212, 191, 0.2)' : 'rgba(10, 23, 25, 0.96)';
    ctx.fill();
    ctx.strokeStyle = jackpot || hoverPart === 'gpu' ? '#5eead4' : '#2dd4bf';
    ctx.lineWidth = 2.2;
    ctx.stroke();

    ctx.textAlign = 'left';
    ctx.fillStyle = '#99f6e4';
    ctx.font = `700 13.5px ${MONO}`;
    ctx.fillText(`GPU · LV.${gpuLv}`, GPU_RECT.x + 14, GPU_RECT.y + 24);

    // 3 Big Glowing Teal Compute Bars
    for (let g = 0; g < 3; g += 1) {
      const enabled = g < gpuLv;
      const pulse = 0.5 + 0.5 * Math.sin(tSec * (jackpot ? 10 : 5) + g * 1.6);
      const gy = GPU_RECT.y + 34 + g * 23;
      roundRect(ctx, GPU_RECT.x + 14, gy, GPU_RECT.w - 28, 16, 5);
      ctx.fillStyle = enabled
        ? `rgba(45, 212, 191, ${(0.28 + pulse * 0.55).toFixed(2)})`
        : 'rgba(255, 255, 255, 0.05)';
      ctx.fill();
    }

    // 4. Big Spinning Illuminated Cooling Fan (Bottom Center-Right)
    ctx.save();
    ctx.translate(FAN_CENTER.x, FAN_CENTER.y);
    ctx.fillStyle = '#120e0c';
    ctx.beginPath();
    ctx.arc(0, 0, FAN_CENTER.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = overclock ? '#fde047' : 'rgba(251, 146, 60, 0.65)';
    ctx.lineWidth = 2.6;
    ctx.stroke();

    ctx.rotate(fanAngle);
    for (let b = 0; b < 7; b += 1) {
      ctx.rotate((Math.PI * 2) / 7);
      ctx.fillStyle = overclock ? 'rgba(253, 224, 71, 0.78)' : 'rgba(251, 146, 60, 0.56)';
      ctx.beginPath();
      ctx.moveTo(6, -3);
      ctx.quadraticCurveTo(22, -11, FAN_CENTER.r - 6, -2.5);
      ctx.lineTo(FAN_CENTER.r - 8, 5.5);
      ctx.quadraticCurveTo(18, 4.5, 6, 3);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillStyle = '#29170d';
    ctx.beginPath();
    ctx.arc(0, 0, 12, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#fdba74';
    ctx.lineWidth = 1.8;
    ctx.stroke();
    ctx.restore();

    // Glowing Data Orbs zooming smoothly along PCB tracks
    for (const o of orbs) {
      const pt = sampleTrack(TRACKS[o.route] ?? [], o.t);
      const glow = ctx.createRadialGradient(pt[0], pt[1], 1.5, pt[0], pt[1], 11);
      glow.addColorStop(0, o.color);
      glow.addColorStop(1, 'rgba(251, 191, 36, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(pt[0], pt[1], 11, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(pt[0], pt[1], 3.5, 0, Math.PI * 2);
      ctx.fill();
    }

    // Floating cash gain pops cleanly under top-right balance
    for (const p of pops) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, 1 - p.age / 0.9);
      ctx.font = `700 13px ${MONO}`;
      ctx.textAlign = 'right';
      ctx.fillStyle = p.color;
      ctx.fillText(p.text, p.x, p.y);
      ctx.restore();
    }
  }

  function triggerMove(moveIndex: number): void {
    const tSec = lastTimeMs / 1000;
    if (moveIndex === 0) {
      overclockUntil = tSec + 2.2;
      pushPop('OVERCLOCK!', '#fde047');
    } else {
      jackpotUntil = tSec + 2.2;
      cash += 350;
      pushPop('+$350 JOB!', '#fde047');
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
        hoverPart = null;
        return;
      }
      let hit: 'cpu' | 'ram' | 'gpu' | null = null;
      if (inRect(x, y, CPU_RECT)) {
        hit = 'cpu';
      } else if (inRect(x, y, RAM_RECT)) {
        hit = 'ram';
      } else if (inRect(x, y, GPU_RECT)) {
        hit = 'gpu';
      }
      hoverPart = hit;
      if (kind === 'click') {
        if (hit) {
          upgrade(hit);
        } else {
          triggerMove(0);
        }
      }
    },
    dispose(): void {
      /* nothing to release */
    },
  };
};
