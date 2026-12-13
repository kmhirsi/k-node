/**
 * Delamain: a plan becomes a rocket. A projector holds the plan as a graph of tickets. Small drones
 * work it in parallel: one carries a ticket's part to the pad and fits it, a second tests the fit,
 * a third signs the ticket off on the plan, and only then may whatever depends on it begin. When the
 * last ticket is signed off the rocket ships, and the next plan is drawn up.
 */
import {
  type Layer,
  type Rgb,
  type Scene,
  type Stage,
  clamp,
  css,
  drawGlow,
  drawLayer,
  easeOutBack,
  easeOutCubic,
  fillDisc,
  fillOval,
  fillPoly,
  lerp,
  mix,
  paintGlow,
  paintLayer,
  pulse,
  rgb,
  seeded,
  stageScene,
  strokeLine,
  tracePoly,
} from './artKit';
import { DEMO_H, DEMO_W } from './surface';

const TEAL = rgb('#5eead4');
const AMBER = rgb('#fbbf24');
const VIOLET = rgb('#c4a1ff');
const GOLD = rgb('#f5c84c');
const HULL = rgb('#e4e8ee');
const FLAME = rgb('#ff9a3d');
const ORANGE = '#f08a3c';
const GRAPHITE = '#35414c';

const PAD_Y = 266;
const ROCKET_X = 492;
const YARD = { x: 338, y: 262 } as const;
const PROJECTOR = { x: 150, y: 272 } as const;

type Role = 'fit' | 'test' | 'review';
type Status = 'waiting' | 'claimed' | 'fitted' | 'testing' | 'tested' | 'reviewing' | 'done';

interface Part {
  /** Tickets that must be fitted before this one can be. */
  readonly needs: readonly number[];
  /** Where the ticket sits on the plan. */
  readonly node: readonly [number, number];
  /** The part's foot above the pad, and its height. */
  readonly foot: number;
  readonly height: number;
}

/** Engine, lower tank, fins, upper tank, payload bay, nose: fitted from the pad up. */
const PARTS: readonly Part[] = [
  { needs: [], node: [58, 172], foot: 0, height: 38 },
  { needs: [0], node: [112, 140], foot: 38, height: 44 },
  { needs: [0], node: [112, 206], foot: 4, height: 32 },
  { needs: [1], node: [168, 118], foot: 82, height: 40 },
  { needs: [3, 2], node: [222, 160], foot: 122, height: 30 },
  { needs: [4], node: [262, 112], foot: 152, height: 42 },
];

function tracePart(ctx: CanvasRenderingContext2D, index: number): void {
  ctx.beginPath();
  if (index === 0) {
    ctx.rect(-23, -38, 46, 26);
    ctx.moveTo(-9, -12);
    ctx.lineTo(9, -12);
    ctx.lineTo(15, 0);
    ctx.lineTo(-15, 0);
    ctx.closePath();
  } else if (index === 2) {
    ctx.moveTo(-23, -32);
    ctx.lineTo(-46, 2);
    ctx.lineTo(-23, -6);
    ctx.closePath();
    ctx.moveTo(23, -32);
    ctx.lineTo(46, 2);
    ctx.lineTo(23, -6);
    ctx.closePath();
  } else if (index === 4) {
    ctx.moveTo(-23, 0);
    ctx.lineTo(-18, -30);
    ctx.lineTo(18, -30);
    ctx.lineTo(23, 0);
    ctx.closePath();
  } else if (index === 5) {
    ctx.moveTo(-18, 0);
    ctx.bezierCurveTo(-17, -22, -8, -36, 0, -42);
    ctx.bezierCurveTo(8, -36, 17, -22, 18, 0);
    ctx.closePath();
  } else {
    ctx.rect(-23, -(PARTS[index]?.height ?? 40), 46, PARTS[index]?.height ?? 40);
  }
}

/** One part, standing on y = 0 and centred on x = 0, lit from the left. */
function paintPart(ctx: CanvasRenderingContext2D, index: number): void {
  const height = PARTS[index]?.height ?? 40;
  tracePart(ctx, index);
  ctx.fillStyle = index === 2 ? ORANGE : css(HULL);
  ctx.fill();
  ctx.save();
  tracePart(ctx, index);
  ctx.clip();
  if (index === 0) {
    ctx.fillStyle = GRAPHITE;
    ctx.fillRect(-23, -22, 46, 10);
    ctx.fillRect(-16, -12, 32, 12);
    ctx.fillStyle = '#6a7884';
    ctx.fillRect(-7, -12, 5, 12);
    ctx.fillStyle = ORANGE;
    ctx.fillRect(-23, -38, 46, 4);
  } else if (index === 1) {
    ctx.fillStyle = css(TEAL);
    ctx.fillRect(-23, -30, 46, 4);
    ctx.fillStyle = 'rgba(40, 60, 80, 0.35)';
    for (let x = -18; x <= 18; x += 6) {
      ctx.fillRect(x, -6, 1.6, 1.6);
    }
  } else if (index === 3) {
    ctx.fillStyle = ORANGE;
    ctx.fillRect(-23, -height, 46, 6);
    ctx.strokeStyle = 'rgba(40, 60, 80, 0.45)';
    ctx.lineWidth = 1.2;
    ctx.strokeRect(-10, -26, 13, 18);
  } else if (index === 4) {
    fillDisc(ctx, '#12222c', 0, -15, 7.5);
    fillDisc(ctx, css(TEAL, 0.85), -1.5, -16.5, 3.2);
    ctx.strokeStyle = GRAPHITE;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(0, -15, 7.5, 0, Math.PI * 2);
    ctx.stroke();
  } else if (index === 5) {
    ctx.fillStyle = ORANGE;
    ctx.fillRect(-20, -44, 40, 18);
  }
  if (index === 2) {
    ctx.fillStyle = 'rgba(70, 20, 10, 0.4)';
    ctx.fillRect(0, -40, 50, 50);
  } else {
    ctx.fillStyle = 'rgba(24, 44, 70, 0.26)';
    ctx.fillRect(5, -height - 4, 30, height + 8);
    ctx.fillStyle = 'rgba(24, 44, 70, 0.22)';
    ctx.fillRect(15, -height - 4, 20, height + 8);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.6)';
    ctx.fillRect(-18, -height - 4, 4.5, height + 8);
  }
  ctx.restore();
  if (index !== 2) {
    ctx.strokeStyle = 'rgba(20, 34, 48, 0.55)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(-23, -0.5);
    ctx.lineTo(23, -0.5);
    ctx.stroke();
  }
}

function paintGhost(ctx: CanvasRenderingContext2D, index: number, glow: number): void {
  tracePart(ctx, index);
  ctx.fillStyle = css(TEAL, 0.05 + glow * 0.12);
  ctx.fill();
  ctx.setLineDash([5, 4]);
  ctx.lineWidth = 1.2 + glow;
  ctx.strokeStyle = css(TEAL, 0.5 + glow * 0.4);
  ctx.stroke();
  ctx.setLineDash([]);
}

const SKY = { x: -18, y: -10, w: DEMO_W + 36, h: DEMO_H + 20 } as const;

function paintSky(density: number): Layer | null {
  return paintLayer(density, SKY.w, SKY.h, (ctx) => {
    ctx.translate(-SKY.x, -SKY.y);
    const random = seeded(2026);
    const sky = ctx.createLinearGradient(0, SKY.y, 0, 262);
    sky.addColorStop(0, '#020b0c');
    sky.addColorStop(0.55, '#06251f');
    sky.addColorStop(1, '#125a45');
    ctx.fillStyle = sky;
    ctx.fillRect(SKY.x, SKY.y, SKY.w, SKY.h);
    for (let i = 0; i < 90; i += 1) {
      const y = SKY.y + random() ** 1.5 * 200;
      ctx.fillStyle = `rgba(214, 255, 240, ${(0.2 + random() * 0.6) * (1 - y / 230)})`;
      fillDisc(ctx, ctx.fillStyle, SKY.x + random() * SKY.w, y, 0.4 + random() ** 3 * 1.1);
    }
    // A low moon behind the pad, so the rocket always stands against something light
    const moon = ctx.createRadialGradient(458, 128, 0, 458, 128, 118);
    moon.addColorStop(0, 'rgba(190, 255, 232, 0.34)');
    moon.addColorStop(0.82, 'rgba(150, 240, 214, 0.2)');
    moon.addColorStop(0.84, 'rgba(120, 230, 200, 0.07)');
    moon.addColorStop(1, 'rgba(120, 230, 200, 0)');
    fillDisc(ctx, moon, 458, 128, 118);
    for (const [x, y, r] of [
      [420, 96, 15],
      [500, 170, 22],
      [392, 168, 9],
      [472, 66, 7],
    ] as const) {
      fillDisc(ctx, 'rgba(8, 60, 48, 0.2)', x, y, r);
    }
    // Hills and two masts on the horizon
    fillPoly(ctx, '#062019', [
      SKY.x,
      264,
      SKY.x,
      236,
      70,
      224,
      150,
      238,
      250,
      228,
      330,
      244,
      420,
      234,
      520,
      246,
      620,
      230,
      SKY.x + SKY.w,
      238,
      SKY.x + SKY.w,
      264,
    ]);
    for (const [x, top] of [
      [286, 196],
      [634, 184],
    ] as const) {
      strokeLine(ctx, '#0a2c22', 2, x, 236, x, top);
      strokeLine(ctx, '#0a2c22', 1, x - 5, 236, x, top + 14);
      strokeLine(ctx, '#0a2c22', 1, x + 5, 236, x, top + 14);
      fillDisc(ctx, '#ff6b5a', x, top, 1.6);
    }
  });
}

function paintSite(density: number): Layer | null {
  return paintLayer(density, DEMO_W, DEMO_H, (ctx) => {
    const random = seeded(88);
    // The apron
    const apron = ctx.createLinearGradient(0, 258, 0, DEMO_H);
    apron.addColorStop(0, '#0d3a2e');
    apron.addColorStop(0.25, '#0a2a22');
    apron.addColorStop(1, '#04120f');
    ctx.fillStyle = apron;
    ctx.fillRect(0, 258, DEMO_W, DEMO_H - 258);
    ctx.strokeStyle = 'rgba(120, 220, 190, 0.1)';
    ctx.lineWidth = 1;
    for (let i = -8; i <= 16; i += 1) {
      ctx.beginPath();
      ctx.moveTo(342 + i * 38, 258);
      ctx.lineTo(342 + i * 120, DEMO_H);
      ctx.stroke();
    }
    for (const y of [266, 280, 302]) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(DEMO_W, y);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(150, 240, 214, 0.5)';
    ctx.fillRect(0, 257.5, DEMO_W, 1);

    // The service tower
    const towerX = 552;
    ctx.strokeStyle = '#1d4a3d';
    ctx.lineWidth = 2.4;
    for (const x of [towerX, towerX + 22]) {
      strokeLine(ctx, '#1d4a3d', 2.4, x, PAD_Y, x, 60);
    }
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    for (let y = PAD_Y, i = 0; y > 62; y -= 17, i += 1) {
      ctx.moveTo(towerX + (i % 2) * 22, y);
      ctx.lineTo(towerX + ((i + 1) % 2) * 22, y - 17);
      ctx.moveTo(towerX, y);
      ctx.lineTo(towerX + 22, y);
    }
    ctx.strokeStyle = '#18413a';
    ctx.stroke();
    for (const y of [218, 150, 96]) {
      strokeLine(ctx, '#1d4a3d', 3, towerX, y, ROCKET_X + 25, y);
      strokeLine(ctx, 'rgba(150, 240, 214, 0.35)', 1, towerX, y - 1.5, ROCKET_X + 25, y - 1.5);
    }
    fillPoly(ctx, '#1d4a3d', [towerX - 4, 60, towerX + 26, 60, towerX + 20, 50, towerX + 2, 50]);
    fillDisc(ctx, '#fff1c9', towerX + 11, 55, 2.6);

    // The pad, with its warning edge
    fillPoly(ctx, '#12392f', [
      ROCKET_X - 64,
      PAD_Y,
      ROCKET_X + 64,
      PAD_Y,
      ROCKET_X + 76,
      280,
      ROCKET_X - 76,
      280,
    ]);
    fillPoly(ctx, '#0a241d', [
      ROCKET_X - 76,
      280,
      ROCKET_X + 76,
      280,
      ROCKET_X + 76,
      286,
      ROCKET_X - 76,
      286,
    ]);
    ctx.save();
    tracePoly(ctx, [
      ROCKET_X - 76,
      280,
      ROCKET_X + 76,
      280,
      ROCKET_X + 76,
      286,
      ROCKET_X - 76,
      286,
    ]);
    ctx.clip();
    ctx.fillStyle = css(GOLD, 0.9);
    for (let x = ROCKET_X - 90; x < ROCKET_X + 90; x += 14) {
      fillPoly(ctx, ctx.fillStyle, [x, 286, x + 6, 280, x + 13, 280, x + 7, 286]);
    }
    ctx.restore();
    fillOval(ctx, 'rgba(0, 0, 0, 0.35)', ROCKET_X, PAD_Y + 4, 34, 4);

    // The parts pallet
    fillPoly(ctx, '#173f35', [
      YARD.x - 34,
      YARD.y,
      YARD.x + 34,
      YARD.y,
      YARD.x + 40,
      YARD.y + 8,
      YARD.x - 40,
      YARD.y + 8,
    ]);
    ctx.fillStyle = '#0a241d';
    ctx.fillRect(YARD.x - 40, YARD.y + 8, 80, 4);
    ctx.fillStyle = css(TEAL, 0.5);
    ctx.fillRect(YARD.x - 34, YARD.y, 68, 1);

    // The projector that holds the plan
    fillPoly(ctx, '#12392f', [
      PROJECTOR.x - 46,
      PROJECTOR.y,
      PROJECTOR.x + 46,
      PROJECTOR.y,
      PROJECTOR.x + 54,
      PROJECTOR.y + 14,
      PROJECTOR.x - 54,
      PROJECTOR.y + 14,
    ]);
    ctx.fillStyle = '#0a241d';
    ctx.fillRect(PROJECTOR.x - 54, PROJECTOR.y + 14, 108, 6);
    fillOval(ctx, '#03110e', PROJECTOR.x, PROJECTOR.y + 5, 30, 4);
    fillOval(ctx, css(TEAL), PROJECTOR.x, PROJECTOR.y + 5, 22, 2.2);
    for (let i = 0; i < 26; i += 1) {
      ctx.fillStyle = `rgba(160, 240, 216, ${0.04 + random() * 0.08})`;
      ctx.fillRect(random() * DEMO_W, 262 + random() * 70, 6 + random() * 26, 1);
    }
  });
}

interface Drone {
  readonly role: Role;
  readonly colour: Rgb;
  readonly home: readonly [number, number];
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** The ticket being worked, and how far into the job. */
  ticket: number;
  stage: number;
  timer: number;
  carrying: boolean;
  /** Extra hands leave again once the rocket has shipped. */
  readonly extra: boolean;
  phase: number;
}

interface Spark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
  life: number;
  colour: Rgb;
}

interface Puff {
  x: number;
  y: number;
  vx: number;
  age: number;
  size: number;
}

const ROLE_COLOUR: Readonly<Record<Role, Rgb>> = { fit: TEAL, test: AMBER, review: VIOLET };
const ROLE_HOME: Readonly<Record<Role, readonly [number, number]>> = {
  fit: [330, 150],
  test: [408, 104],
  review: [206, 70],
};

function drawDrone(
  ctx: CanvasRenderingContext2D,
  drone: Drone,
  now: number,
  lookX: number,
  lookY: number,
): void {
  const lean = clamp(drone.vx / 320, -0.4, 0.4);
  ctx.save();
  ctx.translate(drone.x, drone.y);
  ctx.rotate(lean);
  // Rotors
  for (const side of [-1, 1] as const) {
    strokeLine(ctx, '#2c3b45', 2, side * 5, -3, side * 11, -8);
    fillOval(ctx, 'rgba(214, 255, 244, 0.28)', side * 11, -9, 10, 2);
    const sweep = Math.cos(now * 38 + drone.phase + side) * 10;
    strokeLine(ctx, 'rgba(236, 255, 250, 0.75)', 1.1, side * 11 - sweep, -9, side * 11 + sweep, -9);
  }
  // Shell
  ctx.fillStyle = '#1b2932';
  ctx.beginPath();
  ctx.ellipse(0, 0, 10, 6.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#3b4f5c';
  ctx.beginPath();
  ctx.ellipse(-1, -2, 8, 3.6, 0, Math.PI, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = css(drone.colour);
  ctx.fillRect(-10, 1.6, 20, 1.8);
  // The eye turns to whatever it is working on
  const distance = Math.hypot(lookX - drone.x, lookY - drone.y) || 1;
  const eyeX = ((lookX - drone.x) / distance) * 2.2;
  const eyeY = ((lookY - drone.y) / distance) * 1.2;
  fillDisc(ctx, '#06120f', eyeX, eyeY - 0.5, 3.9);
  fillDisc(ctx, css(drone.colour), eyeX, eyeY - 0.5, 2.7);
  fillDisc(ctx, '#ffffff', eyeX - 0.8, eyeY - 1.4, 0.9);
  if (drone.carrying) {
    strokeLine(ctx, 'rgba(220, 240, 236, 0.7)', 1, -4, 6, -3, 15);
    strokeLine(ctx, 'rgba(220, 240, 236, 0.7)', 1, 4, 6, 3, 15);
  }
  ctx.restore();
}

function build({ density, gaze }: Stage): Scene {
  const sky = paintSky(density);
  const site = paintSite(density);
  const glows: Readonly<Record<Role, Layer | null>> = {
    fit: paintGlow(density, 26, TEAL),
    test: paintGlow(density, 26, AMBER),
    review: paintGlow(density, 26, VIOLET),
  };
  const flameGlow = paintGlow(density, 70, FLAME);
  const whiteGlow = paintGlow(density, 40, [255, 250, 236]);
  const smoke = paintGlow(density, 40, [196, 226, 216]);
  const random = seeded(404);

  const status: Status[] = PARTS.map((_, i) => (i < 2 ? 'done' : 'waiting'));
  const fittedAt: number[] = PARTS.map((_, i) => (i < 2 ? -10 : -100));
  const signedAt: number[] = PARTS.map(() => -100);
  const drones: Drone[] = [];
  const sparks: Spark[] = [];
  const puffs: Puff[] = [];
  /** A wobbling outline: the idea before it is a plan. */
  const scribble = Array.from({ length: 46 }, (_, i) => {
    const turn = (i / 46) * Math.PI * 6;
    return [
      160 + Math.cos(turn) * (40 + random() * 46),
      160 + Math.sin(turn * 0.83) * (22 + random() * 34),
    ] as const;
  });

  let planAt = -10;
  let launchAt = -100;
  let swarmUntil = -100;
  let focus = -1;
  let shake = 0;

  function addDrone(role: Role, extra: boolean): void {
    const home = ROLE_HOME[role];
    const offset = drones.filter((drone) => drone.role === role).length;
    drones.push({
      role,
      colour: ROLE_COLOUR[role],
      home: [home[0] + offset * 26 - (extra ? 30 : 0), home[1] + offset * 18],
      x: extra ? -30 : home[0],
      y: extra ? 80 + offset * 30 : home[1],
      vx: 0,
      vy: 0,
      ticket: -1,
      stage: 0,
      timer: 0,
      carrying: false,
      extra,
      phase: random() * 6.28,
    });
  }
  addDrone('fit', false);
  addDrone('test', false);
  addDrone('review', false);
  addDrone('fit', false);

  function burst(x: number, y: number, colour: Rgb, count: number): void {
    for (let i = 0; i < count && sparks.length < 90; i += 1) {
      const angle = random() * Math.PI * 2;
      const speed = 30 + random() * 110;
      sparks.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 30,
        age: 0,
        life: 0.3 + random() * 0.45,
        colour,
      });
    }
  }

  function partTop(index: number): number {
    const part = PARTS[index];
    return part ? PAD_Y - part.foot - part.height : PAD_Y;
  }

  function isFitted(index: number): boolean {
    const state = status[index];
    return state !== 'waiting' && state !== 'claimed';
  }

  /** The first ticket this role could take up now, or -1. */
  function nextJob(role: Role): number {
    for (const [index, part] of PARTS.entries()) {
      const state = status[index];
      if (role === 'fit' && state === 'waiting' && part.needs.every((need) => isFitted(need))) {
        return index;
      }
      if (role === 'test' && state === 'fitted') {
        return index;
      }
      if (role === 'review' && state === 'tested') {
        return index;
      }
    }
    return -1;
  }

  function replan(now: number): void {
    planAt = now;
    launchAt = -100;
    for (const index of PARTS.keys()) {
      status[index] = 'waiting';
      fittedAt[index] = -100;
      signedAt[index] = -100;
    }
    for (const drone of drones) {
      drone.ticket = -1;
      drone.stage = 0;
      drone.carrying = false;
    }
    for (let i = drones.length - 1; i >= 0; i -= 1) {
      if (drones[i]?.extra) {
        drones.splice(i, 1);
      }
    }
  }

  function fly(drone: Drone, toX: number, toY: number, dt: number, pace: number): boolean {
    const dx = toX - drone.x;
    const dy = toY - drone.y;
    const distance = Math.hypot(dx, dy);
    const top = 190 * pace;
    const speed = Math.min(top, distance * 4.5);
    const ease = 1 - Math.exp(-dt * 7);
    drone.vx += ((dx / (distance || 1)) * speed - drone.vx) * ease;
    drone.vy += ((dy / (distance || 1)) * speed - drone.vy) * ease;
    drone.x += drone.vx * dt;
    drone.y += drone.vy * dt;
    return distance < 7;
  }

  function work(drone: Drone, dt: number, now: number, pace: number): void {
    const planning = now - planAt < 1.5;
    const leaving = launchAt > 0;
    if (drone.ticket < 0 && !planning && !leaving) {
      const job = nextJob(drone.role);
      if (job >= 0) {
        drone.ticket = job;
        drone.stage = 0;
        drone.timer = 0;
        status[job] =
          drone.role === 'fit' ? 'claimed' : drone.role === 'test' ? 'testing' : 'reviewing';
      }
    }
    const part = PARTS[drone.ticket];
    if (!part) {
      const bob = Math.sin(now * 1.7 + drone.phase) * 5;
      const awayX = leaving ? drone.home[0] - 150 : drone.home[0];
      fly(drone, awayX, drone.home[1] + bob, dt, 0.6);
      return;
    }
    const top = partTop(drone.ticket);
    if (drone.role === 'fit') {
      if (drone.stage === 0) {
        if (fly(drone, YARD.x, YARD.y - part.height - 22, dt, pace)) {
          drone.stage = 1;
          drone.carrying = true;
        }
      } else if (fly(drone, ROCKET_X, top - 24, dt, pace)) {
        drone.carrying = false;
        status[drone.ticket] = 'fitted';
        fittedAt[drone.ticket] = now;
        burst(ROCKET_X - 23, PAD_Y - part.foot, [255, 244, 214], 7);
        burst(ROCKET_X + 23, PAD_Y - part.foot, [255, 244, 214], 7);
        drone.ticket = -1;
      }
      return;
    }
    if (drone.role === 'test') {
      const reached = fly(drone, ROCKET_X - 66, top + part.height / 2, dt, pace);
      if (drone.stage === 0 && reached) {
        drone.stage = 1;
        drone.timer = 0;
      }
      if (drone.stage === 1) {
        drone.timer += dt * pace;
        if (drone.timer > 0.9) {
          status[drone.ticket] = 'tested';
          drone.ticket = -1;
        }
      }
      return;
    }
    const reached = fly(drone, part.node[0] + 16, part.node[1] - 20, dt, pace);
    if (drone.stage === 0 && reached) {
      drone.stage = 1;
      drone.timer = 0;
    }
    if (drone.stage === 1) {
      drone.timer += dt * pace;
      if (drone.timer > 0.45) {
        status[drone.ticket] = 'done';
        signedAt[drone.ticket] = now;
        burst(part.node[0], part.node[1], TEAL, 10);
        drone.ticket = -1;
      }
    }
  }

  function lift(now: number): number {
    const t = now - launchAt - 1;
    return launchAt > 0 && t > 0 ? 130 * t * t : 0;
  }

  return {
    step(dt: number, now: number): void {
      const pace = now < swarmUntil ? 2.6 : 1;
      for (const drone of drones) {
        work(drone, dt, now, pace);
      }
      if (launchAt < 0 && status.every((state) => state === 'done')) {
        launchAt = now + 0.5;
      }
      if (launchAt > 0) {
        const t = now - launchAt - 1;
        shake = t > 0 && t < 1.2 ? 1.6 * (1 - t / 1.2) : 0;
        if (t > -0.1 && t < 1.6 && puffs.length < 40) {
          for (const side of [-1, 1]) {
            puffs.push({
              x: ROCKET_X + side * 8,
              y: PAD_Y - 2,
              vx: side * (60 + random() * 120),
              age: 0,
              size: 14 + random() * 20,
            });
          }
        }
        if (now - launchAt > 3.6) {
          replan(now);
        }
      } else {
        shake = 0;
      }
      for (let i = sparks.length - 1; i >= 0; i -= 1) {
        const spark = sparks[i];
        if (!spark) {
          continue;
        }
        spark.age += dt;
        spark.vy += 240 * dt;
        spark.x += spark.vx * dt;
        spark.y += spark.vy * dt;
        if (spark.age > spark.life) {
          sparks.splice(i, 1);
        }
      }
      for (let i = puffs.length - 1; i >= 0; i -= 1) {
        const puff = puffs[i];
        if (!puff) {
          continue;
        }
        puff.age += dt;
        puff.x += puff.vx * dt;
        puff.vx *= Math.exp(-dt * 1.6);
        if (puff.age > 2.4) {
          puffs.splice(i, 1);
        }
      }
      // Pointing at a ticket, or at the part it stands for, picks both out
      focus = -1;
      const point = gaze.point;
      if (point) {
        for (const [index, part] of PARTS.entries()) {
          const onNode = Math.hypot(point.x - part.node[0], point.y - part.node[1]) < 20;
          const top = partTop(index);
          const onPart =
            Math.abs(point.x - ROCKET_X) < (index === 2 ? 48 : 26) &&
            point.y > top &&
            point.y < top + part.height;
          if (onNode || (onPart && (index !== 2 || Math.abs(point.x - ROCKET_X) > 23))) {
            focus = index;
          }
        }
      }
    },

    draw(ctx: CanvasRenderingContext2D, now: number): void {
      const shakeX = shake > 0 ? Math.sin(now * 71) * shake : 0;
      const shakeY = shake > 0 ? Math.cos(now * 83) * shake : 0;
      drawLayer(ctx, sky, SKY.x - gaze.x * 7, SKY.y - gaze.y * 3);
      ctx.translate(shakeX, shakeY);
      drawLayer(ctx, site, 0, 0);

      // The plan: first a scribble, then tickets and what each one waits on
      const planAge = now - planAt;
      const cone = ctx.createLinearGradient(0, PROJECTOR.y, 0, 96);
      cone.addColorStop(0, css(TEAL, 0.28));
      cone.addColorStop(1, css(TEAL, 0));
      ctx.globalCompositeOperation = 'lighter';
      fillPoly(ctx, cone, [
        PROJECTOR.x - 20,
        PROJECTOR.y + 4,
        PROJECTOR.x + 20,
        PROJECTOR.y + 4,
        290,
        96,
        30,
        96,
      ]);
      ctx.globalCompositeOperation = 'source-over';
      const scribbleFade = 1 - clamp(planAge / 0.9, 0, 1);
      if (scribbleFade > 0) {
        ctx.beginPath();
        for (const [i, [x, y]] of scribble.entries()) {
          const wobble = Math.sin(now * 9 + i) * 3 * scribbleFade;
          if (i === 0) {
            ctx.moveTo(x + wobble, y);
          } else {
            ctx.lineTo(x + wobble, y - wobble);
          }
        }
        ctx.strokeStyle = css(TEAL, 0.75 * scribbleFade);
        ctx.lineWidth = 1.4;
        ctx.lineJoin = 'round';
        ctx.stroke();
      }
      for (const [index, part] of PARTS.entries()) {
        const shown = clamp((planAge - 0.35 - index * 0.14) / 0.3, 0, 1);
        if (shown <= 0) {
          continue;
        }
        const [x, y] = part.node;
        for (const need of part.needs) {
          const from = PARTS[need]?.node;
          if (!from) {
            continue;
          }
          const lit = status[need] === 'done';
          const endX = lerp(from[0], x, shown);
          const endY = lerp(from[1], y, shown);
          strokeLine(
            ctx,
            css(TEAL, lit ? 0.9 : 0.3),
            lit ? 1.8 : 1.1,
            from[0],
            from[1],
            endX,
            endY,
          );
          if (lit && status[index] !== 'done') {
            const along = (now * 0.9 + index * 0.3) % 1;
            fillDisc(ctx, '#eafff9', lerp(from[0], x, along), lerp(from[1], y, along), 1.8);
          }
        }
      }
      for (const [index, part] of PARTS.entries()) {
        const shown = clamp((planAge - 0.35 - index * 0.14) / 0.3, 0, 1);
        if (shown <= 0) {
          continue;
        }
        const [x, y] = part.node;
        const state = status[index] ?? 'waiting';
        const done = state === 'done';
        const busy = state !== 'waiting' && !done;
        const stamp = pulse(now, signedAt[index] ?? -100, 0.5);
        const radius = (9 + (focus === index ? 3 : 0) + stamp * 5) * easeOutBack(shown);
        const beat = busy ? 0.5 + 0.5 * Math.sin(now * 7 + index) : 0;
        drawGlow(ctx, glows.fit, x, y, 22, done ? 0.55 : focus === index ? 0.5 : 0.12);
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(Math.PI / 4);
        ctx.fillStyle = done ? css(TEAL) : '#06211b';
        ctx.fillRect(-radius * 0.72, -radius * 0.72, radius * 1.44, radius * 1.44);
        ctx.lineWidth = 1.6;
        ctx.strokeStyle = busy
          ? css(mix(TEAL, AMBER, 0.4 + beat * 0.6))
          : css(TEAL, done ? 1 : 0.7);
        ctx.strokeRect(-radius * 0.72, -radius * 0.72, radius * 1.44, radius * 1.44);
        ctx.restore();
        if (done) {
          ctx.strokeStyle = '#03231c';
          ctx.lineWidth = 2;
          ctx.lineCap = 'round';
          ctx.lineJoin = 'round';
          ctx.beginPath();
          ctx.moveTo(x - 4, y);
          ctx.lineTo(x - 1, y + 3);
          ctx.lineTo(x + 4.5, y - 3.5);
          ctx.stroke();
        } else if (busy) {
          fillDisc(ctx, css(AMBER, 0.5 + beat * 0.5), x, y, 2.6);
        }
      }

      // The rocket: what is fitted stands solid, the rest is still only drawn
      const up = lift(now);
      const burning = launchAt > 0 ? clamp((now - launchAt - 0.6) / 0.4, 0, 1) : 0;
      for (const puff of puffs) {
        const fade = 1 - puff.age / 2.4;
        ctx.globalAlpha = 0.5 * fade;
        const size = puff.size * (1 + puff.age * 1.4);
        if (smoke) {
          ctx.drawImage(smoke.canvas, puff.x - size, puff.y - size * 0.7, size * 2, size * 1.4);
        }
      }
      ctx.globalAlpha = 1;
      ctx.save();
      ctx.translate(ROCKET_X, -up);
      if (burning > 0) {
        const flicker = 0.8 + Math.sin(now * 47) * 0.12 + Math.sin(now * 91) * 0.08;
        const reach = (44 + Math.min(up, 60) * 0.9) * flicker * burning;
        drawGlow(ctx, flameGlow, 0, PAD_Y + reach * 0.4, 70, 0.9 * burning);
        fillPoly(ctx, css(FLAME), [
          -12,
          PAD_Y - 2,
          12,
          PAD_Y - 2,
          5,
          PAD_Y + reach * 0.7,
          0,
          PAD_Y + reach,
          -5,
          PAD_Y + reach * 0.7,
        ]);
        fillPoly(ctx, '#fff3cf', [-6, PAD_Y - 2, 6, PAD_Y - 2, 0, PAD_Y + reach * 0.55]);
      }
      for (const index of [2, 0, 1, 3, 4, 5]) {
        const part = PARTS[index];
        if (!part) {
          continue;
        }
        const shown = clamp((planAge - 0.5 - index * 0.14) / 0.3, 0, 1);
        ctx.save();
        if (isFitted(index)) {
          const settle = clamp((now - (fittedAt[index] ?? -100)) / 0.32, 0, 1);
          ctx.translate(0, PAD_Y - part.foot - (1 - easeOutBack(settle)) * 12);
          paintPart(ctx, index);
          const flash = 1 - easeOutCubic(settle);
          if (flash > 0.02 || focus === index) {
            tracePart(ctx, index);
            ctx.fillStyle = `rgba(255, 255, 255, ${flash * 0.8})`;
            ctx.fill();
            if (focus === index) {
              ctx.lineWidth = 2;
              ctx.strokeStyle = css(TEAL);
              ctx.stroke();
            }
          }
        } else if (shown > 0 && launchAt < 0) {
          ctx.globalAlpha = shown;
          ctx.translate(0, PAD_Y - part.foot);
          paintGhost(ctx, index, focus === index ? 1 : 0);
        }
        ctx.restore();
      }
      // A lamp on each part: amber once fitted, teal once tested
      for (const [index, part] of PARTS.entries()) {
        if (index === 2 || !isFitted(index)) {
          continue;
        }
        const state = status[index];
        const tested = state === 'tested' || state === 'reviewing' || state === 'done';
        fillDisc(ctx, tested ? css(TEAL) : css(AMBER), -17, PAD_Y - part.foot - part.height + 9, 2);
      }
      ctx.restore();

      // The pallet shows the part that is about to be picked up
      for (const drone of drones) {
        const part = PARTS[drone.ticket];
        if (drone.role === 'fit' && part && !drone.carrying) {
          const near = 1 - clamp(Math.hypot(drone.x - YARD.x, drone.y - YARD.y + 60) / 160, 0, 1);
          ctx.save();
          ctx.translate(YARD.x, YARD.y);
          ctx.globalAlpha = easeOutCubic(near);
          paintPart(ctx, drone.ticket);
          ctx.restore();
        }
      }

      for (const drone of drones) {
        const part = PARTS[drone.ticket];
        let lookX = gaze.point?.x ?? drone.x + drone.vx;
        let lookY = gaze.point?.y ?? drone.y + 20;
        if (part && drone.role === 'test') {
          lookX = ROCKET_X;
          lookY = drone.y;
        } else if (part && drone.role === 'review') {
          lookX = part.node[0];
          lookY = part.node[1];
        }
        if (drone.carrying && part) {
          ctx.save();
          ctx.translate(drone.x, drone.y + 15 + part.height);
          ctx.rotate(clamp(-drone.vx / 900, -0.12, 0.12));
          paintPart(ctx, drone.ticket);
          ctx.restore();
        }
        if (part && drone.stage === 1 && drone.role === 'test') {
          // The test: a fan of light run up and down the new part
          const top = partTop(drone.ticket);
          const sweep = top + part.height * (0.5 + 0.5 * Math.sin(drone.timer * 14));
          ctx.globalCompositeOperation = 'lighter';
          fillPoly(ctx, css(AMBER, 0.3), [
            drone.x + 8,
            drone.y,
            ROCKET_X + 23,
            sweep - 5,
            ROCKET_X + 23,
            sweep + 5,
          ]);
          strokeLine(ctx, css(AMBER, 0.9), 1.4, ROCKET_X - 23, sweep, ROCKET_X + 23, sweep);
          ctx.globalCompositeOperation = 'source-over';
        }
        if (part && drone.stage === 1 && drone.role === 'review') {
          ctx.globalCompositeOperation = 'lighter';
          strokeLine(ctx, css(VIOLET, 0.8), 1.6, drone.x, drone.y + 5, part.node[0], part.node[1]);
          ctx.globalCompositeOperation = 'source-over';
        }
        if (now < swarmUntil) {
          ctx.globalCompositeOperation = 'lighter';
          strokeLine(
            ctx,
            css(drone.colour, 0.45),
            3,
            drone.x,
            drone.y,
            drone.x - drone.vx * 0.12,
            drone.y - drone.vy * 0.12,
          );
          ctx.globalCompositeOperation = 'source-over';
        }
        drawGlow(ctx, glows[drone.role], drone.x, drone.y, 20, 0.5);
        drawDrone(ctx, drone, now, lookX, lookY);
      }

      for (const spark of sparks) {
        const fade = 1 - spark.age / spark.life;
        fillDisc(ctx, css(spark.colour, fade), spark.x, spark.y, 1.3 + fade);
      }
      // Tower lamp, and the pad lights counting down
      drawGlow(ctx, whiteGlow, 563, 55, 30, 0.5 + Math.sin(now * 2.1) * 0.08);
      if (launchAt > 0 && now - launchAt < 1) {
        const blink = Math.sin((now - launchAt) * Math.PI * 6) > 0 ? 1 : 0.15;
        for (const side of [-1, 1]) {
          drawGlow(ctx, flameGlow, ROCKET_X + side * 60, PAD_Y + 6, 26, blink);
        }
      }
    },

    click(_x: number, _y: number, now: number): void {
      // Another pair of hands for the swarm
      if (drones.length < 7 && launchAt < 0) {
        const roles: readonly Role[] = ['fit', 'test', 'review'];
        addDrone(roles[(drones.length - 4) % 3] ?? 'fit', true);
      }
      swarmUntil = Math.max(swarmUntil, now + 1.2);
    },

    move(index: number, now: number): void {
      if (index === 0) {
        replan(now);
        return;
      }
      if (launchAt > 0) {
        replan(now - 1.2);
      }
      swarmUntil = now + 7;
      while (drones.length < 7) {
        const roles: readonly Role[] = ['fit', 'test', 'review'];
        addDrone(roles[(drones.length - 4) % 3] ?? 'fit', true);
      }
    },
  };
}

export const createDelamainScene = stageScene(build);
