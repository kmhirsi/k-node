import {
  DEMO_H,
  DEMO_W,
  type DemoFactory,
  type DemoSurface,
  MONO,
  type PointerKind,
  createSurfaceCanvas,
} from './surface';

interface Brick {
  readonly x: number;
  readonly y: number;
  readonly color: string;
  readonly label?: string;
  readonly conf?: number;
  readonly spotted?: boolean;
}

export interface RobotArenaState {
  readonly botX: number;
  readonly botY: number;
  readonly angle: number;
  readonly bricks: readonly Brick[];
  readonly collected: number;
}

interface WallSeg {
  readonly x1: number;
  readonly y1: number;
  readonly x2: number;
  readonly y2: number;
}

interface LidarHit {
  readonly x: number;
  readonly y: number;
  strength: number;
  lastHitMs: number;
}

interface PickupFlash {
  readonly x: number;
  readonly y: number;
  readonly color: string;
  readonly startMs: number;
}

const ARENA_X = 10;
const ARENA_Y = 8;
const ARENA_W = 424;
const ARENA_H = 298;
const FOOTER_Y = 312;

const CAM_X = 446;
const CAM_Y = 8;
const CAM_W = DEMO_W - CAM_X - 10;
const CAM_H = 216;

const TELEM_Y = 234;
const TELEM_H = 72;

const LIDAR_RANGE = 152;
const CAM_FOV_HALF = 0.54; // ~31 deg half-angle
const CAM_RANGE = 185;
const HIT_CELL_PX = 5;

const BRICK_PRESETS = [
  { color: '#ef4444', label: 'brick_2x4', conf: 0.96 },
  { color: '#facc15', label: 'brick_2x2', conf: 0.94 },
  { color: '#3b82f6', label: 'plate_2x3', conf: 0.92 },
  { color: '#22c55e', label: 'brick_2x4', conf: 0.95 },
] as const;

/** Hidden ground-truth walls forming rooms, corridors, doorways, and alcoves. */
const ARENA_WALLS: readonly WallSeg[] = [
  // Outer perimeter
  { x1: 18, y1: 16, x2: 426, y2: 16 },
  { x1: 426, y1: 16, x2: 426, y2: 298 },
  { x1: 426, y1: 298, x2: 18, y2: 298 },
  { x1: 18, y1: 298, x2: 18, y2: 16 },
  // NW Base-room partition wall (leaves wide south doorway y: 126..216)
  { x1: 152, y1: 16, x2: 152, y2: 126 },
  // SW Alcove divider wall (forms south-west dead-end room with eastern entry)
  { x1: 18, y1: 216, x2: 112, y2: 216 },
  // East-center T-corridor walls (separates central hub from NE & SE rooms)
  { x1: 278, y1: 104, x2: 278, y2: 216 },
  { x1: 278, y1: 160, x2: 348, y2: 160 },
];

const TOTAL_WALL_CELLS = 290;
const BOT_CLEARANCE = 20;
const WALL_REPEL_DIST = 36;
const MAX_CARRY = 10;
const BASE_POS = { x: 74, y: 74 } as const;
const PICK_DURATION_MS = 540;
const UNLOAD_DURATION_MS = 680;
const BACKUP_DURATION_MS = 420;

interface NavNode {
  readonly x: number;
  readonly y: number;
}

/** Room & doorway navigation graph (every edge is guaranteed clear of walls). */
const NAV_NODES: readonly NavNode[] = [
  { x: 74, y: 74 }, // 0: NW Base Room
  { x: 84, y: 168 }, // 1: West Hallway
  { x: 68, y: 256 }, // 2: SW Alcove
  { x: 162, y: 256 }, // 3: South-West Junction
  { x: 214, y: 168 }, // 4: Central Hub
  { x: 218, y: 62 }, // 5: North Corridor
  { x: 356, y: 68 }, // 6: NE Room
  { x: 388, y: 160 }, // 7: East Passage
  { x: 348, y: 256 }, // 8: SE Room
];

const NAV_ADJ: readonly (readonly number[])[] = [
  [1], // 0: Base -> West Hall
  [0, 3, 4], // 1: West Hall -> Base, SW Junction, Central Hub
  [3], // 2: SW Alcove -> SW Junction
  [1, 2, 4, 8], // 3: SW Junction -> West Hall, SW Alcove, Central Hub, SE Room
  [1, 3, 5], // 4: Central Hub -> West Hall, SW Junction, North Corridor
  [4, 6], // 5: North Corridor -> Central Hub, NE Room
  [5, 7], // 6: NE Room -> North Corridor, East Passage
  [6, 8], // 7: East Passage -> NE Room, SE Room
  [3, 7], // 8: SE Room -> SW Junction, East Passage
];

function findNearestNavNode(x: number, y: number): number {
  let bestIdx = 0;
  let bestScore = Number.POSITIVE_INFINITY;
  for (let i = 0; i < NAV_NODES.length; i++) {
    const n = NAV_NODES[i];
    if (!n) {
      continue;
    }
    const d = Math.hypot(n.x - x, n.y - y);
    const penalty = segmentBlocksLine(x, y, n.x, n.y) ? 260 : 0;
    if (d + penalty < bestScore) {
      bestScore = d + penalty;
      bestIdx = i;
    }
  }
  return bestIdx;
}

function findNavPath(startIdx: number, goalIdx: number): number[] {
  if (startIdx === goalIdx) {
    return [goalIdx];
  }
  const visited = new Set<number>([startIdx]);
  const parent = new Map<number, number>();
  const queue: number[] = [startIdx];

  while (queue.length > 0) {
    const curr = queue.shift();
    if (curr === undefined) {
      break;
    }
    if (curr === goalIdx) {
      const path: number[] = [];
      let step: number | undefined = goalIdx;
      while (step !== undefined && step !== startIdx) {
        path.push(step);
        step = parent.get(step);
      }
      path.reverse();
      return path;
    }
    const neighbors = NAV_ADJ[curr] ?? [];
    for (const next of neighbors) {
      if (!visited.has(next)) {
        visited.add(next);
        parent.set(next, curr);
        queue.push(next);
      }
    }
  }
  return [goalIdx];
}

export function stepRobotArena(state: RobotArenaState, stepPx = 2.1): RobotArenaState {
  let nearest: Brick | null = null;
  let bestDist = Number.POSITIVE_INFINITY;

  for (const brick of state.bricks) {
    const d = Math.hypot(brick.x - state.botX, brick.y - state.botY);
    if (d < bestDist) {
      bestDist = d;
      nearest = brick;
    }
  }

  if (!nearest) {
    return state;
  }

  const angle = Math.atan2(nearest.y - state.botY, nearest.x - state.botX);
  if (bestDist <= 6) {
    return {
      botX: nearest.x,
      botY: nearest.y,
      angle,
      bricks: state.bricks.filter((b) => b !== nearest),
      collected: state.collected + 1,
    };
  }

  return {
    botX: state.botX + Math.cos(angle) * stepPx,
    botY: state.botY + Math.sin(angle) * stepPx,
    angle,
    bricks: state.bricks,
    collected: state.collected,
  };
}

function wrapAngle(a: number): number {
  let res = a;
  while (res > Math.PI) {
    res -= Math.PI * 2;
  }
  while (res < -Math.PI) {
    res += Math.PI * 2;
  }
  return res;
}

function rayIntersectSegment(
  ox: number,
  oy: number,
  dx: number,
  dy: number,
  seg: WallSeg,
  maxDist: number,
): number | null {
  const sx = seg.x2 - seg.x1;
  const sy = seg.y2 - seg.y1;
  const denom = dx * sy - dy * sx;
  if (Math.abs(denom) < 1e-6) {
    return null;
  }
  const qpx = seg.x1 - ox;
  const qpy = seg.y1 - oy;
  const t = (qpx * sy - qpy * sx) / denom;
  const u = (qpx * dy - qpy * dx) / denom;
  if (t >= 0 && t <= maxDist && u >= 0 && u <= 1) {
    return t;
  }
  return null;
}

function castLidarRay(
  ox: number,
  oy: number,
  angle: number,
  maxDist: number,
): { dist: number; hit: boolean; hx: number; hy: number } {
  const dx = Math.cos(angle);
  const dy = Math.sin(angle);
  let best = maxDist;
  let hit = false;
  for (const seg of ARENA_WALLS) {
    const t = rayIntersectSegment(ox, oy, dx, dy, seg, best);
    if (t !== null && t < best) {
      best = t;
      hit = true;
    }
  }
  return {
    dist: best,
    hit,
    hx: ox + dx * best,
    hy: oy + dy * best,
  };
}

function segmentBlocksLine(x1: number, y1: number, x2: number, y2: number): boolean {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy);
  if (len < 1e-3) {
    return false;
  }
  const ux = dx / len;
  const uy = dy / len;
  for (const seg of ARENA_WALLS) {
    const t = rayIntersectSegment(x1, y1, ux, uy, seg, len - 2);
    if (t !== null && t > 2) {
      return true;
    }
  }
  return false;
}

function closestPointOnSegment(
  px: number,
  py: number,
  seg: WallSeg,
): { cx: number; cy: number; dist: number } {
  const vx = seg.x2 - seg.x1;
  const vy = seg.y2 - seg.y1;
  const wx = px - seg.x1;
  const wy = py - seg.y1;
  const lenSq = vx * vx + vy * vy;
  const t = lenSq > 0 ? Math.max(0, Math.min(1, (wx * vx + wy * vy) / lenSq)) : 0;
  const cx = seg.x1 + t * vx;
  const cy = seg.y1 + t * vy;
  return { cx, cy, dist: Math.hypot(px - cx, py - cy) };
}

function computeWallRepulsion(x: number, y: number, radius: number): { rx: number; ry: number } {
  let rx = 0;
  let ry = 0;
  for (const seg of ARENA_WALLS) {
    const { cx, cy, dist } = closestPointOnSegment(x, y, seg);
    if (dist < radius && dist > 1e-3) {
      const strength = ((radius - dist) / radius) ** 2 * 2.4;
      rx += ((x - cx) / dist) * strength;
      ry += ((y - cy) / dist) * strength;
    }
  }
  return { rx, ry };
}

function isPointClearOfWalls(x: number, y: number, clearance: number): boolean {
  if (x < 18 + clearance || x > 426 - clearance || y < 16 + clearance || y > 298 - clearance) {
    return false;
  }
  for (const seg of ARENA_WALLS) {
    if (closestPointOnSegment(x, y, seg).dist < clearance) {
      return false;
    }
  }
  return true;
}

function createInitialBricks(): Brick[] {
  const spots: readonly { readonly x: number; readonly y: number }[] = [
    { x: 96, y: 162 },
    { x: 64, y: 256 },
    { x: 172, y: 258 },
    { x: 216, y: 174 },
    { x: 218, y: 64 },
    { x: 344, y: 64 },
    { x: 386, y: 122 },
    { x: 384, y: 214 },
    { x: 322, y: 258 },
    { x: 238, y: 112 },
  ];
  return spots.map((pt, idx) => {
    const preset = BRICK_PRESETS[idx % BRICK_PRESETS.length] ?? BRICK_PRESETS[0];
    return {
      x: pt.x,
      y: pt.y,
      color: preset.color,
      label: preset.label,
      conf: preset.conf,
      spotted: false,
    };
  });
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

function drawBackdrop(ctx: CanvasRenderingContext2D): void {
  const bg = ctx.createLinearGradient(0, 0, DEMO_W, DEMO_H);
  bg.addColorStop(0, '#1a0b05');
  bg.addColorStop(0.55, '#120804');
  bg.addColorStop(1, '#0b0503');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, DEMO_W, DEMO_H);

  // Warm robotics radial aura
  const glow = ctx.createRadialGradient(210, 150, 12, 210, 150, 290);
  glow.addColorStop(0, 'rgba(212, 90, 30, 0.14)');
  glow.addColorStop(1, 'rgba(212, 90, 30, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, DEMO_W, DEMO_H);
}

function drawTopDownBrick(
  ctx: CanvasRenderingContext2D,
  brick: Brick,
  inFov: boolean,
  isTarget: boolean,
  scanPulse: number,
): void {
  const bw = 16;
  const bh = 10;
  const alpha = inFov || brick.spotted || scanPulse > 0.08 ? 1 : 0.45;

  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = brick.color;
  drawRoundedRect(ctx, brick.x - bw / 2, brick.y - bh / 2, bw, bh, 2);
  ctx.fill();

  // Lego studs (2x2 look)
  ctx.fillStyle = 'rgba(255, 255, 255, 0.34)';
  for (const sx of [-4, 4]) {
    for (const sy of [-2.2, 2.2]) {
      ctx.beginPath();
      ctx.arc(brick.x + sx, brick.y + sy, 1.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();

  // YOLO detection reticle on floor once spotted or scanned
  if (inFov || scanPulse > 0.15) {
    const pad = isTarget ? 13 : 11;
    const stroke = isTarget ? '#fed7aa' : '#4ade80';
    ctx.save();
    ctx.strokeStyle = stroke;
    ctx.lineWidth = isTarget ? 1.8 : 1.3;
    const x0 = brick.x - pad;
    const y0 = brick.y - pad + 2;
    const w = pad * 2;
    const h = (pad - 2) * 2;
    const c = 5;

    ctx.beginPath();
    // 4 crisp YOLO corners
    ctx.moveTo(x0, y0 + c);
    ctx.lineTo(x0, y0);
    ctx.lineTo(x0 + c, y0);
    ctx.moveTo(x0 + w - c, y0);
    ctx.lineTo(x0 + w, y0);
    ctx.lineTo(x0 + w, y0 + c);
    ctx.moveTo(x0 + w, y0 + h - c);
    ctx.lineTo(x0 + w, y0 + h);
    ctx.lineTo(x0 + w - c, y0 + h);
    ctx.moveTo(x0 + c, y0 + h);
    ctx.lineTo(x0, y0 + h);
    ctx.lineTo(x0, y0 + h - c);
    ctx.stroke();

    if (isTarget || scanPulse > 0.25) {
      const conf = Math.round((brick.conf ?? 0.94) * 100);
      ctx.fillStyle = isTarget ? 'rgba(212, 90, 30, 0.92)' : 'rgba(22, 163, 74, 0.88)';
      ctx.fillRect(x0, y0 - 11, 34, 10);
      ctx.fillStyle = '#fff7ed';
      ctx.font = `600 8px ${MONO}`;
      ctx.textAlign = 'left';
      ctx.fillText(`${conf}%`, x0 + 3, y0 - 3);
    }
    ctx.restore();
  }
}

function drawCameraView(
  ctx: CanvasRenderingContext2D,
  state: RobotArenaState,
  targetBrick: Brick | null,
  hits: Map<string, LidarHit>,
  scanPulse: number,
  sweepBoost: number,
): void {
  ctx.save();
  drawRoundedRect(ctx, CAM_X, CAM_Y, CAM_W, CAM_H, 8);
  ctx.fillStyle = '#0e0704';
  ctx.fill();
  ctx.clip();

  const horizonY = CAM_Y + 66;

  // Dark warm sky / upper wall band
  const upperGrad = ctx.createLinearGradient(0, CAM_Y, 0, horizonY);
  upperGrad.addColorStop(0, '#160904');
  upperGrad.addColorStop(1, '#261008');
  ctx.fillStyle = upperGrad;
  ctx.fillRect(CAM_X, CAM_Y, CAM_W, horizonY - CAM_Y);

  // Floor perspective plane
  const floorGrad = ctx.createLinearGradient(0, horizonY, 0, CAM_Y + CAM_H);
  floorGrad.addColorStop(0, '#1c0c06');
  floorGrad.addColorStop(1, '#0c0503');
  ctx.fillStyle = floorGrad;
  ctx.fillRect(CAM_X, horizonY, CAM_W, CAM_Y + CAM_H - horizonY);

  // Perspective floor grid lines
  ctx.strokeStyle = 'rgba(251, 146, 60, 0.14)';
  ctx.lineWidth = 1;
  const cx = CAM_X + CAM_W / 2;
  for (let i = -4; i <= 4; i++) {
    ctx.beginPath();
    ctx.moveTo(cx + i * 10, horizonY);
    ctx.lineTo(cx + i * 48, CAM_Y + CAM_H);
    ctx.stroke();
  }
  for (let row = 1; row <= 5; row++) {
    const t = (row / 5) * (row / 5);
    const y = horizonY + t * (CAM_Y + CAM_H - horizonY);
    ctx.beginPath();
    ctx.moveTo(CAM_X, y);
    ctx.lineTo(CAM_X + CAM_W, y);
    ctx.stroke();
  }

  // Project discovered LiDAR wall points that fall in camera FOV as subtle amber horizon pillars
  for (const hit of hits.values()) {
    const dx = hit.x - state.botX;
    const dy = hit.y - state.botY;
    const dist = Math.hypot(dx, dy);
    if (dist < 16 || dist > CAM_RANGE) {
      continue;
    }
    const rel = wrapAngle(Math.atan2(dy, dx) - state.angle);
    if (Math.abs(rel) > CAM_FOV_HALF) {
      continue;
    }
    const nx = rel / CAM_FOV_HALF; // -1..1
    const sx = cx + nx * (CAM_W * 0.48);
    const inv = Math.min(1, 28 / dist);
    const wallH = 12 + inv * 54;
    ctx.fillStyle = `rgba(251, 146, 60, ${0.12 + inv * 0.25})`;
    ctx.fillRect(sx - 2, horizonY - wallH * 0.55, 4, wallH);
  }

  // Project bricks inside camera FOV (sorted far -> near)
  const visible: {
    brick: Brick;
    dist: number;
    rel: number;
    sx: number;
    sy: number;
    bw: number;
    bh: number;
  }[] = [];

  for (const b of state.bricks) {
    const dx = b.x - state.botX;
    const dy = b.y - state.botY;
    const dist = Math.hypot(dx, dy);
    if (dist < 8 || dist > CAM_RANGE) {
      continue;
    }
    const rel = wrapAngle(Math.atan2(dy, dx) - state.angle);
    if (Math.abs(rel) > CAM_FOV_HALF) {
      continue;
    }
    if (segmentBlocksLine(state.botX, state.botY, b.x, b.y)) {
      continue;
    }
    const depth = Math.max(0.08, Math.min(1, 1 - dist / CAM_RANGE));
    const persp = depth * depth * 0.72 + depth * 0.28;
    const sx = cx + (rel / CAM_FOV_HALF) * (CAM_W * 0.45);
    const sy = horizonY + 14 + persp * (CAM_H - 96);
    const bw = 14 + persp * 34;
    const bh = 9 + persp * 20;
    visible.push({ brick: b, dist, rel, sx, sy, bw, bh });
  }

  visible.sort((a, b) => b.dist - a.dist);

  for (const item of visible) {
    const isTarget = item.brick === targetBrick;
    const bx = item.sx - item.bw / 2;
    const by = item.sy - item.bh / 2;

    // Ground shadow
    ctx.fillStyle = 'rgba(0, 0, 0, 0.48)';
    ctx.beginPath();
    ctx.ellipse(
      item.sx,
      item.sy + item.bh * 0.55,
      item.bw * 0.55,
      item.bh * 0.22,
      0,
      0,
      Math.PI * 2,
    );
    ctx.fill();

    // 3D-ish Lego brick body
    ctx.fillStyle = item.brick.color;
    drawRoundedRect(ctx, bx, by, item.bw, item.bh, 2.5);
    ctx.fill();

    // Top beveled studs
    const studR = Math.max(1.8, item.bw * 0.11);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.36)';
    ctx.beginPath();
    ctx.arc(item.sx - item.bw * 0.22, by + 1, studR, Math.PI, 0);
    ctx.arc(item.sx + item.bw * 0.22, by + 1, studR, Math.PI, 0);
    ctx.fill();

    // YOLO detection box + label pill
    const pad = 6;
    const rx = bx - pad;
    const ry = by - pad;
    const rw = item.bw + pad * 2;
    const rh = item.bh + pad * 2;
    const boxColor = isTarget ? '#fb923c' : '#4ade80';

    ctx.strokeStyle = boxColor;
    ctx.lineWidth = isTarget ? 2 : 1.5;
    ctx.strokeRect(rx, ry, rw, rh);

    const tag = `${item.brick.label ?? 'lego'} ${(item.brick.conf ?? 0.94).toFixed(2)}`;
    ctx.font = `600 9px ${MONO}`;
    const tagW = Math.min(CAM_W - 12, ctx.measureText(tag).width + 8);
    const tagX = Math.max(CAM_X + 4, Math.min(CAM_X + CAM_W - tagW - 4, rx));
    const tagY = Math.max(CAM_Y + 24, ry - 13);

    ctx.fillStyle = boxColor;
    ctx.fillRect(tagX, tagY, tagW, 13);
    ctx.fillStyle = '#0c0503';
    ctx.textAlign = 'left';
    ctx.fillText(tag, tagX + 4, tagY + 10);

    // Center lock crosshair on active target
    if (isTarget) {
      ctx.strokeStyle = 'rgba(254, 215, 170, 0.85)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(item.sx - 5, item.sy);
      ctx.lineTo(item.sx + 5, item.sy);
      ctx.moveTo(item.sx, item.sy - 5);
      ctx.lineTo(item.sx, item.sy + 5);
      ctx.stroke();
    }
  }

  // Camera HUD overlay header
  ctx.fillStyle = 'rgba(14, 7, 4, 0.78)';
  ctx.fillRect(CAM_X, CAM_Y, CAM_W, 22);
  ctx.fillStyle = sweepBoost > 0.1 ? '#fed7aa' : '#fb923c';
  ctx.beginPath();
  ctx.arc(CAM_X + 12, CAM_Y + 11, 3.2, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#ffedd5';
  ctx.font = `600 10px ${MONO}`;
  ctx.textAlign = 'left';
  ctx.fillText('CAM_0 · YOLO', CAM_X + 21, CAM_Y + 14.5);

  ctx.fillStyle = visible.length > 0 ? '#4ade80' : '#a8a29e';
  ctx.textAlign = 'right';
  ctx.fillText(`${visible.length} DET`, CAM_X + CAM_W - 8, CAM_Y + 14.5);

  // Subtle scan flash when Brick Scan fires
  if (scanPulse > 0.05) {
    ctx.fillStyle = `rgba(251, 146, 60, ${scanPulse * 0.22})`;
    ctx.fillRect(CAM_X, CAM_Y, CAM_W, CAM_H);
  }

  ctx.restore();

  // Camera panel border
  ctx.strokeStyle = scanPulse > 0.1 ? 'rgba(254, 215, 170, 0.78)' : 'rgba(251, 146, 60, 0.38)';
  ctx.lineWidth = 1.4;
  drawRoundedRect(ctx, CAM_X, CAM_Y, CAM_W, CAM_H, 8);
  ctx.stroke();
}

function drawMiniTank(
  ctx: CanvasRenderingContext2D,
  botX: number,
  botY: number,
  angle: number,
  lidarAngle: number,
  treadPhase: number,
  sweepBoost: number,
  armUnfold: number,
  clawClose: number,
  heldBrickColor: string | null,
): void {
  ctx.save();
  ctx.translate(botX, botY);
  ctx.rotate(angle);

  // Subtle drop shadow under tank
  ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
  drawRoundedRect(ctx, -15, -13, 30, 28, 4);
  ctx.fill();

  // Left & right tank caterpillar treads
  const treadOffset = ((treadPhase % 4) + 4) % 4;
  for (const ty of [-13, 8]) {
    ctx.fillStyle = '#1c120d';
    drawRoundedRect(ctx, -14, ty, 27, 5, 1.8);
    ctx.fill();
    ctx.strokeStyle = '#7c2d12';
    ctx.lineWidth = 0.9;
    ctx.stroke();

    // Animated tread lugs (freeze when standing still, reverse when backing up)
    ctx.strokeStyle = '#6b4230';
    ctx.lineWidth = 1.2;
    for (let tx = -12 + treadOffset; tx <= 12; tx += 4) {
      if (tx < -13 || tx > 12) {
        continue;
      }
      ctx.beginPath();
      ctx.moveTo(tx, ty + 0.6);
      ctx.lineTo(tx, ty + 4.4);
      ctx.stroke();
    }
  }

  // Main armored tank hull
  ctx.fillStyle = sweepBoost > 0.1 ? '#ea580c' : '#b83b12';
  drawRoundedRect(ctx, -12, -8.5, 23, 17, 3);
  ctx.fill();
  ctx.strokeStyle = '#fed7aa';
  ctx.lineWidth = 1.3;
  ctx.stroke();

  // Rear hopper / cargo bay
  ctx.fillStyle = 'rgba(26, 11, 5, 0.62)';
  drawRoundedRect(ctx, -10.5, -5.5, 5.5, 11, 1.2);
  ctx.fill();

  // Rear-center 360° LiDAR turret puck
  ctx.fillStyle = '#160904';
  ctx.beginPath();
  ctx.arc(-5.2, 0, 4.1, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#fb923c';
  ctx.lineWidth = 1.2;
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-5.2, 0);
  ctx.lineTo(-5.2 + Math.cos(lidarAngle - angle) * 4, Math.sin(lidarAngle - angle) * 4);
  ctx.stroke();

  // Top-mounted articulated arm: folded flat on deck when driving (armUnfold=0),
  // unfolds forward to grab Lego bricks when standing still (armUnfold -> 1)
  const baseX = 2;
  const elbowX = -1.5 + armUnfold * 13;
  const elbowY = (1 - armUnfold) * -2.6;
  const wristX = 5.5 + armUnfold * 16.5;

  // Shoulder turret mount
  ctx.fillStyle = '#29150c';
  ctx.beginPath();
  ctx.arc(baseX, 0, 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#fdba74';
  ctx.lineWidth = 1.2;
  ctx.stroke();

  // Upper arm (base -> elbow) + forearm (elbow -> wrist)
  ctx.strokeStyle = sweepBoost > 0.1 ? '#ffedd5' : '#fed7aa';
  ctx.lineWidth = 3.1;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(baseX, 0);
  ctx.lineTo(elbowX, elbowY);
  ctx.lineTo(wristX, 0);
  ctx.stroke();

  ctx.strokeStyle = '#431407';
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.moveTo(baseX, 0);
  ctx.lineTo(elbowX, elbowY);
  ctx.lineTo(wristX, 0);
  ctx.stroke();

  // Elbow joint pin
  ctx.fillStyle = '#fb923c';
  ctx.beginPath();
  ctx.arc(elbowX, elbowY, 2.2, 0, Math.PI * 2);
  ctx.fill();

  // Held Lego brick inside the claw while retracting
  if (heldBrickColor) {
    ctx.fillStyle = heldBrickColor;
    drawRoundedRect(ctx, wristX + 1.5, -3.5, 8, 7, 1.5);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.5)';
    ctx.lineWidth = 0.8;
    ctx.stroke();
  }

  // Two-prong claw gripper (stowed compactly when folded, opens & pinches when picking)
  const clawSpread = 2.4 + armUnfold * 3.4 - clawClose * 2.6;
  const clawLen = 3.5 + armUnfold * 3.2;
  ctx.strokeStyle = sweepBoost > 0.1 ? '#ffffff' : '#fed7aa';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(wristX, -1.2);
  ctx.lineTo(wristX + clawLen * 0.55, -clawSpread);
  ctx.lineTo(wristX + clawLen, -clawSpread * 0.55);
  ctx.moveTo(wristX, 1.2);
  ctx.lineTo(wristX + clawLen * 0.55, clawSpread);
  ctx.lineTo(wristX + clawLen, clawSpread * 0.55);
  ctx.stroke();

  ctx.restore();
}

function spotBrick(b: Brick): Brick {
  return {
    x: b.x,
    y: b.y,
    color: b.color,
    label: b.label ?? 'lego',
    conf: b.conf ?? 0.94,
    spotted: true,
  };
}

export const createMakeRobotSurface: DemoFactory = (): DemoSurface => {
  const { canvas, ctx } = createSurfaceCanvas();
  let lastTime = 0;
  let lidarAngle = 0;
  let treadPhase = 0;
  let navPath: number[] = [1, 4, 5, 6];
  const nodeLastVisitMs = Array.from({ length: NAV_NODES.length }, () => -10000);
  nodeLastVisitMs[0] = 0;
  let scanPulse = 0;
  let sweepBoost = 0;
  let scanWaveRadius = 0;

  // Hopper & base-unloading state
  let carrying = 0;
  let score = 0;
  let scorePopMs = -10000;
  let lastScoreGain = 0;

  // Tank finite-state machine: drive -> picking (stand still + unfold arm) -> unloading at base | backing (unstuck)
  let mode: 'drive' | 'picking' | 'unloading' | 'backing' = 'drive';
  let modeElapsedMs = 0;
  let pickingBrick: Brick | null = null;
  let pickedRemoved = false;
  let backupTurnDir = 1;
  let stuckElapsedMs = 0;
  let lastCheckX = BASE_POS.x + 16;
  let lastCheckY = BASE_POS.y + 18;

  const lidarHits = new Map<string, LidarHit>();
  let flashes: PickupFlash[] = [];
  const trail: { x: number; y: number }[] = [];

  let state: RobotArenaState = {
    botX: BASE_POS.x + 16,
    botY: BASE_POS.y + 18,
    angle: 0.15,
    bricks: createInitialBricks(),
    collected: 0,
  };

  function recordLidarHit(hx: number, hy: number, nowMs: number, boost = 0.45): void {
    const gx = Math.round(hx / HIT_CELL_PX) * HIT_CELL_PX;
    const gy = Math.round(hy / HIT_CELL_PX) * HIT_CELL_PX;
    const key = `${gx},${gy}`;
    const existing = lidarHits.get(key);
    if (existing) {
      existing.strength = Math.min(1, existing.strength + boost);
      existing.lastHitMs = nowMs;
    } else {
      lidarHits.set(key, { x: gx, y: gy, strength: Math.min(1, 0.45 + boost), lastHitMs: nowMs });
    }
  }

  function sweepLidar(
    nowMs: number,
    raysPerFrame: number,
    range: number,
  ): { hx: number; hy: number; hit: boolean }[] {
    const rays: { hx: number; hy: number; hit: boolean }[] = [];
    const step = (Math.PI * 2) / raysPerFrame;
    for (let i = 0; i < raysPerFrame; i++) {
      const a = lidarAngle + i * step;
      const res = castLidarRay(state.botX, state.botY, a, range);
      rays.push({ hx: res.hx, hy: res.hy, hit: res.hit });
      if (res.hit) {
        recordLidarHit(res.hx, res.hy, nowMs, 0.36);
      }
    }
    return rays;
  }

  function updateRobotMotion(
    dtMs: number,
    nowMs: number,
  ): {
    targetBrick: Brick | null;
    armUnfold: number;
    clawClose: number;
    heldBrickColor: string | null;
    returningToBase: boolean;
  } {
    const scale = dtMs / 16.7;

    // Mark bricks spotted when inside forward camera FOV and line of sight
    let updatedBricks = state.bricks.map((b) => {
      if (b.spotted) {
        return b;
      }
      const d = Math.hypot(b.x - state.botX, b.y - state.botY);
      const rel = Math.abs(wrapAngle(Math.atan2(b.y - state.botY, b.x - state.botX) - state.angle));
      if (
        d <= CAM_RANGE &&
        rel <= CAM_FOV_HALF &&
        !segmentBlocksLine(state.botX, state.botY, b.x, b.y)
      ) {
        return spotBrick(b);
      }
      return b;
    });

    // Top up bricks when running low so the robot can always fill its 10-brick hopper
    if (updatedBricks.length < 4 && mode !== 'picking') {
      const fresh = createInitialBricks().filter(
        (nb) =>
          Math.hypot(nb.x - state.botX, nb.y - state.botY) > 46 &&
          !updatedBricks.some((eb) => Math.hypot(eb.x - nb.x, eb.y - nb.y) < 26),
      );
      updatedBricks = [...updatedBricks, ...fresh.slice(0, 6)];
    }

    const returningToBase = carrying >= MAX_CARRY;

    // 1. PICKING STATE: stand completely still while arm unfolds, grabs brick, and folds back
    if (mode === 'picking' && pickingBrick) {
      modeElapsedMs += dtMs;
      const p = Math.min(1, modeElapsedMs / PICK_DURATION_MS);

      // Smoothly aim toward the brick while stationary
      const aimAngle = Math.atan2(pickingBrick.y - state.botY, pickingBrick.x - state.botX);
      const aimDiff = wrapAngle(aimAngle - state.angle);
      const nextAngle = wrapAngle(
        state.angle + Math.max(-0.22 * scale, Math.min(0.22 * scale, aimDiff)),
      );

      let armUnfold = 0;
      let clawClose = 0;
      let heldBrickColor: string | null = null;

      if (p < 0.42) {
        // Unfold forward with open claw
        armUnfold = p / 0.42;
        clawClose = 0;
      } else if (p < 0.62) {
        // Pinch closed on the Lego brick
        armUnfold = 1;
        clawClose = (p - 0.42) / 0.2;
        if (!pickedRemoved && p >= 0.5) {
          pickedRemoved = true;
          const grabbed = pickingBrick;
          updatedBricks = updatedBricks.filter((b) => b !== grabbed);
          flashes.push({ x: grabbed.x, y: grabbed.y, color: grabbed.color, startMs: nowMs });
        }
        heldBrickColor = pickedRemoved ? pickingBrick.color : null;
      } else {
        // Fold arm back into the tank hopper carrying the brick
        armUnfold = 1 - (p - 0.62) / 0.38;
        clawClose = 1;
        heldBrickColor = p < 0.92 ? pickingBrick.color : null;
      }

      if (p >= 1) {
        carrying = Math.min(MAX_CARRY, carrying + 1);
        state = {
          ...state,
          angle: nextAngle,
          bricks: updatedBricks,
          collected: state.collected + 1,
        };
        mode = 'drive';
        modeElapsedMs = 0;
        pickingBrick = null;
        pickedRemoved = false;
        stuckElapsedMs = 0;
        lastCheckX = state.botX;
        lastCheckY = state.botY;
      } else {
        state = { ...state, angle: nextAngle, bricks: updatedBricks };
      }

      return {
        targetBrick: pickingBrick,
        armUnfold,
        clawClose,
        heldBrickColor,
        returningToBase: carrying >= MAX_CARRY,
      };
    }

    // 2. UNLOADING STATE: stand still at BASE pad, dump 10 bricks & award points
    if (mode === 'unloading') {
      modeElapsedMs += dtMs;
      const p = Math.min(1, modeElapsedMs / UNLOAD_DURATION_MS);
      state = { ...state, bricks: updatedBricks };
      if (p >= 1) {
        const gain = carrying * 10;
        score += gain;
        lastScoreGain = gain;
        scorePopMs = nowMs;
        carrying = 0;
        flashes.push({ x: BASE_POS.x, y: BASE_POS.y, color: '#4ade80', startMs: nowMs });
        mode = 'drive';
        modeElapsedMs = 0;
        stuckElapsedMs = 0;
        lastCheckX = state.botX;
        lastCheckY = state.botY;
      }
      return {
        targetBrick: null,
        armUnfold: 0,
        clawClose: 0,
        heldBrickColor: null,
        returningToBase: true,
      };
    }

    // 3. BACKING-UP RECOVERY STATE: if stuck, reverse and rotate a bit before resuming
    if (mode === 'backing') {
      modeElapsedMs += dtMs;
      const backSpeed = 1.65 * scale;
      const nextAngle = wrapAngle(state.angle + backupTurnDir * 0.095 * scale);
      const candX = state.botX - Math.cos(state.angle) * backSpeed;
      const candY = state.botY - Math.sin(state.angle) * backSpeed;
      let nextX = state.botX;
      let nextY = state.botY;
      if (isPointClearOfWalls(candX, candY, BOT_CLEARANCE - 3)) {
        nextX = candX;
        nextY = candY;
      } else if (isPointClearOfWalls(candX, state.botY, BOT_CLEARANCE - 3)) {
        nextX = candX;
      } else if (isPointClearOfWalls(state.botX, candY, BOT_CLEARANCE - 3)) {
        nextY = candY;
      }
      treadPhase -= backSpeed * 0.45;
      state = {
        ...state,
        botX: nextX,
        botY: nextY,
        angle: nextAngle,
        bricks: updatedBricks,
      };
      if (modeElapsedMs >= BACKUP_DURATION_MS) {
        mode = 'drive';
        modeElapsedMs = 0;
        stuckElapsedMs = 0;
        lastCheckX = nextX;
        lastCheckY = nextY;
      }
      return {
        targetBrick: null,
        armUnfold: 0,
        clawClose: 0,
        heldBrickColor: null,
        returningToBase,
      };
    }

    // 4. DRIVE STATE: BFS corridor routing to BASE (when full), to bricks, or to least-visited rooms
    const currNodeIdx = findNearestNavNode(state.botX, state.botY);
    const currNode = NAV_NODES[currNodeIdx];
    if (currNode && Math.hypot(currNode.x - state.botX, currNode.y - state.botY) < 28) {
      nodeLastVisitMs[currNodeIdx] = nowMs;
    }

    let targetBrick: Brick | null = null;
    let occludedSpottedBrick: Brick | null = null;
    if (!returningToBase) {
      let bestClearDist = Number.POSITIVE_INFINITY;
      let bestOccludedDist = Number.POSITIVE_INFINITY;
      for (const b of updatedBricks) {
        if (!b.spotted && sweepBoost <= 0.05) {
          continue;
        }
        const d = Math.hypot(b.x - state.botX, b.y - state.botY);
        if (!segmentBlocksLine(state.botX, state.botY, b.x, b.y)) {
          if (d < bestClearDist) {
            bestClearDist = d;
            targetBrick = b;
          }
        } else if (d < bestOccludedDist) {
          bestOccludedDist = d;
          occludedSpottedBrick = b;
        }
      }
    }

    // Pop reached waypoints along current corridor path
    while (navPath.length > 0) {
      const headIdx = navPath[0];
      const headNode = headIdx !== undefined ? NAV_NODES[headIdx] : undefined;
      if (!headNode || Math.hypot(headNode.x - state.botX, headNode.y - state.botY) < 24) {
        if (headIdx !== undefined) {
          nodeLastVisitMs[headIdx] = nowMs;
        }
        navPath.shift();
      } else {
        break;
      }
    }

    // Plan corridor path when returning to BASE, pursuing an occluded brick, or exploring new rooms
    let goalX: number = BASE_POS.x;
    let goalY: number = BASE_POS.y;

    if (returningToBase) {
      if (!segmentBlocksLine(state.botX, state.botY, BASE_POS.x, BASE_POS.y)) {
        goalX = BASE_POS.x;
        goalY = BASE_POS.y;
        navPath = [0];
      } else {
        if (navPath.length === 0 || navPath[navPath.length - 1] !== 0) {
          navPath = findNavPath(currNodeIdx, 0);
        }
        const nextNode = navPath[0] !== undefined ? NAV_NODES[navPath[0]] : NAV_NODES[0];
        goalX = nextNode?.x ?? BASE_POS.x;
        goalY = nextNode?.y ?? BASE_POS.y;
      }
    } else if (targetBrick) {
      goalX = targetBrick.x;
      goalY = targetBrick.y;
    } else {
      if (occludedSpottedBrick && navPath.length === 0) {
        const brickNode = findNearestNavNode(occludedSpottedBrick.x, occludedSpottedBrick.y);
        navPath = findNavPath(currNodeIdx, brickNode);
      } else if (navPath.length === 0) {
        // Explore least-recently-visited room/corridor (avoiding staying at current node)
        let oldestIdx = (currNodeIdx + 1) % NAV_NODES.length;
        let oldestTime = Number.POSITIVE_INFINITY;
        for (let i = 1; i < NAV_NODES.length; i++) {
          if (i === currNodeIdx) {
            continue;
          }
          const t = nodeLastVisitMs[i] ?? -10000;
          if (t < oldestTime) {
            oldestTime = t;
            oldestIdx = i;
          }
        }
        navPath = findNavPath(currNodeIdx, oldestIdx);
      }
      const nextNode = navPath[0] !== undefined ? NAV_NODES[navPath[0]] : NAV_NODES[4];
      goalX = nextNode?.x ?? 214;
      goalY = nextNode?.y ?? 168;
    }

    const toGoalDist = Math.max(1, Math.hypot(goalX - state.botX, goalY - state.botY));
    const repel = computeWallRepulsion(state.botX, state.botY, WALL_REPEL_DIST);
    const dirX = (goalX - state.botX) / toGoalDist + repel.rx;
    const dirY = (goalY - state.botY) / toGoalDist + repel.ry;
    const steerAngle = Math.atan2(dirY, dirX);

    const turnDiff = wrapAngle(steerAngle - state.angle);
    const maxTurn = (sweepBoost > 0.1 ? 0.19 : 0.12) * scale;
    const nextAngle = wrapAngle(state.angle + Math.max(-maxTurn, Math.min(maxTurn, turnDiff)));

    const speed = (sweepBoost > 0.1 ? 3.4 : 1.95) * scale;
    const candX = state.botX + Math.cos(nextAngle) * speed;
    const candY = state.botY + Math.sin(nextAngle) * speed;
    let nextX = state.botX;
    let nextY = state.botY;

    if (isPointClearOfWalls(candX, candY, BOT_CLEARANCE)) {
      nextX = candX;
      nextY = candY;
    } else if (isPointClearOfWalls(candX, state.botY, BOT_CLEARANCE)) {
      nextX = candX;
    } else if (isPointClearOfWalls(state.botX, candY, BOT_CLEARANCE)) {
      nextY = candY;
    } else if (Math.hypot(repel.rx, repel.ry) > 0.01) {
      const rLen = Math.hypot(repel.rx, repel.ry);
      const pushX = state.botX + (repel.rx / rLen) * speed;
      const pushY = state.botY + (repel.ry / rLen) * speed;
      if (isPointClearOfWalls(pushX, pushY, BOT_CLEARANCE - 4)) {
        nextX = pushX;
        nextY = pushY;
      }
    }

    const movedDist = Math.hypot(nextX - state.botX, nextY - state.botY);
    treadPhase += movedDist * 0.48;

    // Stuck detector: if barely moved over 280ms, back up and rotate cleanly
    stuckElapsedMs += dtMs;
    if (stuckElapsedMs >= 280) {
      const progress = Math.hypot(nextX - lastCheckX, nextY - lastCheckY);
      if (progress < 3.5) {
        const leftProbe = castLidarRay(nextX, nextY, nextAngle - 0.85, 70);
        const rightProbe = castLidarRay(nextX, nextY, nextAngle + 0.85, 70);
        backupTurnDir = leftProbe.dist > rightProbe.dist ? -1 : 1;
        mode = 'backing';
        modeElapsedMs = 0;
        navPath = [];
      }
      stuckElapsedMs = 0;
      lastCheckX = nextX;
      lastCheckY = nextY;
    }

    // Check arrival at BASE when full
    if (returningToBase && Math.hypot(BASE_POS.x - nextX, BASE_POS.y - nextY) <= 24) {
      mode = 'unloading';
      modeElapsedMs = 0;
    } else if (!returningToBase) {
      // Check if close enough to stop and unfold arm to pick up a brick
      for (const b of updatedBricks) {
        if (Math.hypot(b.x - nextX, b.y - nextY) <= 24) {
          mode = 'picking';
          modeElapsedMs = 0;
          pickingBrick = b;
          pickedRemoved = false;
          targetBrick = b;
          break;
        }
      }
    }

    state = {
      botX: nextX,
      botY: nextY,
      angle: nextAngle,
      bricks: updatedBricks,
      collected: state.collected,
    };

    if (
      trail.length === 0 ||
      Math.hypot(
        nextX - (trail[trail.length - 1]?.x ?? 0),
        nextY - (trail[trail.length - 1]?.y ?? 0),
      ) > 8
    ) {
      trail.push({ x: nextX, y: nextY });
      if (trail.length > 42) {
        trail.shift();
      }
    }

    return {
      targetBrick,
      armUnfold: 0,
      clawClose: 0,
      heldBrickColor: null,
      returningToBase,
    };
  }

  function draw(timeMs: number): void {
    if (!ctx) {
      return;
    }
    const dt = lastTime === 0 ? 16.7 : Math.min(50, Math.max(1, timeMs - lastTime));
    lastTime = timeMs;

    scanPulse = Math.max(0, scanPulse - dt / 950);
    sweepBoost = Math.max(0, sweepBoost - dt / 1150);
    if (scanPulse > 0) {
      scanWaveRadius += dt * 0.42;
    }
    lidarAngle = (lidarAngle + dt * 0.0075) % (Math.PI * 2);

    const { targetBrick, armUnfold, clawClose, heldBrickColor, returningToBase } =
      updateRobotMotion(dt, timeMs);
    const liveRays = sweepLidar(
      timeMs,
      scanPulse > 0.2 ? 36 : 18,
      scanPulse > 0.2 ? 230 : LIDAR_RANGE,
    );

    drawBackdrop(ctx);

    // Top-down SLAM Arena panel (initially NO walls — only discovered LiDAR hits!)
    ctx.save();
    drawRoundedRect(ctx, ARENA_X, ARENA_Y, ARENA_W, ARENA_H, 8);
    ctx.fillStyle = '#0c0503';
    ctx.fill();
    ctx.clip();

    // Subtle SLAM occupancy grid
    ctx.strokeStyle = 'rgba(251, 146, 60, 0.065)';
    ctx.lineWidth = 1;
    for (let x = ARENA_X; x < ARENA_X + ARENA_W; x += 28) {
      ctx.beginPath();
      ctx.moveTo(x, ARENA_Y);
      ctx.lineTo(x, ARENA_Y + ARENA_H);
      ctx.stroke();
    }
    for (let y = ARENA_Y; y < ARENA_Y + ARENA_H; y += 28) {
      ctx.beginPath();
      ctx.moveTo(ARENA_X, y);
      ctx.lineTo(ARENA_X + ARENA_W, y);
      ctx.stroke();
    }

    // Home Base unloading pad (top-left corner)
    const baseHot = returningToBase || mode === 'unloading';
    ctx.fillStyle = baseHot ? 'rgba(74, 222, 128, 0.16)' : 'rgba(251, 146, 60, 0.08)';
    drawRoundedRect(ctx, BASE_POS.x - 24, BASE_POS.y - 24, 48, 48, 6);
    ctx.fill();
    ctx.strokeStyle = baseHot ? 'rgba(74, 222, 128, 0.8)' : 'rgba(251, 146, 60, 0.42)';
    ctx.lineWidth = baseHot ? 1.8 : 1.2;
    ctx.setLineDash([4, 3]);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = baseHot ? '#86efac' : '#fdba74';
    ctx.font = `700 9px ${MONO}`;
    ctx.textAlign = 'center';
    ctx.fillText('BASE', BASE_POS.x, BASE_POS.y + 3);

    // Robot odometry breadcrumb trail
    if (trail.length > 1) {
      ctx.strokeStyle = 'rgba(251, 146, 60, 0.24)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      for (let i = 0; i < trail.length; i++) {
        const pt = trail[i];
        if (!pt) {
          continue;
        }
        if (i === 0) {
          ctx.moveTo(pt.x, pt.y);
        } else {
          ctx.lineTo(pt.x, pt.y);
        }
      }
      ctx.stroke();
    }

    // 360° live LiDAR beams (crisp, faint amber lines)
    for (let i = 0; i < liveRays.length; i++) {
      const r = liveRays[i];
      if (!r) {
        continue;
      }
      ctx.strokeStyle = r.hit ? 'rgba(251, 146, 60, 0.24)' : 'rgba(251, 146, 60, 0.08)';
      ctx.lineWidth = r.hit ? 1.15 : 0.75;
      ctx.beginPath();
      ctx.moveTo(state.botX, state.botY);
      ctx.lineTo(r.hx, r.hy);
      ctx.stroke();
    }

    // Expanding 360° radar ring on Brick Scan attack
    if (scanPulse > 0.02) {
      ctx.strokeStyle = `rgba(254, 215, 170, ${scanPulse * 0.75})`;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(state.botX, state.botY, scanWaveRadius, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Discovered SLAM Wall Points — walls literally shape up as LiDAR hits them!
    for (const hit of lidarHits.values()) {
      const age = timeMs - hit.lastHitMs;
      const fresh = Math.max(0, 1 - age / 420);
      if (fresh > 0.15) {
        ctx.fillStyle = `rgba(255, 237, 213, ${0.55 + fresh * 0.45})`;
        ctx.fillRect(hit.x - 2.5, hit.y - 2.5, 5, 5);
      } else {
        ctx.fillStyle = `rgba(249, 115, 22, ${0.38 + hit.strength * 0.56})`;
        ctx.fillRect(hit.x - 2, hit.y - 2, 4, 4);
      }
    }

    // Forward Camera FOV cone
    ctx.save();
    ctx.translate(state.botX, state.botY);
    ctx.rotate(state.angle);
    const fovGrad = ctx.createRadialGradient(0, 0, 12, 0, 0, CAM_RANGE);
    fovGrad.addColorStop(0, 'rgba(74, 222, 128, 0.24)');
    fovGrad.addColorStop(0.65, 'rgba(251, 146, 60, 0.1)');
    fovGrad.addColorStop(1, 'rgba(251, 146, 60, 0)');
    ctx.fillStyle = fovGrad;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, CAM_RANGE, -CAM_FOV_HALF, CAM_FOV_HALF);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = 'rgba(74, 222, 128, 0.36)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(Math.cos(-CAM_FOV_HALF) * 110, Math.sin(-CAM_FOV_HALF) * 110);
    ctx.moveTo(0, 0);
    ctx.lineTo(Math.cos(CAM_FOV_HALF) * 110, Math.sin(CAM_FOV_HALF) * 110);
    ctx.stroke();
    ctx.restore();

    // Planned trajectory: multi-segment corridor route to BASE when full, or to active brick
    if (returningToBase) {
      ctx.strokeStyle = 'rgba(74, 222, 128, 0.72)';
      ctx.lineWidth = 1.8;
      ctx.setLineDash([6, 5]);
      ctx.beginPath();
      ctx.moveTo(state.botX, state.botY);
      for (const nIdx of navPath) {
        const n = NAV_NODES[nIdx];
        if (n) {
          ctx.lineTo(n.x, n.y);
        }
      }
      ctx.lineTo(BASE_POS.x, BASE_POS.y);
      ctx.stroke();
      ctx.setLineDash([]);
    } else if (targetBrick) {
      ctx.strokeStyle = sweepBoost > 0.1 ? '#fed7aa' : 'rgba(251, 146, 60, 0.72)';
      ctx.lineWidth = sweepBoost > 0.1 ? 2.4 : 1.6;
      ctx.setLineDash([6, 5]);
      ctx.beginPath();
      ctx.moveTo(state.botX, state.botY);
      ctx.lineTo(targetBrick.x, targetBrick.y);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Lego bricks on the floor
    for (const b of state.bricks) {
      const d = Math.hypot(b.x - state.botX, b.y - state.botY);
      const rel = Math.abs(wrapAngle(Math.atan2(b.y - state.botY, b.x - state.botX) - state.angle));
      const inFov =
        d <= CAM_RANGE &&
        rel <= CAM_FOV_HALF &&
        !segmentBlocksLine(state.botX, state.botY, b.x, b.y);
      drawTopDownBrick(ctx, b, inFov, b === targetBrick, scanPulse);
    }

    // Crisp pickup / unload flashes
    flashes = flashes.filter((f) => timeMs - f.startMs < 360);
    for (const f of flashes) {
      const p = (timeMs - f.startMs) / 360;
      ctx.strokeStyle = `rgba(254, 215, 170, ${1 - p})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(f.x, f.y, 8 + p * 22, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Floating score pop-up when unloading at BASE
    const scoreAge = timeMs - scorePopMs;
    if (scoreAge >= 0 && scoreAge < 1200) {
      const p = scoreAge / 1200;
      ctx.save();
      ctx.globalAlpha = Math.max(0, 1 - p);
      ctx.fillStyle = '#4ade80';
      ctx.font = `700 13px ${MONO}`;
      ctx.textAlign = 'center';
      ctx.fillText(`+${lastScoreGain} PTS`, BASE_POS.x + 12, BASE_POS.y - 16 - p * 22);
      ctx.restore();
    }

    // Top-down mini tank chassis with spinning LiDAR puck & folding top arm
    drawMiniTank(
      ctx,
      state.botX,
      state.botY,
      state.angle,
      lidarAngle,
      treadPhase,
      sweepBoost,
      armUnfold,
      clawClose,
      heldBrickColor,
    );

    ctx.restore();

    // Arena frame border
    ctx.strokeStyle = 'rgba(251, 146, 60, 0.34)';
    ctx.lineWidth = 1.4;
    drawRoundedRect(ctx, ARENA_X, ARENA_Y, ARENA_W, ARENA_H, 8);
    ctx.stroke();

    // Right panel: Live first-person YOLO camera view
    drawCameraView(ctx, state, targetBrick, lidarHits, scanPulse, sweepBoost);

    // Right panel bottom: SLAM Map, Hopper (X/10) & Base Score telemetry
    ctx.fillStyle = '#0e0704';
    drawRoundedRect(ctx, CAM_X, TELEM_Y, CAM_W, TELEM_H, 8);
    ctx.fill();
    ctx.strokeStyle = 'rgba(251, 146, 60, 0.32)';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    const mapPct = Math.min(100, Math.round((lidarHits.size / TOTAL_WALL_CELLS) * 100));
    ctx.fillStyle = '#fdba74';
    ctx.font = `600 9.5px ${MONO}`;
    ctx.textAlign = 'left';
    ctx.fillText('SLAM MAP', CAM_X + 10, TELEM_Y + 16);
    ctx.fillStyle = '#ffedd5';
    ctx.textAlign = 'right';
    ctx.fillText(`${mapPct}%`, CAM_X + CAM_W - 10, TELEM_Y + 16);

    // Coverage progress bar
    const barX = CAM_X + 10;
    const barY = TELEM_Y + 21;
    const barW = CAM_W - 20;
    ctx.fillStyle = 'rgba(251, 146, 60, 0.16)';
    drawRoundedRect(ctx, barX, barY, barW, 5.5, 2.75);
    ctx.fill();
    ctx.fillStyle = '#f97316';
    drawRoundedRect(ctx, barX, barY, Math.max(4, (barW * mapPct) / 100), 5.5, 2.75);
    ctx.fill();

    // Hopper capacity (X/10) + Return-to-base indicator
    ctx.fillStyle = '#a8a29e';
    ctx.font = `600 9.5px ${MONO}`;
    ctx.textAlign = 'left';
    ctx.fillText(returningToBase ? 'TO BASE' : 'HOPPER', CAM_X + 10, TELEM_Y + 43);
    ctx.fillStyle = returningToBase ? '#fb923c' : '#fed7aa';
    ctx.textAlign = 'right';
    ctx.fillText(`${carrying}/${MAX_CARRY}`, CAM_X + CAM_W - 10, TELEM_Y + 43);

    // Base unloading score
    ctx.fillStyle = '#a8a29e';
    ctx.textAlign = 'left';
    ctx.fillText('SCORE', CAM_X + 10, TELEM_Y + 62);
    ctx.fillStyle = '#4ade80';
    ctx.font = `700 13px ${MONO}`;
    ctx.textAlign = 'right';
    ctx.fillText(`${score} PTS`, CAM_X + CAM_W - 10, TELEM_Y + 63);

    // Bottom status bar
    ctx.strokeStyle = 'rgba(251, 146, 60, 0.22)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(0, FOOTER_Y);
    ctx.lineTo(DEMO_W, FOOTER_Y);
    ctx.stroke();

    ctx.fillStyle = '#fb923c';
    ctx.font = `600 11px ${MONO}`;
    ctx.textAlign = 'left';
    ctx.fillText('360° LIDAR SLAM · CLICK ARENA TO DROP BRICK', 14, FOOTER_Y + 15);

    ctx.fillStyle = '#fed7aa';
    ctx.textAlign = 'right';
    ctx.fillText('93% YOLO', DEMO_W - 14, FOOTER_Y + 15);
  }

  draw(0);

  return {
    canvas,
    update: draw,
    triggerMove(moveIndex: number): void {
      if (moveIndex === 0) {
        // Brick Scan: 360° LiDAR burst + YOLO lock on every brick
        scanPulse = 1;
        scanWaveRadius = 14;
        state = {
          ...state,
          bricks: state.bricks.map(spotBrick),
        };
      } else {
        // Arena Sweep: turbo scoop mode + ensure bricks are spotted
        sweepBoost = 1;
        const bricks =
          state.bricks.length < 2
            ? [...state.bricks, ...createInitialBricks().slice(0, 3)]
            : state.bricks;
        state = {
          ...state,
          bricks: bricks.map(spotBrick),
        };
      }
    },
    pointer(x: number, y: number, kind: PointerKind): void {
      if (kind !== 'click') {
        return;
      }
      if (
        x < ARENA_X + 14 ||
        x > ARENA_X + ARENA_W - 14 ||
        y < ARENA_Y + 14 ||
        y > ARENA_Y + ARENA_H - 14 ||
        y > DEMO_H ||
        !isPointClearOfWalls(x, y, BOT_CLEARANCE)
      ) {
        return;
      }
      const preset = BRICK_PRESETS[state.bricks.length % BRICK_PRESETS.length] ?? BRICK_PRESETS[0];
      state = {
        ...state,
        bricks: [
          ...state.bricks,
          {
            x,
            y,
            color: preset.color,
            label: preset.label,
            conf: preset.conf,
            spotted: false,
          },
        ],
      };
    },
    dispose(): void {
      /* nothing to release */
    },
  };
};
