/**
 * Shingeki no Tako: a small robot squid, shut in under the sea, fights a stone colossus that stands
 * chest-deep above it. The waterline cuts the picture in two: the statue and the evening sky above,
 * the squid and the statue's drowned bulk below. The squid follows the pointer but cannot leave the
 * water; a click sends a bolt up into the statue's core.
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
  easeOutCubic,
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

/** Where the far sea ends, where the statue stands in it, and where it laps against the lens. */
const HORIZON_Y = 172;
const SEA_Y = 187;
const SURFACE_Y = 199;
const SUN = { x: 126, y: HORIZON_Y - 5 } as const;

/** The statue is drawn in its own space: origin on the core in its chest, y pointing down. */
const CORE = { x: 440, y: 139 } as const;
const TITAN = { scale: 0.66, tilt: -0.045 } as const;
const TILT_COS = Math.cos(TITAN.tilt);
const TILT_SIN = Math.sin(TITAN.tilt);
const NECK_AT = statuePoint(0, -84);
/** The head is painted around the neck, so it can turn on it; a little oversized, as statues are. */
const HEAD = { half: 86, top: 146, bottom: 16, scale: TITAN.scale * 1.1 } as const;

const STONE_DARK = rgb('#1c2145');
const STONE_SHADE = rgb('#323b69');
const STONE_MID = rgb('#505c92');
const STONE_LIT = rgb('#8691c4');
const RIM = rgb('#ffc48c');
const MOSS = rgb('#3f8a70');
const BOUNCE = rgb('#43c2b6');
const LASER = rgb('#ff3d81');
const BOLT = rgb('#8ffcf0');
const HULL = rgb('#f1f4f9');
const HULL_SHADE = rgb('#9dabc5');
const ORANGE = rgb('#ff8a3d');

const SQUID_SCALE = 1.16;
const LASER_SECONDS = 2;
const VOLLEY_SECONDS = 1.3;
const FLINCH_SECONDS = 0.6;

type Points = readonly number[];

function statuePoint(lx: number, ly: number): { x: number; y: number } {
  const sx = lx * TITAN.scale;
  const sy = ly * TITAN.scale;
  return { x: CORE.x + sx * TILT_COS - sy * TILT_SIN, y: CORE.y + sx * TILT_SIN + sy * TILT_COS };
}

/** A point of the head, given around the neck, once the head has turned by `turn`. */
function headPoint(hx: number, hy: number, turn: number): { x: number; y: number } {
  const cos = Math.cos(TITAN.tilt + turn);
  const sin = Math.sin(TITAN.tilt + turn);
  const sx = hx * HEAD.scale;
  const sy = hy * HEAD.scale;
  return { x: NECK_AT.x + sx * cos - sy * sin, y: NECK_AT.y + sx * sin + sy * cos };
}

function tracePoly(ctx: CanvasRenderingContext2D, points: Points, close = true): void {
  ctx.beginPath();
  for (let i = 0; i + 1 < points.length; i += 2) {
    const x = points[i] ?? 0;
    const y = points[i + 1] ?? 0;
    if (i === 0) {
      ctx.moveTo(x, y);
    } else {
      ctx.lineTo(x, y);
    }
  }
  if (close) {
    ctx.closePath();
  }
}

function plane(
  ctx: CanvasRenderingContext2D,
  colour: string | CanvasGradient,
  points: Points,
): void {
  tracePoly(ctx, points);
  ctx.fillStyle = colour;
  ctx.fill();
}

const BACKDROP = { x: -26, y: -14, w: DEMO_W + 52, h: 252 } as const;

function paintBackdrop(density: number): Layer | null {
  return paintLayer(density, BACKDROP.w, BACKDROP.h, (ctx) => {
    ctx.translate(-BACKDROP.x, -BACKDROP.y);
    const left = BACKDROP.x;
    const top = BACKDROP.y;
    const random = seeded(5120);

    const sky = ctx.createLinearGradient(0, top, 0, HORIZON_Y);
    sky.addColorStop(0, '#090c2a');
    sky.addColorStop(0.36, '#252865');
    sky.addColorStop(0.64, '#693c7e');
    sky.addColorStop(0.86, '#dc6c5c');
    sky.addColorStop(1, '#ffc07c');
    ctx.fillStyle = sky;
    ctx.fillRect(left, top, BACKDROP.w, HORIZON_Y - top);

    ctx.save();
    ctx.beginPath();
    ctx.rect(left, top, BACKDROP.w, HORIZON_Y - top);
    ctx.clip();

    for (let i = 0; i < 60; i += 1) {
      const x = left + random() * BACKDROP.w;
      const y = top + random() ** 1.6 * 96;
      const fade = 1 - (y - top) / 110;
      ctx.fillStyle = `rgba(232, 232, 255, ${(0.25 + random() * 0.6) * fade})`;
      ctx.beginPath();
      ctx.arc(x, y, 0.35 + random() ** 3 * 1.1, 0, Math.PI * 2);
      ctx.fill();
    }

    const glow = ctx.createRadialGradient(SUN.x, SUN.y, 0, SUN.x, SUN.y, 290);
    glow.addColorStop(0, 'rgba(255, 228, 176, 0.9)');
    glow.addColorStop(0.16, 'rgba(255, 176, 112, 0.5)');
    glow.addColorStop(0.5, 'rgba(255, 120, 96, 0.16)');
    glow.addColorStop(1, 'rgba(255, 120, 96, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(left, top, BACKDROP.w, HORIZON_Y - top);
    ctx.fillStyle = '#fff3d4';
    ctx.beginPath();
    ctx.arc(SUN.x, SUN.y, 20, 0, Math.PI * 2);
    ctx.fill();

    // Flat evening cloud, dark on top and lit from underneath by the low sun
    for (let i = 0; i < 18; i += 1) {
      const y = 30 + random() ** 0.8 * (HORIZON_Y - 44);
      const x = left + random() * BACKDROP.w;
      const length = 46 + random() * 190;
      const thick = 2 + random() * 6.5 * (y / HORIZON_Y);
      const warmth = clamp(1 - Math.hypot(x - SUN.x, (y - SUN.y) * 2) / 420, 0.12, 1);
      ctx.fillStyle = `rgba(30, 22, 68, ${0.3 + random() * 0.32})`;
      ctx.beginPath();
      ctx.ellipse(x, y, length / 2, thick, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = `rgba(255, 178, 122, ${0.2 + warmth * 0.6})`;
      ctx.beginPath();
      ctx.ellipse(x - 5, y + thick * 0.62, length * 0.4, thick * 0.3, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    for (const [x, y, length] of [
      [SUN.x - 6, SUN.y - 9, 78],
      [SUN.x + 12, SUN.y - 17, 46],
    ] as const) {
      ctx.fillStyle = 'rgba(96, 44, 92, 0.85)';
      ctx.beginPath();
      ctx.ellipse(x, y, length / 2, 1.9, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // What is left of older statues, far out
    ctx.fillStyle = 'rgba(70, 40, 92, 0.92)';
    ctx.fillRect(34, HORIZON_Y - 22, 7, 22);
    ctx.fillRect(31.5, HORIZON_Y - 24, 12, 3);
    ctx.fillRect(50, HORIZON_Y - 10, 6, 10);
    plane(ctx, 'rgba(58, 38, 96, 0.92)', [
      628,
      HORIZON_Y,
      630,
      HORIZON_Y - 26,
      640,
      HORIZON_Y - 31,
      654,
      HORIZON_Y - 24,
      652,
      HORIZON_Y,
    ]);
    plane(ctx, 'rgba(58, 38, 96, 0.92)', [
      664,
      HORIZON_Y,
      665,
      HORIZON_Y - 13,
      673,
      HORIZON_Y - 15,
      674,
      HORIZON_Y,
    ]);
    ctx.restore();

    // The far sea, carrying the sky at the horizon and darkening toward the lens
    const sea = ctx.createLinearGradient(0, HORIZON_Y, 0, HORIZON_Y + 38);
    sea.addColorStop(0, '#f3ad7c');
    sea.addColorStop(0.14, '#b87484');
    sea.addColorStop(0.46, '#3b5f88');
    sea.addColorStop(1, '#143f5e');
    ctx.fillStyle = sea;
    ctx.fillRect(left, HORIZON_Y, BACKDROP.w, BACKDROP.h);
    for (let i = 0; i < 130; i += 1) {
      const depth = random() ** 1.3;
      const y = HORIZON_Y + 1 + depth * 34;
      const onPath = random() < 0.6;
      const spread = 12 + depth * 120;
      const x = onPath ? SUN.x + (random() - 0.5) * 2 * spread : left + random() * BACKDROP.w;
      const length = 3 + depth * 22 * random();
      ctx.fillStyle = onPath
        ? `rgba(255, 232, 190, ${0.3 + random() * 0.6})`
        : `rgba(255, 214, 190, ${0.06 + random() * 0.2})`;
      ctx.fillRect(x - length / 2, y, length, 1);
    }
    ctx.fillStyle = 'rgba(255, 236, 200, 0.6)';
    ctx.fillRect(left, HORIZON_Y - 0.5, BACKDROP.w, 1);
  });
}

const TORSO: Points = [
  -150, -52, -40, -78, 40, -78, 150, -52, 146, 8, 120, 42, 108, 170, -108, 170, -120, 42, -146, 8,
];
const ARM: Points = [-246, -16, -158, -6, -162, 170, -238, 170];
const SHOULDER_L: Points = [
  -236, -30, -220, -72, -172, -92, -126, -80, -110, -44, -124, 0, -168, 14, -220, 6,
];
const SHOULDER_R: Points = [
  110, -44, 126, -80, 166, -92, 204, -76, 214, -50, 196, -40, 208, -22, 184, -14, 178, 6, 150, 2,
  138, 12, 122, 0,
];
/** Cracks that run out from the core; they light up when it is hit. */
const CRACKS: readonly Points[] = [
  [22, -18, 38, -34, 34, -50, 56, -64, 52, -84, 68, -98],
  [-24, 14, -48, 22, -56, 44, -84, 56, -90, 80],
  [28, 14, 54, 20, 68, 42, 98, 48],
  [-20, -22, -36, -40, -62, -46, -74, -62],
];

/** Courses of masonry: the statue is built, block on block, and each block is the size of a house. */
function paintSeams(
  ctx: CanvasRenderingContext2D,
  random: () => number,
  left: number,
  right: number,
  top: number,
  bottom: number,
  row: number,
): void {
  ctx.lineWidth = 1.1;
  for (let y = top, i = 0; y < bottom; y += row, i += 1) {
    ctx.strokeStyle = 'rgba(12, 14, 38, 0.3)';
    ctx.beginPath();
    ctx.moveTo(left, y);
    ctx.lineTo(right, y);
    for (let x = left + (i % 2) * 19 + random() * 8; x < right; x += 30 + random() * 16) {
      ctx.moveTo(x, y);
      ctx.lineTo(x, y + row);
    }
    ctx.stroke();
    ctx.strokeStyle = 'rgba(176, 188, 236, 0.1)';
    ctx.beginPath();
    ctx.moveTo(left, y + 1.4);
    ctx.lineTo(right, y + 1.4);
    ctx.stroke();
  }
}

/** Weed hanging from a ledge between two points. */
function paintMoss(
  ctx: CanvasRenderingContext2D,
  random: () => number,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  reach: number,
): void {
  const count = Math.max(3, Math.round(Math.hypot(x1 - x0, y1 - y0) / 8));
  ctx.lineCap = 'round';
  for (let i = 0; i <= count; i += 1) {
    const t = i / count;
    const x = lerp(x0, x1, t);
    const y = lerp(y0, y1, t);
    const drop = 3 + random() ** 2 * reach;
    ctx.strokeStyle = css(mix(MOSS, STONE_SHADE, 0.3 + random() * 0.55), 0.8);
    ctx.lineWidth = 3.5 + random() * 4.5;
    ctx.beginPath();
    ctx.moveTo(x, y + 2);
    ctx.lineTo(x + (random() - 0.5) * 3, y + 2 + drop);
    ctx.stroke();
  }
}

function paintStatueBody(ctx: CanvasRenderingContext2D): void {
  const random = seeded(1337);
  const rimLit = css(mix(STONE_LIT, RIM, 0.78));

  // The arm on the sun's side, straight down into the sea
  plane(ctx, css(STONE_SHADE), ARM);
  ctx.save();
  tracePoly(ctx, ARM);
  ctx.clip();
  paintSeams(ctx, random, -250, -150, -12, 170, 21);
  plane(ctx, css(STONE_MID), [-248, 32, -156, 39, -157, 61, -246, 54]);
  plane(ctx, css(STONE_LIT, 0.6), [-248, 32, -156, 39, -156, 43, -248, 36]);
  plane(ctx, css(STONE_DARK, 0.55), [-246, 54, -157, 61, -157, 68, -245, 61]);
  plane(ctx, rimLit, [-246, -16, -232, -15, -225, 170, -238, 170]);
  ctx.restore();

  // Neck, in the shadow of the helmet
  plane(ctx, css(STONE_DARK), [-36, -74, 36, -74, 30, -100, -30, -100]);

  // Chest
  plane(ctx, css(STONE_SHADE), TORSO);
  ctx.save();
  tracePoly(ctx, TORSO);
  ctx.clip();
  paintSeams(ctx, random, -150, 150, -70, 170, 20);

  // The slopes up to the neck catch what light the sky still has
  plane(ctx, css(STONE_MID), [-150, -52, -40, -78, -34, -66, -140, -40]);
  plane(ctx, css(mix(STONE_SHADE, STONE_MID, 0.5)), [150, -52, 40, -78, 34, -66, 140, -40]);

  // Two breastplates, the one on the sun's side a tone lighter
  plane(
    ctx,
    css(mix(STONE_SHADE, STONE_MID, 0.6)),
    [-138, -40, -12, -60, -12, 24, -44, 38, -114, 30, -140, 4],
  );
  plane(ctx, css(STONE_LIT, 0.55), [-138, -40, -12, -60, -12, -49, -130, -30]);
  plane(ctx, rimLit, [-138, -40, -130, -30, -132, 2, -140, 4]);
  plane(
    ctx,
    css(mix(STONE_SHADE, STONE_MID, 0.28)),
    [138, -40, 12, -60, 12, 24, 44, 38, 114, 30, 140, 4],
  );
  plane(ctx, css(STONE_MID, 0.7), [138, -40, 12, -60, 12, -49, 130, -30]);
  plane(
    ctx,
    css(STONE_DARK, 0.6),
    [-140, 4, -114, 30, -44, 38, -12, 24, -12, 35, -44, 51, -118, 43, -146, 9],
  );
  plane(
    ctx,
    css(STONE_DARK, 0.6),
    [140, 4, 114, 30, 44, 38, 12, 24, 12, 35, 44, 51, 118, 43, 146, 9],
  );
  plane(ctx, css(STONE_DARK, 0.55), [-12, -60, 12, -60, 12, 35, -12, 35]);

  // The belly below, block by block
  for (const [side, tone] of [
    [-1, 0.4],
    [1, 0.16],
  ] as const) {
    for (const [y0, y1, reach] of [
      [56, 84, 70],
      [90, 118, 66],
      [124, 152, 62],
    ] as const) {
      plane(ctx, css(mix(STONE_SHADE, STONE_MID, tone)), [
        side * 6,
        y0,
        side * reach,
        y0 + 3,
        side * (reach - 3),
        y1,
        side * 6,
        y1,
      ]);
      plane(ctx, css(STONE_LIT, 0.3), [
        side * 6,
        y0,
        side * reach,
        y0 + 3,
        side * reach,
        y0 + 7,
        side * 6,
        y0 + 4,
      ]);
    }
  }

  for (const crack of CRACKS) {
    tracePoly(ctx, crack, false);
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(10, 8, 30, 0.75)';
    ctx.stroke();
    ctx.save();
    ctx.translate(-1.2, -1.2);
    tracePoly(ctx, crack, false);
    ctx.lineWidth = 0.9;
    ctx.strokeStyle = 'rgba(190, 200, 240, 0.3)';
    ctx.stroke();
    ctx.restore();
  }

  // The sea throws its own light back up under the chest
  const bounce = ctx.createLinearGradient(0, 120, 0, 20);
  bounce.addColorStop(0, css(BOUNCE, 0.6));
  bounce.addColorStop(1, css(BOUNCE, 0));
  ctx.globalCompositeOperation = 'screen';
  ctx.fillStyle = bounce;
  ctx.fillRect(-160, 10, 320, 170);
  ctx.globalCompositeOperation = 'source-over';
  plane(ctx, rimLit, [-146, 8, -120, 42, -108, 170, -99, 170, -111, 45, -137, 11]);
  ctx.restore();

  // The socket the core sits in
  ctx.fillStyle = css(STONE_DARK);
  ctx.beginPath();
  ctx.arc(0, 0, 31, 0, Math.PI * 2);
  ctx.fill();
  ctx.lineWidth = 3.4;
  ctx.strokeStyle = css(STONE_LIT, 0.85);
  ctx.beginPath();
  ctx.arc(0, 0, 31, Math.PI * 0.85, Math.PI * 1.75);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(8, 6, 26, 0.8)';
  ctx.beginPath();
  ctx.arc(0, 0, 31, -Math.PI * 0.15, Math.PI * 0.75);
  ctx.stroke();
  ctx.fillStyle = '#12081f';
  ctx.beginPath();
  ctx.arc(0, 0, 22, 0, Math.PI * 2);
  ctx.fill();
  for (let k = 0; k < 8; k += 1) {
    const angle = (k / 8) * Math.PI * 2 + 0.39;
    ctx.fillStyle = css(STONE_MID);
    ctx.beginPath();
    ctx.arc(Math.cos(angle) * 26.5, Math.sin(angle) * 26.5, 2.1, 0, Math.PI * 2);
    ctx.fill();
  }

  // The shoulder on the sun's side
  plane(ctx, css(STONE_SHADE), SHOULDER_L);
  ctx.save();
  tracePoly(ctx, SHOULDER_L);
  ctx.clip();
  paintSeams(ctx, random, -240, -106, -92, 16, 20);
  plane(ctx, css(STONE_MID), [-220, -72, -172, -92, -126, -80, -138, -62, -200, -58]);
  plane(
    ctx,
    css(STONE_LIT, 0.5),
    [-220, -72, -172, -92, -126, -80, -130, -74, -172, -85, -214, -67],
  );
  plane(ctx, rimLit, [-236, -30, -220, -72, -200, -58, -212, -26, -220, 6]);
  plane(ctx, css(STONE_DARK, 0.5), [-220, 6, -168, 14, -124, 0, -134, -12, -170, 0, -212, -8]);
  ctx.restore();

  // The other shoulder ends where the arm broke off
  plane(ctx, css(mix(STONE_SHADE, STONE_DARK, 0.3)), SHOULDER_R);
  ctx.save();
  tracePoly(ctx, SHOULDER_R);
  ctx.clip();
  paintSeams(ctx, random, 106, 216, -92, 14, 20);
  plane(ctx, css(STONE_MID, 0.75), [126, -80, 166, -92, 204, -76, 192, -62, 140, -62]);
  plane(
    ctx,
    css(STONE_DARK, 0.9),
    [214, -50, 196, -40, 208, -22, 184, -14, 178, 6, 168, -8, 180, -24, 174, -40, 190, -54],
  );
  ctx.restore();
  tracePoly(ctx, [214, -50, 196, -40, 208, -22, 184, -14, 178, 6], false);
  ctx.lineWidth = 1.2;
  ctx.strokeStyle = css(STONE_LIT, 0.5);
  ctx.stroke();

  paintMoss(ctx, random, -214, -70, -174, -90, 22);
  paintMoss(ctx, random, -172, -90, -130, -79, 30);
  paintMoss(ctx, random, -136, -42, -52, -72, 16);
  paintMoss(ctx, random, 130, -80, 198, -78, 26);
  paintMoss(ctx, random, 60, -70, 132, -46, 14);
  paintMoss(ctx, random, -246, 34, -160, 40, 12);
}

const STATUE = { x: 250, y: -26, w: 364, h: 240 } as const;
/** Where the statue's chest and its arm break the surface, in scene pixels. */
const WADING: readonly (readonly [number, number])[] = [
  [279, 337],
  [364, 519],
];

function paintStatue(density: number): Layer | null {
  return paintLayer(density, STATUE.w, STATUE.h, (ctx) => {
    ctx.translate(-STATUE.x, -STATUE.y);
    ctx.save();
    ctx.translate(CORE.x, CORE.y);
    ctx.rotate(TITAN.tilt);
    ctx.scale(TITAN.scale, TITAN.scale);
    paintStatueBody(ctx);
    ctx.restore();

    // Distance and weather, laid over the stone only
    ctx.globalCompositeOperation = 'source-atop';
    const haze = ctx.createLinearGradient(0, 0, 0, SEA_Y);
    haze.addColorStop(0, 'rgba(122, 86, 156, 0.36)');
    haze.addColorStop(0.55, 'rgba(150, 90, 136, 0.1)');
    haze.addColorStop(0.8, 'rgba(255, 170, 130, 0.1)');
    haze.addColorStop(1, 'rgba(255, 208, 172, 0.55)');
    ctx.fillStyle = haze;
    ctx.fillRect(STATUE.x, STATUE.y, STATUE.w, STATUE.h);
    const sunWash = ctx.createLinearGradient(STATUE.x + 24, 0, CORE.x - 10, 0);
    sunWash.addColorStop(0, 'rgba(255, 146, 92, 0.34)');
    sunWash.addColorStop(1, 'rgba(255, 146, 92, 0)');
    ctx.fillStyle = sunWash;
    ctx.fillRect(STATUE.x, STATUE.y, STATUE.w, STATUE.h);

    // It stands in the sea: nothing of it shows below the water
    ctx.globalCompositeOperation = 'destination-out';
    ctx.fillStyle = '#000000';
    ctx.fillRect(STATUE.x, SEA_Y, STATUE.w, STATUE.h);
    ctx.globalCompositeOperation = 'source-over';

    // Its reflection, broken up by the swell, and foam where the stone meets the water
    const random = seeded(4242);
    for (const [from, to] of WADING) {
      const mirror = ctx.createLinearGradient(0, SEA_Y, 0, SEA_Y + 17);
      mirror.addColorStop(0, 'rgba(26, 26, 66, 0.62)');
      mirror.addColorStop(1, 'rgba(26, 26, 66, 0)');
      ctx.fillStyle = mirror;
      ctx.fillRect(from, SEA_Y, to - from, 17);
      for (let i = 0; i < 16; i += 1) {
        const y = SEA_Y + 2 + random() * 13;
        const edge = random() < 0.5 ? from : to;
        const length = 6 + random() * 18;
        ctx.fillStyle = `rgba(26, 26, 66, ${0.2 + random() * 0.3})`;
        ctx.fillRect(edge - length / 2, y, length, 1);
      }
      for (let x = from - 7; x < to + 7; x += 3.4) {
        ctx.fillStyle = `rgba(255, 240, 226, ${0.35 + random() * 0.6})`;
        ctx.fillRect(x + random() * 2, SEA_Y - 1.4 + random() * 2.2, 2 + random() * 5, 1.3);
        if (random() < 0.35) {
          ctx.fillRect(x + random() * 4, SEA_Y + 2 + random() * 3, 2 + random() * 6, 1);
        }
      }
    }
  });
}

/** Water still running off the statue: it has only just stood up. */
const STREAMS = [statuePoint(-206, 8), statuePoint(-188, 12), statuePoint(176, 6)] as const;

function paintHelmet(ctx: CanvasRenderingContext2D): void {
  const random = seeded(77);
  const rimLit = css(mix(STONE_LIT, RIM, 0.78));

  // A stone crest from ear to ear, one tooth broken out of it
  const crestX = 0;
  const crestY = -58;
  ctx.beginPath();
  for (let i = 0; i <= 28; i += 1) {
    const angle = Math.PI + 0.34 + (i / 28) * (Math.PI - 0.68);
    const broken = i >= 19 && i <= 21;
    const radius = broken ? (i === 20 ? 37 : 42) : 55 - Math.abs(i - 14) * 0.2;
    const x = crestX + Math.cos(angle) * radius;
    const y = crestY + Math.sin(angle) * radius;
    if (i === 0) {
      ctx.moveTo(x, y);
    } else {
      ctx.lineTo(x, y);
    }
  }
  ctx.lineTo(crestX + 30, crestY);
  ctx.lineTo(crestX - 30, crestY);
  ctx.closePath();
  const crest = ctx.createLinearGradient(-64, 0, 30, 0);
  crest.addColorStop(0, rimLit);
  crest.addColorStop(0.16, css(STONE_MID));
  crest.addColorStop(0.5, css(STONE_SHADE));
  crest.addColorStop(1, css(mix(STONE_SHADE, STONE_DARK, 0.6)));
  ctx.fillStyle = crest;
  ctx.fill();
  ctx.lineWidth = 1.1;
  ctx.strokeStyle = 'rgba(12, 12, 38, 0.42)';
  ctx.beginPath();
  for (let i = 1; i < 28; i += 2) {
    const angle = Math.PI + 0.34 + (i / 28) * (Math.PI - 0.68);
    ctx.moveTo(crestX + Math.cos(angle) * 38, crestY + Math.sin(angle) * 38);
    ctx.lineTo(crestX + Math.cos(angle) * 52, crestY + Math.sin(angle) * 52);
  }
  ctx.stroke();

  // The helmet: a dome, two cheek guards, and a T cut out for the eyes and mouth
  const helmet: Points = [
    -40, -2, -50, -42, -46, -74, -28, -96, 0, -104, 28, -96, 46, -74, 50, -42, 40, -2, 22, 5, 10,
    -12, -10, -12, -22, 5,
  ];
  tracePoly(ctx, helmet);
  const stone = ctx.createLinearGradient(-50, 0, 50, 0);
  stone.addColorStop(0, rimLit);
  stone.addColorStop(0.1, css(STONE_MID));
  stone.addColorStop(0.42, css(STONE_SHADE));
  stone.addColorStop(1, css(mix(STONE_SHADE, STONE_DARK, 0.7)));
  ctx.fillStyle = stone;
  ctx.fill();

  ctx.save();
  tracePoly(ctx, helmet);
  ctx.clip();
  paintSeams(ctx, random, -52, 52, -100, 6, 17);
  plane(
    ctx,
    css(STONE_MID, 0.7),
    [-46, -74, -28, -96, 0, -104, 28, -96, 46, -74, 30, -80, 0, -88, -30, -80],
  );
  plane(ctx, css(STONE_LIT, 0.5), [-28, -96, 0, -104, 28, -96, 20, -93, 0, -99, -20, -93]);
  // The brow overhangs the eyes
  plane(ctx, css(STONE_LIT, 0.6), [-50, -60, 0, -70, 50, -60, 48, -54, 0, -63, -48, -54]);
  plane(ctx, css(STONE_DARK, 0.7), [-48, -54, 0, -63, 48, -54, 46, -49, 0, -57, -46, -49]);
  // Cheek guards, each with a lit inner edge
  plane(ctx, css(STONE_LIT, 0.3), [-10, -30, -22, 5, -27, 3, -14, -32]);
  plane(
    ctx,
    css(STONE_DARK, 0.45),
    [10, -30, 22, 5, 40, -2, 50, -42, 44, -42, 36, -6, 22, -2, 13, -30],
  );
  // A chip gone from the far cheek
  plane(ctx, css(STONE_DARK, 0.9), [50, -30, 40, -26, 42, -14, 46, -10, 52, -12]);
  ctx.restore();

  // The opening itself: nothing in there but the dark, and whatever lights up in it
  const hollow = '#0b0718';
  plane(ctx, hollow, [-38, -59, -7, -51, -7, -38, -36, -41]);
  plane(ctx, hollow, [38, -59, 7, -51, 7, -38, 36, -41]);
  plane(ctx, hollow, [-7, -40, 7, -40, 10, -12, -10, -12]);
  plane(ctx, css(STONE_MID), [-7, -68, 7, -68, 4, -33, -4, -33]);
  plane(ctx, rimLit, [-7, -68, -4.5, -68, -2.6, -33, -4, -33]);

  tracePoly(ctx, [30, -92, 24, -78, 32, -70, 27, -58], false);
  ctx.lineWidth = 2.4;
  ctx.lineJoin = 'round';
  ctx.strokeStyle = 'rgba(10, 8, 30, 0.75)';
  ctx.stroke();

  paintMoss(ctx, random, -44, -78, -10, -101, 16);

  // The head is the farthest thing from the lens, and the haziest
  ctx.globalCompositeOperation = 'source-atop';
  ctx.fillStyle = 'rgba(122, 86, 156, 0.3)';
  ctx.fillRect(-HEAD.half, -HEAD.top, HEAD.half * 2, HEAD.top + HEAD.bottom);
  ctx.globalCompositeOperation = 'source-over';
}

function paintHead(density: number): Layer | null {
  const w = HEAD.half * 2 * HEAD.scale;
  const h = (HEAD.top + HEAD.bottom) * HEAD.scale;
  return paintLayer(density, w, h, (ctx) => {
    ctx.scale(HEAD.scale, HEAD.scale);
    ctx.translate(HEAD.half, HEAD.top);
    paintHelmet(ctx);
  });
}

function paintMist(density: number): Layer | null {
  const w = 430;
  const h = 56;
  return paintLayer(density, w, h, (ctx) => {
    const random = seeded(97);
    for (let i = 0; i < 13; i += 1) {
      const rx = 36 + random() * 84;
      const ry = 5 + random() * 8;
      const x = rx + random() * (w - rx * 2);
      const y = ry + random() * (h - ry * 2);
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(rx, ry);
      const puff = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
      puff.addColorStop(0, `rgba(255, 216, 192, ${0.14 + random() * 0.2})`);
      puff.addColorStop(1, 'rgba(255, 216, 192, 0)');
      ctx.fillStyle = puff;
      ctx.beginPath();
      ctx.arc(0, 0, 1, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  });
}

const DEEP = { x: -30, y: SURFACE_Y - 16, w: DEMO_W + 60, h: DEMO_H - SURFACE_Y + 34 } as const;

function paintDeep(density: number): Layer | null {
  return paintLayer(density, DEEP.w, DEEP.h, (ctx) => {
    ctx.translate(-DEEP.x, -DEEP.y);
    const top = DEEP.y;
    const bottom = DEEP.y + DEEP.h;

    const water = ctx.createLinearGradient(0, top, 0, bottom);
    water.addColorStop(0, '#49c8ae');
    water.addColorStop(0.15, '#1c9197');
    water.addColorStop(0.48, '#0c4f74');
    water.addColorStop(1, '#051330');
    ctx.fillStyle = water;
    ctx.fillRect(DEEP.x, top, DEEP.w, DEEP.h);
    // Warmer and brighter under the sun
    const sunSide = ctx.createRadialGradient(SUN.x, top, 0, SUN.x, top, 340);
    sunSide.addColorStop(0, 'rgba(255, 220, 156, 0.46)');
    sunSide.addColorStop(0.36, 'rgba(150, 240, 204, 0.16)');
    sunSide.addColorStop(1, 'rgba(150, 240, 204, 0)');
    ctx.fillStyle = sunSide;
    ctx.fillRect(DEEP.x, top, DEEP.w, DEEP.h);

    // The statue's drowned bulk: chest, hips, legs, the arm and its fist, lost in the murk lower down
    const x = CORE.x + 3;
    const armX = 308;
    const drowned: readonly Points[] = [
      [
        x - 86,
        top,
        x + 86,
        top,
        x + 93,
        top + 58,
        x + 99,
        top + 72,
        x - 99,
        top + 72,
        x - 93,
        top + 58,
      ],
      [x - 97, top + 72, x - 10, top + 72, x - 20, bottom, x - 88, bottom],
      [x + 10, top + 72, x + 97, top + 72, x + 88, bottom, x + 20, bottom],
      [armX - 33, top, armX + 33, top, armX + 31, top + 98, armX - 31, top + 98],
      [
        armX - 39,
        top + 94,
        armX + 37,
        top + 94,
        armX + 41,
        top + 128,
        armX + 24,
        top + 142,
        armX - 30,
        top + 142,
        armX - 43,
        top + 124,
      ],
    ];
    const murk = ctx.createLinearGradient(0, top, 0, top + 170);
    murk.addColorStop(0, 'rgba(9, 50, 80, 0.9)');
    murk.addColorStop(0.35, 'rgba(8, 40, 70, 0.66)');
    murk.addColorStop(0.7, 'rgba(6, 30, 58, 0.34)');
    murk.addColorStop(1, 'rgba(5, 22, 48, 0.1)');
    const lit = ctx.createLinearGradient(0, top, 0, top + 52);
    lit.addColorStop(0, 'rgba(150, 240, 216, 0.34)');
    lit.addColorStop(1, 'rgba(150, 240, 216, 0)');
    for (const shape of drowned) {
      plane(ctx, murk, shape);
    }
    for (const shape of drowned) {
      ctx.save();
      tracePoly(ctx, shape);
      ctx.clip();
      ctx.fillStyle = lit;
      ctx.fillRect(DEEP.x, top, DEEP.w, 52);
      ctx.restore();
    }
    // The sun's side of each drowned shape keeps a faint edge
    ctx.lineWidth = 1.6;
    for (const [fromX, fromY, toX, toY] of [
      [x - 86, top, x - 93, top + 58],
      [x - 97, top + 72, x - 90, top + 150],
      [armX - 33, top, armX - 31, top + 96],
    ] as const) {
      const edge = ctx.createLinearGradient(0, fromY, 0, toY);
      edge.addColorStop(0, 'rgba(170, 246, 224, 0.5)');
      edge.addColorStop(1, 'rgba(170, 246, 224, 0)');
      ctx.strokeStyle = edge;
      ctx.beginPath();
      ctx.moveTo(fromX, fromY);
      ctx.lineTo(toX, toY);
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(4, 18, 40, 0.3)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    for (const offset of [-18, 2, 22]) {
      ctx.moveTo(armX + offset, top + 112);
      ctx.lineTo(armX + offset - 2, top + 140);
    }
    ctx.stroke();
  });
}

const SHAFTS = { w: DEMO_W + 220, h: 160 } as const;

/** Sunlight coming down through the swell in slanted bars. */
function paintShafts(density: number): Layer | null {
  return paintLayer(density, SHAFTS.w, SHAFTS.h, (ctx) => {
    const random = seeded(808);
    for (let i = 0; i < 11; i += 1) {
      const x = random() ** 1.5 * (SHAFTS.w - 170);
      const width = 9 + random() * 34;
      const reach = SHAFTS.h * (0.5 + random() * 0.5);
      const slant = reach * 0.42;
      const fade = ctx.createLinearGradient(0, 0, 0, reach);
      fade.addColorStop(0, `rgba(196, 255, 232, ${0.1 + random() * 0.13})`);
      fade.addColorStop(1, 'rgba(196, 255, 232, 0)');
      ctx.fillStyle = fade;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x + width, 0);
      ctx.lineTo(x + width * 1.6 + slant, reach);
      ctx.lineTo(x + slant, reach);
      ctx.closePath();
      ctx.fill();
    }
  });
}

const FRONT = { x: -40, y: 252, w: DEMO_W + 80, h: 108 } as const;

/** What lies on the bottom, close to the lens: rock, and the helmet of a statue that fell. */
function paintFront(density: number): Layer | null {
  return paintLayer(density, FRONT.w, FRONT.h, (ctx) => {
    ctx.translate(-FRONT.x, -FRONT.y);
    const rock = '#030a1b';
    const edge = 'rgba(96, 214, 204, 0.3)';

    const leftRock: Points = [-40, 360, -40, 304, -14, 292, 20, 300, 46, 320, 86, 330, 116, 360];
    plane(ctx, rock, leftRock);
    tracePoly(ctx, [-40, 304, -14, 292, 20, 300, 46, 320, 86, 330], false);
    ctx.lineWidth = 1.2;
    ctx.strokeStyle = edge;
    ctx.stroke();

    ctx.save();
    ctx.translate(618, 330);
    ctx.rotate(0.36);
    ctx.scale(0.72, 0.72);
    // Its crest first, then the helmet over it
    ctx.beginPath();
    ctx.arc(0, -58, 54, Math.PI + 0.34, -0.34);
    ctx.closePath();
    ctx.fillStyle = '#04112a';
    ctx.fill();
    plane(
      ctx,
      '#051631',
      [-40, 30, -50, -42, -46, -74, -28, -96, 0, -104, 28, -96, 46, -74, 50, -42, 40, 30],
    );
    plane(ctx, '#0b3350', [-38, -59, -7, -51, -7, -38, -36, -41]);
    plane(ctx, '#0b3350', [38, -59, 7, -51, 7, -38, 36, -41]);
    plane(ctx, '#0b3350', [-7, -40, 7, -40, 10, 30, -10, 30]);
    tracePoly(ctx, [-50, -42, -46, -74, -28, -96, 0, -104, 28, -96], false);
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = edge;
    ctx.stroke();
    ctx.restore();

    const rightRock: Points = [
      556, 360, 578, 336, 612, 328, 664, 332, 700, 320, 724, 326, 724, 360,
    ];
    plane(ctx, rock, rightRock);
    tracePoly(ctx, [578, 336, 612, 328, 664, 332, 700, 320, 724, 326], false);
    ctx.lineWidth = 1.2;
    ctx.strokeStyle = edge;
    ctx.stroke();
  });
}

const ARM_TONES = [css(HULL), css(HULL_SHADE)] as const;
const TENTACLE_TONES = [css(HULL_SHADE), '#61749a'] as const;

/** One jointed limb, drawn link by link from its root; returns where it ends. */
function drawLimb(
  c: CanvasRenderingContext2D,
  baseX: number,
  baseY: number,
  heading: number,
  length: number,
  width: number,
  links: number,
  wave: number,
  drag: number,
  tones: readonly [string, string],
): { x: number; y: number; heading: number } {
  const step = length / links;
  let x = baseX;
  let y = baseY;
  let angle = heading;
  c.lineCap = 'round';
  for (let i = 0; i < links; i += 1) {
    const s = (i + 1) / links;
    angle = heading + Math.sin(wave - s * 3.2) * 0.34 * s + drag * s * 0.9;
    const nextX = x + Math.cos(angle) * step;
    const nextY = y + Math.sin(angle) * step;
    c.strokeStyle = i % 2 === 0 ? tones[0] : tones[1];
    c.lineWidth = width * (1 - s * 0.7) + 0.6;
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(nextX, nextY);
    c.stroke();
    x = nextX;
    y = nextY;
  }
  return { x, y, heading: angle };
}

/**
 * The squid, pointing its arms along `angle`. `open` flings the arms apart (a shot just left),
 * `drag` bends them behind a sideways move.
 */
function drawSquid(
  c: CanvasRenderingContext2D,
  x: number,
  y: number,
  angle: number,
  now: number,
  open: number,
  drag: number,
): void {
  const flip = Math.cos(angle) >= 0 ? 1 : -1;
  const stroke = Math.sin(now * 3.4);
  const fan = 0.2 + open * 0.5 + stroke * 0.05;
  c.save();
  c.translate(x, y);
  c.rotate(angle);
  c.scale(SQUID_SCALE, SQUID_SCALE * flip);

  // Two long tentacles, then the arms over them
  for (const side of [-1, 1] as const) {
    const tip = drawLimb(
      c,
      9,
      side * 3,
      side * (0.1 + open * 0.28),
      45,
      3.3,
      9,
      now * 4.4 + side * 1.7,
      drag,
      TENTACLE_TONES,
    );
    c.fillStyle = css(BOLT);
    c.beginPath();
    c.ellipse(tip.x, tip.y, 4.4, 2.3, tip.heading, 0, Math.PI * 2);
    c.fill();
  }
  for (const [i, spread] of [-1, 1, -0.5, 0.5, 0].entries()) {
    drawLimb(
      c,
      10,
      spread * 6,
      spread * fan * 2,
      24 + (1 - Math.abs(spread)) * 6,
      6,
      7,
      now * 4.4 + i * 1.3,
      drag,
      ARM_TONES,
    );
  }

  // Fins at the tail
  const flap = 0.72 + Math.sin(now * 6.5) * 0.28;
  c.fillStyle = css(ORANGE);
  c.beginPath();
  c.moveTo(-31, -8);
  c.lineTo(-50, -8 - 14 * flap);
  c.lineTo(-58, -1);
  c.closePath();
  c.fill();
  c.fillStyle = css(mix(ORANGE, [86, 30, 44], 0.42));
  c.beginPath();
  c.moveTo(-31, 8);
  c.lineTo(-50, 8 + 14 * flap);
  c.lineTo(-58, 1);
  c.closePath();
  c.fill();

  // The mantle: a white shell, lit from above
  const girth = 1 + stroke * 0.04;
  const traceMantle = (): void => {
    c.beginPath();
    c.moveTo(-4, -11.5 * girth);
    c.bezierCurveTo(-26, -15.5 * girth, -48, -7, -59, 0);
    c.bezierCurveTo(-48, 7, -26, 15.5 * girth, -4, 11.5 * girth);
    c.closePath();
  };
  traceMantle();
  c.fillStyle = css(HULL_SHADE);
  c.fill();
  c.save();
  traceMantle();
  c.clip();
  c.fillStyle = css(HULL);
  c.beginPath();
  c.moveTo(-2, -18);
  c.lineTo(-62, -18);
  c.lineTo(-62, -1);
  c.bezierCurveTo(-42, 4.5, -20, 4.5, -2, 2.5);
  c.closePath();
  c.fill();
  c.fillStyle = css(ORANGE);
  c.fillRect(-17.5, -18, 6.5, 36);
  c.fillStyle = css(mix(ORANGE, [86, 30, 44], 0.42));
  c.fillRect(-17.5, 3.4, 6.5, 16);
  c.fillStyle = 'rgba(255, 255, 255, 0.85)';
  c.beginPath();
  c.ellipse(-31, -7.2, 11, 1.7, 0.1, 0, Math.PI * 2);
  c.fill();
  c.strokeStyle = 'rgba(40, 56, 92, 0.5)';
  c.lineWidth = 0.8;
  c.beginPath();
  c.moveTo(-38, -18);
  c.lineTo(-40, 18);
  c.stroke();
  c.restore();
  c.fillStyle = css(BOLT);
  for (const lightX of [-24.5, -44, -50]) {
    c.beginPath();
    c.arc(lightX, 5.4 - (lightX < -40 ? 2 : 0), 1.25, 0, Math.PI * 2);
    c.fill();
  }

  // The head: dark, and most of it one eye
  c.fillStyle = '#232e4b';
  c.beginPath();
  c.moveTo(-6, -9.5);
  c.lineTo(6, -10.5);
  c.lineTo(12, -6);
  c.lineTo(12, 6);
  c.lineTo(6, 10.5);
  c.lineTo(-6, 9.5);
  c.closePath();
  c.fill();
  c.fillStyle = '#3d4c75';
  c.beginPath();
  c.moveTo(-6, -9.5);
  c.lineTo(6, -10.5);
  c.lineTo(12, -6);
  c.lineTo(12, -3);
  c.lineTo(-6, -4);
  c.closePath();
  c.fill();
  c.fillStyle = css(HULL_SHADE);
  c.fillRect(-7.6, -10.8, 2.6, 21.6);
  c.fillStyle = '#04101c';
  c.beginPath();
  c.arc(3.2, -1.2, 7, 0, Math.PI * 2);
  c.fill();
  c.lineWidth = 1.6;
  c.strokeStyle = css(BOLT);
  c.stroke();
  c.fillStyle = css(mix(BOLT, [255, 255, 255], 0.35));
  c.beginPath();
  c.arc(5, -2.2, 3.2, 0, Math.PI * 2);
  c.fill();
  c.fillStyle = '#ffffff';
  c.beginPath();
  c.arc(3.6, -3.8, 1.15, 0, Math.PI * 2);
  c.fill();
  c.restore();
}

interface Bolt {
  x: number;
  y: number;
  vx: number;
  vy: number;
  toX: number;
  toY: number;
  wet: boolean;
}

interface Bubble {
  x: number;
  y: number;
  rise: number;
  radius: number;
  phase: number;
}

interface Drop {
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
  life: number;
  hot: boolean;
}

interface Puff {
  x: number;
  y: number;
  vx: number;
  age: number;
  radius: number;
}

interface Chip {
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  spin: number;
  size: number;
}

interface Ripple {
  x: number;
  age: number;
  strength: number;
}

interface Mote {
  readonly x: number;
  readonly y: number;
  readonly drift: number;
  readonly phase: number;
  readonly size: number;
}

interface Kelp {
  readonly x: number;
  readonly y: number;
  readonly height: number;
  readonly phase: number;
}

const KELP: readonly Kelp[] = [
  { x: 4, y: 302, height: 62, phase: 0.3 },
  { x: 24, y: 304, height: 82, phase: 1.9 },
  { x: 50, y: 324, height: 58, phase: 3.4 },
  { x: 664, y: 334, height: 54, phase: 2.6 },
];

const SURFACE_STEP = 8;
const SURFACE_POINTS = Math.ceil((DEMO_W + SURFACE_STEP * 2) / SURFACE_STEP) + 1;

export const createTakoScene: DemoFactory = (resolution): DemoSurface => {
  const { canvas, ctx } = createSurfaceCanvas(resolution);
  const density = densityOf(canvas);
  const gaze = createGaze();

  const backdrop = ctx ? paintBackdrop(density) : null;
  const statue = ctx ? paintStatue(density) : null;
  const head = ctx ? paintHead(density) : null;
  const mist = ctx ? paintMist(density) : null;
  const deep = ctx ? paintDeep(density) : null;
  const shafts = ctx ? paintShafts(density) : null;
  const front = ctx ? paintFront(density) : null;
  const finish = ctx ? createFinish(density) : null;
  const laserGlow = ctx ? paintGlow(density, 48, LASER) : null;
  const boltGlow = ctx ? paintGlow(density, 32, BOLT) : null;
  const whiteGlow = ctx ? paintGlow(density, 32, [255, 250, 244]) : null;

  const random = seeded(31);
  const motes: Mote[] = Array.from({ length: 44 }, () => ({
    x: random() * DEMO_W,
    y: SURFACE_Y + 8 + random() ** 1.4 * (DEMO_H - SURFACE_Y - 10),
    drift: 3 + random() * 8,
    phase: random() * 6.28,
    size: 0.5 + random() * 1.1,
  }));
  const surface = new Float32Array(SURFACE_POINTS);

  let lastMs = 0;
  let laserStart = -100;
  let volleyStart = -100;
  let volleyFired = 0;
  let hitAt = -100;
  let shotAt = -100;
  let crackHeat = 0;
  let headTurn = -0.05;
  let bubbleIn = 0.2;
  let boilIn = 0;
  let pressIn = 0;
  const squid = { x: 176, y: 262, vx: 0, vy: 0 };
  const bolts: Bolt[] = [];
  const bubbles: Bubble[] = [];
  const drops: Drop[] = [];
  const steam: Puff[] = [];
  const chips: Chip[] = [];
  const ripples: Ripple[] = [];

  function surfaceAt(x: number, now: number): number {
    let y =
      SURFACE_Y + Math.sin(x * 0.021 + now * 1.3) * 2.6 + Math.sin(x * 0.047 - now * 1.9) * 1.4;
    for (const ripple of ripples) {
      const distance = Math.abs(x - ripple.x);
      if (distance < 150) {
        y +=
          Math.sin(distance * 0.14 - ripple.age * 10) *
          ripple.strength *
          Math.exp(-ripple.age * 2.2) *
          (1 - distance / 150);
      }
    }
    return y;
  }

  function disturb(x: number, strength: number): void {
    ripples.push({ x, age: 0, strength });
    if (ripples.length > 9) {
      ripples.shift();
    }
  }

  function spray(x: number, y: number, count: number, force: number, hot: boolean): void {
    for (let i = 0; i < count && drops.length < 110; i += 1) {
      const angle = -Math.PI / 2 + (random() - 0.5) * 1.5;
      const speed = force * (0.4 + random() * 0.6);
      drops.push({
        x: x + (random() - 0.5) * 6,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        age: 0,
        life: 0.35 + random() * 0.4,
        hot,
      });
    }
  }

  function bubble(x: number, y: number, radius: number): void {
    if (bubbles.length < 90) {
      bubbles.push({ x, y, rise: 26 + random() * 40, radius, phase: random() * 6.28 });
    }
  }

  function aim(): number {
    return Math.atan2(CORE.y - squid.y, CORE.x - squid.x);
  }

  function fireBolt(now: number): void {
    const angle = aim();
    const fromX = squid.x + Math.cos(angle) * 34;
    const fromY = squid.y + Math.sin(angle) * 34;
    const toX = CORE.x + (random() - 0.5) * 10;
    const toY = CORE.y + (random() - 0.5) * 10;
    const distance = Math.hypot(toX - fromX, toY - fromY) || 1;
    bolts.push({
      x: fromX,
      y: fromY,
      vx: ((toX - fromX) / distance) * 620,
      vy: ((toY - fromY) / distance) * 620,
      toX,
      toY,
      wet: true,
    });
    shotAt = now;
  }

  function strikeCore(now: number): void {
    hitAt = now;
    crackHeat = Math.min(1, crackHeat + 0.55);
    for (let i = 0; i < 5; i += 1) {
      chips.push({
        x: CORE.x + (random() - 0.5) * 30,
        y: CORE.y + (random() - 0.5) * 20,
        vx: (random() - 0.5) * 110,
        vy: -30 - random() * 70,
        angle: random() * 6.28,
        spin: (random() - 0.5) * 12,
        size: 1.6 + random() * 2.8,
      });
    }
    while (chips.length > 24) {
      chips.shift();
    }
  }

  function traceSurface(c: CanvasRenderingContext2D, closeBelow: boolean): void {
    c.beginPath();
    for (let i = 0; i < SURFACE_POINTS; i += 1) {
      const x = -SURFACE_STEP + i * SURFACE_STEP;
      const y = surface[i] ?? SURFACE_Y;
      if (i === 0) {
        c.moveTo(x, y);
      } else {
        c.lineTo(x, y);
      }
    }
    if (closeBelow) {
      c.lineTo(DEMO_W + SURFACE_STEP, DEMO_H + 4);
      c.lineTo(-SURFACE_STEP, DEMO_H + 4);
      c.closePath();
    }
  }

  function draw(timeMs: number): void {
    const dt = lastMs > 0 ? clamp((timeMs - lastMs) / 1000, 0.001, 0.08) : 0.016;
    lastMs = timeMs;
    const now = timeMs / 1000;
    gaze.step(dt, now);
    if (!ctx) {
      return;
    }

    // The statue's sweep: its eyes charge, then one beam walks across the water toward it
    const laserAge = now - laserStart;
    const laserOn = laserAge >= 0 && laserAge < LASER_SECONDS;
    const charge = laserOn
      ? smoothstep(0, 0.5, laserAge) * (1 - smoothstep(1.6, LASER_SECONDS, laserAge))
      : 0;
    const firing = laserOn && laserAge > 0.5 && laserAge < 1.6;
    const beamX = lerp(64, 412, smoothstep(0.5, 1.6, laserAge));
    const flinch = pulse(now, hitAt, FLINCH_SECONDS);
    crackHeat = Math.max(0, crackHeat - dt * 0.55);

    for (let i = ripples.length - 1; i >= 0; i -= 1) {
      const ripple = ripples[i];
      if (ripple) {
        ripple.age += dt;
        if (ripple.age > 2.4) {
          ripples.splice(i, 1);
        }
      }
    }
    for (let i = 0; i < SURFACE_POINTS; i += 1) {
      surface[i] = surfaceAt(-SURFACE_STEP + i * SURFACE_STEP, now);
    }

    // The squid: after the pointer, but never out of the water, and down deep when the beam comes by
    const volleyAge = now - volleyStart;
    if (volleyAge >= 0 && volleyAge < VOLLEY_SECONDS) {
      while (volleyFired < 3 && volleyAge >= volleyFired * 0.16) {
        fireBolt(now);
        volleyFired += 1;
      }
    }
    const wantX = gaze.point
      ? clamp(gaze.point.x, 44, DEMO_W - 44)
      : 176 + Math.sin(now * 0.5) * 64;
    const ceiling = surfaceAt(squid.x, now) + 21;
    const threatened = laserOn && laserAge < 1.6 && Math.abs(beamX - squid.x) < 130;
    const pressing = !threatened && gaze.point !== null && gaze.point.y < ceiling - 6;
    const wantY = threatened
      ? DEMO_H - 30
      : clamp(
          gaze.point ? gaze.point.y : 258 + Math.sin(now * 0.83 + 1) * 20,
          ceiling,
          DEMO_H - 28,
        );
    const beforeX = squid.x;
    const beforeY = squid.y;
    squid.x += (wantX - squid.x) * (1 - Math.exp(-dt * 4.5));
    squid.y += (wantY - squid.y) * (1 - Math.exp(-dt * (threatened ? 8 : 4.5)));
    squid.vx = lerp(squid.vx, (squid.x - beforeX) / dt, 1 - Math.exp(-dt * 10));
    squid.vy = lerp(squid.vy, (squid.y - beforeY) / dt, 1 - Math.exp(-dt * 10));
    const speed = Math.hypot(squid.vx, squid.vy);
    const angle = aim();
    pressIn -= dt;
    if (pressing && pressIn <= 0 && squid.y < ceiling + 5) {
      // Up against the surface: as far as it can go
      disturb(squid.x, 2.4);
      pressIn = 0.42;
    }
    bubbleIn -= dt * (1 + speed / 50);
    if (bubbleIn <= 0) {
      bubble(squid.x - Math.cos(angle) * 44, squid.y - Math.sin(angle) * 44, 0.9 + random() * 1.7);
      bubbleIn = 0.34;
    }

    // The statue turns its head, slowly, after the squid
    const turnTo = -0.05 + clamp((squid.x - NECK_AT.x) / 420, -1, 1) * 0.07 + flinch * 0.07;
    headTurn += (turnTo - headTurn) * (1 - Math.exp(-dt * (flinch > 0 ? 14 : 2.4)));
    const lookSide = clamp((squid.x - NECK_AT.x) / 280, -1, 1);

    const shift = (depth: number): { x: number; y: number } => ({
      x: -gaze.x * 12 * depth,
      y: -gaze.y * 5 * depth,
    });

    ctx.clearRect(0, 0, DEMO_W, DEMO_H);
    const far = shift(0.2);
    drawLayer(ctx, backdrop, BACKDROP.x + far.x, BACKDROP.y + far.y);

    // The statue
    const mid = shift(0.45);
    const standX = mid.x + flinch * 2.6;
    const standY = mid.y - flinch * 1.4;
    ctx.save();
    ctx.translate(standX, standY);
    drawLayer(ctx, statue, STATUE.x, STATUE.y);
    ctx.save();
    ctx.translate(NECK_AT.x, NECK_AT.y);
    ctx.rotate(TITAN.tilt + headTurn);
    drawLayer(ctx, head, -HEAD.half * HEAD.scale, -HEAD.top * HEAD.scale);
    ctx.restore();

    // Two lights in the dark of the helmet, on the squid wherever it goes
    const stunned = flinch > 0.25;
    const eyeLevel = stunned ? 0.12 : 0.78 + Math.sin(now * 2.1) * 0.14 + charge * 0.9;
    const eyes: { x: number; y: number }[] = [];
    for (const side of [-1, 1] as const) {
      const along = 0.5 + side * lookSide * 0.3;
      const eye = headPoint(lerp(side * 9, side * 35, along), lerp(-45, -50, along), headTurn);
      eyes.push(eye);
      drawGlow(ctx, laserGlow, eye.x, eye.y, 10 + charge * 22, Math.min(1, eyeLevel));
      ctx.fillStyle = `rgba(255, 228, 238, ${Math.min(1, eyeLevel)})`;
      ctx.beginPath();
      ctx.ellipse(eye.x, eye.y, 4.6 + charge * 2, 1.8 + charge * 1.2, -side * 0.2, 0, Math.PI * 2);
      ctx.fill();
    }

    // The core: a slow double beat, and a flash when it is struck
    const beatAt = now % 1.7;
    const beat = Math.max(pulse(beatAt, 0, 0.24), pulse(beatAt, 0.28, 0.24) * 0.6);
    const flash = Math.max(0, 1 - (now - hitAt) / 0.22);
    const coreLevel = 0.6 + beat * 0.3 + charge * 0.35;
    drawGlow(ctx, laserGlow, CORE.x, CORE.y, 86, 0.16 + beat * 0.1 + flash * 0.3);
    drawGlow(ctx, laserGlow, CORE.x, CORE.y, 24 + coreLevel * 8, Math.min(1, coreLevel));
    ctx.fillStyle = 'rgba(255, 236, 242, 0.95)';
    ctx.beginPath();
    ctx.arc(CORE.x, CORE.y, 5.6 + beat * 1.4, 0, Math.PI * 2);
    ctx.fill();
    drawGlow(ctx, whiteGlow, CORE.x, CORE.y, 30 + flash * 44, flash);
    if (crackHeat > 0.02) {
      ctx.save();
      ctx.translate(CORE.x, CORE.y);
      ctx.rotate(TITAN.tilt);
      ctx.scale(TITAN.scale, TITAN.scale);
      ctx.globalCompositeOperation = 'lighter';
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      for (const crack of CRACKS) {
        tracePoly(ctx, crack, false);
        ctx.strokeStyle = css(LASER, crackHeat * 0.5);
        ctx.lineWidth = 8;
        ctx.stroke();
        ctx.strokeStyle = css([255, 216, 228], crackHeat);
        ctx.lineWidth = 2.4;
        ctx.stroke();
      }
      ctx.restore();
    }

    // Water running off it
    for (const [k, stream] of STREAMS.entries()) {
      const drop = SEA_Y - stream.y;
      ctx.fillStyle = 'rgba(255, 244, 232, 0.2)';
      ctx.fillRect(stream.x - 1, stream.y, 2, drop);
      ctx.fillStyle = 'rgba(255, 248, 240, 0.6)';
      for (let i = 0; i < 4; i += 1) {
        const y = stream.y + ((now * 74 + i * (drop / 4) + k * 17) % drop);
        ctx.fillRect(stream.x - 0.9 + Math.sin(i * 2.4 + k) * 0.7, y, 1.7, 7);
      }
      drawGlow(ctx, whiteGlow, stream.x, SEA_Y, 8, 0.4);
    }

    // Stone knocked out of the chest, falling to the sea
    for (let i = chips.length - 1; i >= 0; i -= 1) {
      const chip = chips[i];
      if (!chip) {
        continue;
      }
      chip.vy += 380 * dt;
      chip.x += chip.vx * dt;
      chip.y += chip.vy * dt;
      chip.angle += chip.spin * dt;
      if (chip.y >= SEA_Y) {
        chips.splice(i, 1);
        ctx.fillStyle = 'rgba(255, 244, 232, 0.8)';
        ctx.fillRect(chip.x - 3, SEA_Y - 1, 6, 1.4);
        continue;
      }
      ctx.save();
      ctx.translate(chip.x, chip.y);
      ctx.rotate(chip.angle);
      ctx.fillStyle = css(STONE_MID);
      ctx.fillRect(-chip.size, -chip.size * 0.7, chip.size * 2, chip.size * 1.4);
      ctx.fillStyle = css(RIM, 0.8);
      ctx.fillRect(-chip.size, -chip.size * 0.7, chip.size * 0.6, chip.size * 1.4);
      ctx.restore();
    }
    ctx.restore();

    // Low cloud drifting across its chest and shoulder: it is that tall
    const haze = shift(0.55);
    ctx.save();
    ctx.globalAlpha = 0.9;
    drawLayer(ctx, mist, 226 + Math.sin(now * 0.11) * 26 + haze.x, SEA_Y - 50 + haze.y);
    ctx.globalAlpha = 0.6;
    drawLayer(ctx, mist, 360 + Math.sin(now * 0.08 + 2) * 34 + haze.x, 62 + haze.y);
    ctx.restore();

    // Birds, for scale; they scatter when the eyes light up
    ctx.strokeStyle = 'rgba(22, 16, 46, 0.85)';
    ctx.lineWidth = 1.1;
    ctx.lineCap = 'round';
    ctx.beginPath();
    for (let k = 0; k < 6; k += 1) {
      const turn = now * (0.24 + k * 0.035) + k * 1.9;
      const reach = (104 + k * 15) * (1 + charge * 0.4);
      const x = NECK_AT.x - 70 + Math.cos(turn) * reach + haze.x;
      const y = 66 + Math.sin(turn * 1.3 + k) * 24 - k * 5 + haze.y;
      const wing = Math.sin(now * 9 + k * 2.1) * 1.8;
      ctx.moveTo(x - 3.4, y - wing);
      ctx.quadraticCurveTo(x - 1.4, y - 1, x, y);
      ctx.quadraticCurveTo(x + 1.4, y - 1, x + 3.4, y - wing);
    }
    ctx.stroke();

    // The beam, from both eyes to one point on the water
    const hitY = surfaceAt(beamX, now);
    const beamStrength = firing ? Math.min(1, (laserAge - 0.5) / 0.08, (1.6 - laserAge) / 0.12) : 0;
    if (firing) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.lineCap = 'round';
      for (const eye of eyes) {
        for (const [width, alpha, colour] of [
          [26, 0.12, LASER],
          [13, 0.3, LASER],
          [6.5, 0.6, LASER],
          [2.8, 0.95, [255, 240, 246] as Rgb],
        ] as const) {
          ctx.strokeStyle = css(colour, alpha * beamStrength);
          ctx.lineWidth = width;
          ctx.beginPath();
          ctx.moveTo(eye.x + standX, eye.y + standY);
          ctx.lineTo(beamX, hitY + 2);
          ctx.stroke();
        }
      }
      ctx.restore();
      boilIn -= dt;
      if (boilIn <= 0) {
        boilIn = 0.05;
        disturb(beamX, 3.4);
        spray(beamX, hitY, 3, 190, true);
        steam.push({
          x: beamX + (random() - 0.5) * 14,
          y: hitY - 4,
          vx: -14 - random() * 20,
          age: 0,
          radius: 9 + random() * 9,
        });
        bubble(beamX + (random() - 0.5) * 22, hitY + 8 + random() * 40, 1 + random() * 2.2);
        bubble(beamX + (random() - 0.5) * 22, hitY + 8 + random() * 26, 1 + random() * 1.6);
      }
    }

    // Under the surface
    const under = shift(0.6);
    ctx.save();
    traceSurface(ctx, true);
    ctx.clip();
    drawLayer(ctx, deep, DEEP.x + under.x, DEEP.y + under.y * 0.5);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.6 + Math.sin(now * 0.7) * 0.4;
    drawLayer(ctx, shafts, -120 + Math.sin(now * 0.13) * 26 + under.x, SURFACE_Y - 6);
    ctx.globalAlpha = 0.6 - Math.sin(now * 0.7) * 0.4;
    drawLayer(ctx, shafts, -52 - Math.sin(now * 0.1) * 30 + under.x, SURFACE_Y - 6);
    ctx.restore();

    if (firing) {
      // The beam goes on into the water, bent steeper and scattering as it sinks
      const from = eyes[0] ?? NECK_AT;
      const into = lerp(Math.atan2(hitY - from.y, beamX - from.x), Math.PI / 2, 0.45);
      const reach = 104;
      const endX = beamX + Math.cos(into) * reach;
      const endY = hitY + Math.sin(into) * reach;
      const acrossX = -Math.sin(into);
      const acrossY = Math.cos(into);
      const sink = ctx.createLinearGradient(beamX, hitY, endX, endY);
      sink.addColorStop(0, css(LASER, 0.62 * beamStrength));
      sink.addColorStop(1, css(LASER, 0));
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = sink;
      for (const spread of [1, 0.4]) {
        ctx.beginPath();
        ctx.moveTo(beamX + acrossX * 6 * spread, hitY + acrossY * 6 * spread);
        ctx.lineTo(endX + acrossX * 26 * spread, endY + acrossY * 26 * spread);
        ctx.lineTo(endX - acrossX * 26 * spread, endY - acrossY * 26 * spread);
        ctx.lineTo(beamX - acrossX * 6 * spread, hitY - acrossY * 6 * spread);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const mote of motes) {
      const x = (mote.x + now * mote.drift) % DEMO_W;
      const y = mote.y + Math.sin(now * 0.5 + mote.phase) * 5;
      const light = 1 - smoothstep(SURFACE_Y, DEMO_H, y);
      ctx.fillStyle = `rgba(206, 255, 240, ${0.08 + light * 0.4})`;
      ctx.beginPath();
      ctx.arc(x + under.x, y, mote.size, 0, Math.PI * 2);
      ctx.fill();
    }
    // The underside of the surface glows
    ctx.lineJoin = 'round';
    traceSurface(ctx, false);
    ctx.strokeStyle = 'rgba(190, 255, 236, 0.16)';
    ctx.lineWidth = 22;
    ctx.stroke();
    ctx.strokeStyle = 'rgba(214, 255, 242, 0.3)';
    ctx.lineWidth = 8;
    ctx.stroke();
    ctx.restore();
    ctx.restore();

    // Bubbles rise until the surface takes them
    ctx.lineWidth = 0.9;
    for (let i = bubbles.length - 1; i >= 0; i -= 1) {
      const item = bubbles[i];
      if (!item) {
        continue;
      }
      item.y -= item.rise * dt;
      const x = item.x + Math.sin(now * 5 + item.phase) * 2.2;
      if (item.y <= surfaceAt(x, now) + item.radius) {
        bubbles.splice(i, 1);
        continue;
      }
      ctx.strokeStyle = 'rgba(214, 255, 244, 0.7)';
      ctx.beginPath();
      ctx.arc(x, item.y, item.radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.75)';
      ctx.beginPath();
      ctx.arc(
        x - item.radius * 0.35,
        item.y - item.radius * 0.35,
        item.radius * 0.28,
        0,
        Math.PI * 2,
      );
      ctx.fill();
    }

    // The squid
    const recoil = Math.max(0, 1 - (now - shotAt) / 0.26);
    const kick = easeOutCubic(recoil) * 7;
    const squidX = squid.x - Math.cos(angle) * kick;
    const squidY = squid.y - Math.sin(angle) * kick;
    const sideways = -Math.sin(angle) * squid.vx + Math.cos(angle) * squid.vy;
    const drag = clamp(-sideways / 170, -1, 1) * (Math.cos(angle) >= 0 ? 1 : -1);
    drawGlow(ctx, boltGlow, squidX, squidY, 46, 0.16);
    drawSquid(ctx, squidX, squidY, angle, now, recoil, drag);
    const lit = Math.cos(angle) >= 0 ? 1 : -1;
    drawGlow(
      ctx,
      boltGlow,
      squidX + (Math.cos(angle) * 3.2 + Math.sin(angle) * 1.2 * lit) * SQUID_SCALE,
      squidY + (Math.sin(angle) * 3.2 - Math.cos(angle) * 1.2 * lit) * SQUID_SCALE,
      15,
      0.5 + recoil * 0.4,
    );
    drawGlow(
      ctx,
      boltGlow,
      squidX + Math.cos(angle) * 36,
      squidY + Math.sin(angle) * 36,
      22,
      recoil * 0.9,
    );

    // The waterline across the lens
    ctx.lineJoin = 'round';
    traceSurface(ctx, false);
    ctx.strokeStyle = 'rgba(150, 236, 224, 0.28)';
    ctx.lineWidth = 5;
    ctx.stroke();
    ctx.strokeStyle = 'rgba(232, 255, 250, 0.92)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    if (firing) {
      drawGlow(ctx, laserGlow, beamX, hitY, 44 + Math.sin(now * 40) * 5, beamStrength);
      drawGlow(ctx, whiteGlow, beamX, hitY, 16, beamStrength);
    }

    // Steam off the boiling water
    for (let i = steam.length - 1; i >= 0; i -= 1) {
      const puff = steam[i];
      if (!puff) {
        continue;
      }
      puff.age += dt;
      if (puff.age > 1.1) {
        steam.splice(i, 1);
        continue;
      }
      puff.x += puff.vx * dt;
      puff.y -= 34 * dt;
      const grown = puff.radius * (1 + easeOutCubic(puff.age / 1.1) * 1.8);
      drawGlow(ctx, whiteGlow, puff.x, puff.y, grown, 0.3 * (1 - puff.age / 1.1));
    }

    // Bolts: up through the surface and on to the core
    for (let i = bolts.length - 1; i >= 0; i -= 1) {
      const bolt = bolts[i];
      if (!bolt) {
        continue;
      }
      const targetX = bolt.toX + standX;
      const targetY = bolt.toY + standY;
      const remaining = Math.hypot(targetX - bolt.x, targetY - bolt.y);
      const travel = Math.hypot(bolt.vx, bolt.vy) * dt;
      if (travel >= remaining) {
        bolts.splice(i, 1);
        strikeCore(now);
        spray(targetX, targetY, 8, 150, false);
        continue;
      }
      bolt.x += bolt.vx * dt;
      bolt.y += bolt.vy * dt;
      if (bolt.wet) {
        bubble(bolt.x, bolt.y, 0.8 + random() * 1.4);
        if (bolt.y < surfaceAt(bolt.x, now)) {
          bolt.wet = false;
          disturb(bolt.x, 4.2);
          spray(bolt.x, bolt.y, 9, 210, false);
        }
      }
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.lineCap = 'round';
      ctx.strokeStyle = css(BOLT, 0.4);
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(bolt.x - bolt.vx * 0.045, bolt.y - bolt.vy * 0.045);
      ctx.lineTo(bolt.x, bolt.y);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.95)';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.restore();
      drawGlow(ctx, boltGlow, bolt.x, bolt.y, 16, 0.8);
    }

    // Spray thrown up off the water, sparks off the stone
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    ctx.lineWidth = 1.6;
    for (let i = drops.length - 1; i >= 0; i -= 1) {
      const drop = drops[i];
      if (!drop) {
        continue;
      }
      drop.age += dt;
      if (drop.age > drop.life) {
        drops.splice(i, 1);
        continue;
      }
      drop.vy += 520 * dt;
      drop.x += drop.vx * dt;
      drop.y += drop.vy * dt;
      const fade = 1 - drop.age / drop.life;
      ctx.strokeStyle = drop.hot
        ? `rgba(255, ${170 + fade * 70}, ${196 + fade * 40}, ${fade})`
        : `rgba(220, 255, 250, ${fade})`;
      ctx.beginPath();
      ctx.moveTo(drop.x, drop.y);
      ctx.lineTo(drop.x - drop.vx * 0.025, drop.y - drop.vy * 0.025);
      ctx.stroke();
    }
    ctx.restore();

    // Close to the lens: the sea bed, and weed swaying on it
    const near = shift(1.3);
    drawLayer(ctx, front, FRONT.x + near.x, FRONT.y + near.y);
    ctx.lineCap = 'round';
    for (const strand of KELP) {
      let x = strand.x + near.x;
      let y = strand.y + near.y;
      const links = 9;
      for (let i = 0; i < links; i += 1) {
        const s = (i + 1) / links;
        const lean = -Math.PI / 2 + Math.sin(now * 0.9 + strand.phase - s * 2.2) * 0.42 * s + 0.12;
        const nextX = x + Math.cos(lean) * (strand.height / links);
        const nextY = y + Math.sin(lean) * (strand.height / links);
        ctx.strokeStyle = i % 2 === 0 ? '#04142b' : '#062038';
        ctx.lineWidth = 6.5 * (1 - s * 0.72);
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(nextX, nextY);
        ctx.stroke();
        x = nextX;
        y = nextY;
      }
    }

    finish?.apply(ctx, canvas);
  }

  function triggerMove(moveIndex: number): void {
    const now = lastMs / 1000;
    if (moveIndex === 0) {
      laserStart = now;
      boilIn = 0;
    } else {
      volleyStart = now;
      volleyFired = 0;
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
        fireBolt(lastMs / 1000);
      }
    },
    dispose(): void {
      bolts.length = 0;
      bubbles.length = 0;
      drops.length = 0;
      steam.length = 0;
      chips.length = 0;
      ripples.length = 0;
    },
  };
};
