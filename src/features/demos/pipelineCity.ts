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

interface BusPacket {
  route: 0 | 1 | 2 | 3;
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

interface UpgradeSlot {
  readonly id: 'cpu' | 'gpu' | 'ram';
  readonly label: string;
  readonly rect: { x: number; y: number; w: number; h: number };
}

const BOARD_X = 12;
const BOARD_Y = 12;
const BOARD_W = 456;
const BOARD_H = 310;

const HUD_X = 480;
const HUD_Y = 12;
const HUD_W = DEMO_W - HUD_X - 12;
const HUD_H = 310;

const JOB_RECT = { x: 26, y: 34, w: 84, h: 112 };
const PSU_RECT = { x: 26, y: 162, w: 84, h: 122 };
const RAM_RECT = { x: 136, y: 34, w: 134, h: 82 };
const CPU_RECT = { x: 136, y: 142, w: 134, h: 142 };
const GPU_RECT = { x: 300, y: 34, w: 154, h: 124 };
const FAN_BOX = { x: 300, y: 174, w: 154, h: 110 };
const FAN_CENTER = { x: 377, y: 229, r: 38 };

const UPGRADE_SLOTS: readonly UpgradeSlot[] = [
  { id: 'cpu', label: 'CPU CORES', rect: { x: HUD_X + 12, y: 154, w: HUD_W - 24, h: 36 } },
  { id: 'gpu', label: 'GPU WARPS', rect: { x: HUD_X + 12, y: 198, w: HUD_W - 24, h: 36 } },
  { id: 'ram', label: 'DDR5 BUS', rect: { x: HUD_X + 12, y: 242, w: HUD_W - 24, h: 36 } },
];

type RoutePoint = readonly [number, number];

const BUS_ROUTES: readonly (readonly RoutePoint[])[] = [
  // 0: Job Key -> RAM
  [
    [110, 74],
    [136, 74],
  ],
  // 1: RAM -> CPU
  [
    [203, 116],
    [203, 142],
  ],
  // 2: RAM -> GPU
  [
    [270, 74],
    [300, 74],
  ],
  // 3: CPU -> GPU
  [
    [270, 194],
    [285, 194],
    [285, 118],
    [300, 118],
  ],
];

function samplePolyline(pts: readonly RoutePoint[], t: number): RoutePoint {
  const clamped = Math.max(0, Math.min(1, t));
  if (pts.length <= 1) {
    return pts[0] ?? [0, 0];
  }
  let total = 0;
  const segLens: number[] = [];
  for (let i = 0; i < pts.length - 1; i += 1) {
    const a = pts[i]!;
    const b = pts[i + 1]!;
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    segLens.push(len);
    total += len;
  }
  let target = clamped * total;
  for (let i = 0; i < segLens.length; i += 1) {
    const segLen = segLens[i] ?? 0;
    const a = pts[i]!;
    const b = pts[i + 1]!;
    if (target <= segLen || i === segLens.length - 1) {
      const f = segLen > 0 ? target / segLen : 0;
      return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f];
    }
    target -= segLen;
  }
  return pts[pts.length - 1] ?? [0, 0];
}

export const createPipelineCitySurface: DemoFactory = (): DemoSurface => {
  const { canvas, ctx } = createSurfaceCanvas();
  let lastTimeMs = 0;
  let cash = 1280;
  let cpuTier = 2;
  let gpuTier = 2;
  let ramTier = 2;
  let overclockUntil = -10;
  let jobBurstUntil = -10;
  let hoverSlot: 'cpu' | 'gpu' | 'ram' | null = null;
  let fanAngle = 0;
  let spawnAccum = 0;

  const packets: BusPacket[] = [
    { route: 0, t: 0.35, speed: 0.85, color: '#fbbf24', value: 45 },
    { route: 1, t: 0.55, speed: 0.95, color: '#fb923c', value: 65 },
    { route: 2, t: 0.3, speed: 0.88, color: '#2dd4bf', value: 90 },
    { route: 3, t: 0.6, speed: 0.78, color: '#fde047', value: 115 },
  ];
  const pops: CashPop[] = [];

  function pushHudPop(text: string, color: string): void {
    if (pops.length >= 3) {
      pops.shift();
    }
    pops.push({
      x: HUD_X + HUD_W - 14,
      y: HUD_Y + 46,
      text,
      age: 0,
      color,
    });
  }

  function upgrade(slot: 'cpu' | 'gpu' | 'ram'): void {
    if (slot === 'cpu') {
      cpuTier = (cpuTier % 3) + 1;
      pushHudPop(`CPU MK.${cpuTier}`, '#fbbf24');
    } else if (slot === 'gpu') {
      gpuTier = (gpuTier % 3) + 1;
      pushHudPop(`GPU MK.${gpuTier}`, '#2dd4bf');
    } else {
      ramTier = (ramTier % 3) + 1;
      pushHudPop(`RAM MK.${ramTier}`, '#fb923c');
    }
  }

  function stepSim(dt: number, tSec: number): void {
    const overclock = tSec < overclockUntil;
    const jobBurst = tSec < jobBurstUntil;
    const speedMult = (overclock ? 2.1 : 1) * (0.78 + (cpuTier + gpuTier + ramTier) * 0.12);
    fanAngle += dt * (overclock ? 14 : 6.4);

    spawnAccum += dt * (jobBurst ? 4.4 : overclock ? 3.0 : 1.7);
    while (spawnAccum >= 1 && packets.length < 16) {
      spawnAccum -= 1;
      const route = (Math.floor(tSec * 13 + packets.length) % 4) as 0 | 1 | 2 | 3;
      const palette = ['#fbbf24', '#fb923c', '#2dd4bf', '#fde047'];
      packets.push({
        route,
        t: 0,
        speed: 0.65 + ((packets.length * 17) % 5) * 0.08,
        color: jobBurst ? '#fde047' : (palette[route] ?? '#fbbf24'),
        value: (35 + cpuTier * 20 + gpuTier * 28) * (jobBurst ? 2 : 1),
      });
    }

    for (let i = packets.length - 1; i >= 0; i -= 1) {
      const p = packets[i];
      if (!p) {
        continue;
      }
      p.t += dt * p.speed * speedMult;
      if (p.t >= 1) {
        cash += p.value;
        if (p.route === 3 || jobBurst) {
          pushHudPop(`+$${p.value}`, jobBurst ? '#fde047' : '#4ade80');
        }
        packets.splice(i, 1);
      }
    }

    for (let i = pops.length - 1; i >= 0; i -= 1) {
      const pop = pops[i];
      if (!pop) {
        continue;
      }
      pop.age += dt;
      pop.y -= dt * 18;
      if (pop.age > 0.95) {
        pops.splice(i, 1);
      }
    }
  }

  function draw(timeMs: number): void {
    const dt =
      lastTimeMs > 0 ? Math.min(0.06, Math.max(0.001, (timeMs - lastTimeMs) / 1000)) : 0.016;
    lastTimeMs = timeMs;
    const tSec = timeMs / 1000;
    stepSim(dt, tSec);

    if (!ctx) {
      return;
    }

    const overclock = tSec < overclockUntil;
    const jobBurst = tSec < jobBurstUntil;
    const load = Math.min(
      0.99,
      0.44 +
        (cpuTier + gpuTier) * 0.06 +
        (overclock ? 0.22 : 0) +
        (jobBurst ? 0.14 : 0) +
        Math.sin(tSec * 2.4) * 0.04,
    );
    const tempC = Math.round(48 + load * 39);
    const watts = Math.round(180 + load * 360);
    const ops = ((cpuTier * 1.4 + gpuTier * 2.2 + ramTier * 0.8) * (overclock ? 1.8 : 1)).toFixed(
      1,
    );

    // Rich dark obsidian-copper backdrop
    const bg = ctx.createLinearGradient(0, 0, DEMO_W, DEMO_H);
    bg.addColorStop(0, '#180c06');
    bg.addColorStop(0.55, '#110906');
    bg.addColorStop(1, '#080504');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, DEMO_W, DEMO_H);

    // Motherboard PCB Chassis
    roundRect(ctx, BOARD_X, BOARD_Y, BOARD_W, BOARD_H, 10);
    ctx.fillStyle = '#0e1310';
    ctx.fill();
    ctx.strokeStyle = overclock ? 'rgba(251, 191, 36, 0.78)' : 'rgba(234, 88, 12, 0.42)';
    ctx.lineWidth = overclock ? 1.8 : 1.3;
    ctx.stroke();

    ctx.save();
    roundRect(ctx, BOARD_X, BOARD_Y, BOARD_W, BOARD_H, 10);
    ctx.clip();

    // Fine PCB copper grid
    ctx.strokeStyle = 'rgba(251, 146, 60, 0.055)';
    ctx.lineWidth = 1;
    for (let x = BOARD_X + 18; x < BOARD_X + BOARD_W; x += 20) {
      ctx.beginPath();
      ctx.moveTo(x, BOARD_Y);
      ctx.lineTo(x, BOARD_Y + BOARD_H);
      ctx.stroke();
    }
    for (let y = BOARD_Y + 18; y < BOARD_Y + BOARD_H; y += 20) {
      ctx.beginPath();
      ctx.moveTo(BOARD_X, y);
      ctx.lineTo(BOARD_X + BOARD_W, y);
      ctx.stroke();
    }

    // Gold PCB corner mounting standoffs
    const screws: ReadonlyArray<readonly [number, number]> = [
      [BOARD_X + 10, BOARD_Y + 10],
      [BOARD_X + BOARD_W - 10, BOARD_Y + 10],
      [BOARD_X + 10, BOARD_Y + BOARD_H - 10],
      [BOARD_X + BOARD_W - 10, BOARD_Y + BOARD_H - 10],
    ];
    for (const [sx, sy] of screws) {
      ctx.fillStyle = '#c89b3c';
      ctx.beginPath();
      ctx.arc(sx, sy, 3.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#0e1310';
      ctx.beginPath();
      ctx.arc(sx, sy, 1.5, 0, Math.PI * 2);
      ctx.fill();
    }

    // Copper heatpipes connecting CPU & GPU to the Cooling Fan assembly
    ctx.strokeStyle = 'rgba(194, 112, 54, 0.52)';
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(CPU_RECT.x + CPU_RECT.w, 232);
    ctx.lineTo(FAN_BOX.x + 8, 232);
    ctx.moveTo(377, GPU_RECT.y + GPU_RECT.h);
    ctx.lineTo(377, FAN_BOX.y + 6);
    ctx.stroke();

    // Main PCB power rail (PSU -> CPU)
    ctx.strokeStyle = 'rgba(250, 204, 21, 0.25)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(PSU_RECT.x + PSU_RECT.w, 232);
    ctx.lineTo(CPU_RECT.x, 232);
    ctx.stroke();

    // Main copper data buses
    for (const route of BUS_ROUTES) {
      ctx.beginPath();
      route.forEach((pt, idx) => {
        if (idx === 0) {
          ctx.moveTo(pt[0], pt[1]);
        } else {
          ctx.lineTo(pt[0], pt[1]);
        }
      });
      ctx.strokeStyle = overclock ? 'rgba(251, 191, 36, 0.5)' : 'rgba(249, 115, 22, 0.34)';
      ctx.lineWidth = 4.5;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255, 237, 213, 0.3)';
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }

    // 1. Job Key Dock (top-left)
    roundRect(ctx, JOB_RECT.x, JOB_RECT.y, JOB_RECT.w, JOB_RECT.h, 7);
    ctx.fillStyle = jobBurst ? 'rgba(250, 204, 21, 0.22)' : 'rgba(26, 20, 14, 0.96)';
    ctx.fill();
    ctx.strokeStyle = jobBurst ? '#fde047' : '#f59e0b';
    ctx.lineWidth = jobBurst ? 1.9 : 1.3;
    ctx.stroke();
    ctx.fillStyle = jobBurst ? '#fef08a' : '#fbbf24';
    ctx.font = `700 10px ${MONO}`;
    ctx.textAlign = 'center';
    ctx.fillText('JOB KEY', JOB_RECT.x + JOB_RECT.w / 2, JOB_RECT.y + 20);
    ctx.fillStyle = '#f5f5f4';
    ctx.font = `600 9.5px ${MONO}`;
    ctx.fillText(
      jobBurst ? 'LLM TRAIN' : '3D RENDER',
      JOB_RECT.x + JOB_RECT.w / 2,
      JOB_RECT.y + 40,
    );
    for (let i = 0; i < 5; i += 1) {
      const fill = (tSec * (jobBurst ? 2.2 : 1.0) + i * 0.22) % 1;
      ctx.fillStyle = 'rgba(255,255,255,0.08)';
      ctx.fillRect(JOB_RECT.x + 10, JOB_RECT.y + 52 + i * 10, JOB_RECT.w - 20, 5);
      ctx.fillStyle = jobBurst ? '#fde047' : '#2dd4bf';
      ctx.fillRect(JOB_RECT.x + 10, JOB_RECT.y + 52 + i * 10, (JOB_RECT.w - 20) * fill, 5);
    }

    // 2. PSU / Power Delivery Unit (bottom-left — balances board cleanly)
    roundRect(ctx, PSU_RECT.x, PSU_RECT.y, PSU_RECT.w, PSU_RECT.h, 7);
    ctx.fillStyle = 'rgba(20, 17, 15, 0.96)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(251, 191, 36, 0.36)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.fillStyle = '#fde68a';
    ctx.font = `700 10px ${MONO}`;
    ctx.textAlign = 'center';
    ctx.fillText('PSU 650W', PSU_RECT.x + PSU_RECT.w / 2, PSU_RECT.y + 20);
    ctx.fillStyle = '#ffffff';
    ctx.font = `700 14px ${MONO}`;
    ctx.fillText(`${watts}W`, PSU_RECT.x + PSU_RECT.w / 2, PSU_RECT.y + 44);
    // Vertical power rail LED bar
    for (let b = 0; b < 6; b += 1) {
      const lit = (5 - b) / 6 < load;
      const by = PSU_RECT.y + 56 + b * 9;
      ctx.fillStyle = lit ? (b < 2 ? '#f97316' : '#4ade80') : 'rgba(255,255,255,0.08)';
      roundRect(ctx, PSU_RECT.x + 14, by, PSU_RECT.w - 28, 6, 2);
      ctx.fill();
    }

    // 3. DDR5 RAM Bank (top-center)
    roundRect(ctx, RAM_RECT.x, RAM_RECT.y, RAM_RECT.w, RAM_RECT.h, 7);
    ctx.fillStyle = hoverSlot === 'ram' ? 'rgba(251, 146, 60, 0.22)' : 'rgba(22, 17, 14, 0.96)';
    ctx.fill();
    ctx.strokeStyle = hoverSlot === 'ram' ? '#fdba74' : 'rgba(251, 146, 60, 0.58)';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.fillStyle = '#fed7aa';
    ctx.font = `700 10px ${MONO}`;
    ctx.textAlign = 'left';
    ctx.fillText(`DDR5 · MK.${ramTier}`, RAM_RECT.x + 10, RAM_RECT.y + 18);
    for (let s = 0; s < 4; s += 1) {
      const active = s < ramTier + 1;
      const sx = RAM_RECT.x + 12 + s * 29;
      roundRect(ctx, sx, RAM_RECT.y + 27, 22, 46, 3);
      ctx.fillStyle = active ? 'rgba(249, 115, 22, 0.24)' : 'rgba(255, 255, 255, 0.04)';
      ctx.fill();
      ctx.strokeStyle = active ? '#fb923c' : 'rgba(255, 255, 255, 0.14)';
      ctx.lineWidth = 1;
      ctx.stroke();
      if (active) {
        const barH = 12 + (Math.sin(tSec * 5 + s * 1.7) * 0.5 + 0.5) * 28;
        ctx.fillStyle = '#fb923c';
        ctx.fillRect(sx + 4, RAM_RECT.y + 70 - barH, 14, barH);
      }
    }

    // 4. CPU Socket (bottom-center)
    roundRect(ctx, CPU_RECT.x, CPU_RECT.y, CPU_RECT.w, CPU_RECT.h, 8);
    ctx.fillStyle = hoverSlot === 'cpu' ? 'rgba(251, 191, 36, 0.2)' : 'rgba(24, 15, 10, 0.96)';
    ctx.fill();
    ctx.strokeStyle = overclock || hoverSlot === 'cpu' ? '#fbbf24' : '#ea580c';
    ctx.lineWidth = overclock ? 2 : 1.5;
    ctx.stroke();
    ctx.fillStyle = '#fef3c7';
    ctx.font = `700 10.5px ${MONO}`;
    ctx.textAlign = 'left';
    ctx.fillText(`CPU · ${cpuTier * 2} CORES`, CPU_RECT.x + 10, CPU_RECT.y + 19);
    const stages = ['F', 'D', 'E', 'W'];
    const rows = cpuTier + 1;
    for (let r = 0; r < 4; r += 1) {
      const enabled = r < rows;
      for (let c = 0; c < 4; c += 1) {
        const cx = CPU_RECT.x + 10 + c * 29.5;
        const cy = CPU_RECT.y + 30 + r * 24;
        const wave = (Math.floor(tSec * (overclock ? 11 : 5.5)) + r) % 4 === c;
        roundRect(ctx, cx, cy, 25, 18, 3);
        ctx.fillStyle = !enabled
          ? 'rgba(255,255,255,0.03)'
          : wave
            ? overclock
              ? '#fbbf24'
              : '#ea580c'
            : 'rgba(234, 88, 12, 0.24)';
        ctx.fill();
        ctx.fillStyle = wave && enabled ? '#120804' : enabled ? '#fed7aa' : '#57534e';
        ctx.font = `700 9.5px ${MONO}`;
        ctx.textAlign = 'center';
        ctx.fillText(stages[c] ?? 'F', cx + 12.5, cy + 12.5);
      }
    }
    ctx.textAlign = 'left';
    ctx.fillStyle = '#a8a29e';
    ctx.font = `600 8.5px ${MONO}`;
    ctx.fillText(
      overclock ? '5.8 GHz BOOST' : '4.2 GHz NOMINAL',
      CPU_RECT.x + 10,
      CPU_RECT.y + CPU_RECT.h - 8,
    );

    // 5. GPU Warp Compute Card (top-right of PCB)
    roundRect(ctx, GPU_RECT.x, GPU_RECT.y, GPU_RECT.w, GPU_RECT.h, 8);
    ctx.fillStyle = hoverSlot === 'gpu' ? 'rgba(45, 212, 191, 0.18)' : 'rgba(11, 22, 24, 0.96)';
    ctx.fill();
    ctx.strokeStyle = jobBurst || hoverSlot === 'gpu' ? '#5eead4' : 'rgba(45, 212, 191, 0.65)';
    ctx.lineWidth = jobBurst ? 2 : 1.4;
    ctx.stroke();
    ctx.fillStyle = '#99f6e4';
    ctx.font = `700 10.5px ${MONO}`;
    ctx.textAlign = 'left';
    ctx.fillText(`GPU · ${gpuTier * 4} WARPS`, GPU_RECT.x + 10, GPU_RECT.y + 19);
    for (let gy = 0; gy < 4; gy += 1) {
      for (let gx = 0; gx < 6; gx += 1) {
        const idx = gy * 6 + gx;
        const activeWarp = idx < gpuTier * 8;
        const pulse = 0.5 + 0.5 * Math.sin(tSec * (jobBurst ? 14 : 6.5) + gx * 0.9 + gy * 1.4);
        const wx = GPU_RECT.x + 11 + gx * 22.5;
        const wy = GPU_RECT.y + 29 + gy * 21.5;
        roundRect(ctx, wx, wy, 18, 17, 3);
        ctx.fillStyle = activeWarp
          ? `rgba(45, 212, 191, ${0.2 + pulse * (jobBurst ? 0.78 : 0.58)})`
          : 'rgba(255,255,255,0.04)';
        ctx.fill();
      }
    }

    // 6. Thermal Cooling Assembly (bottom-right of PCB — true 1:1 circle!)
    roundRect(ctx, FAN_BOX.x, FAN_BOX.y, FAN_BOX.w, FAN_BOX.h, 8);
    ctx.fillStyle = 'rgba(18, 14, 12, 0.96)';
    ctx.fill();
    ctx.strokeStyle = tempC > 75 ? 'rgba(249, 115, 22, 0.65)' : 'rgba(251, 146, 60, 0.34)';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    ctx.fillStyle = '#fed7aa';
    ctx.font = `700 9.5px ${MONO}`;
    ctx.textAlign = 'left';
    ctx.fillText('COOLER', FAN_BOX.x + 10, FAN_BOX.y + 16);
    ctx.textAlign = 'right';
    ctx.fillStyle = tempC > 75 ? '#fb923c' : '#5eead4';
    ctx.fillText(`${tempC}°C`, FAN_BOX.x + FAN_BOX.w - 10, FAN_BOX.y + 16);

    ctx.save();
    ctx.translate(FAN_CENTER.x, FAN_CENTER.y + 7);
    ctx.fillStyle = '#120f0d';
    ctx.beginPath();
    ctx.arc(0, 0, FAN_CENTER.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = tempC > 75 ? '#f97316' : 'rgba(251, 146, 60, 0.55)';
    ctx.lineWidth = 1.8;
    ctx.stroke();
    ctx.rotate(fanAngle);
    for (let b = 0; b < 7; b += 1) {
      ctx.rotate((Math.PI * 2) / 7);
      ctx.fillStyle = overclock ? 'rgba(251, 191, 36, 0.72)' : 'rgba(251, 146, 60, 0.5)';
      ctx.beginPath();
      ctx.moveTo(5, -2.5);
      ctx.quadraticCurveTo(18, -9, FAN_CENTER.r - 5, -2);
      ctx.lineTo(FAN_CENTER.r - 7, 4.5);
      ctx.quadraticCurveTo(15, 3.5, 5, 2.5);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillStyle = '#29170d';
    ctx.beginPath();
    ctx.arc(0, 0, 9.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#fdba74';
    ctx.lineWidth = 1.3;
    ctx.stroke();
    ctx.restore();

    // Moving Bus Packets (strictly along clean PCB lanes)
    for (const p of packets) {
      const pt = samplePolyline(BUS_ROUTES[p.route] ?? [], p.t);
      const glow = ctx.createRadialGradient(pt[0], pt[1], 1, pt[0], pt[1], 8);
      glow.addColorStop(0, p.color);
      glow.addColorStop(1, 'rgba(251, 191, 36, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(pt[0], pt[1], 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(pt[0], pt[1], 2.5, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.fillStyle = 'rgba(254, 215, 170, 0.72)';
    ctx.font = `600 9.5px ${MONO}`;
    ctx.textAlign = 'left';
    ctx.fillText('CLICK ANY HARDWARE SLOT TO UPGRADE', BOARD_X + 22, BOARD_Y + BOARD_H - 9);
    ctx.restore();

    // Right Telemetry & Upgrades HUD
    roundRect(ctx, HUD_X, HUD_Y, HUD_W, HUD_H, 10);
    ctx.fillStyle = 'rgba(18, 12, 9, 0.94)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(251, 146, 60, 0.36)';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    ctx.textAlign = 'left';
    ctx.fillStyle = '#fdba74';
    ctx.font = `700 10px ${MONO}`;
    ctx.fillText('PIPELINE CITY', HUD_X + 12, HUD_Y + 22);

    ctx.fillStyle = '#4ade80';
    ctx.font = `700 22px ${SANS}`;
    ctx.fillText(`$${cash.toLocaleString('en-US')}`, HUD_X + 12, HUD_Y + 52);

    // Floating Cash Pops safely inside HUD right margin (zero board overlap!)
    for (const pop of pops) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, 1 - pop.age / 0.95);
      ctx.font = `700 10.5px ${MONO}`;
      ctx.textAlign = 'right';
      ctx.fillStyle = pop.color;
      ctx.fillText(pop.text, pop.x, pop.y);
      ctx.restore();
    }

    ctx.textAlign = 'left';
    ctx.fillStyle = '#d6d3d1';
    ctx.font = `600 10.5px ${MONO}`;
    ctx.fillText(`${ops} GOPS/s`, HUD_X + 12, HUD_Y + 74);

    // Load meter
    const meterW = HUD_W - 24;
    ctx.fillStyle = '#a8a29e';
    ctx.font = `600 9.5px ${MONO}`;
    ctx.fillText(`SYSTEM LOAD · ${Math.round(load * 100)}%`, HUD_X + 12, HUD_Y + 98);
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    roundRect(ctx, HUD_X + 12, HUD_Y + 105, meterW, 7, 3);
    ctx.fill();
    ctx.fillStyle = overclock ? '#fbbf24' : '#fb923c';
    roundRect(ctx, HUD_X + 12, HUD_Y + 105, meterW * load, 7, 3);
    ctx.fill();

    ctx.fillStyle = '#a8a29e';
    ctx.fillText('UPGRADE RIG', HUD_X + 12, HUD_Y + 138);

    for (const slot of UPGRADE_SLOTS) {
      const tier = slot.id === 'cpu' ? cpuTier : slot.id === 'gpu' ? gpuTier : ramTier;
      const hovered = hoverSlot === slot.id;
      roundRect(ctx, slot.rect.x, slot.rect.y, slot.rect.w, slot.rect.h, 6);
      ctx.fillStyle = hovered ? 'rgba(251, 146, 60, 0.22)' : 'rgba(255, 255, 255, 0.04)';
      ctx.fill();
      ctx.strokeStyle = hovered ? '#fbbf24' : 'rgba(251, 146, 60, 0.34)';
      ctx.lineWidth = hovered ? 1.5 : 1;
      ctx.stroke();

      ctx.fillStyle = '#fff7ed';
      ctx.font = `700 10px ${MONO}`;
      ctx.textAlign = 'left';
      ctx.fillText(slot.label, slot.rect.x + 9, slot.rect.y + 15);

      ctx.fillStyle = '#fbbf24';
      ctx.font = `600 9.5px ${MONO}`;
      ctx.fillText(`MK.${tier}  ▲`, slot.rect.x + 9, slot.rect.y + 29);

      for (let p = 0; p < 3; p += 1) {
        ctx.fillStyle = p < tier ? '#2dd4bf' : 'rgba(255,255,255,0.12)';
        ctx.fillRect(slot.rect.x + slot.rect.w - 36 + p * 10, slot.rect.y + 13, 7, 10);
      }
    }

    ctx.fillStyle = overclock ? '#fde047' : 'rgba(254, 215, 170, 0.6)';
    ctx.font = `600 9px ${MONO}`;
    ctx.textAlign = 'left';
    ctx.fillText(
      overclock ? '⚡ OVERCLOCK ACTIVE' : 'WEB WORKER · 60 HZ',
      HUD_X + 12,
      HUD_Y + HUD_H - 11,
    );
  }

  function triggerMove(moveIndex: number): void {
    const tSec = lastTimeMs / 1000;
    if (moveIndex === 0) {
      overclockUntil = tSec + 2.2;
      pushHudPop('OVERCLOCK!', '#fbbf24');
    } else {
      jobBurstUntil = tSec + 2.4;
      cash += 350;
      pushHudPop('+$350 JOB', '#fde047');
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
        hoverSlot = null;
        return;
      }
      let hit: 'cpu' | 'gpu' | 'ram' | null = null;
      if (inRect(x, y, CPU_RECT)) {
        hit = 'cpu';
      } else if (inRect(x, y, GPU_RECT)) {
        hit = 'gpu';
      } else if (inRect(x, y, RAM_RECT)) {
        hit = 'ram';
      } else {
        for (const slot of UPGRADE_SLOTS) {
          if (inRect(x, y, slot.rect)) {
            hit = slot.id;
            break;
          }
        }
      }
      hoverSlot = hit;
      if (kind === 'click') {
        if (hit) {
          upgrade(hit);
        } else if (inRect(x, y, JOB_RECT)) {
          triggerMove(1);
        }
      }
    },
    dispose(): void {
      /* nothing to release */
    },
  };
};
