/**
 * The places the SpriteGen card can set a Pokémon in. The scene paints each one twice, at the
 * card's own pixel density and at a sprite's, and draws both on every frame: one is the smooth
 * half of the picture and the other becomes its pixel half.
 */
import {
  type Layer,
  drawLayer,
  drawRepeating,
  fadeDown,
  fillDisc,
  fillOval,
  fillPoly,
  paintLayer,
  seeded,
  strokeLine,
} from './artKit';
import { DEMO_H, DEMO_W } from './surface';

export type Backdrop = 'meadow' | 'sea';

/** One place, painted at one pixel density. `pan` is where the viewer looks, from -1 to 1. */
export interface World {
  /** Everything behind the Pokémon. */
  back(ctx: CanvasRenderingContext2D, now: number, pan: number): void;
  /** What stands in front of them. */
  front(ctx: CanvasRenderingContext2D, now: number, pan: number): void;
}

const MIDDLE = DEMO_W / 2;
/** Where the Pokémon hovers, and the height of the ground below it. */
export const SPOT = { x: MIDDLE, ground: 292 } as const;
/** How far a layer that pans reaches past both sides of the picture. */
const MARGIN = 24;
const WIDE = DEMO_W + MARGIN * 2;

/** Calls `draw` at x, and again a scene's width away if the thing would cross the tile's edge. */
function wrapped(x: number, reach: number, draw: (x: number) => void): void {
  draw(x);
  if (x + reach > DEMO_W) {
    draw(x - DEMO_W);
  }
  if (x - reach < 0) {
    draw(x + DEMO_W);
  }
}

/** Draws a layer that is `MARGIN` wider than the picture on both sides, slid right by `shift`. */
function drawPanned(
  ctx: CanvasRenderingContext2D,
  layer: Layer | null,
  shift: number,
  y: number,
  density: number,
): void {
  drawLayer(ctx, layer, Math.round((shift - MARGIN) * density) / density, y);
}

/** The twilight sky both places share, with its one light: a low sun, or a moon. */
function paintSky(density: number, x: number, y: number, radius: number): Layer | null {
  return paintLayer(density, DEMO_W, DEMO_H, (ctx) => {
    const random = seeded(5);
    ctx.fillStyle = fadeDown(ctx, 0, 250, [
      [0, '#24155e'],
      [0.45, '#6a35a8'],
      [0.8, '#d870b8'],
      [1, '#ffb9a6'],
    ]);
    ctx.fillRect(0, 0, DEMO_W, DEMO_H);
    for (let star = 0; star < 46; star += 1) {
      fillDisc(ctx, '#fff6cf', random() * DEMO_W, random() * 104, 0.8 + random() * 1.1);
    }
    const halo = ctx.createRadialGradient(x, y, radius * 0.65, x, y, radius * 2.75);
    halo.addColorStop(0, 'rgba(255, 226, 180, 0.55)');
    halo.addColorStop(1, 'rgba(255, 226, 180, 0)');
    fillDisc(ctx, halo, x, y, radius * 2.75);
    fillDisc(
      ctx,
      fadeDown(ctx, y - radius, y + radius, [
        [0, '#fff6cf'],
        [1, '#ffb9a6'],
      ]),
      x,
      y,
      radius,
    );
  });
}

const PUFFS = [
  [-26, 0, 14],
  [-8, -10, 18],
  [14, -4, 16],
  [32, 2, 11],
] as const;

function paintCloud(ctx: CanvasRenderingContext2D, x: number, y: number, size: number): void {
  ctx.save();
  ctx.beginPath();
  ctx.rect(x - 60 * size, y - 40 * size, 120 * size, 48 * size);
  ctx.clip();
  for (const [dx, dy, r] of PUFFS) {
    fillDisc(ctx, '#9a62cc', x + dx * size, y + (dy + 5) * size, r * size);
  }
  for (const [dx, dy, r] of PUFFS) {
    fillDisc(ctx, '#e3b4ee', x + dx * size, y + (dy - 1) * size, r * size);
  }
  ctx.restore();
}

function paintClouds(density: number): Layer | null {
  return paintLayer(density, DEMO_W, 130, (ctx) => {
    for (const [x, y, size] of [
      [80, 52, 1.1],
      [246, 92, 0.8],
      [388, 40, 0.9],
      [560, 78, 1.25],
      [668, 30, 0.7],
    ] as const) {
      wrapped(x, 70 * size, (at) => {
        paintCloud(ctx, at, y, size);
      });
    }
  });
}

// ---------------------------------------------------------------------------------------------
// The meadow: hills, a path and mushrooms sliding slowly by

function paintMushroom(ctx: CanvasRenderingContext2D, x: number, y: number, size: number): void {
  ctx.fillStyle = '#f5e6d0';
  ctx.fillRect(x - 6 * size, y - 24 * size, 12 * size, 24 * size);
  ctx.fillStyle = 'rgba(120, 70, 110, 0.35)';
  ctx.fillRect(x + 1 * size, y - 24 * size, 5 * size, 24 * size);
  ctx.beginPath();
  ctx.ellipse(x, y - 22 * size, 26 * size, 20 * size, 0, Math.PI, 0);
  ctx.closePath();
  ctx.fillStyle = '#ff7f6e';
  ctx.fill();
  ctx.save();
  ctx.clip();
  fillOval(ctx, 'rgba(120, 30, 80, 0.3)', x + 14 * size, y - 24 * size, 16 * size, 22 * size);
  fillDisc(ctx, '#fff6cf', x - 11 * size, y - 30 * size, 4.4 * size);
  fillDisc(ctx, '#fff6cf', x + 4 * size, y - 35 * size, 3.4 * size);
  fillDisc(ctx, '#fff6cf', x + 15 * size, y - 27 * size, 2.8 * size);
  ctx.restore();
}

function paintCrystal(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  light: string,
  dark: string,
): void {
  for (const [dx, tall, wide] of [
    [-9, 20, 6],
    [0, 34, 8],
    [10, 24, 6],
  ] as const) {
    const cx = x + dx * size;
    const top = y - tall * size;
    const w = wide * size;
    fillPoly(ctx, light, [cx - w, y, cx - w, top + w, cx, top, cx, y]);
    fillPoly(ctx, dark, [cx, y, cx, top, cx + w, top + w, cx + w, y]);
  }
}

/** The height of the rolling hills at x, in the hills tile's own coordinates. */
function hillTop(x: number): number {
  const turn = (x / DEMO_W) * Math.PI * 2;
  return 34 - Math.sin(turn * 2 + 1) * 14 - Math.sin(turn * 5 + 2.2) * 7;
}

/** How fast the meadow passes under something that hovers over it, in scene pixels a second. */
const DRIFT = 22;

function paintMeadow(density: number): World {
  const sky = paintSky(density, MIDDLE, 176, 62);
  const clouds = paintClouds(density);

  const peaks = paintLayer(density, DEMO_W, 120, (ctx) => {
    const random = seeded(41);
    for (let peak = 0; peak < 7; peak += 1) {
      const x = ((peak + 0.5 + (random() - 0.5) * 0.5) * DEMO_W) / 7;
      const tall = 52 + random() * 56;
      const half = 48 + random() * 34;
      wrapped(x, half, (at) => {
        fillPoly(ctx, '#4d2c92', [at - half, 120, at, 120 - tall, at + half, 120]);
        fillPoly(ctx, '#7250c0', [at, 120 - tall, at + half, 120, at + half * 0.22, 120]);
        fillPoly(ctx, '#e3b4ee', [
          at,
          120 - tall,
          at + half * 0.2,
          120 - tall * 0.8,
          at + half * 0.05,
          120 - tall * 0.74,
          at - half * 0.2,
          120 - tall * 0.8,
        ]);
      });
    }
  });

  const hills = paintLayer(density, DEMO_W, 84, (ctx) => {
    const random = seeded(9);
    ctx.beginPath();
    ctx.moveTo(0, 84);
    for (let x = 0; x <= DEMO_W; x += 4) {
      ctx.lineTo(x, hillTop(x));
    }
    ctx.lineTo(DEMO_W, 84);
    ctx.closePath();
    ctx.fillStyle = '#38227a';
    ctx.fill();
    ctx.strokeStyle = '#7250c0';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    for (let x = 0; x <= DEMO_W; x += 4) {
      ctx.lineTo(x, hillTop(x) + 1);
    }
    ctx.stroke();
    for (let tree = 0; tree < 9; tree += 1) {
      const x = ((tree + random() * 0.7) * DEMO_W) / 9;
      const crown = 9 + random() * 6;
      wrapped(x, 18, (at) => {
        const base = hillTop(x) + 3;
        ctx.fillStyle = '#24155e';
        ctx.fillRect(at - 1.5, base - 10, 3, 11);
        fillDisc(ctx, '#24155e', at, base - 10 - crown * 0.7, crown);
        fillDisc(ctx, '#4d2c92', at + crown * 0.25, base - 10 - crown * 0.9, crown * 0.62);
      });
    }
  });

  const ground = paintLayer(density, DEMO_W, 84, (ctx) => {
    const random = seeded(23);
    ctx.fillStyle = fadeDown(ctx, 6, 84, [
      [0, '#38227a'],
      [1, '#170e3c'],
    ]);
    ctx.fillRect(0, 8, DEMO_W, 76);
    for (let x = 0; x < DEMO_W; x += 12) {
      fillDisc(ctx, '#38227a', x + 6, 9, 7);
      fillDisc(ctx, '#4d2c92', x + 6, 7.5, 4.6);
    }
    // The path
    ctx.fillStyle = '#7250c0';
    ctx.fillRect(0, 26, DEMO_W, 26);
    ctx.fillStyle = '#9a62cc';
    ctx.fillRect(0, 26, DEMO_W, 3);
    ctx.fillStyle = '#4d2c92';
    ctx.fillRect(0, 49, DEMO_W, 4);
    for (let pebble = 0; pebble < 26; pebble += 1) {
      fillOval(
        ctx,
        pebble % 2 === 0 ? '#9a62cc' : '#4d2c92',
        random() * DEMO_W,
        32 + random() * 14,
        3 + random() * 4,
        1.8 + random() * 1.6,
      );
    }
    for (let flower = 0; flower < 22; flower += 1) {
      const x = random() * DEMO_W;
      const y = flower % 2 === 0 ? 14 + random() * 8 : 60 + random() * 16;
      strokeLine(ctx, '#2f9a8c', 1.6, x, y, x, y + 7);
      fillDisc(ctx, flower % 3 === 0 ? '#ffd34d' : '#ff9fc6', x, y, 3.2);
      fillDisc(ctx, '#fff6cf', x, y, 1.2);
    }
  });

  const props = paintLayer(density, DEMO_W, 100, (ctx) => {
    paintMushroom(ctx, 74, 94, 1.3);
    paintCrystal(ctx, 176, 94, 0.9, '#ffe08a', '#e09a3c');
    paintMushroom(ctx, 262, 94, 0.7);
    paintCrystal(ctx, 446, 94, 1.3, '#7ff0dc', '#2f9a8c');
    paintMushroom(ctx, 596, 94, 1);
    paintMushroom(ctx, 636, 94, 0.6);
  });

  const grass = paintLayer(density, DEMO_W, 70, (ctx) => {
    const random = seeded(63);
    ctx.lineCap = 'round';
    for (let tuft = 0; tuft < 8; tuft += 1) {
      const x = ((tuft + 0.2 + random() * 0.6) * DEMO_W) / 8;
      wrapped(x, 30, (at) => {
        for (let blade = -2; blade <= 2; blade += 1) {
          const tall = 26 + ((tuft * 7 + blade * 13 + 40) % 22);
          ctx.strokeStyle = '#170e3c';
          ctx.lineWidth = 4;
          ctx.beginPath();
          ctx.moveTo(at + blade * 4, 74);
          ctx.quadraticCurveTo(at + blade * 5, 74 - tall * 0.6, at + blade * 9, 74 - tall);
          ctx.stroke();
        }
        if (tuft % 2 === 0) {
          fillDisc(ctx, '#d870b8', at + 16, 36, 5);
          fillDisc(ctx, '#fff6cf', at + 16, 36, 2);
        }
      });
    }
  });

  return {
    back(ctx, now, pan): void {
      const along = now * DRIFT;
      drawLayer(ctx, sky, 0, 0);
      drawRepeating(ctx, clouds, now * 4 + pan * 3, 14, density);
      drawRepeating(ctx, peaks, along * 0.08 + pan * 5, 130, density);
      drawRepeating(ctx, hills, along * 0.22 + pan * 9, 192, density);
      drawRepeating(ctx, ground, along + pan * 16, 250, density);
      drawRepeating(ctx, props, along + pan * 16, 184, density);
      fillOval(ctx, 'rgba(14, 8, 40, 0.4)', SPOT.x, SPOT.ground, 84, 10);
    },
    front(ctx, now, pan): void {
      drawRepeating(ctx, grass, now * DRIFT * 1.5 + pan * 24, 268, density);
    },
  };
}

// ---------------------------------------------------------------------------------------------
// The sea: a wide waterfall between two shoulders of rock, pouring into a bay of whirlpools

const WATERLINE = 198;
/** The height the falls pour over. */
const LIP = 100;
/** The falls are four curtains of this width, side by side. */
const CURTAIN = 108;
const CURTAINS = 4;
const FALL_LEFT = MIDDLE - (CURTAIN * CURTAINS) / 2;
const FALL_TALL = WATERLINE + 6 - LIP;
/** The streaks of falling water repeat after this many pixels. */
const FALL_PERIOD = 60;
/** The whirlpools: where, how wide, how fast and where in their turn they start. */
const WHIRLPOOLS = [
  [SPOT.x, SPOT.ground, 108, 1.15, 0],
  [102, 248, 50, 1.7, 1.2],
  [590, 244, 46, 1.8, 2.1],
] as const;

/** The skyline of the rock to the left of the falls, from the picture's edge in to the water. */
const LEFT_RIM = [-24, 54, 6, 46, 30, 60, 52, 52, 78, 68, 96, 62, 116, 84, 134, 96] as const;
const RIGHT_RIM = [-24, 62, 2, 50, 22, 44, 48, 58, 70, 54, 92, 72, 112, 78, 136, 98] as const;

/**
 * One shoulder of rock. Its skyline is given from the outer edge inwards, as if it stood on the
 * left; `side` is -1 to stand it on the right instead.
 */
function paintShoulder(
  ctx: CanvasRenderingContext2D,
  skyline: readonly number[],
  side: 1 | -1,
  thick: number,
): void {
  const foot = WATERLINE + 6;
  const at = (x: number): number => (side === 1 ? x : DEMO_W - x);
  const outline: number[] = [at(-MARGIN), foot];
  for (let i = 0; i + 1 < skyline.length; i += 2) {
    outline.push(at(skyline[i] ?? 0), skyline[i + 1] ?? 0);
  }
  const inner = skyline.at(-2) ?? 0;
  outline.push(at(inner + 10), foot);
  fillPoly(
    ctx,
    fadeDown(ctx, 40, foot, [
      [0, '#38227a'],
      [0.4, '#24155e'],
      [1, '#170e3c'],
    ]),
    outline,
  );
  // The face that looks at the moon, and the clefts between the blocks of rock
  for (let i = 2; i + 3 < skyline.length; i += 4) {
    const x0 = skyline[i] ?? 0;
    const y0 = skyline[i + 1] ?? 0;
    const x1 = skyline[i + 2] ?? 0;
    const y1 = skyline[i + 3] ?? 0;
    fillPoly(ctx, '#170e3c', [
      at(x0),
      y0,
      at(x0 + Math.max(thick, 7)),
      y0 + 5,
      at(x0 - 6 + Math.max(thick, 7)),
      foot,
      at(x0 - 10),
      foot,
    ]);
    fillPoly(ctx, '#4d2c92', [
      at(x0),
      y0,
      at(x1),
      y1,
      at(x1 - 3),
      y1 + Math.max(thick, 9),
      at(x0 + 4),
      y0 + Math.max(thick, 8),
    ]);
  }
  fillPoly(ctx, '#38227a', [
    at(inner - 18),
    (skyline.at(-3) ?? 0) + 16,
    at(inner),
    (skyline.at(-1) ?? 0) + 4,
    at(inner + 10),
    foot,
    at(inner - 12),
    foot,
  ]);
}

/** A rock standing in the lip of the falls, parting the water. */
function paintTooth(
  ctx: CanvasRenderingContext2D,
  x: number,
  wide: number,
  tall: number,
  side: 1 | -1,
): void {
  const top = LIP - 9;
  fillPoly(ctx, '#24155e', [
    x - wide * 0.5,
    LIP + 2,
    x - wide * 0.2,
    top,
    x + wide * 0.35,
    top + 5,
    x + wide * 0.5,
    LIP + tall * 0.6,
    x + wide * 0.1,
    LIP + tall,
    x - wide * 0.45,
    LIP + tall * 0.7,
  ]);
  fillPoly(ctx, '#4d2c92', [
    x - side * wide * 0.2,
    top,
    x + side * wide * 0.42,
    top + 5,
    x + side * wide * 0.5,
    LIP + tall * 0.6,
    x + side * wide * 0.16,
    LIP + tall * 0.5,
  ]);
}

/** Water turning into a hole in the sea, seen from a little above. */
function drawWhirlpool(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  reach: number,
  turn: number,
  thick: number,
): void {
  const flat = 0.3;
  // Drawn in big pixels there is only room for two arms
  const arms = thick > 3 ? 2 : 3;
  fillOval(ctx, '#24155e', x, y, reach, reach * flat);
  fillOval(ctx, '#170e3c', x, y, reach * 0.6, reach * 0.6 * flat);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  // Foam thrown out around the edge
  ctx.strokeStyle = '#9a62cc';
  ctx.lineWidth = Math.max(thick, 2.2);
  for (let fleck = 0; fleck < 5; fleck += 1) {
    const from = turn * 0.45 + (fleck * Math.PI * 2) / 5;
    ctx.beginPath();
    ctx.ellipse(x, y, reach * 1.1, reach * 1.1 * flat, 0, from, from + 0.55);
    ctx.stroke();
  }
  // Arms winding in to the middle
  ctx.lineWidth = Math.max(thick, 2.8);
  for (let arm = 0; arm < arms; arm += 1) {
    const from = turn + (arm * Math.PI * 2) / arms;
    ctx.beginPath();
    for (let step = 0; step <= 14; step += 1) {
      const along = step / 14;
      const angle = from + along * 3.7;
      const radius = reach * (1 - along * 0.84);
      ctx.lineTo(x + Math.cos(angle) * radius, y + Math.sin(angle) * radius * flat);
    }
    ctx.strokeStyle = arm === 0 ? '#ffffff' : '#e3b4ee';
    ctx.stroke();
  }
  fillOval(ctx, '#4fd6b8', x, y, reach * 0.12, reach * 0.12 * flat * 1.5);
}

function paintSea(density: number): World {
  /** One pixel of this painting, in scene units: nothing is drawn thinner than that. */
  const thick = 1 / density;
  const coarse = thick > 3;
  const sky = paintSky(density, MIDDLE, 56, 30);
  const clouds = paintClouds(density);

  // Falling water: a strip of streaks that repeats, slid down behind a window as tall as the falls
  const streaks = paintLayer(density, CURTAIN, FALL_PERIOD + FALL_TALL, (ctx) => {
    const random = seeded(301);
    ctx.fillStyle = '#6a35a8';
    ctx.fillRect(0, 0, CURTAIN, FALL_PERIOD + FALL_TALL);
    // In big pixels the streaks are few and far apart in tone, or they run into one flat colour
    for (let streak = 0; streak < (coarse ? 16 : 52); streak += 1) {
      const wide = Math.max(thick, 2.4 + random() * 3.4);
      const x = Math.round((random() * (CURTAIN - wide)) / thick) * thick;
      const y = random() * FALL_PERIOD;
      const long = 10 + random() * 24;
      const shade = random() * (coarse ? 0.5 : 1) + (streak % 2 === 0 && coarse ? 0.5 : 0);
      ctx.fillStyle =
        shade < 0.12 ? '#e3b4ee' : shade < 0.5 ? '#9a62cc' : shade < 0.78 ? '#7250c0' : '#4d2c92';
      for (let copy = -1; copy < 4; copy += 1) {
        ctx.fillRect(x, y + copy * FALL_PERIOD, wide, long);
      }
    }
  });

  // What stands around the falling water and in it: the rock, and the light on the water
  const rock = paintLayer(density, WIDE, WATERLINE + 6, (ctx) => {
    const foot = WATERLINE + 6;
    const right = FALL_LEFT + CURTAIN * CURTAINS;
    ctx.translate(MARGIN, 0);
    // Moonlight on the water as it goes over, and spray hiding its foot
    ctx.fillStyle = fadeDown(ctx, LIP, LIP + 34, [
      [0, 'rgba(227, 180, 238, 0.6)'],
      [1, 'rgba(227, 180, 238, 0)'],
    ]);
    ctx.fillRect(FALL_LEFT, LIP, right - FALL_LEFT, 34);
    ctx.fillStyle = fadeDown(ctx, foot - 40, foot, [
      [0, 'rgba(154, 98, 204, 0)'],
      [1, 'rgba(154, 98, 204, 0.85)'],
    ]);
    ctx.fillRect(FALL_LEFT, foot - 40, right - FALL_LEFT, 40);
    ctx.fillStyle = '#fff6cf';
    ctx.fillRect(FALL_LEFT, LIP, right - FALL_LEFT, Math.max(thick, 2.4));
    paintTooth(ctx, 262, 22, 58, 1);
    paintTooth(ctx, 438, 18, 40, -1);
    paintTooth(ctx, 384, 12, 22, -1);
    paintShoulder(ctx, LEFT_RIM, 1, thick);
    paintShoulder(ctx, RIGHT_RIM, -1, thick);
  });

  const water = paintLayer(density, WIDE, DEMO_H - WATERLINE, (ctx) => {
    const random = seeded(88);
    const deep = DEMO_H - WATERLINE;
    ctx.translate(MARGIN, 0);
    ctx.fillStyle = fadeDown(ctx, 0, deep, [
      [0, '#4d2c92'],
      [0.3, '#38227a'],
      [1, '#170e3c'],
    ]);
    ctx.fillRect(-MARGIN, 0, WIDE, deep);
    // The moon's path across the water
    for (let row = 0; row < 15; row += 1) {
      const half = 12 + row * 3 + random() * 14;
      ctx.fillStyle = row % 2 === 0 ? '#e3b4ee' : '#9a62cc';
      ctx.globalAlpha = 0.8 - row * 0.035;
      ctx.fillRect(
        MIDDLE - half + (random() - 0.5) * 18,
        10 + row * 8.5,
        half * 2,
        Math.max(thick, 2),
      );
    }
    ctx.globalAlpha = 1;
    // Ripples, wider the nearer they are. In big pixels a third of them is plenty
    for (let ripple = 0; ripple < 60; ripple += 1) {
      const x = -MARGIN + random() * WIDE;
      const y = 4 + random() * (deep - 8);
      const long = 8 + (y / deep) * 30 + random() * 14;
      if (!coarse || ripple % 3 === 0) {
        ctx.fillStyle = ripple % 2 === 0 ? '#6a35a8' : '#24155e';
        ctx.fillRect(x, y, long, Math.max(thick, 1.8));
      }
    }
  });

  // Two sheets of glints that slide past each other
  const glints = [seeded(12), seeded(57)].map((random) =>
    paintLayer(density, DEMO_W, DEMO_H - WATERLINE, (ctx) => {
      const deep = DEMO_H - WATERLINE;
      for (let glint = 0; glint < (coarse ? 10 : 26); glint += 1) {
        const x = random() * DEMO_W;
        const y = 6 + random() * (deep - 12);
        const long = 6 + (y / deep) * 22 + random() * 8;
        ctx.fillStyle = glint % 4 === 0 ? '#9a62cc' : '#7250c0';
        wrapped(x, long, (at) => {
          ctx.fillRect(at, y, long, Math.max(thick, 1.6));
        });
      }
    }),
  );

  const rocks = paintLayer(density, WIDE, 84, (ctx) => {
    ctx.translate(MARGIN, 0);
    for (const [x, side] of [
      [-MARGIN, 1],
      [DEMO_W + MARGIN, -1],
    ] as const) {
      fillPoly(ctx, '#170e3c', [
        x,
        84,
        x,
        14,
        x + side * 34,
        2,
        x + side * 62,
        28,
        x + side * 90,
        40,
        x + side * 112,
        84,
      ]);
      fillPoly(ctx, '#38227a', [
        x + side * 34,
        2,
        x + side * 62,
        28,
        x + side * 90,
        40,
        x + side * 64,
        40,
        x + side * 38,
        16,
      ]);
    }
  });

  return {
    back(ctx, now, pan): void {
      const far = Math.round(-pan * 7 * density) / density;
      const near = -pan * 13;
      drawLayer(ctx, sky, 0, 0);
      drawRepeating(ctx, clouds, now * 4 + pan * 3, 14, density);
      if (streaks) {
        for (let curtain = 0; curtain < CURTAINS; curtain += 1) {
          // Each curtain is the same strip, further along in its fall
          const fallen = (now * 92 + curtain * 23) % FALL_PERIOD;
          ctx.drawImage(
            streaks.canvas,
            0,
            (FALL_PERIOD - fallen) * density,
            CURTAIN * density,
            FALL_TALL * density,
            FALL_LEFT + curtain * CURTAIN + far,
            LIP,
            CURTAIN,
            FALL_TALL,
          );
        }
      }
      drawPanned(ctx, rock, far, 0, density);
      drawPanned(ctx, water, near, WATERLINE, density);
      drawRepeating(ctx, glints[0] ?? null, now * 9 - near, WATERLINE, density);
      drawRepeating(ctx, glints[1] ?? null, -now * 6 - near, WATERLINE, density);
      // Spray where the water lands
      for (let puff = 0; puff < 19; puff += 1) {
        const x =
          FALL_LEFT + far + ((puff + 0.5) * CURTAIN * CURTAINS) / 19 + Math.sin(puff * 5.3) * 7;
        const swell = Math.sin(now * 2.1 + puff * 1.7);
        const size = 9 + (puff % 4) * 2.4;
        fillOval(ctx, '#7250c0', x, WATERLINE - 2 - swell * 2, size * 1.7, size * 0.8 + swell * 2);
        if (puff % 3 !== 1) {
          fillOval(ctx, '#9a62cc', x + 5, WATERLINE + 3 + swell * 1.5, size, size * 0.4 - swell);
        }
      }
      for (const [x, y, reach, speed, start] of WHIRLPOOLS) {
        drawWhirlpool(ctx, x + near, y, reach, start + now * speed, thick);
      }
    },
    front(ctx, _now, pan): void {
      drawPanned(ctx, rocks, -pan * 22, DEMO_H - 84, density);
    },
  };
}

export function paintWorld(backdrop: Backdrop, density: number): World {
  return backdrop === 'sea' ? paintSea(density) : paintMeadow(density);
}
