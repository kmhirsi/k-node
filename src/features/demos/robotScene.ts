/**
 * EVA-01 as a diorama: a tracked robot working an arena floor under one lamp. Its camera picks
 * out the bricks scattered around it, its arm lifts each one over into the hopper on its back,
 * and it carries them home and stacks them. When the floor is clear the stack is thrown back out
 * and it starts again. A click drops one more brick for it to fetch.
 */
import {
  type Layer,
  type Rgb,
  clamp,
  createFinish,
  createGaze,
  css,
  densityOf,
  drawGlow,
  drawLayer,
  easeOutBack,
  easeOutCubic,
  lerp,
  mix,
  paintGlow,
  paintLayer,
  rgb,
  seeded,
  smoothstep,
} from './artKit';
import {
  DEMO_H,
  DEMO_W,
  type DemoFactory,
  type DemoSurface,
  type PointerKind,
  createSurfaceCanvas,
} from './surface';

/**
 * The lens looks down into the corner of the arena. Floor x runs away to the right, floor y to
 * the left, z is up; whatever has the larger x + y is nearer.
 */
const VIEW = { x: 342, y: 14, across: 1.5, down: 0.715, up: 1.6 } as const;

type Vec3 = readonly [number, number, number];
/** A shape seen from the side: pairs of (along, up). */
type Profile = readonly (readonly [number, number])[];

interface Vec2 {
  readonly x: number;
  readonly y: number;
}

/** Toward the lamp: high, and off to the left of the picture. */
const LAMP: Vec3 = [-0.4, 0.33, 0.855];
/** Toward the lens: a face is seen only if it leans this way. */
const LENS: Vec3 = [1, 1, (2 * VIEW.down) / VIEW.up];
/** How far along the floor a shadow runs for each unit of height. */
const SHADE = { x: 0.47, y: -0.39 } as const;

const WHITE: Rgb = [255, 255, 255];
const SHADOW_TINT: Rgb = [14, 18, 42];
const ORANGE = rgb('#f47a1f');
const CREAM = rgb('#f4ecdc');
const GRAPHITE = rgb('#4a546c');
const RUBBER = rgb('#2b2f3e');
const STEEL = rgb('#9aa4ba');
const TEAL = rgb('#5eead4');
const INK = '#161922';
const BRICK_COLOURS: readonly Rgb[] = [
  rgb('#e5352f'),
  rgb('#f7c51e'),
  rgb('#2f80e4'),
  rgb('#33b65c'),
];

/** The pad the bricks are brought home to, and the spot in front of it the robot parks on. */
const PAD = { x: 42, y: 204, half: 25, top: 4 } as const;
const DOCK = { x: PAD.x + 68, y: PAD.y } as const;
const WALL = 64;
const BRICK_H = 10;

/** How far ahead of its own middle the robot's claw comes down. */
const REACH = 41;
const LIDAR = { x: -27.5, z: 53.5 } as const;
const EYE = 23;
const FOV = { half: 0.46, reach: 128 } as const;
const SHOULDER = { x: 3, z: 29.5 } as const;
const LINK = 23;
const CLAW_DROP = 19;

const SPEED = 66;
const TURN = 2.5;
const PICK_SECONDS = 1.7;
const HOPPER_ROOM = 3;
const MOST_BRICKS = 10;
const SCAN_SECONDS = 2.8;
const SWEEP_SECONDS = 7.5;
const SWEEP_PACE = 2.5;

interface BrickLook {
  readonly colour: Rgb;
  readonly long: boolean;
}

interface FloorBrick {
  readonly look: BrickLook;
  x: number;
  y: number;
  readonly yaw: number;
  readonly landedAt: number;
  /** The camera has had it in view from `sightAt`, and holds on to it until `sightUntil`. */
  sightAt: number;
  sightUntil: number;
}

interface TowerBrick {
  readonly look: BrickLook;
  readonly level: number;
  readonly yaw: number;
}

interface Flight {
  readonly look: BrickLook;
  readonly fromX: number;
  readonly fromY: number;
  readonly fromZ: number;
  readonly fromYaw: number;
  readonly toX: number;
  readonly toY: number;
  readonly toZ: number;
  readonly toYaw: number;
  readonly start: number;
  readonly time: number;
  readonly lift: number;
  readonly land: 'floor' | 'tower';
}

interface WallDot {
  readonly x: number;
  readonly y: number;
  readonly at: number;
}

/** The arm's two joints: the angle of each link above the robot's own heading. */
interface ArmPose {
  readonly upper: number;
  readonly fore: number;
}

type Mode = 'seek' | 'pick' | 'home' | 'unload' | 'rest';

function project(x: number, y: number, z: number): Vec2 {
  return { x: VIEW.x + (x - y) * VIEW.across, y: VIEW.y + (x + y) * VIEW.down - z * VIEW.up };
}

/** The point of the floor under a point of the picture. */
function unproject(sx: number, sy: number): Vec2 {
  const u = (sx - VIEW.x) / VIEW.across;
  const v = (sy - VIEW.y) / VIEW.down;
  return { x: (u + v) / 2, y: (v - u) / 2 };
}

/** Draw in floor coordinates from here on. */
function layOnFloor(c: CanvasRenderingContext2D): void {
  c.transform(VIEW.across, VIEW.down, -VIEW.across, VIEW.down, VIEW.x, VIEW.y);
}

/** How much of the lamp a face turned along (nx, ny, nz) takes: 1 for one lying face up. */
function exposure(nx: number, ny: number, nz: number): number {
  const length = Math.hypot(nx, ny, nz) || 1;
  return 0.4 + 0.7 * Math.max(0, (nx * LAMP[0] + ny * LAMP[1] + nz * LAMP[2]) / length);
}

/** A colour at a given exposure: below 1 it falls toward a cool shadow, above 1 it bleaches. */
function lit(base: Rgb, level: number): string {
  if (level > 1) {
    return css(mix(base, WHITE, Math.min(1, level - 1)));
  }
  return css(mix(mix(SHADOW_TINT, base, 0.3), base, level));
}

function wrapAngle(angle: number): number {
  let wrapped = angle % (Math.PI * 2);
  if (wrapped > Math.PI) {
    wrapped -= Math.PI * 2;
  } else if (wrapped < -Math.PI) {
    wrapped += Math.PI * 2;
  }
  return wrapped;
}

/** A rectangle of the floor: `along` its heading and `across` it, turned by `yaw` about a centre. */
function boxRing(
  cx: number,
  cy: number,
  yaw: number,
  along0: number,
  along1: number,
  across0: number,
  across1: number,
): Vec2[] {
  const cos = Math.cos(yaw);
  const sin = Math.sin(yaw);
  const corner = (lx: number, ly: number): Vec2 => ({
    x: cx + lx * cos - ly * sin,
    y: cy + lx * sin + ly * cos,
  });
  return [
    corner(along0, across0),
    corner(along1, across0),
    corner(along1, across1),
    corner(along0, across1),
  ];
}

function traceAt(c: CanvasRenderingContext2D, ring: readonly Vec2[], z: number): void {
  c.beginPath();
  for (const [i, corner] of ring.entries()) {
    const point = project(corner.x, corner.y, z);
    if (i === 0) {
      c.moveTo(point.x, point.y);
    } else {
      c.lineTo(point.x, point.y);
    }
  }
  c.closePath();
}

/** A solid standing on `ring` (floor corners, counter-clockwise) between two heights. */
function drawPrism(
  c: CanvasRenderingContext2D,
  ring: readonly Vec2[],
  z0: number,
  z1: number,
  base: Rgb,
  top: Rgb = base,
): void {
  c.lineWidth = 0.7;
  c.lineJoin = 'round';
  for (const [i, a] of ring.entries()) {
    const b = ring[(i + 1) % ring.length];
    if (!b) {
      continue;
    }
    const nx = b.y - a.y;
    const ny = a.x - b.x;
    if (nx + ny <= 0) {
      // This side faces away from the lens
      continue;
    }
    const low0 = project(a.x, a.y, z0);
    const low1 = project(b.x, b.y, z0);
    const high1 = project(b.x, b.y, z1);
    const high0 = project(a.x, a.y, z1);
    c.beginPath();
    c.moveTo(low0.x, low0.y);
    c.lineTo(low1.x, low1.y);
    c.lineTo(high1.x, high1.y);
    c.lineTo(high0.x, high0.y);
    c.closePath();
    const tone = lit(base, exposure(nx, ny, 0));
    c.fillStyle = tone;
    c.fill();
    c.strokeStyle = tone;
    c.stroke();
  }
  traceAt(c, ring, z1);
  c.fillStyle = lit(top, 1.05);
  c.fill();
  // The lamp catches the top edges
  c.strokeStyle = lit(top, 1.26);
  c.stroke();
}

/** A convex solid, given as its faces. Only the faces turned to the lens are drawn. */
function drawSolid(
  c: CanvasRenderingContext2D,
  faces: readonly (readonly Vec3[])[],
  base: Rgb,
): void {
  let cx = 0;
  let cy = 0;
  let cz = 0;
  let count = 0;
  for (const face of faces) {
    for (const corner of face) {
      cx += corner[0];
      cy += corner[1];
      cz += corner[2];
      count += 1;
    }
  }
  if (count === 0) {
    return;
  }
  cx /= count;
  cy /= count;
  cz /= count;
  c.lineWidth = 0.7;
  c.lineJoin = 'round';
  for (const face of faces) {
    let nx = 0;
    let ny = 0;
    let nz = 0;
    let fx = 0;
    let fy = 0;
    let fz = 0;
    for (const [i, a] of face.entries()) {
      const b = face[(i + 1) % face.length];
      if (!b) {
        continue;
      }
      nx += (a[1] - b[1]) * (a[2] + b[2]);
      ny += (a[2] - b[2]) * (a[0] + b[0]);
      nz += (a[0] - b[0]) * (a[1] + b[1]);
      fx += a[0];
      fy += a[1];
      fz += a[2];
    }
    const corners = face.length || 1;
    // Outward is away from the middle of the solid
    if ((fx / corners - cx) * nx + (fy / corners - cy) * ny + (fz / corners - cz) * nz < 0) {
      nx = -nx;
      ny = -ny;
      nz = -nz;
    }
    if (nx * LENS[0] + ny * LENS[1] + nz * LENS[2] <= 0) {
      continue;
    }
    c.beginPath();
    for (const [i, corner] of face.entries()) {
      const point = project(corner[0], corner[1], corner[2]);
      if (i === 0) {
        c.moveTo(point.x, point.y);
      } else {
        c.lineTo(point.x, point.y);
      }
    }
    c.closePath();
    const tone = lit(base, exposure(nx, ny, nz));
    c.fillStyle = tone;
    c.fill();
    c.strokeStyle = tone;
    c.stroke();
  }
}

/** The faces of a shape sawn out of a plank: its outline from the side, and how thick it is. */
function plank(
  profile: Profile,
  across0: number,
  across1: number,
  place: (along: number, across: number, up: number) => Vec3,
): Vec3[][] {
  const near = profile.map(([along, up]) => place(along, across1, up));
  const far = profile.map(([along, up]) => place(along, across0, up));
  const faces: Vec3[][] = [near, far];
  for (const [i, corner] of near.entries()) {
    const j = (i + 1) % near.length;
    const next = near[j];
    const farNext = far[j];
    const farHere = far[i];
    if (next && farNext && farHere) {
      faces.push([corner, next, farNext, farHere]);
    }
  }
  return faces;
}

function halfHull(sorted: readonly Vec2[]): Vec2[] {
  const chain: Vec2[] = [];
  for (const point of sorted) {
    while (chain.length >= 2) {
      const last = chain.at(-1);
      const before = chain.at(-2);
      if (
        !last ||
        !before ||
        (last.x - before.x) * (point.y - before.y) - (last.y - before.y) * (point.x - before.x) > 0
      ) {
        break;
      }
      chain.pop();
    }
    chain.push(point);
  }
  chain.pop();
  return chain;
}

/** The outline around a handful of points, always wound the same way. */
function hullOf(points: readonly Vec2[]): Vec2[] {
  const sorted = points.toSorted((a, b) => a.x - b.x || a.y - b.y);
  return [...halfHull(sorted), ...halfHull(sorted.toReversed())];
}

const ROUND_X = VIEW.across * Math.SQRT2;
const ROUND_Y = VIEW.down * Math.SQRT2;

function drawCylinder(
  c: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  z0: number,
  z1: number,
  base: Rgb,
  top: Rgb = base,
): void {
  const low = project(x, y, z0);
  const high = project(x, y, z1);
  const rx = radius * ROUND_X;
  const ry = radius * ROUND_Y;
  const side = c.createLinearGradient(low.x - rx, 0, low.x + rx, 0);
  side.addColorStop(0, lit(base, 0.84));
  side.addColorStop(0.4, lit(base, 0.62));
  side.addColorStop(1, lit(base, 0.4));
  c.beginPath();
  c.moveTo(high.x - rx, high.y);
  c.lineTo(low.x - rx, low.y);
  c.ellipse(low.x, low.y, rx, ry, 0, Math.PI, 0, true);
  c.lineTo(high.x + rx, high.y);
  c.closePath();
  c.fillStyle = side;
  c.fill();
  c.beginPath();
  c.ellipse(high.x, high.y, rx, ry, 0, 0, Math.PI * 2);
  c.fillStyle = lit(top, 1.05);
  c.fill();
}

const STUD_RX = 2.7 * ROUND_X;
const STUD_RY = 2.7 * ROUND_Y;
const STUD_RISE = 2.7;

function brickRing(x: number, y: number, yaw: number, look: BrickLook): Vec2[] {
  const half = look.long ? 16 : 8;
  return boxRing(x, y, yaw, -half, half, -8, 8);
}

function drawBrick(
  c: CanvasRenderingContext2D,
  x: number,
  y: number,
  z: number,
  yaw: number,
  look: BrickLook,
): void {
  drawPrism(c, brickRing(x, y, yaw, look), z, z + BRICK_H, look.colour);
  const cos = Math.cos(yaw);
  const sin = Math.sin(yaw);
  const studs = look.long ? 4 : 2;
  const sideTone = lit(look.colour, 0.6);
  const topTone = lit(look.colour, 1.2);
  for (let i = 0; i < studs; i += 1) {
    const lx = (i - (studs - 1) / 2) * 8;
    for (const ly of [-4, 4]) {
      const point = project(x + lx * cos - ly * sin, y + lx * sin + ly * cos, z + BRICK_H);
      c.fillStyle = sideTone;
      c.beginPath();
      c.ellipse(point.x, point.y, STUD_RX, STUD_RY, 0, 0, Math.PI * 2);
      c.fill();
      c.fillRect(point.x - STUD_RX, point.y - STUD_RISE, STUD_RX * 2, STUD_RISE);
      c.fillStyle = topTone;
      c.beginPath();
      c.ellipse(point.x, point.y - STUD_RISE, STUD_RX, STUD_RY, 0, 0, Math.PI * 2);
      c.fill();
    }
  }
}

/** The joint angles that put the wrist at a point; `bend` picks which way the elbow folds. */
function poseFor(wristX: number, wristZ: number, bend: 1 | -1): ArmPose {
  const dx = wristX - SHOULDER.x;
  const dz = wristZ - SHOULDER.z;
  const span = Math.hypot(dx, dz) || 1;
  const reach = Math.min(span, LINK * 2 - 0.01);
  const ux = dx / span;
  const uz = dz / span;
  const rise = Math.sqrt(LINK * LINK - (reach / 2) ** 2);
  const elbowX = (ux * reach) / 2 - uz * rise * bend;
  const elbowZ = (uz * reach) / 2 + ux * rise * bend;
  const fore = Math.atan2(uz * reach - elbowZ, ux * reach - elbowX);
  return {
    upper: Math.atan2(elbowZ, elbowX),
    // A forearm folded back counts as turned over the top, never underneath
    fore: fore < -Math.PI / 2 ? fore + Math.PI * 2 : fore,
  };
}

function blend(from: ArmPose, to: ArmPose, t: number): ArmPose {
  return { upper: lerp(from.upper, to.upper, t), fore: lerp(from.fore, to.fore, t) };
}

const ARM_REST = poseFor(-3, 45, -1);
const ARM_HOVER = poseFor(REACH, 38, 1);
const ARM_GRIP = poseFor(REACH, CLAW_DROP, 1);
const ARM_STOW = poseFor(-17, 58, -1);

/** Corner marks around a box of the picture: what the robot's camera has picked out. */
function drawBracket(
  c: CanvasRenderingContext2D,
  minX: number,
  minY: number,
  maxX: number,
  maxY: number,
  alpha: number,
  grow: number,
): void {
  const midX = (minX + maxX) / 2;
  const midY = (minY + maxY) / 2;
  const halfW = ((maxX - minX) / 2 + 5) * grow;
  const halfH = ((maxY - minY) / 2 + 5) * grow;
  const arm = 7;
  c.strokeStyle = css(TEAL, alpha);
  c.lineWidth = 1.8;
  c.lineCap = 'round';
  c.lineJoin = 'round';
  c.beginPath();
  for (const sx of [-1, 1]) {
    for (const sy of [-1, 1]) {
      const x = midX + sx * halfW;
      const y = midY + sy * halfH;
      c.moveTo(x - sx * arm, y);
      c.lineTo(x, y);
      c.lineTo(x, y - sy * arm);
    }
  }
  c.stroke();
  // How sure it is: a bar, most of the way full
  const barY = midY + halfH + 5;
  c.strokeStyle = css(TEAL, alpha * 0.3);
  c.beginPath();
  c.moveTo(midX - halfW, barY);
  c.lineTo(midX + halfW, barY);
  c.stroke();
  c.strokeStyle = css(WHITE, alpha);
  c.beginPath();
  c.moveTo(midX - halfW, barY);
  c.lineTo(midX - halfW + halfW * 2 * 0.93, barY);
  c.stroke();
}

interface RobotView {
  readonly x: number;
  readonly y: number;
  readonly yaw: number;
  readonly tread: number;
  readonly arm: ArmPose;
  /** 0 = claw open, 1 = closed on a brick. */
  readonly grip: number;
  readonly held: { readonly look: BrickLook; readonly yaw: number } | null;
  readonly hopper: readonly BrickLook[];
  readonly lidarAngle: number;
}

/** The robot's own frame: `along` its heading, `across` to its left, `up`. */
interface Rig {
  readonly cos: number;
  readonly sin: number;
  place(along: number, across: number, up: number): Vec3;
  spot(along: number, across: number, up: number): Vec2;
  depth(along: number, across: number): number;
}

function rigOf(robot: RobotView): Rig {
  const cos = Math.cos(robot.yaw);
  const sin = Math.sin(robot.yaw);
  const place = (along: number, across: number, up: number): Vec3 => [
    robot.x + along * cos - across * sin,
    robot.y + along * sin + across * cos,
    up,
  ];
  return {
    cos,
    sin,
    place,
    spot(along, across, up) {
      const point = place(along, across, up);
      return project(point[0], point[1], point[2]);
    },
    depth(along, across) {
      const point = place(along, across, 0);
      return point[0] + point[1];
    },
  };
}

/** A flat mark painted on the robot, given by its corners in the robot's own frame. */
function patch(
  c: CanvasRenderingContext2D,
  rig: Rig,
  corners: readonly Vec3[],
  tone: string,
): void {
  c.beginPath();
  for (const [i, [along, across, up]] of corners.entries()) {
    const point = rig.spot(along, across, up);
    if (i === 0) {
      c.moveTo(point.x, point.y);
    } else {
      c.lineTo(point.x, point.y);
    }
  }
  c.closePath();
  c.fillStyle = tone;
  c.fill();
}

/** A round mark on one of the robot's upright faces: its flank, or its front. */
function disc(
  c: CanvasRenderingContext2D,
  rig: Rig,
  face: 'flank' | 'front',
  along: number,
  across: number,
  up: number,
  radius: number,
  tone: string,
): void {
  const rim: Vec3[] = [];
  for (let k = 0; k < 14; k += 1) {
    const turn = (k / 14) * Math.PI * 2;
    const reach = Math.cos(turn) * radius;
    rim.push(
      face === 'flank'
        ? [along + reach, across, up + Math.sin(turn) * radius]
        : [along, across + reach, up + Math.sin(turn) * radius],
    );
  }
  patch(c, rig, rim, tone);
}

const TRACK: Profile = [
  [-30, 7.5],
  [-27.5, 2.5],
  [-22, 0],
  [22, 0],
  [27.5, 2.5],
  [30, 7.5],
  [27.5, 12.5],
  [22, 15],
  [-22, 15],
  [-27.5, 12.5],
];
const TRACK_PLATE: Profile = TRACK.map(([along, up]) => [along * 0.86, 7.5 + (up - 7.5) * 0.6]);
const HULL: Profile = [
  [-27, 9],
  [25, 9],
  [31, 13.5],
  [31, 18],
  [22, 25],
  [-27, 25],
];
const HEAD: Profile = [
  [12.5, 25],
  [22, 25],
  [23, 26.5],
  [23, 34],
  [21, 36],
  [12.5, 36],
];
const HOPPER: Profile = [
  [-28, 25],
  [-8, 25],
  [-6.5, 37],
  [-29.5, 37],
];
/** Where the bricks it is carrying lie in the hopper: along, across, up, and a turn. */
const HOPPER_SLOTS: readonly (readonly [number, number, number, number])[] = [
  [-17.5, -6, 30, 0.2],
  [-18.5, 6, 30.5, 1.3],
  [-18, 0, 39.5, 0.7],
  [-17, -5, 48.5, 1.5],
  [-18.5, 5, 49, 0.1],
];

function drawRobotBody(c: CanvasRenderingContext2D, robot: RobotView): void {
  const rig = rigOf(robot);
  const { cos, sin } = rig;
  const facesLens = cos + sin > 0;

  const drawTrack = (side: 1 | -1): void => {
    drawSolid(c, plank(TRACK, side * 15, side * 25, rig.place), RUBBER);
    // Lugs across the top of the belt, moving as it drives
    c.strokeStyle = 'rgba(8, 9, 15, 0.75)';
    c.lineWidth = 1.5;
    c.lineCap = 'butt';
    c.beginPath();
    const offset = ((robot.tread % 5.5) + 5.5) % 5.5;
    for (let along = -21.5 + offset; along <= 21.5; along += 5.5) {
      const from = rig.spot(along, side * 15, 15);
      const to = rig.spot(along, side * 25, 15);
      c.moveTo(from.x, from.y);
      c.lineTo(to.x, to.y);
    }
    c.stroke();
    if (side * (cos - sin) <= 0) {
      return;
    }
    // The flank that shows: side plate and road wheels
    const level = exposure(-sin * side, cos * side, 0);
    const flank = side * 25.1;
    patch(
      c,
      rig,
      TRACK_PLATE.map(([along, up]): Vec3 => [along, flank, up]),
      lit(mix(RUBBER, GRAPHITE, 0.55), level),
    );
    const roll = robot.tread / 5.2;
    for (const hub of [-18, 0, 18]) {
      disc(c, rig, 'flank', hub, flank, 7.5, 5.2, '#0c0d14');
      disc(c, rig, 'flank', hub, flank, 7.5, 3.5, lit(STEEL, level));
      disc(c, rig, 'flank', hub, flank, 7.5, 1.3, '#0c0d14');
      disc(
        c,
        rig,
        'flank',
        hub + Math.cos(roll) * 2.4,
        flank,
        7.5 + Math.sin(roll) * 2.4,
        0.8,
        '#0c0d14',
      );
    }
  };

  const drawHull = (): void => {
    drawSolid(c, plank(HULL, -14.5, 14.5, rig.place), ORANGE);
    patch(
      c,
      rig,
      [
        [6, -14.5, 25.05],
        [10.5, -14.5, 25.05],
        [10.5, 14.5, 25.05],
        [6, 14.5, 25.05],
      ],
      lit(CREAM, 1.05),
    );
    for (const side of [-1, 1] as const) {
      if (side * (cos - sin) > 0) {
        // The same stripe carried down whichever flank shows
        patch(
          c,
          rig,
          [
            [6, side * 14.6, 9.5],
            [10.5, side * 14.6, 9.5],
            [10.5, side * 14.6, 25],
            [6, side * 14.6, 25],
          ],
          lit(CREAM, exposure(-sin * side, cos * side, 0)),
        );
      }
    }
    if (7 * (cos + sin) + 9 * LENS[2] > 0) {
      // A dark window let into the slope of the nose
      patch(
        c,
        rig,
        [
          [29.6, -9, 19.2],
          [29.6, 9, 19.2],
          [23.6, 9, 23.85],
          [23.6, -9, 23.85],
        ],
        INK,
      );
    }
    if (!facesLens) {
      disc(c, rig, 'front', -27.1, 8.5, 19.5, 1.7, css(TEAL));
      disc(c, rig, 'front', -27.1, -8.5, 19.5, 1.7, '#e5352f');
    }
  };

  const drawHead = (): void => {
    drawSolid(c, plank(HEAD, -11.5, 11.5, rig.place), CREAM);
    if (!facesLens) {
      return;
    }
    // Two lenses behind one visor: the face of the thing
    patch(
      c,
      rig,
      [
        [23.1, -9.8, 27.4],
        [23.1, 9.8, 27.4],
        [23.1, 9.8, 33.8],
        [23.1, -9.8, 33.8],
      ],
      INK,
    );
    for (const eye of [-4.9, 4.9]) {
      disc(c, rig, 'front', 23.2, eye, 30.6, 2.9, css(TEAL));
      disc(c, rig, 'front', 23.2, eye, 30.6, 1.9, '#062630');
      const glint = rig.spot(23.2, eye - 0.9, 31.5);
      c.fillStyle = '#ffffff';
      c.beginPath();
      c.arc(glint.x, glint.y, 1, 0, Math.PI * 2);
      c.fill();
    }
  };

  const drawPedestal = (): void => {
    const foot = rig.place(SHOULDER.x, 0, 0);
    drawCylinder(c, foot[0], foot[1], 5.6, 25, SHOULDER.z, GRAPHITE);
  };

  const drawHopper = (): void => {
    const bin = plank(HOPPER, -14, 14, rig.place);
    drawSolid(c, bin, GRAPHITE);
    patch(
      c,
      rig,
      [
        [-28, -12.2, 37.05],
        [-8, -12.2, 37.05],
        [-8, 12.2, 37.05],
        [-28, 12.2, 37.05],
      ],
      '#10131b',
    );
    for (const [i, look] of robot.hopper.entries()) {
      const slot = HOPPER_SLOTS[i];
      if (slot) {
        const [along, across, up, turn] = slot;
        const spot = rig.place(along, across, 0);
        drawBrick(c, spot[0], spot[1], up, robot.yaw + turn, { colour: look.colour, long: false });
      }
    }
    // Its near walls again, over the bricks that lie inside them
    drawSolid(
      c,
      bin.filter((_, i) => i !== 4),
      GRAPHITE,
    );
  };

  const drawLidar = (): void => {
    const foot = rig.place(LIDAR.x, 0, 0);
    drawCylinder(c, foot[0], foot[1], 1.9, 37, 50, RUBBER);
    drawCylinder(c, foot[0], foot[1], 7, 50, 57, RUBBER, GRAPHITE);
    const band = project(foot[0], foot[1], LIDAR.z);
    c.strokeStyle = css(TEAL, 0.95);
    c.lineWidth = 1.7;
    c.beginPath();
    c.ellipse(band.x, band.y, 7 * ROUND_X, 7 * ROUND_Y, 0, 0, Math.PI);
    c.stroke();
    const hub = project(foot[0], foot[1], 57);
    const mark = project(
      foot[0] + Math.cos(robot.lidarAngle) * 5.8,
      foot[1] + Math.sin(robot.lidarAngle) * 5.8,
      57,
    );
    c.strokeStyle = css(TEAL);
    c.lineWidth = 1.5;
    c.lineCap = 'round';
    c.beginPath();
    c.moveTo(hub.x, hub.y);
    c.lineTo(mark.x, mark.y);
    c.stroke();
  };

  const ground = [
    { depth: rig.depth(0, -20), draw: (): void => drawTrack(-1) },
    { depth: rig.depth(0, 0), draw: drawHull },
    { depth: rig.depth(0, 20), draw: (): void => drawTrack(1) },
  ];
  ground.sort((a, b) => a.depth - b.depth);
  for (const part of ground) {
    part.draw();
  }
  // The lidar stands behind the hopper or in front of it, depending on which way the robot faces
  const lidarBehind = rig.depth(LIDAR.x, 0) < rig.depth(-18, 0);
  if (lidarBehind) {
    drawLidar();
  }
  const deck = [
    { depth: rig.depth(18, 0), draw: drawHead },
    { depth: rig.depth(SHOULDER.x, 0), draw: drawPedestal },
    { depth: rig.depth(-18, 0), draw: drawHopper },
  ];
  deck.sort((a, b) => a.depth - b.depth);
  for (const part of deck) {
    part.draw();
  }
  if (!lidarBehind) {
    drawLidar();
  }
}

/** Where the arm's joints are, in the robot's own frame. */
function armJoints(pose: ArmPose): {
  elbowX: number;
  elbowZ: number;
  wristX: number;
  wristZ: number;
} {
  const elbowX = SHOULDER.x + Math.cos(pose.upper) * LINK;
  const elbowZ = SHOULDER.z + Math.sin(pose.upper) * LINK;
  return {
    elbowX,
    elbowZ,
    wristX: elbowX + Math.cos(pose.fore) * LINK,
    wristZ: elbowZ + Math.sin(pose.fore) * LINK,
  };
}

function drawRobotArm(c: CanvasRenderingContext2D, robot: RobotView): void {
  const rig = rigOf(robot);
  const { elbowX, elbowZ, wristX, wristZ } = armJoints(robot.arm);
  const p0 = rig.spot(SHOULDER.x, 0, SHOULDER.z);
  const p1 = rig.spot(elbowX, 0, elbowZ);
  const p2 = rig.spot(wristX, 0, wristZ);
  c.lineCap = 'round';
  c.lineJoin = 'round';

  // The claw hangs straight down from the wrist: a bar and two prongs
  const gape = 8.9 + (1 - robot.grip) * 4.8;
  const barZ = wristZ - 3.5;
  const tipZ = wristZ - 15.5;
  const prong = (side: number): void => {
    const top = rig.spot(wristX, side * gape, barZ);
    const tip = rig.spot(wristX, side * gape, tipZ);
    const hook = rig.spot(wristX, side * (gape - 2.4), tipZ - 0.6);
    for (const [width, tone] of [
      [4.2, INK],
      [1.4, css(STEEL)],
    ] as const) {
      c.strokeStyle = tone;
      c.lineWidth = width;
      c.beginPath();
      c.moveTo(top.x, top.y);
      c.lineTo(tip.x, tip.y);
      c.lineTo(hook.x, hook.y);
      c.stroke();
    }
  };
  const nearSide = rig.depth(wristX, gape) > rig.depth(wristX, -gape) ? 1 : -1;
  prong(-nearSide);
  if (robot.held) {
    const spot = rig.place(wristX, 0, 0);
    drawBrick(c, spot[0], spot[1], wristZ - CLAW_DROP, robot.yaw + robot.held.yaw, robot.held.look);
  }
  prong(nearSide);
  const barFrom = rig.spot(wristX, -gape, barZ);
  const barTo = rig.spot(wristX, gape, barZ);
  const palm = rig.spot(wristX, 0, barZ);
  c.strokeStyle = INK;
  c.lineWidth = 4.6;
  c.beginPath();
  c.moveTo(barFrom.x, barFrom.y);
  c.lineTo(barTo.x, barTo.y);
  c.moveTo(p2.x, p2.y);
  c.lineTo(palm.x, palm.y);
  c.stroke();

  for (const [width, tone] of [
    [9.4, INK],
    [6, css(CREAM)],
  ] as const) {
    c.strokeStyle = tone;
    c.lineWidth = width;
    c.beginPath();
    c.moveTo(p0.x, p0.y);
    c.lineTo(p1.x, p1.y);
    c.lineTo(p2.x, p2.y);
    c.stroke();
  }
  // The shaded underside of each link
  c.strokeStyle = 'rgba(96, 84, 110, 0.4)';
  c.lineWidth = 2;
  c.lineCap = 'butt';
  c.beginPath();
  c.moveTo(p0.x, p0.y + 2);
  c.lineTo(p1.x, p1.y + 2);
  c.lineTo(p2.x, p2.y + 2);
  c.stroke();
  for (const [point, radius] of [
    [p0, 5.2],
    [p1, 4.7],
    [p2, 3.7],
  ] as const) {
    c.fillStyle = INK;
    c.beginPath();
    c.arc(point.x, point.y, radius, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = css(ORANGE);
    c.beginPath();
    c.arc(point.x, point.y, radius - 1.8, 0, Math.PI * 2);
    c.fill();
  }
}

const ROOM = { x: -24, y: -16, w: DEMO_W + 48, h: DEMO_H + 32 } as const;
const FAR = 620;
const LAMP_POOL = { x: 166, y: 146 } as const;

function paintRoom(density: number): Layer | null {
  return paintLayer(density, ROOM.w, ROOM.h, (ctx) => {
    ctx.translate(-ROOM.x, -ROOM.y);
    const random = seeded(2025);

    // Two walls of arena boards; the one on the right is turned toward the lamp
    for (const [flip, upper, boards, stripe, rail] of [
      [-1, '#12172a', '#222b45', '#7b3f22', '#323e64'],
      [1, '#1a2036', '#35415f', '#b35a22', '#4f5d86'],
    ] as const) {
      ctx.save();
      ctx.transform(flip * VIEW.across, VIEW.down, 0, -VIEW.up, VIEW.x, VIEW.y);
      ctx.fillStyle = upper;
      ctx.fillRect(0, WALL, FAR, 320);
      ctx.fillStyle = boards;
      ctx.fillRect(0, 0, FAR, WALL);
      ctx.fillStyle = stripe;
      ctx.fillRect(0, 21, FAR, 9);
      ctx.fillStyle = rail;
      ctx.fillRect(0, WALL, FAR, 5);
      ctx.fillStyle = 'rgba(214, 224, 255, 0.45)';
      ctx.fillRect(0, WALL + 4.2, FAR, 0.9);
      ctx.fillStyle = 'rgba(8, 10, 26, 0.5)';
      for (let u = 72; u < FAR; u += 72) {
        ctx.fillRect(u, 0, 1.1, WALL);
      }
      ctx.fillStyle = 'rgba(214, 224, 255, 0.3)';
      for (let u = 72; u < FAR; u += 72) {
        for (const z of [8, WALL - 8]) {
          ctx.fillRect(u - 5, z, 1.4, 1.4);
          ctx.fillRect(u + 4.6, z, 1.4, 1.4);
        }
      }
      // A skirting board, scuffed dark
      ctx.fillStyle = 'rgba(6, 8, 20, 0.45)';
      ctx.fillRect(0, 0, FAR, 3.5);
      ctx.restore();
    }

    // The lamp's light reaches the foot of the walls; higher up they are lost in the dark
    const corner = project(0, 0, 0);
    const leftFoot = project(0, FAR, 0);
    const rightFoot = project(FAR, 0, 0);
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(leftFoot.x, leftFoot.y);
    ctx.lineTo(corner.x, corner.y);
    ctx.lineTo(rightFoot.x, rightFoot.y);
    ctx.lineTo(rightFoot.x, ROOM.y);
    ctx.lineTo(leftFoot.x, ROOM.y);
    ctx.closePath();
    ctx.clip();
    const spill = ctx.createRadialGradient(
      corner.x,
      corner.y + 90,
      20,
      corner.x,
      corner.y + 90,
      380,
    );
    spill.addColorStop(0, 'rgba(255, 226, 184, 0.2)');
    spill.addColorStop(1, 'rgba(255, 226, 184, 0)');
    ctx.fillStyle = spill;
    ctx.fillRect(ROOM.x, ROOM.y, ROOM.w, ROOM.h);
    const dark = ctx.createLinearGradient(0, 120, 0, ROOM.y);
    dark.addColorStop(0, 'rgba(4, 6, 16, 0)');
    dark.addColorStop(1, 'rgba(4, 6, 16, 0.62)');
    ctx.fillStyle = dark;
    ctx.fillRect(ROOM.x, ROOM.y, ROOM.w, ROOM.h);
    ctx.restore();
    ctx.fillStyle = 'rgba(6, 8, 20, 0.7)';
    ctx.fillRect(corner.x - 0.8, ROOM.y, 1.6, corner.y - ROOM.y);

    // The floor
    ctx.save();
    layOnFloor(ctx);
    ctx.fillStyle = '#262d40';
    ctx.fillRect(0, 0, FAR, FAR);
    ctx.fillStyle = 'rgba(8, 10, 24, 0.4)';
    for (let line = 110; line < FAR; line += 110) {
      ctx.fillRect(line, 0, 1.1, FAR);
      ctx.fillRect(0, line, FAR, 1.1);
    }
    ctx.fillStyle = 'rgba(170, 184, 230, 0.07)';
    for (let line = 110; line < FAR; line += 110) {
      ctx.fillRect(line + 1.1, 0, 0.9, FAR);
      ctx.fillRect(0, line + 1.1, FAR, 0.9);
    }
    // Scuffs left by a season of practice runs
    ctx.lineCap = 'round';
    for (let i = 0; i < 30; i += 1) {
      const x = 30 + random() * 340;
      const y = 30 + random() * 340;
      const radius = 20 + random() * 60;
      const start = random() * Math.PI * 2;
      const shade = random() < 0.5 ? '8, 10, 24' : '190, 204, 240';
      ctx.strokeStyle = `rgba(${shade}, ${0.04 + random() * 0.07})`;
      ctx.lineWidth = 1 + random() * 2.4;
      ctx.beginPath();
      ctx.arc(x, y, radius, start, start + 0.3 + random() * 0.9);
      ctx.stroke();
    }
    // The arena's boundary line, tape around the home pad, and marks where the robot parks
    ctx.strokeStyle = 'rgba(244, 236, 220, 0.2)';
    ctx.lineWidth = 2.2;
    ctx.strokeRect(15, 15, FAR, FAR);
    ctx.strokeStyle = 'rgba(244, 122, 31, 0.9)';
    ctx.lineWidth = 3.2;
    ctx.strokeRect(PAD.x - 33, PAD.y - 33, 66, 66);
    ctx.strokeStyle = 'rgba(244, 236, 220, 0.5)';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    for (const sy of [-1, 1]) {
      ctx.moveTo(DOCK.x + 36, DOCK.y + sy * 19);
      ctx.lineTo(DOCK.x + 36, DOCK.y + sy * 31);
      ctx.lineTo(DOCK.x + 24, DOCK.y + sy * 31);
      ctx.moveTo(DOCK.x - 24, DOCK.y + sy * 31);
      ctx.lineTo(DOCK.x - 36, DOCK.y + sy * 31);
      ctx.lineTo(DOCK.x - 36, DOCK.y + sy * 19);
    }
    ctx.stroke();

    // One lamp over the middle of the floor
    const pool = ctx.createRadialGradient(
      LAMP_POOL.x,
      LAMP_POOL.y,
      10,
      LAMP_POOL.x,
      LAMP_POOL.y,
      250,
    );
    pool.addColorStop(0, 'rgba(255, 228, 186, 0.36)');
    pool.addColorStop(0.45, 'rgba(255, 228, 186, 0.15)');
    pool.addColorStop(1, 'rgba(255, 228, 186, 0)');
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = pool;
    ctx.fillRect(0, 0, FAR, FAR);
    ctx.globalCompositeOperation = 'source-over';
    // Where floor meets wall it is always darker
    for (const sideways of [false, true]) {
      const nook = sideways
        ? ctx.createLinearGradient(0, 0, 0, 30)
        : ctx.createLinearGradient(0, 0, 30, 0);
      nook.addColorStop(0, 'rgba(4, 6, 16, 0.55)');
      nook.addColorStop(1, 'rgba(4, 6, 16, 0)');
      ctx.fillStyle = nook;
      ctx.fillRect(0, 0, sideways ? FAR : 30, sideways ? 30 : FAR);
    }
    ctx.restore();
  });
}

/** The nearest point to `spot` a brick may lie on: in view, and clear of the pad. */
function ontoFloor(spot: Vec2): Vec2 {
  let x = clamp(spot.x, 86, 292);
  let y = clamp(spot.y, 30, 282);
  const over = (x + y - 388) / 2;
  if (over > 0) {
    x = Math.max(86, x - over);
    y = Math.max(30, y - over);
  }
  return { x, y };
}

function lying(colour: string, long: boolean, x: number, y: number, yaw: number): FloorBrick {
  return {
    look: { colour: rgb(colour), long },
    x,
    y,
    yaw,
    landedAt: -10,
    sightAt: -100,
    sightUntil: -100,
  };
}

export const createRobotScene: DemoFactory = (resolution): DemoSurface => {
  const { canvas, ctx } = createSurfaceCanvas(resolution);
  const density = densityOf(canvas);
  const gaze = createGaze();

  const room = ctx ? paintRoom(density) : null;
  const finish = ctx ? createFinish(density, 0.16) : null;
  const tealGlow = ctx ? paintGlow(density, 32, TEAL) : null;

  const random = seeded(93);
  const pick = <T>(items: readonly T[], fallback: T): T =>
    items[Math.floor(random() * items.length)] ?? fallback;
  const anyLook = (): BrickLook => ({
    colour: pick(BRICK_COLOURS, ORANGE),
    long: random() < 0.55,
  });

  let lastMs = 0;
  let mode: Mode = 'seek';
  let modeAt = 0;
  let target: FloorBrick | null = null;
  let held: { look: BrickLook; yaw: number } | null = null;
  let grabbed = false;
  let stowed = false;
  let nextTossAt = 0;
  let scanAt = -100;
  let sweepAt = -100;
  let lidarAngle = 0;
  let beamReach = 0;
  let beamHit = false;
  const bot = { x: 186, y: 128, yaw: 0.5, tread: 0 };
  const arm = { upper: ARM_REST.upper, fore: ARM_REST.fore, grip: 0 };
  const hopper: BrickLook[] = [];
  const flights: Flight[] = [];
  const dots: WallDot[] = [];
  const floor: FloorBrick[] = [
    lying('#e5352f', true, 238, 168, 0.5),
    lying('#f7c51e', false, 140, 58, 0.2),
    lying('#2f80e4', true, 150, 226, -0.9),
    lying('#33b65c', false, 270, 96, 0.7),
    lying('#f7c51e', true, 236, 54, 1.3),
    lying('#e5352f', false, 100, 126, -0.3),
  ];
  const tower: TowerBrick[] = [
    { look: { colour: rgb('#2f80e4'), long: true }, level: 0, yaw: 0.04 },
    { look: { colour: rgb('#33b65c'), long: true }, level: 1, yaw: Math.PI / 2 - 0.05 },
  ];

  function brickCount(): number {
    return floor.length + hopper.length + tower.length + flights.length + (held ? 1 : 0);
  }

  function isFree(x: number, y: number): boolean {
    return (
      Math.hypot(x - DOCK.x, y - DOCK.y) > 60 &&
      Math.hypot(x - bot.x, y - bot.y) > 62 &&
      !floor.some((brick) => Math.hypot(brick.x - x, brick.y - y) < 42) &&
      !flights.some(
        (flight) => flight.land === 'floor' && Math.hypot(flight.toX - x, flight.toY - y) < 42,
      )
    );
  }

  function freeSpot(): Vec2 {
    for (let tries = 0; tries < 60; tries += 1) {
      const x = 86 + random() * 206;
      const y = 30 + random() * 252;
      if (x + y < 380 && x + y > 130 && Math.abs(x - y) < 196 && isFree(x, y)) {
        return { x, y };
      }
    }
    return { x: 180 + random() * 40, y: 110 + random() * 40 };
  }

  function towerSlot(): { z: number; yaw: number; level: number } {
    const level = tower.length + flights.filter((flight) => flight.land === 'tower').length;
    return {
      level,
      z: PAD.top + level * BRICK_H,
      yaw: (level % 2 === 0 ? 0 : Math.PI / 2) + (random() - 0.5) * 0.12,
    };
  }

  function setMode(next: Mode, now: number): void {
    mode = next;
    modeAt = now;
  }

  /** Turns toward a point and drives until `stop` short of it; true once it is there and facing it. */
  function driveTo(x: number, y: number, stop: number, dt: number, pace: number): boolean {
    const dx = x - bot.x;
    const dy = y - bot.y;
    const distance = Math.hypot(dx, dy);
    const error = wrapAngle(Math.atan2(dy, dx) - bot.yaw);
    const turn = clamp(error, -TURN * pace * dt, TURN * pace * dt);
    bot.yaw = wrapAngle(bot.yaw + turn);
    bot.tread += turn * 18;
    const gap = distance - stop;
    if (Math.abs(error) < 0.6 && Math.abs(gap) > 0.6) {
      const stride =
        Math.sign(gap) * Math.min(Math.abs(gap), SPEED * pace * dt * (1 - Math.abs(error) * 0.9));
      bot.x += Math.cos(bot.yaw) * stride;
      bot.y += Math.sin(bot.yaw) * stride;
      bot.tread += stride;
    }
    return Math.abs(gap) < 1.6 && Math.abs(error) < 0.07;
  }

  function nearestBrick(now: number): FloorBrick | null {
    let best: FloorBrick | null = null;
    let bestDistance = Number.POSITIVE_INFINITY;
    for (const brick of floor) {
      const distance = Math.hypot(brick.x - bot.x, brick.y - bot.y);
      if (now - brick.landedAt > 0.3 && distance < bestDistance) {
        best = brick;
        bestDistance = distance;
      }
    }
    return best;
  }

  /** The order it means to take the bricks in: always the nearest one next. */
  function route(now: number): Vec2[] {
    const stops: Vec2[] = [];
    const left = floor.filter((brick) => now - brick.landedAt > 0.3 && brick !== target);
    let from: Vec2 = target ?? bot;
    if (target) {
      stops.push(target);
    }
    while (left.length > 0) {
      let nearest = 0;
      for (const [i, brick] of left.entries()) {
        const best = left[nearest];
        if (
          best &&
          Math.hypot(brick.x - from.x, brick.y - from.y) <
            Math.hypot(best.x - from.x, best.y - from.y)
        ) {
          nearest = i;
        }
      }
      const [next] = left.splice(nearest, 1);
      if (!next) {
        break;
      }
      stops.push(next);
      from = next;
    }
    return stops;
  }

  function castLidar(angle: number, now: number): void {
    const fromX = bot.x + LIDAR.x * Math.cos(bot.yaw);
    const fromY = bot.y + LIDAR.x * Math.sin(bot.yaw);
    const dx = Math.cos(angle);
    const dy = Math.sin(angle);
    const toLeftWall = dx < -0.001 ? -fromX / dx : Number.POSITIVE_INFINITY;
    const toRightWall = dy < -0.001 ? -fromY / dy : Number.POSITIVE_INFINITY;
    const reach = Math.min(toLeftWall, toRightWall);
    beamHit = reach < 520;
    beamReach = beamHit ? reach : 120;
    if (beamHit) {
      dots.push({
        x: Math.max(0, fromX + dx * reach),
        y: Math.max(0, fromY + dy * reach),
        at: now,
      });
      if (dots.length > 340) {
        dots.shift();
      }
    }
  }

  function step(dt: number, now: number): void {
    const sweeping = now - sweepAt < SWEEP_SECONDS;
    const pace = sweeping ? SWEEP_PACE : 1;
    const capacity = sweeping ? MOST_BRICKS : HOPPER_ROOM;

    // Bricks in the air come down where they were sent
    for (let i = flights.length - 1; i >= 0; i -= 1) {
      const flight = flights[i];
      if (flight && now >= flight.start + flight.time) {
        flights.splice(i, 1);
        if (flight.land === 'tower') {
          tower.push({ look: flight.look, level: tower.length, yaw: flight.toYaw });
        } else {
          floor.push({
            look: flight.look,
            x: flight.toX,
            y: flight.toY,
            yaw: flight.toYaw,
            landedAt: now,
            sightAt: -100,
            sightUntil: -100,
          });
        }
      }
    }

    let want: ArmPose = ARM_REST;
    let grip = 0;
    if (mode === 'seek') {
      if (target && !floor.includes(target)) {
        target = null;
      }
      if (hopper.length >= capacity) {
        target = null;
        setMode('home', now);
      } else {
        target ??= nearestBrick(now);
        if (target) {
          if (driveTo(target.x, target.y, REACH, dt, pace)) {
            grabbed = false;
            stowed = false;
            setMode('pick', now);
          }
        } else if (flights.length === 0) {
          if (hopper.length > 0) {
            setMode('home', now);
          } else if (tower.length > 0) {
            setMode('rest', now);
          }
        }
      }
    } else if (mode === 'pick') {
      // Unfold out over the brick, down, close, then swing it over the top into the hopper
      const p = (now - modeAt) / (PICK_SECONDS / pace);
      if (p < 0.3) {
        want = blend(ARM_REST, ARM_HOVER, smoothstep(0, 0.3, p));
      } else if (p < 0.52) {
        want = blend(ARM_HOVER, ARM_GRIP, smoothstep(0.3, 0.42, p));
        grip = smoothstep(0.42, 0.5, p);
      } else if (p < 0.88) {
        want = blend(ARM_GRIP, ARM_STOW, smoothstep(0.52, 0.88, p));
        grip = 1;
      } else {
        want = blend(ARM_STOW, ARM_REST, smoothstep(0.91, 1, p));
        grip = 1 - smoothstep(0.88, 0.92, p);
      }
      if (p >= 0.5 && !grabbed) {
        grabbed = true;
        const index = target ? floor.indexOf(target) : -1;
        if (target && index >= 0) {
          floor.splice(index, 1);
          held = { look: target.look, yaw: target.yaw - bot.yaw };
        }
      }
      if (p >= 0.9 && !stowed) {
        stowed = true;
        if (held) {
          hopper.push(held.look);
          held = null;
        }
      }
      if (p >= 1) {
        target = null;
        setMode('seek', now);
      }
    } else if (mode === 'home') {
      if (driveTo(DOCK.x, DOCK.y, 0, dt, pace)) {
        // Parked: now square up to the pad
        const error = wrapAngle(Math.PI - bot.yaw);
        const turn = clamp(error, -TURN * pace * dt, TURN * pace * dt);
        bot.yaw = wrapAngle(bot.yaw + turn);
        bot.tread += turn * 18;
        if (Math.abs(error) < 0.05) {
          nextTossAt = now + 0.2;
          setMode('unload', now);
        }
      }
    } else if (mode === 'unload') {
      if (hopper.length > 0 && now >= nextTossAt) {
        const look = hopper.pop();
        if (look) {
          const slot = towerSlot();
          flights.push({
            look,
            fromX: bot.x - 18 * Math.cos(bot.yaw),
            fromY: bot.y - 18 * Math.sin(bot.yaw),
            fromZ: 38,
            fromYaw: bot.yaw,
            toX: PAD.x,
            toY: PAD.y,
            toZ: slot.z,
            toYaw: slot.yaw,
            start: now,
            time: 0.56 / Math.sqrt(pace),
            lift: 52 + slot.level * 5,
            land: 'tower',
          });
        }
        nextTossAt = now + 0.4 / pace;
      }
      if (hopper.length === 0 && flights.length === 0) {
        setMode(floor.length > 0 ? 'seek' : 'rest', now);
      }
    } else {
      // Nothing left on the floor: a moment to admire the stack, then it all goes back out
      const since = now - modeAt;
      want = {
        upper: 1.15 + Math.sin(since * 7) * 0.2,
        fore: 1.75 + Math.sin(since * 7 + 0.8) * 0.55,
      };
      grip = Math.sin(since * 12) > 0 ? 1 : 0;
      if (floor.length > 0) {
        setMode('seek', now);
      } else if (since > 1.9) {
        for (const [i, brick] of tower.toReversed().entries()) {
          const spot = freeSpot();
          flights.push({
            look: brick.look,
            fromX: PAD.x,
            fromY: PAD.y,
            fromZ: PAD.top + brick.level * BRICK_H,
            fromYaw: brick.yaw,
            toX: spot.x,
            toY: spot.y,
            toZ: 0,
            toYaw: random() * Math.PI,
            start: now + i * 0.07,
            time: 0.74 + random() * 0.2,
            lift: 70 + random() * 36,
            land: 'floor',
          });
        }
        tower.length = 0;
        setMode('seek', now);
      }
    }

    const settle = 1 - Math.exp(-dt * 16 * pace);
    arm.upper += (want.upper - arm.upper) * settle;
    arm.fore += (want.fore - arm.fore) * settle;
    arm.grip += (grip - arm.grip) * (1 - Math.exp(-dt * 26));

    // A brick in its way is shouldered aside, and whatever its camera has in view is marked
    const eyeX = bot.x + Math.cos(bot.yaw) * EYE;
    const eyeY = bot.y + Math.sin(bot.yaw) * EYE;
    for (const brick of floor) {
      const dx = brick.x - bot.x;
      const dy = brick.y - bot.y;
      const distance = Math.hypot(dx, dy) || 1;
      if (distance < 39 && now - brick.landedAt > 0.3) {
        const spot = ontoFloor({
          x: bot.x + (dx / distance) * 39,
          y: bot.y + (dy / distance) * 39,
        });
        brick.x = spot.x;
        brick.y = spot.y;
      }
      const away = Math.hypot(brick.x - eyeX, brick.y - eyeY);
      const off = wrapAngle(Math.atan2(brick.y - eyeY, brick.x - eyeX) - bot.yaw);
      if (away < FOV.reach && Math.abs(off) < FOV.half) {
        if (now > brick.sightUntil) {
          brick.sightAt = now;
        }
        brick.sightUntil = Math.max(brick.sightUntil, now + 1.1);
      }
    }

    // The lidar turns the whole time, and whatever its beam meets is remembered for a while
    const spin = dt * 5.2 * pace;
    const rays = clamp(Math.ceil(dt * 150 * pace), 1, 18);
    for (let k = 1; k <= rays; k += 1) {
      castLidar(lidarAngle + (spin * k) / rays, now);
    }
    lidarAngle = (lidarAngle + spin) % (Math.PI * 2);
  }

  function draw(timeMs: number): void {
    const dt = lastMs > 0 ? clamp((timeMs - lastMs) / 1000, 0.001, 0.08) : 0.016;
    lastMs = timeMs;
    const now = timeMs / 1000;
    gaze.step(dt, now);
    step(dt, now);
    if (!ctx) {
      return;
    }

    const sweepAge = now - sweepAt;
    const sweeping = sweepAge < SWEEP_SECONDS;
    const scanAge = now - scanAt;
    const panX = -gaze.x * 5;
    const panY = -gaze.y * 3;
    const pointer = gaze.point ? { x: gaze.point.x - panX, y: gaze.point.y - panY } : null;

    ctx.clearRect(0, 0, DEMO_W, DEMO_H);
    ctx.save();
    ctx.translate(panX, panY);
    drawLayer(ctx, room, ROOM.x, ROOM.y);

    // What the lidar has seen of the walls
    const life = sweeping ? 6.5 : 2.8;
    for (const dot of dots) {
      const age = now - dot.at;
      if (age < life) {
        const point = project(dot.x, dot.y, LIDAR.z);
        ctx.fillStyle = css(TEAL, (1 - age / life) * 0.95);
        ctx.fillRect(point.x - 1.1, point.y - 1.1, 2.2, 2.2);
      }
    }
    if (sweeping) {
      // The whole outline of the room, drawn out from the corner: the map is complete
      const fade = 1 - smoothstep(SWEEP_SECONDS - 1.2, SWEEP_SECONDS, sweepAge);
      const drawn = Math.min(440, sweepAge * 620);
      ctx.fillStyle = css(mix(TEAL, WHITE, 0.3), 0.85 * fade);
      for (let along = 4; along < drawn; along += 6.5) {
        const left = project(0, along, LIDAR.z);
        const right = project(along, 0, LIDAR.z);
        ctx.fillRect(left.x - 1.2, left.y - 1.2, 2.4, 2.4);
        ctx.fillRect(right.x - 1.2, right.y - 1.2, 2.4, 2.4);
      }
    }

    const inFlight = flights
      .filter((flight) => now >= flight.start)
      .map((flight) => {
        const t = clamp((now - flight.start) / flight.time, 0, 1);
        return {
          look: flight.look,
          x: lerp(flight.fromX, flight.toX, t),
          y: lerp(flight.fromY, flight.toY, t),
          z: lerp(flight.fromZ, flight.toZ, t) + flight.lift * 4 * t * (1 - t),
          yaw: lerp(flight.fromYaw, flight.toYaw, easeOutCubic(t)) + (1 - t) * 2.4,
        };
      });
    const towerTop = PAD.top + tower.length * BRICK_H;
    const eyeX = bot.x + Math.cos(bot.yaw) * EYE;
    const eyeY = bot.y + Math.sin(bot.yaw) * EYE;

    // On the floor: shadows, what the camera takes in, the way it means to go, the ring of a scan
    ctx.save();
    layOnFloor(ctx);
    const cast = (ring: readonly Vec2[], height: number, lifted = 0): void => {
      const reach: Vec2[] = [];
      for (const corner of ring) {
        for (const z of [lifted, lifted + height]) {
          reach.push({ x: corner.x + SHADE.x * z, y: corner.y + SHADE.y * z });
        }
      }
      for (const [i, point] of hullOf(reach).entries()) {
        if (i === 0) {
          ctx.moveTo(point.x, point.y);
        } else {
          ctx.lineTo(point.x, point.y);
        }
      }
      ctx.closePath();
    };
    ctx.fillStyle = 'rgba(5, 7, 18, 0.44)';
    ctx.beginPath();
    cast(boxRing(PAD.x, PAD.y, 0, -PAD.half, PAD.half, -PAD.half, PAD.half), PAD.top);
    if (tower.length > 0) {
      cast(boxRing(PAD.x, PAD.y, 0, -16, 16, -16, 16), towerTop);
    }
    for (const brick of floor) {
      cast(brickRing(brick.x, brick.y, brick.yaw, brick.look), BRICK_H);
    }
    cast(boxRing(bot.x, bot.y, bot.yaw, -29, 30, -25, 25), 15);
    cast(boxRing(bot.x, bot.y, bot.yaw, -27, 26, -14.5, 14.5), 25);
    cast(boxRing(bot.x, bot.y, bot.yaw, 12.5, 23, -11.5, 11.5), 36);
    cast(boxRing(bot.x, bot.y, bot.yaw, -29.5, -6.5, -14, 14), 37 + Math.min(hopper.length, 3) * 5);
    cast(boxRing(bot.x, bot.y, bot.yaw, LIDAR.x - 5, LIDAR.x + 5, -5, 5), 7, 50);
    ctx.fill();
    for (const brick of inFlight) {
      ctx.fillStyle = `rgba(5, 7, 18, ${0.4 * (1 - clamp(brick.z / 140, 0, 0.8))})`;
      ctx.beginPath();
      cast(brickRing(brick.x, brick.y, brick.yaw, brick.look), BRICK_H, brick.z);
      ctx.fill();
    }

    const flare = scanAge >= 0 && scanAge < 0.7 ? 1 - scanAge / 0.7 : 0;
    const cone = ctx.createRadialGradient(eyeX, eyeY, 4, eyeX, eyeY, FOV.reach);
    cone.addColorStop(0, css(TEAL, 0.24 + flare * 0.3));
    cone.addColorStop(1, css(TEAL, 0));
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = cone;
    ctx.beginPath();
    ctx.moveTo(eyeX, eyeY);
    ctx.arc(eyeX, eyeY, FOV.reach, bot.yaw - FOV.half, bot.yaw + FOV.half);
    ctx.closePath();
    ctx.fill();
    ctx.globalCompositeOperation = 'source-over';

    let stops: Vec2[] = [];
    if (sweeping) {
      stops = route(now);
    } else if (target && mode === 'seek') {
      stops = [target];
    }
    if (stops.length > 0) {
      ctx.strokeStyle = css(TEAL, sweeping ? 0.75 : 0.42);
      ctx.lineWidth = sweeping ? 1.7 : 1.3;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.setLineDash([3.5, 6]);
      ctx.lineDashOffset = -now * 26;
      ctx.beginPath();
      ctx.moveTo(bot.x + Math.cos(bot.yaw) * 32, bot.y + Math.sin(bot.yaw) * 32);
      for (const stop of stops) {
        ctx.lineTo(stop.x, stop.y);
      }
      ctx.stroke();
      ctx.setLineDash([]);
    }
    if (scanAge >= 0 && scanAge < 1) {
      for (const [lag, strength] of [
        [0, 0.8],
        [0.09, 0.35],
      ] as const) {
        ctx.strokeStyle = css(TEAL, strength * (1 - scanAge));
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.arc(bot.x, bot.y, Math.max(0, scanAge - lag) * 520, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    ctx.restore();

    // Everything standing on the floor, farthest first
    const robot: RobotView = {
      x: bot.x,
      y: bot.y,
      yaw: bot.yaw,
      tread: bot.tread,
      arm,
      grip: arm.grip,
      held,
      hopper,
      lidarAngle,
    };
    const bodyDepth = bot.x + bot.y;
    const wristAhead = armJoints(arm).wristX * (Math.cos(bot.yaw) + Math.sin(bot.yaw));
    const things: { depth: number; draw: () => void }[] = [
      { depth: bodyDepth, draw: (): void => drawRobotBody(ctx, robot) },
      {
        // The arm reaches over whatever lies under it
        depth: bodyDepth + Math.max(0, wristAhead) + 14,
        draw: (): void => drawRobotArm(ctx, robot),
      },
      {
        depth: PAD.x + PAD.y,
        draw: (): void => {
          const ring = boxRing(PAD.x, PAD.y, 0, -PAD.half, PAD.half, -PAD.half, PAD.half);
          drawPrism(ctx, ring, 0, PAD.top, GRAPHITE);
          traceAt(ctx, boxRing(PAD.x, PAD.y, 0, -20, 20, -20, 20), PAD.top);
          ctx.strokeStyle = css(ORANGE, 0.9);
          ctx.lineWidth = 1.6;
          ctx.stroke();
          for (const brick of tower) {
            drawBrick(ctx, PAD.x, PAD.y, PAD.top + brick.level * BRICK_H, brick.yaw, brick.look);
          }
        },
      },
    ];
    for (const brick of floor) {
      const hop = Math.max(0, 1 - (now - brick.landedAt) / 0.34);
      const z = Math.abs(Math.sin(hop * Math.PI * 1.5)) * hop * 9;
      things.push({
        depth: brick.x + brick.y,
        draw: (): void => drawBrick(ctx, brick.x, brick.y, z, brick.yaw, brick.look),
      });
    }
    for (const brick of inFlight) {
      things.push({
        depth: brick.x + brick.y + brick.z * 0.6,
        draw: (): void => drawBrick(ctx, brick.x, brick.y, brick.z, brick.yaw, brick.look),
      });
    }
    things.sort((a, b) => a.depth - b.depth);
    for (const thing of things) {
      thing.draw();
    }

    // The lidar's beam: bright where it leaves, a spark where it lands
    const lidarX = bot.x + LIDAR.x * Math.cos(bot.yaw);
    const lidarY = bot.y + LIDAR.x * Math.sin(bot.yaw);
    const beamFrom = project(lidarX, lidarY, LIDAR.z);
    const beamTo = project(
      Math.max(0, lidarX + Math.cos(lidarAngle) * beamReach),
      Math.max(0, lidarY + Math.sin(lidarAngle) * beamReach),
      LIDAR.z,
    );
    const beam = ctx.createLinearGradient(beamFrom.x, beamFrom.y, beamTo.x, beamTo.y);
    beam.addColorStop(0, css(TEAL, 0.6));
    beam.addColorStop(0.4, css(TEAL, 0.14));
    beam.addColorStop(1, css(TEAL, beamHit ? 0.22 : 0));
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = beam;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(beamFrom.x, beamFrom.y);
    ctx.lineTo(beamTo.x, beamTo.y);
    ctx.stroke();
    ctx.restore();
    if (beamHit) {
      drawGlow(ctx, tealGlow, beamTo.x, beamTo.y, 9, 0.8);
    }
    drawGlow(ctx, tealGlow, beamFrom.x, beamFrom.y, 13, 0.35);

    // A scan lights the lenses; the camera's marks come up on what it has found
    if (flare > 0 && Math.cos(bot.yaw) + Math.sin(bot.yaw) > 0) {
      const face = project(eyeX, eyeY, 30.6);
      drawGlow(ctx, tealGlow, face.x, face.y, 34, flare);
    }
    for (const brick of floor) {
      let alpha = 0;
      let grow = 1;
      if (now >= brick.sightAt && now < brick.sightUntil) {
        const seen = now - brick.sightAt;
        alpha =
          Math.min(1, seen / 0.1) *
          (1 - smoothstep(brick.sightUntil - 0.45, brick.sightUntil, now)) *
          0.9;
        grow = 1 + (1 - easeOutBack(clamp(seen / 0.28, 0, 1))) * 0.6;
      }
      const centre = project(brick.x, brick.y, BRICK_H / 2);
      if (pointer && Math.hypot(pointer.x - centre.x, pointer.y - centre.y) < 34) {
        alpha = Math.max(alpha, 0.95);
      }
      if (alpha <= 0.01) {
        continue;
      }
      let minX = Number.POSITIVE_INFINITY;
      let minY = Number.POSITIVE_INFINITY;
      let maxX = Number.NEGATIVE_INFINITY;
      let maxY = Number.NEGATIVE_INFINITY;
      for (const corner of brickRing(brick.x, brick.y, brick.yaw, brick.look)) {
        for (const z of [0, BRICK_H + STUD_RISE]) {
          const point = project(corner.x, corner.y, z);
          minX = Math.min(minX, point.x);
          maxX = Math.max(maxX, point.x);
          minY = Math.min(minY, point.y);
          maxY = Math.max(maxY, point.y);
        }
      }
      drawBracket(ctx, minX, minY, maxX, maxY, alpha, grow);
    }
    ctx.restore();

    finish?.apply(ctx, canvas);
  }

  function triggerMove(moveIndex: number): void {
    const now = lastMs / 1000;
    if (moveIndex === 0) {
      // Brick Scan: one look around, and every brick in the arena is found
      scanAt = now;
      for (const brick of floor) {
        brick.sightAt = now + Math.hypot(brick.x - bot.x, brick.y - bot.y) / 520;
        brick.sightUntil = brick.sightAt + SCAN_SECONDS;
      }
    } else {
      // Arena Sweep: the room mapped, and everything in it fetched at a run
      sweepAt = now;
      if (floor.length === 0 && flights.length === 0 && mode !== 'rest') {
        setMode('rest', now - 1.9);
      }
    }
  }

  draw(0);

  return {
    canvas,
    update: draw,
    triggerMove,
    pointer(x: number, y: number, kind: PointerKind): void {
      if (kind === 'leave') {
        gaze.release();
        return;
      }
      gaze.aim(x, y);
      if (kind === 'click' && brickCount() < MOST_BRICKS) {
        // One more brick, dropped where the click fell
        const spot = ontoFloor(unproject(x + gaze.x * 5, y + gaze.y * 3));
        flights.push({
          look: anyLook(),
          fromX: spot.x,
          fromY: spot.y,
          fromZ: 150,
          fromYaw: random() * Math.PI,
          toX: spot.x,
          toY: spot.y,
          toZ: 0,
          toYaw: random() * Math.PI,
          start: lastMs / 1000,
          time: 0.42,
          lift: 0,
          land: 'floor',
        });
      }
    },
    dispose(): void {
      floor.length = 0;
      flights.length = 0;
      dots.length = 0;
      tower.length = 0;
      hopper.length = 0;
    },
  };
};
