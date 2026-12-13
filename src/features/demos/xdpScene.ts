/**
 * XDP filter as an optical bench: traffic arrives as pulses of light down a fibre, a crystal turning
 * on its stand lets the clean pulses through and knocks the bad ones out as embers that cool on the
 * bench. Parsing fans a pulse out into its layers; redirecting swings the beam to a second fibre.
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
  lerp,
  mix,
  paintGlow,
  paintLayer,
  pulse,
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

const BEAM_Y = 150;
const BENCH_Y = 216;
const CRYSTAL = { x: 342, y: 136, radius: 52, waist: 36, apex: 90 } as const;
const IN_TIP = 66;
const ENTRY_X = CRYSTAL.x - 38;
const EXIT = { x: CRYSTAL.x + 38, y: BEAM_Y } as const;
const OUT_TIP = { x: DEMO_W - 66, y: BEAM_Y } as const;
const SIDE_TIP = { x: DEMO_W - 58, y: 50 } as const;
const PACKET_SPEED = 400;

const GEM_DEEP = rgb('#021f17');
const GEM_MID = rgb('#10a070');
const GEM_BRIGHT = rgb('#74efc0');
const GEM_LIGHT = rgb('#f2fff9');
const CLEAN = rgb('#7ff5df');
const BAD = rgb('#ff5a3c');
const EMBER_COLD = rgb('#5c2019');

const PARSE_SECONDS = 1.6;
const REDIRECT_SECONDS = 2.6;

interface Vec3 {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

/** A double-pointed six-sided crystal standing on its long axis, centred on the origin. */
function crystalModel(): { vertices: Vec3[]; faces: number[][] } {
  const vertices: Vec3[] = [{ x: 0, y: CRYSTAL.apex, z: 0 }];
  for (const y of [CRYSTAL.waist, -CRYSTAL.waist]) {
    for (let k = 0; k < 6; k += 1) {
      const angle = (k / 6) * Math.PI * 2;
      vertices.push({
        x: Math.cos(angle) * CRYSTAL.radius,
        y,
        z: Math.sin(angle) * CRYSTAL.radius,
      });
    }
  }
  vertices.push({ x: 0, y: -CRYSTAL.apex, z: 0 });
  const faces: number[][] = [];
  for (let k = 0; k < 6; k += 1) {
    const next = (k + 1) % 6;
    faces.push([0, 1 + k, 1 + next], [1 + k, 7 + k, 7 + next, 1 + next], [13, 7 + next, 7 + k]);
  }
  return { vertices, faces };
}

const MODEL = crystalModel();
const LIGHT = normalise({ x: -0.5, y: 0.72, z: 0.5 });
const HALFWAY = normalise({ x: LIGHT.x, y: LIGHT.y, z: LIGHT.z + 1 });

function normalise(v: Vec3): Vec3 {
  const length = Math.hypot(v.x, v.y, v.z) || 1;
  return { x: v.x / length, y: v.y / length, z: v.z / length };
}

function turn(v: Vec3, yaw: number, roll: number, pitch: number): Vec3 {
  const cy = Math.cos(yaw);
  const sy = Math.sin(yaw);
  const x1 = v.x * cy + v.z * sy;
  const z1 = -v.x * sy + v.z * cy;
  const cr = Math.cos(roll);
  const sr = Math.sin(roll);
  const x2 = x1 * cr - v.y * sr;
  const y2 = x1 * sr + v.y * cr;
  const cp = Math.cos(pitch);
  const sp = Math.sin(pitch);
  return { x: x2, y: y2 * cp - z1 * sp, z: y2 * sp + z1 * cp };
}

interface Packet {
  x: number;
  readonly bad: boolean;
}

interface Passed {
  /** Distance travelled from the crystal toward a port. */
  along: number;
}

interface Ember {
  x: number;
  y: number;
  vx: number;
  vy: number;
  spin: number;
  angle: number;
  readonly floor: number;
  readonly size: number;
  age: number;
  resting: boolean;
}

interface Mote {
  readonly x: number;
  readonly y: number;
  readonly drift: number;
  readonly phase: number;
  readonly size: number;
}

function paintBackdrop(density: number): Layer | null {
  const w = DEMO_W + 40;
  const h = DEMO_H + 24;
  return paintLayer(density, w, h, (ctx) => {
    const wall = ctx.createLinearGradient(0, 0, 0, h);
    wall.addColorStop(0, '#020b08');
    wall.addColorStop(0.6, '#06241a');
    wall.addColorStop(1, '#03120d');
    ctx.fillStyle = wall;
    ctx.fillRect(0, 0, w, h);

    // Rack lights far behind the bench, out of focus
    // Kept to the sides, so the crystal stands against the dark
    const random = seeded(2203);
    const tints: readonly Rgb[] = [rgb('#2dd4bf'), rgb('#34d399'), rgb('#34d399'), rgb('#fbbf24')];
    for (let i = 0; i < 30; i += 1) {
      const side = random() < 0.5 ? -1 : 1;
      const x = w / 2 + side * (120 + random() ** 0.7 * 250);
      const y = 18 + random() * 150;
      const radius = 3 + random() ** 2.4 * 24;
      const tint = tints[Math.floor(random() * tints.length)] ?? CLEAN;
      const alpha = 0.03 + random() * 0.11;
      ctx.beginPath();
      ctx.arc(x, y, radius, 0, Math.PI * 2);
      ctx.fillStyle = css(tint, alpha);
      ctx.fill();
      ctx.lineWidth = 1;
      ctx.strokeStyle = css(tint, alpha * 1.5);
      ctx.stroke();
    }
  });
}

/** A fibre connector, its tip at the origin and facing +x. */
function paintPort(ctx: CanvasRenderingContext2D, lit: number): void {
  const metal = (from: number, to: number, dark: string, light: string): CanvasGradient => {
    const shade = ctx.createLinearGradient(0, from, 0, to);
    shade.addColorStop(0, dark);
    shade.addColorStop(0.32, light);
    shade.addColorStop(0.62, dark);
    shade.addColorStop(1, '#050806');
    return shade;
  };
  // Boot, body, collar, tip
  ctx.fillStyle = metal(-8, 8, '#16231f', '#3a4d46');
  ctx.beginPath();
  ctx.moveTo(-78, -9);
  ctx.lineTo(-124, -6);
  ctx.lineTo(-124, 6);
  ctx.lineTo(-78, 9);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = metal(-13, 13, '#6a4a14', '#f1d488');
  ctx.fillRect(-78, -13, 52, 26);
  ctx.fillStyle = 'rgba(40, 24, 4, 0.35)';
  for (let x = -70; x < -42; x += 4) {
    ctx.fillRect(x, -13, 1.3, 26);
  }
  ctx.fillStyle = metal(-10, 10, '#7a5718', '#ffe2a0');
  ctx.fillRect(-26, -10, 9, 20);
  ctx.fillStyle = metal(-5.5, 5.5, '#5b676e', '#eef4f6');
  ctx.fillRect(-17, -5.5, 17, 11);
  ctx.fillStyle = css(CLEAN, 0.5 + lit * 0.5);
  ctx.fillRect(-1.4, -2.4, 1.4, 4.8);
}

const BENCH_LAYER = { x: -30, y: 0, w: DEMO_W + 60, h: DEMO_H + 20 } as const;

function paintBench(density: number): Layer | null {
  return paintLayer(density, BENCH_LAYER.w, BENCH_LAYER.h, (ctx) => {
    ctx.translate(-BENCH_LAYER.x, -BENCH_LAYER.y);

    // A lamp above the stand: a cone of lit air
    const cone = ctx.createLinearGradient(0, -10, 0, 250);
    cone.addColorStop(0, 'rgba(180, 255, 232, 0.16)');
    cone.addColorStop(1, 'rgba(180, 255, 232, 0.02)');
    ctx.fillStyle = cone;
    ctx.beginPath();
    ctx.moveTo(CRYSTAL.x - 34, -10);
    ctx.lineTo(CRYSTAL.x + 34, -10);
    ctx.lineTo(CRYSTAL.x + 150, 252);
    ctx.lineTo(CRYSTAL.x - 150, 252);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(CRYSTAL.x - 14, -10);
    ctx.lineTo(CRYSTAL.x + 14, -10);
    ctx.lineTo(CRYSTAL.x + 84, 252);
    ctx.lineTo(CRYSTAL.x - 84, 252);
    ctx.closePath();
    ctx.fill();

    // The bench top: brushed metal running away from the viewer
    const top = ctx.createLinearGradient(0, BENCH_Y, 0, DEMO_H + 20);
    top.addColorStop(0, '#0d3023');
    top.addColorStop(0.3, '#072017');
    top.addColorStop(1, '#020806');
    ctx.fillStyle = top;
    ctx.fillRect(BENCH_LAYER.x, BENCH_Y, BENCH_LAYER.w, DEMO_H + 20 - BENCH_Y);

    ctx.save();
    ctx.beginPath();
    ctx.rect(BENCH_LAYER.x, BENCH_Y, BENCH_LAYER.w, DEMO_H);
    ctx.clip();
    const random = seeded(88);
    for (let i = 0; i < 90; i += 1) {
      const y = BENCH_Y + random() ** 1.5 * 130;
      const x = BENCH_LAYER.x + random() * BENCH_LAYER.w;
      ctx.fillStyle = `rgba(190, 255, 232, ${0.015 + random() * 0.045})`;
      ctx.fillRect(x, y, 30 + random() * 190, 0.8);
    }
    ctx.restore();

    const edge = ctx.createLinearGradient(0, BENCH_Y, 0, BENCH_Y + 9);
    edge.addColorStop(0, 'rgba(167, 243, 208, 0.6)');
    edge.addColorStop(0.18, 'rgba(167, 243, 208, 0.16)');
    edge.addColorStop(1, 'rgba(167, 243, 208, 0)');
    ctx.fillStyle = edge;
    ctx.fillRect(BENCH_LAYER.x, BENCH_Y, BENCH_LAYER.w, 9);

    // Posts that carry the two in-line fibres
    for (const x of [26, DEMO_W - 26]) {
      const post = ctx.createLinearGradient(x - 7, 0, x + 7, 0);
      post.addColorStop(0, '#0a1512');
      post.addColorStop(0.4, '#3d5a50');
      post.addColorStop(1, '#070d0b');
      ctx.fillStyle = post;
      ctx.fillRect(x - 7, BEAM_Y + 10, 14, 84);
      ctx.fillStyle = '#0c1a16';
      ctx.beginPath();
      ctx.ellipse(x, BEAM_Y + 94, 24, 6, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(167, 243, 208, 0.35)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.ellipse(x, BEAM_Y + 93, 24, 6, 0, Math.PI * 1.05, Math.PI * 1.95);
      ctx.stroke();
    }

    ctx.save();
    ctx.translate(IN_TIP, BEAM_Y);
    paintPort(ctx, 1);
    ctx.restore();
    ctx.save();
    ctx.translate(OUT_TIP.x, OUT_TIP.y);
    ctx.rotate(Math.PI);
    paintPort(ctx, 0.4);
    ctx.restore();
    ctx.save();
    ctx.translate(SIDE_TIP.x, SIDE_TIP.y);
    ctx.rotate(Math.atan2(SIDE_TIP.y - EXIT.y, SIDE_TIP.x - EXIT.x) + Math.PI);
    ctx.scale(0.86, 0.86);
    paintPort(ctx, 0.1);
    ctx.restore();

    // The stand under the crystal
    const standY = 244;
    const side = ctx.createLinearGradient(CRYSTAL.x - 72, 0, CRYSTAL.x + 72, 0);
    side.addColorStop(0, '#07110e');
    side.addColorStop(0.3, '#35584b');
    side.addColorStop(0.55, '#16261f');
    side.addColorStop(1, '#040807');
    ctx.fillStyle = side;
    ctx.beginPath();
    ctx.ellipse(CRYSTAL.x, standY + 24, 72, 17, 0, 0, Math.PI);
    ctx.lineTo(CRYSTAL.x - 72, standY);
    ctx.lineTo(CRYSTAL.x + 72, standY);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
    ctx.beginPath();
    ctx.ellipse(CRYSTAL.x + 10, standY + 44, 96, 12, 0, 0, Math.PI * 2);
    ctx.fill();
    const cap = ctx.createLinearGradient(0, standY - 17, 0, standY + 17);
    cap.addColorStop(0, '#1d3a31');
    cap.addColorStop(1, '#0c1b16');
    ctx.fillStyle = cap;
    ctx.beginPath();
    ctx.ellipse(CRYSTAL.x, standY, 72, 17, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(190, 255, 232, 0.6)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.ellipse(CRYSTAL.x, standY, 72, 17, 0, Math.PI * 1.02, Math.PI * 1.98);
    ctx.stroke();
    ctx.fillStyle = '#06100d';
    ctx.beginPath();
    ctx.ellipse(CRYSTAL.x, standY, 48, 11, 0, 0, Math.PI * 2);
    ctx.fill();
  });
}

function dot(n: Vec3, v: Vec3): number {
  return n.x * v.x + n.y * v.y + n.z * v.z;
}

function drawCapsule(
  c: CanvasRenderingContext2D,
  x: number,
  y: number,
  angle: number,
  tint: Rgb,
  glow: Layer | null,
  scale: number,
): void {
  c.save();
  c.translate(x, y);
  c.rotate(angle);
  c.globalCompositeOperation = 'lighter';
  c.lineCap = 'round';
  c.strokeStyle = css(tint, 0.42);
  c.lineWidth = 8.5 * scale;
  c.beginPath();
  c.moveTo(-24, 0);
  c.lineTo(0, 0);
  c.stroke();
  c.strokeStyle = 'rgba(255, 255, 255, 0.95)';
  c.lineWidth = 2.8 * scale;
  c.beginPath();
  c.moveTo(-18, 0);
  c.lineTo(0, 0);
  c.stroke();
  c.restore();
  drawGlow(c, glow, x, y, 15 * scale, 0.7);
}

/** The crystal's faces as they stand now: where their corners land, and how they catch the light. */
function poseCrystal(
  cx: number,
  cy: number,
  yaw: number,
  roll: number,
  pitch: number,
  scale: number,
): { points: { x: number; y: number }[]; normal: Vec3 }[] {
  const turned = MODEL.vertices.map((v) => turn(v, yaw, roll, pitch));
  return MODEL.faces.map((face) => {
    const corners = face.map((index) => turned[index] ?? LIGHT);
    const a = corners[0] ?? LIGHT;
    const b = corners[1] ?? LIGHT;
    const d = corners[2] ?? LIGHT;
    const ux = b.x - a.x;
    const uy = b.y - a.y;
    const uz = b.z - a.z;
    const vx = d.x - a.x;
    const vy = d.y - a.y;
    const vz = d.z - a.z;
    let normal = normalise({ x: uy * vz - uz * vy, y: uz * vx - ux * vz, z: ux * vy - uy * vx });
    // The crystal is convex and centred, so a face points away from the middle
    if (normal.x * a.x + normal.y * a.y + normal.z * a.z < 0) {
      normal = { x: -normal.x, y: -normal.y, z: -normal.z };
    }
    return {
      points: corners.map((v) => ({ x: cx + v.x * scale, y: cy - v.y * scale })),
      normal,
    };
  });
}

function traceFace(c: CanvasRenderingContext2D, points: readonly { x: number; y: number }[]): void {
  c.beginPath();
  for (const [i, point] of points.entries()) {
    if (i === 0) {
      c.moveTo(point.x, point.y);
    } else {
      c.lineTo(point.x, point.y);
    }
  }
  c.closePath();
}

export const createXdpScene: DemoFactory = (resolution): DemoSurface => {
  const { canvas, ctx } = createSurfaceCanvas(resolution);
  const density = densityOf(canvas);
  const gaze = createGaze();

  const backdrop = ctx ? paintBackdrop(density) : null;
  const bench = ctx ? paintBench(density) : null;
  const finish = ctx ? createFinish(density, 0.18) : null;
  const cleanGlow = ctx ? paintGlow(density, 48, CLEAN) : null;
  const badGlow = ctx ? paintGlow(density, 48, BAD) : null;
  const whiteGlow = ctx ? paintGlow(density, 48, [235, 255, 248]) : null;

  const random = seeded(606);
  const motes: Mote[] = Array.from({ length: 30 }, () => ({
    x: random() * DEMO_W,
    y: BEAM_Y + (random() - 0.5) * 70,
    drift: 4 + random() * 9,
    phase: random() * 6.28,
    size: 0.5 + random() * 1.1,
  }));

  let lastMs = 0;
  let nextPacketIn = 0.2;
  let floodLeft = 0;
  let parseStart = -100;
  let redirectStart = -100;
  let hitAt = -100;
  let dropAt = -100;
  let spin = 0.4;
  const incoming: Packet[] = [];
  const passed: Passed[] = [];
  const embers: Ember[] = [];

  function dropPacket(): void {
    for (let i = 0; i < 3; i += 1) {
      embers.push({
        x: CRYSTAL.x + 6 + random() * 14,
        y: BEAM_Y + 22 + random() * 10,
        vx: 30 + random() * 150,
        vy: -30 + random() * 90,
        spin: (random() - 0.5) * 16,
        angle: random() * 6.28,
        floor: 252 + random() * 62,
        size: 2.6 + random() * 3,
        age: 0,
        resting: false,
      });
    }
    while (embers.length > 34) {
      embers.shift();
    }
  }

  function drawCrystal(
    c: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    yaw: number,
    roll: number,
    pitch: number,
    energy: number,
    dropFlash: number,
  ): void {
    const outer = poseCrystal(cx, cy, yaw, roll, pitch, 1);
    const core = poseCrystal(cx, cy, 0.7 - yaw * 1.7, roll, pitch, 0.55);

    // The far side, dark and solid: nothing behind the stone shows through it
    for (const { points, normal } of outer) {
      if (normal.z > 0) {
        continue;
      }
      traceFace(c, points);
      c.fillStyle = css(mix(GEM_DEEP, GEM_MID, 0.08 + Math.max(0, -dot(normal, LIGHT)) * 0.34));
      c.fill();
      c.lineWidth = 0.8;
      c.strokeStyle = css(GEM_BRIGHT, 0.16);
      c.stroke();
    }

    // A second, smaller crystal turning the other way inside: the look of light bending in there
    for (const { points, normal } of core) {
      if (normal.z <= 0) {
        continue;
      }
      const lit = Math.max(0, dot(normal, LIGHT));
      traceFace(c, points);
      c.fillStyle = css(mix(GEM_MID, GEM_LIGHT, lit * 0.8), 0.2 + lit * 0.34 + energy * 0.2);
      c.fill();
    }

    // The near facets, each one its own tone
    let best = { glint: 0, x: cx, y: cy };
    for (const { points, normal } of outer) {
      if (normal.z <= 0) {
        continue;
      }
      const diffuse = Math.max(0, dot(normal, LIGHT));
      const glint = Math.max(0, dot(normal, HALFWAY)) ** 22;
      const level = clamp(0.06 + diffuse * 0.98, 0, 1);
      const body =
        level < 0.5
          ? mix(GEM_DEEP, GEM_MID, level / 0.5)
          : mix(GEM_MID, GEM_BRIGHT, (level - 0.5) / 0.5);
      const tone = mix(body, GEM_LIGHT, clamp(glint, 0, 1) * 0.9);
      let top = Number.POSITIVE_INFINITY;
      let bottom = Number.NEGATIVE_INFINITY;
      let midX = 0;
      let midY = 0;
      for (const point of points) {
        top = Math.min(top, point.y);
        bottom = Math.max(bottom, point.y);
        midX += point.x / points.length;
        midY += point.y / points.length;
      }
      const sheen = c.createLinearGradient(0, top, 0, bottom);
      sheen.addColorStop(0, css(mix(tone, GEM_LIGHT, 0.2), 0.9));
      sheen.addColorStop(1, css(mix(tone, GEM_DEEP, 0.4), 0.82));
      traceFace(c, points);
      c.fillStyle = sheen;
      c.fill();
      c.lineWidth = 1.2;
      c.lineJoin = 'round';
      c.strokeStyle = css(GEM_LIGHT, 0.2 + diffuse * 0.6);
      c.stroke();
      if (glint > best.glint) {
        best = { glint, x: midX, y: midY };
      }
    }

    // Light caught inside, shining out through the facets
    drawGlow(c, cleanGlow, cx, cy + 6, 58 + energy * 18, 0.26 + energy * 0.5);
    drawGlow(c, whiteGlow, cx, BEAM_Y + 3, 14 + energy * 14, 0.2 + energy * 0.7);
    drawGlow(c, badGlow, cx + 16, cy + 34, 34, dropFlash);
    c.save();
    c.globalCompositeOperation = 'lighter';
    c.lineCap = 'round';
    c.strokeStyle = css(GEM_LIGHT, 0.22 + energy * 0.5);
    c.lineWidth = 2.2;
    c.beginPath();
    c.moveTo(ENTRY_X, BEAM_Y);
    c.lineTo(cx, BEAM_Y + 6);
    c.lineTo(EXIT.x, BEAM_Y);
    c.stroke();

    // A facet that squarely faces the lamp flares for a moment as it turns past
    if (best.glint > 0.35) {
      const reach = 8 + best.glint * 16;
      c.strokeStyle = css(GEM_LIGHT, best.glint);
      c.lineWidth = 1.2;
      c.beginPath();
      c.moveTo(best.x - reach, best.y);
      c.lineTo(best.x + reach, best.y);
      c.moveTo(best.x, best.y - reach);
      c.lineTo(best.x, best.y + reach);
      c.stroke();
    }
    c.restore();
    drawGlow(c, whiteGlow, best.x, best.y, 16, best.glint * 0.8);
  }

  function draw(timeMs: number): void {
    const dt = lastMs > 0 ? clamp((timeMs - lastMs) / 1000, 0.001, 0.08) : 0.016;
    lastMs = timeMs;
    const now = timeMs / 1000;
    gaze.step(dt, now);

    const parse = pulse(now, parseStart, PARSE_SECONDS);
    const redirectAge = now - redirectStart;
    const swing =
      redirectAge < 0 || redirectAge > REDIRECT_SECONDS
        ? 0
        : easeOutBack(redirectAge / 0.42) * (1 - smoothstep(2.1, REDIRECT_SECONDS, redirectAge));
    const pace = 1 - parse * 0.62;

    // Traffic
    nextPacketIn -= dt * pace;
    if (nextPacketIn <= 0) {
      const flooding = floodLeft > 0;
      incoming.push({ x: IN_TIP, bad: random() < (flooding ? 0.68 : 0.3) });
      floodLeft = Math.max(0, floodLeft - 1);
      nextPacketIn = flooding ? 0.05 + random() * 0.04 : 0.17 + random() * 0.24;
    }
    for (let i = incoming.length - 1; i >= 0; i -= 1) {
      const packet = incoming[i];
      if (!packet) {
        continue;
      }
      packet.x += PACKET_SPEED * pace * dt;
      if (packet.x >= ENTRY_X) {
        incoming.splice(i, 1);
        hitAt = now;
        if (packet.bad) {
          dropAt = now;
          dropPacket();
        } else {
          passed.push({ along: 0 });
        }
      }
    }
    const outEnd = {
      x: lerp(OUT_TIP.x, SIDE_TIP.x, clamp(swing, 0, 1.08)),
      y: lerp(OUT_TIP.y, SIDE_TIP.y, clamp(swing, 0, 1.08)),
    };
    const outLength = Math.hypot(outEnd.x - EXIT.x, outEnd.y - EXIT.y);
    const outAngle = Math.atan2(outEnd.y - EXIT.y, outEnd.x - EXIT.x);
    let arrived = false;
    for (let i = passed.length - 1; i >= 0; i -= 1) {
      const packet = passed[i];
      if (!packet) {
        continue;
      }
      packet.along += PACKET_SPEED * pace * dt;
      if (packet.along >= outLength) {
        passed.splice(i, 1);
        arrived = true;
      }
    }
    for (const ember of embers) {
      ember.age += dt;
      if (ember.resting) {
        continue;
      }
      ember.vy += 620 * dt;
      ember.x += ember.vx * dt;
      ember.y += ember.vy * dt;
      ember.angle += ember.spin * dt;
      if (ember.y >= ember.floor) {
        ember.y = ember.floor;
        if (Math.abs(ember.vy) < 70) {
          ember.resting = true;
        } else {
          ember.vy *= -0.34;
          ember.vx *= 0.55;
          ember.spin *= 0.5;
        }
      }
    }
    for (let i = embers.length - 1; i >= 0; i -= 1) {
      if ((embers[i]?.age ?? 0) > 9) {
        embers.splice(i, 1);
      }
    }
    spin += dt * (0.5 + parse * 1.4) * (1 - clamp(swing, 0, 1) * 0.85);

    if (!ctx) {
      return;
    }

    const shift = (depth: number): { x: number; y: number } => ({
      x: -gaze.x * 11 * depth,
      y: -gaze.y * 6 * depth,
    });
    ctx.clearRect(0, 0, DEMO_W, DEMO_H);
    const far = shift(0.3);
    drawLayer(ctx, backdrop, -20 + far.x, -12 + far.y);

    const stage = shift(0.8);
    ctx.save();
    ctx.translate(stage.x, stage.y);
    drawLayer(ctx, bench, BENCH_LAYER.x, BENCH_LAYER.y);

    const energy = clamp(pulse(now, hitAt, 0.28) * 0.7 + parse * 0.8 + swing * 0.3, 0, 1);

    // Light spilling onto the bench under the beam and the crystal
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const pool = ctx.createRadialGradient(CRYSTAL.x, 250, 4, CRYSTAL.x, 250, 190);
    pool.addColorStop(0, css(CLEAN, 0.2 + energy * 0.16));
    pool.addColorStop(1, css(CLEAN, 0));
    ctx.fillStyle = pool;
    ctx.save();
    ctx.translate(CRYSTAL.x, 250);
    ctx.scale(1, 0.24);
    ctx.translate(-CRYSTAL.x, -250);
    ctx.fillRect(CRYSTAL.x - 200, 30, 400, 440);
    ctx.restore();
    // The ring set into the stand
    ctx.strokeStyle = css(CLEAN, 0.4 + energy * 0.55);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(CRYSTAL.x, 244, 48, 11, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    // The fibre's beam, and the pulses on it
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    ctx.strokeStyle = 'rgba(214, 255, 244, 0.11)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(IN_TIP, BEAM_Y);
    ctx.lineTo(ENTRY_X, BEAM_Y);
    ctx.stroke();
    ctx.restore();
    for (const packet of incoming) {
      drawCapsule(
        ctx,
        packet.x,
        BEAM_Y,
        0,
        packet.bad ? BAD : CLEAN,
        packet.bad ? badGlow : cleanGlow,
        1,
      );
    }

    const bob = Math.sin(now * 1.3) * 2.6;
    const roll = -gaze.x * 0.1 - clamp(swing, 0, 1.1) * 0.36;
    const pitch = 0.24 + gaze.y * 0.1;
    drawCrystal(
      ctx,
      CRYSTAL.x,
      CRYSTAL.y + bob,
      spin,
      roll,
      pitch,
      energy,
      pulse(now, dropAt, 0.32),
    );

    // What comes out: one steady beam, or three while a pulse is being read
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    const lanes: readonly (readonly [number, Rgb])[] =
      parse > 0.02
        ? [
            [-1, rgb('#67e8f9')],
            [0, rgb('#a7f3d0')],
            [1, rgb('#f0fdc8')],
          ]
        : [[0, CLEAN]];
    const fan = parse * 13;
    const across = { x: -Math.sin(outAngle), y: Math.cos(outAngle) };
    for (const [lane, tint] of lanes) {
      const endX = outEnd.x + across.x * lane * fan;
      const endY = outEnd.y + across.y * lane * fan;
      ctx.strokeStyle = css(tint, 0.1);
      ctx.lineWidth = 9;
      ctx.beginPath();
      ctx.moveTo(EXIT.x, EXIT.y);
      ctx.lineTo(endX, endY);
      ctx.stroke();
      ctx.strokeStyle = css(tint, 0.42);
      ctx.lineWidth = 2.2;
      ctx.stroke();
    }
    ctx.restore();
    for (const packet of passed) {
      const t = packet.along / outLength;
      for (const [lane, tint] of lanes) {
        const spread = lane * fan * t;
        drawCapsule(
          ctx,
          EXIT.x + Math.cos(outAngle) * packet.along + across.x * spread,
          EXIT.y + Math.sin(outAngle) * packet.along + across.y * spread,
          outAngle,
          tint,
          cleanGlow,
          lanes.length > 1 ? 0.8 : 1,
        );
      }
    }
    if (arrived) {
      hitAt = Math.max(hitAt, now - 0.2);
    }
    drawGlow(ctx, cleanGlow, outEnd.x, outEnd.y, 22, 0.35 + (arrived ? 0.5 : 0));
    drawGlow(ctx, whiteGlow, IN_TIP, BEAM_Y, 14, 0.5);

    // Dropped packets: hot at first, then they cool where they came to rest
    for (const ember of embers) {
      const heat = 1 - smoothstep(0.2, 2.4, ember.age);
      const fade = 1 - smoothstep(6.5, 9, ember.age);
      const depth = smoothstep(250, 316, ember.floor);
      const size = ember.size * (0.8 + depth * 0.7);
      ctx.save();
      ctx.translate(ember.x, ember.y);
      ctx.rotate(ember.angle);
      ctx.fillStyle = css(mix(EMBER_COLD, [255, 196, 140], heat), fade);
      ctx.beginPath();
      ctx.moveTo(-size, size * 0.6);
      ctx.lineTo(size * 0.2, -size * 0.9);
      ctx.lineTo(size, size * 0.5);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
      drawGlow(ctx, badGlow, ember.x, ember.y, 8 + size * 2.4, heat * 0.75 * fade);
    }

    // Dust drifting through the light
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const mote of motes) {
      const x = (mote.x + now * mote.drift) % DEMO_W;
      const y = mote.y + Math.sin(now * 0.6 + mote.phase) * 5;
      const inBeam = 1 - clamp(Math.abs(y - BEAM_Y) / 30, 0, 1);
      ctx.fillStyle = `rgba(214, 255, 244, ${0.06 + inBeam * 0.5})`;
      ctx.beginPath();
      ctx.arc(x, y, mote.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    ctx.restore();

    finish?.apply(ctx, canvas);
  }

  function triggerMove(moveIndex: number): void {
    const now = lastMs / 1000;
    if (moveIndex === 0) {
      parseStart = now;
    } else {
      redirectStart = now;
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
      if (kind === 'click') {
        // A flood: mostly junk, all at once
        floodLeft = 12;
        nextPacketIn = 0;
      }
    },
    dispose(): void {
      incoming.length = 0;
      passed.length = 0;
      embers.length = 0;
    },
  };
};
