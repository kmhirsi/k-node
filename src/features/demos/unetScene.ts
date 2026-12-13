/**
 * U-Net Segmentation: an evening street with the things the model knows by class (a person, a
 * dog, a car, a bicycle, a bird, a cat, plants, a chair). A lens shows what the model sees there:
 * every pixel painted in the flat colour of its class. Skip Connect sharpens that picture from
 * coarse blocks to clean edges; Mask Sweep runs the whole street through the model.
 */
import {
  type Layer,
  type Scene,
  type Stage,
  clamp,
  drawGlow,
  drawLayer,
  fadeDown,
  fillDisc,
  fillOval,
  fillPoly,
  paintGlow,
  paintLayer,
  rgb,
  roundedRect,
  seeded,
  smoothstep,
  stageScene,
  strokeLine,
} from './artKit';
import { DEMO_H, DEMO_W } from './surface';

/** The flat colour each class is painted in, and the colour of everything that is no class. */
const CLASS = {
  person: '#ff5c8a',
  dog: '#ffd23f',
  car: '#4d9bff',
  bicycle: '#9be564',
  bird: '#ff9f1c',
  plant: '#2ee6a6',
  cat: '#b388ff',
  plane: '#f4f7f8',
  chair: '#ff7b54',
  table: '#c9a27a',
  bottle: '#00d1ff',
} as const;
const NOTHING = '#071a21';

const WALK = 256;
const KERB = 266;
const ROAD = 322;
const LAMP = { x: 412, top: 92 } as const;
/** The piece of the scene the lamp post and bicycle are painted into. */
const NEAR = { x: 396, y: 70, w: 130, h: 204 } as const;

/** Turns a painted colour into the one to use: itself, or the flat colour of a class. */
type Tint = (colour: string) => string;

function asPainted(colour: string): string {
  return colour;
}

function flatly(colour: string): Tint {
  return () => colour;
}

function paintWindows(
  ctx: CanvasRenderingContext2D,
  random: () => number,
  x0: number,
  y0: number,
  cols: number,
  rows: number,
  stepX: number,
  stepY: number,
): void {
  const w = 20;
  const h = 28;
  for (let row = 0; row < rows; row += 1) {
    for (let col = 0; col < cols; col += 1) {
      const x = x0 + col * stepX;
      const y = y0 + row * stepY;
      const lit = random() > 0.48;
      ctx.fillStyle = '#082a35';
      ctx.fillRect(x - 2, y - 2, w + 4, h + 4);
      ctx.fillStyle = lit
        ? fadeDown(ctx, y, y + h, [
            [0, '#ffe9ad'],
            [1, '#ffb866'],
          ])
        : '#0d3d4a';
      ctx.fillRect(x, y, w, h);
      if (lit) {
        ctx.fillStyle = 'rgba(200, 90, 60, 0.28)';
        ctx.fillRect(x, y, w * 0.26, h);
      } else {
        fillPoly(ctx, 'rgba(160, 230, 235, 0.16)', [
          x,
          y + h * 0.6,
          x + w,
          y + h * 0.15,
          x + w,
          y + h * 0.4,
          x,
          y + h * 0.85,
        ]);
      }
      ctx.fillStyle = '#082a35';
      ctx.fillRect(x + w / 2 - 0.8, y, 1.6, h);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.2)';
      ctx.fillRect(x - 3, y + h + 2, w + 6, 2.5);
    }
  }
}

function paintWall(
  ctx: CanvasRenderingContext2D,
  x0: number,
  x1: number,
  top: number,
  wall: string,
): void {
  ctx.fillStyle = wall;
  ctx.fillRect(x0, top, x1 - x0, 236 - top);
  ctx.fillStyle = fadeDown(ctx, top, 236, [
    [0, 'rgba(255, 220, 170, 0.14)'],
    [1, 'rgba(0, 20, 30, 0.2)'],
  ]);
  ctx.fillRect(x0, top, x1 - x0, 236 - top);
  // The low sun catches the right edge; the left edge falls away
  ctx.fillStyle = 'rgba(255, 214, 150, 0.5)';
  ctx.fillRect(x1 - 3, top, 3, 236 - top);
  ctx.fillStyle = 'rgba(0, 20, 30, 0.25)';
  ctx.fillRect(x0, top, 5, 236 - top);
  ctx.fillStyle = '#082a35';
  ctx.fillRect(x0 - 2, top - 5, x1 - x0 + 4, 7);
  ctx.fillStyle = 'rgba(255, 230, 190, 0.45)';
  ctx.fillRect(x0 - 2, top - 5, x1 - x0 + 4, 1.5);
}

function paintBackdrop(ctx: CanvasRenderingContext2D): void {
  const random = seeded(1907);
  ctx.fillStyle = fadeDown(ctx, 0, 236, [
    [0, '#082a38'],
    [0.4, '#135e6e'],
    [0.75, '#3f9a98'],
    [1, '#ffd9a0'],
  ]);
  ctx.fillRect(0, 0, DEMO_W, 240);
  const sun = ctx.createRadialGradient(650, 214, 10, 650, 214, 270);
  sun.addColorStop(0, 'rgba(255, 220, 160, 0.75)');
  sun.addColorStop(1, 'rgba(255, 220, 160, 0)');
  ctx.fillStyle = sun;
  ctx.fillRect(0, 0, DEMO_W, 240);
  for (const [x, y, rx] of [
    [120, 46, 60],
    [330, 26, 44],
    [560, 62, 70],
  ] as const) {
    fillOval(ctx, 'rgba(255, 232, 200, 0.22)', x, y, rx, 5);
    fillOval(ctx, 'rgba(255, 232, 200, 0.16)', x + 24, y + 7, rx * 0.7, 4);
  }
  // Roofs further off
  for (let x = -10; x < DEMO_W;) {
    const w = 22 + random() * 34;
    const top = 104 + random() * 60;
    ctx.fillStyle = '#1e6c78';
    ctx.fillRect(x, top, w, 240 - top);
    if (random() > 0.6) {
      ctx.fillRect(x + w * 0.5, top - 12, 1.6, 12);
    }
    x += w + 2;
  }

  // The street's own four fronts
  paintWall(ctx, 0, 150, 72, '#1b6d78');
  paintWindows(ctx, random, 22, 88, 3, 1, 44, 0);
  paintWall(ctx, 150, 330, 34, '#14525f');
  paintWindows(ctx, random, 170, 50, 4, 3, 40, 42);
  paintWall(ctx, 330, 490, 96, '#196470');
  paintWindows(ctx, random, 352, 108, 3, 1, 46, 0);
  paintWall(ctx, 490, DEMO_W, 52, '#12495a');
  paintWindows(ctx, random, 512, 68, 4, 2, 42, 50);

  // The cafe: a striped awning, a lit window, a door
  ctx.fillStyle = fadeDown(ctx, 178, 226, [
    [0, '#ffe9ad'],
    [1, '#ffb866'],
  ]);
  ctx.fillRect(18, 176, 76, 52);
  ctx.fillStyle = 'rgba(120, 60, 40, 0.4)';
  ctx.fillRect(18, 206, 76, 3);
  ctx.fillRect(30, 190, 10, 16);
  ctx.fillRect(52, 196, 14, 10);
  ctx.fillRect(74, 188, 8, 18);
  ctx.strokeStyle = '#082a35';
  ctx.lineWidth = 3;
  ctx.strokeRect(18, 176, 76, 52);
  ctx.fillStyle = '#0a3440';
  ctx.fillRect(104, 176, 30, 60);
  ctx.fillStyle = '#ffd98a';
  ctx.fillRect(110, 182, 18, 20);
  for (let stripe = 0; stripe < 10; stripe += 1) {
    const x = 10 + stripe * 13.4;
    ctx.fillStyle = stripe % 2 === 0 ? '#ff8a6b' : '#fff1dc';
    fillPoly(ctx, ctx.fillStyle, [x + 5, 146, x + 18.4, 146, x + 13.4, 168, x, 168]);
    fillDisc(ctx, ctx.fillStyle, x + 6.7, 168, 6.7);
  }
  ctx.fillStyle = 'rgba(0, 20, 30, 0.22)';
  ctx.fillRect(10, 174, 134, 5);

  // The tall house: a door with a fanlight and steps
  ctx.fillStyle = '#082a35';
  roundedRect(ctx, 224, 172, 42, 64, 4);
  ctx.fill();
  ctx.fillStyle = '#c9583e';
  ctx.fillRect(229, 190, 32, 46);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.22)';
  ctx.fillRect(229, 190, 10, 46);
  ctx.fillStyle = '#ffd98a';
  ctx.beginPath();
  ctx.arc(245, 188, 15, Math.PI, 0);
  ctx.fill();
  fillDisc(ctx, '#ffe9ad', 256, 214, 2);
  ctx.fillStyle = '#9fd0cc';
  ctx.fillRect(218, 232, 54, 5);

  // The shop: one wide lit window under a band of marks
  ctx.fillStyle = '#082a35';
  ctx.fillRect(342, 150, 136, 14);
  for (let mark = 0; mark < 5; mark += 1) {
    ctx.fillStyle = mark === 2 ? '#5eead4' : 'rgba(200, 240, 240, 0.45)';
    ctx.fillRect(376 + mark * 15, 155, 9, 4);
  }
  ctx.fillStyle = fadeDown(ctx, 170, 228, [
    [0, '#d9fff4'],
    [1, '#7fd8cc'],
  ]);
  ctx.fillRect(346, 170, 128, 58);
  ctx.fillStyle = 'rgba(10, 60, 70, 0.4)';
  ctx.fillRect(346, 214, 128, 3);
  fillOval(ctx, 'rgba(10, 60, 70, 0.4)', 372, 204, 9, 10);
  ctx.fillRect(398, 192, 14, 22);
  fillPoly(ctx, 'rgba(10, 60, 70, 0.4)', [432, 214, 442, 188, 452, 214]);
  ctx.strokeStyle = '#082a35';
  ctx.lineWidth = 3;
  ctx.strokeRect(346, 170, 128, 58);

  // The last house: the ledge the cat sits on, and a doorway
  ctx.fillStyle = '#9fd0cc';
  ctx.fillRect(588, 152, 40, 4);
  ctx.fillStyle = '#082a35';
  ctx.fillRect(636, 184, 34, 52);
  ctx.fillStyle = '#0f5560';
  ctx.fillRect(640, 188, 26, 48);

  // Pavement and road
  ctx.fillStyle = fadeDown(ctx, 236, KERB, [
    [0, '#8cc4bf'],
    [1, '#69a4a5'],
  ]);
  ctx.fillRect(0, 236, DEMO_W, KERB - 236);
  ctx.fillStyle = 'rgba(10, 50, 60, 0.22)';
  for (let x = 14; x < DEMO_W; x += 38) {
    ctx.fillRect(x, 238, 1.2, KERB - 238);
  }
  ctx.fillRect(0, 236, DEMO_W, 3);
  ctx.fillStyle = '#4d8288';
  ctx.fillRect(0, KERB, DEMO_W, 5);
  ctx.fillStyle = fadeDown(ctx, KERB + 5, DEMO_H, [
    [0, '#1b3e4a'],
    [1, '#0b2029'],
  ]);
  ctx.fillRect(0, KERB + 5, DEMO_W, DEMO_H - KERB - 5);
  fillPoly(ctx, 'rgba(255, 214, 150, 0.09)', [
    DEMO_W,
    KERB + 5,
    DEMO_W,
    DEMO_H,
    260,
    DEMO_H,
    520,
    KERB + 5,
  ]);
  ctx.fillStyle = 'rgba(240, 240, 220, 0.7)';
  for (let x = 20; x < DEMO_W; x += 78) {
    ctx.fillRect(x, 296, 38, 3.5);
  }
}

const LEAVES = [
  [-12, -38, 6, 16, -0.6, '#2f9a6a'],
  [12, -38, 6, 16, 0.6, '#49c088'],
  [0, -44, 6.5, 19, 0, '#3bb07a'],
  [-7, -33, 5, 13, -0.3, '#49c088'],
  [7, -33, 5, 13, 0.3, '#2f9a6a'],
] as const;

function paintPlant(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  tint: Tint,
): void {
  for (const [dx, dy, rx, ry, turn, colour] of LEAVES) {
    fillOval(ctx, tint(colour), x + dx * size, y + dy * size, rx * size, ry * size, turn);
  }
  fillPoly(ctx, tint('#c96a44'), [
    x - 11 * size,
    y - 20 * size,
    x + 11 * size,
    y - 20 * size,
    x + 8 * size,
    y,
    x - 8 * size,
    y,
  ]);
  fillPoly(ctx, tint('#a04f30'), [
    x - 11 * size,
    y - 20 * size,
    x - 4 * size,
    y - 20 * size,
    x - 3 * size,
    y,
    x - 8 * size,
    y,
  ]);
  ctx.fillStyle = tint('#e08a5c');
  ctx.fillRect(x - 12.5 * size, y - 23 * size, 25 * size, 4 * size);
}

function paintCat(ctx: CanvasRenderingContext2D, x: number, y: number, tint: Tint): void {
  const fur = tint('#16242c');
  ctx.strokeStyle = fur;
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x - 8, y - 4);
  ctx.quadraticCurveTo(x - 20, y - 2, x - 18, y + 10);
  ctx.stroke();
  fillOval(ctx, fur, x, y - 12, 10, 13);
  fillDisc(ctx, fur, x + 2, y - 28, 7.5);
  fillPoly(ctx, fur, [x - 4, y - 32, x - 3, y - 41, x + 1, y - 34]);
  fillPoly(ctx, fur, [x + 4, y - 34, x + 8, y - 41, x + 9, y - 31]);
  fillDisc(ctx, tint('#ffe27a'), x, y - 29, 1.5);
  fillDisc(ctx, tint('#ffe27a'), x + 5, y - 29, 1.5);
  ctx.strokeStyle = tint('#ffc98a');
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.arc(x, y - 12, 9.4, -1.1, 0.9);
  ctx.stroke();
}

/** A cafe table with a bottle on it and one chair, seen from the side. */
function paintCafe(ctx: CanvasRenderingContext2D, flat: boolean): void {
  const table = flat ? flatly(CLASS.table) : asPainted;
  const chair = flat ? flatly(CLASS.chair) : asPainted;
  const bottle = flat ? flatly(CLASS.bottle) : asPainted;
  const extra = flat ? 1.5 : 0;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = chair('#0d3340');
  ctx.lineWidth = 3 + extra;
  ctx.beginPath();
  ctx.moveTo(40, 204);
  ctx.lineTo(42, 238);
  ctx.lineTo(38, 262);
  ctx.moveTo(42, 238);
  ctx.lineTo(62, 238);
  ctx.lineTo(65, 262);
  ctx.moveTo(40, 204);
  ctx.quadraticCurveTo(47, 198, 50, 206);
  ctx.lineTo(48, 224);
  ctx.stroke();
  ctx.fillStyle = table('#0d3340');
  ctx.fillRect(92.5, 228, 3, 32);
  fillOval(ctx, table('#0d3340'), 94, 261, 12, 3);
  fillOval(ctx, table('#bfae8c'), 94, 229.5, 23, 5.5);
  fillOval(ctx, table('#f1e6cc'), 94, 227, 23, 5.5);
  ctx.fillStyle = bottle('#2f9a6a');
  ctx.fillRect(98, 207, 6, 18);
  ctx.fillRect(99.5, 199, 3, 9);
  ctx.fillStyle = bottle('#d8fff0');
  ctx.fillRect(99, 210, 1.5, 10);
}

function paintFixtures(ctx: CanvasRenderingContext2D, flat: boolean): void {
  paintCafe(ctx, flat);
  const plant = flat ? flatly(CLASS.plant) : asPainted;
  paintPlant(ctx, 206, 240, 1, plant);
  paintPlant(ctx, 284, 240, 0.85, plant);
  paintPlant(ctx, 500, 240, 0.7, plant);
  paintCat(ctx, 606, 152, flat ? flatly(CLASS.cat) : asPainted);
}

function paintBicycle(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  tint: Tint,
  extra: number,
): void {
  const radius = 17;
  const back = x - 22;
  const front = x + 22;
  const hub = y - radius - 1;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = tint('#0e2c36');
  ctx.lineWidth = 3 + extra;
  for (const wheel of [back, front]) {
    ctx.beginPath();
    ctx.arc(wheel, hub, radius, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.strokeStyle = tint('#e2553f');
  ctx.beginPath();
  ctx.moveTo(back, hub);
  ctx.lineTo(x - 4, hub);
  ctx.lineTo(x - 11, hub - 23);
  ctx.lineTo(x + 14, hub - 23);
  ctx.lineTo(x - 4, hub);
  ctx.moveTo(x - 11, hub - 23);
  ctx.lineTo(back, hub);
  ctx.moveTo(x + 12, hub - 31);
  ctx.lineTo(front, hub);
  ctx.moveTo(x + 6, hub - 34);
  ctx.lineTo(x + 19, hub - 31);
  ctx.stroke();
  ctx.strokeStyle = tint('#0e2c36');
  ctx.lineWidth = 4 + extra;
  ctx.beginPath();
  ctx.moveTo(x - 12, hub - 23);
  ctx.lineTo(x - 13, hub - 29);
  ctx.moveTo(x - 19, hub - 30);
  ctx.lineTo(x - 7, hub - 30);
  ctx.stroke();
}

/** The lamp post and the bicycle leaning on it: nearer than anyone walking past. */
function paintNear(ctx: CanvasRenderingContext2D, flat: boolean): void {
  ctx.translate(-NEAR.x, -NEAR.y);
  const post = flat ? NOTHING : '#0b2a34';
  ctx.strokeStyle = post;
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(LAMP.x, KERB + 2);
  ctx.lineTo(LAMP.x, LAMP.top + 14);
  ctx.quadraticCurveTo(LAMP.x, LAMP.top - 6, LAMP.x + 22, LAMP.top - 6);
  ctx.stroke();
  ctx.fillStyle = post;
  ctx.fillRect(LAMP.x - 5, KERB - 8, 10, 12);
  fillPoly(ctx, post, [
    LAMP.x + 14,
    LAMP.top - 8,
    LAMP.x + 36,
    LAMP.top - 8,
    LAMP.x + 32,
    LAMP.top + 2,
    LAMP.x + 18,
    LAMP.top + 2,
  ]);
  if (!flat) {
    fillOval(ctx, '#fff3c4', LAMP.x + 25, LAMP.top + 3, 7, 3);
    strokeLine(ctx, 'rgba(255, 214, 150, 0.5)', 1.2, LAMP.x + 1.6, KERB - 10, LAMP.x + 1.6, 110);
  }
  paintBicycle(ctx, 470, KERB + 1, flat ? flatly(CLASS.bicycle) : asPainted, flat ? 1.5 : 0);
}

function drawWalker(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  now: number,
  tint: Tint,
): void {
  const swing = Math.sin(now * 5.2);
  ctx.lineCap = 'round';
  for (const side of [-1, 1]) {
    const foot = x + side * swing * 11;
    const lift = Math.max(0, -side * Math.cos(now * 5.2)) * 4;
    ctx.strokeStyle = tint(side < 0 ? '#16304a' : '#1d3a55');
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(x, y - 42);
    ctx.lineTo(foot, y - 3 - lift);
    ctx.stroke();
    fillOval(ctx, tint('#0d1c28'), foot + 3, y - 2 - lift, 6, 3);
  }
  // Coat, lit from the right
  ctx.fillStyle = tint('#e8b04a');
  roundedRect(ctx, x - 11, y - 80, 22, 44, 8);
  ctx.fill();
  ctx.fillStyle = tint('#c98f30');
  roundedRect(ctx, x - 11, y - 80, 9, 44, 6);
  ctx.fill();
  ctx.fillStyle = tint('#ffd98a');
  ctx.fillRect(x + 7, y - 74, 3, 32);
  ctx.strokeStyle = tint('#d99a35');
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(x + 2, y - 72);
  ctx.lineTo(x + 13 + swing * 3, y - 48);
  ctx.stroke();
  fillDisc(ctx, tint('#f2c9a0'), x + 13 + swing * 3, y - 46, 3.4);
  ctx.fillStyle = tint('#3fd0c0');
  ctx.fillRect(x - 9, y - 82, 18, 6);
  fillDisc(ctx, tint('#f2c9a0'), x + 1, y - 90, 9);
  ctx.fillStyle = tint('#3a2418');
  ctx.beginPath();
  ctx.arc(x, y - 91, 9.6, Math.PI * 0.95, Math.PI * 1.95);
  ctx.closePath();
  ctx.fill();
}

function drawDog(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  now: number,
  tint: Tint,
): void {
  const trot = Math.sin(now * 10.4);
  ctx.lineCap = 'round';
  ctx.strokeStyle = tint('#d9c3a0');
  ctx.lineWidth = 4;
  ctx.beginPath();
  for (const [at, way] of [
    [-11, 1],
    [-6, -1],
    [8, -1],
    [13, 1],
  ] as const) {
    ctx.moveTo(x + at, y - 12);
    ctx.lineTo(x + at + way * trot * 4, y - 1);
  }
  ctx.stroke();
  ctx.strokeStyle = tint('#f3e6cf');
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.moveTo(x - 15, y - 20);
  ctx.lineTo(x - 23, y - 30 + Math.sin(now * 14) * 3);
  ctx.stroke();
  fillOval(ctx, tint('#f3e6cf'), x, y - 17, 17, 9);
  fillOval(ctx, tint('#b98555'), x - 5, y - 20, 7, 5);
  fillDisc(ctx, tint('#f3e6cf'), x + 19, y - 25, 8);
  fillOval(ctx, tint('#f3e6cf'), x + 27, y - 23, 5, 3.6);
  fillOval(ctx, tint('#b98555'), x + 14, y - 28, 4, 7, 0.4);
  fillDisc(ctx, tint('#1a1a1a'), x + 31, y - 24, 1.6);
  fillDisc(ctx, tint('#1a1a1a'), x + 21, y - 27, 1.3);
  ctx.fillStyle = tint('#ff5a4a');
  ctx.fillRect(x + 11, y - 22, 3, 8);
}

/** A small car driving left, its middle at x and its wheels on y. */
function drawCar(ctx: CanvasRenderingContext2D, x: number, y: number, tint: Tint): void {
  fillPoly(ctx, tint('#e9e0c8'), [x - 44, y - 34, x - 30, y - 60, x + 30, y - 60, x + 50, y - 34]);
  ctx.fillStyle = tint('#f6efdc');
  roundedRect(ctx, x - 76, y - 38, 152, 29, 9);
  ctx.fill();
  ctx.fillStyle = tint('#cfc4a6');
  roundedRect(ctx, x - 76, y - 20, 152, 11, 5);
  ctx.fill();
  ctx.fillStyle = tint('#1393a3');
  ctx.fillRect(x - 72, y - 27, 144, 4);
  fillPoly(ctx, tint('#0f3a48'), [x - 37, y - 37, x - 27, y - 55, x - 2, y - 55, x - 2, y - 37]);
  fillPoly(ctx, tint('#0f3a48'), [x + 3, y - 37, x + 3, y - 55, x + 27, y - 55, x + 42, y - 37]);
  fillPoly(ctx, tint('#5fb7c4'), [x - 32, y - 37, x - 24, y - 52, x - 16, y - 52, x - 24, y - 37]);
  ctx.fillStyle = tint('#fff3b0');
  ctx.fillRect(x - 76, y - 31, 5, 7);
  ctx.fillStyle = tint('#ff5a4a');
  ctx.fillRect(x + 72, y - 32, 4, 8);
  for (const wheel of [x - 46, x + 46]) {
    fillDisc(ctx, tint('#0a171c'), wheel, y - 13, 13.5);
    fillDisc(ctx, tint('#c9d6d8'), wheel, y - 13, 5.5);
  }
}

function drawBird(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  now: number,
  tint: Tint,
): void {
  const flap = Math.sin(now * 13) * 9;
  const feather = tint('#0d2a33');
  fillPoly(ctx, feather, [x - 2, y, x - 14, y - 4 - flap, x - 5, y + 2]);
  fillPoly(ctx, feather, [x + 2, y, x + 12, y - 4 - flap, x + 5, y + 2]);
  fillOval(ctx, feather, x, y + 1, 8, 3.6);
  fillPoly(ctx, tint('#ffb347'), [x + 7, y, x + 12, y + 1.5, x + 7, y + 2.5]);
}

function drawPlane(ctx: CanvasRenderingContext2D, x: number, y: number, tint: Tint): void {
  const hull = tint('#eef6f7');
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(-0.06);
  fillOval(ctx, hull, 0, 0, 13, 2.6);
  fillPoly(ctx, hull, [-2, 0, 6, -9, 9, -9, 4, 0]);
  fillPoly(ctx, hull, [-2, 0, 6, 8, 9, 8, 4, 0]);
  fillPoly(ctx, hull, [9, 0, 14, -6, 16, -6, 13, 0]);
  ctx.restore();
}

/** The street's layers in one style and at one pixel density. */
interface Street {
  readonly base: Layer | null;
  readonly near: Layer | null;
  readonly flat: boolean;
}

function paintStreet(density: number, flat: boolean): Street {
  return {
    base: paintLayer(density, DEMO_W, DEMO_H, (ctx) => {
      if (flat) {
        ctx.fillStyle = NOTHING;
        ctx.fillRect(0, 0, DEMO_W, DEMO_H);
      } else {
        paintBackdrop(ctx);
      }
      paintFixtures(ctx, flat);
    }),
    near: paintLayer(density, NEAR.w, NEAR.h, (ctx) => {
      paintNear(ctx, flat);
    }),
    flat,
  };
}

/** A small canvas the coarse picture is put together on before it is blown up. */
interface Coarse {
  readonly street: Street;
  readonly canvas: HTMLCanvasElement;
  readonly ctx: CanvasRenderingContext2D | null;
}

function coarseStreet(blocks: number): Coarse {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(DEMO_W / blocks));
  canvas.height = Math.max(1, Math.round(DEMO_H / blocks));
  return { street: paintStreet(1 / blocks, true), canvas, ctx: canvas.getContext('2d') };
}

function walkerX(now: number): number {
  return ((now * 22 + 230) % (DEMO_W + 140)) - 70;
}

function carX(now: number): number {
  return DEMO_W + 120 - ((now * 84 + 300) % (DEMO_W + 460));
}

/** How long each step of Skip Connect is held, and the sweep's three parts. */
const SKIP_STEP = 0.42;
const SWEEP_IN = 1.1;
const SWEEP_HOLD = 2.2;
const SWEEP_OUT = 1;

function build({ density, gaze }: Stage): Scene {
  const art = paintStreet(density, false);
  const mask = paintStreet(density, true);
  const coarse = [18, 9, 4.5].map((blocks) => coarseStreet(blocks));
  const lampGlow = paintGlow(density, 60, rgb('#ffd28a'));
  const beam = paintLayer(density, 30, DEMO_H, (ctx) => {
    const across = ctx.createLinearGradient(0, 0, 30, 0);
    across.addColorStop(0, 'rgba(140, 255, 236, 0)');
    across.addColorStop(0.5, 'rgba(140, 255, 236, 0.85)');
    across.addColorStop(1, 'rgba(140, 255, 236, 0)');
    ctx.fillStyle = across;
    ctx.fillRect(0, 0, 30, DEMO_H);
  });

  const lens = { x: DEMO_W / 2, y: 200, r: 70 };
  let skipAt = -100;
  let skipWide = false;
  let sweepAt = -100;

  /** One whole picture of the street, in either style. */
  function drawStreet(ctx: CanvasRenderingContext2D, street: Street, now: number): void {
    const flat = street.flat;
    drawLayer(ctx, street.base, 0, 0);

    const along = (now * 8 + 200) % (DEMO_W + 240);
    const plane = { x: DEMO_W + 120 - along, y: 50 - along * 0.03 };
    if (!flat) {
      const trail = ctx.createLinearGradient(plane.x, 0, plane.x + 150, 0);
      trail.addColorStop(0, 'rgba(255, 240, 220, 0.6)');
      trail.addColorStop(1, 'rgba(255, 240, 220, 0)');
      ctx.strokeStyle = trail;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(plane.x + 12, plane.y + 1);
      ctx.lineTo(plane.x + 150, plane.y + 9);
      ctx.stroke();
    }
    drawPlane(ctx, plane.x, plane.y, flat ? flatly(CLASS.plane) : asPainted);
    drawBird(
      ctx,
      ((now * 46) % (DEMO_W + 160)) - 80,
      64 + Math.sin(now * 1.3) * 16 + Math.sin(now * 0.37) * 10,
      now,
      flat ? flatly(CLASS.bird) : asPainted,
    );

    const walker = walkerX(now);
    if (!flat) {
      fillOval(ctx, 'rgba(0, 30, 40, 0.25)', walker - 16, WALK + 1, 20, 3.5);
      fillOval(ctx, 'rgba(0, 30, 40, 0.25)', walker + 34, WALK + 1, 22, 3);
      const hand = walker + 13 + Math.sin(now * 5.2) * 3;
      strokeLine(ctx, '#0d1c28', 1.2, hand, WALK - 46, walker + 58, WALK - 20);
    }
    drawWalker(ctx, walker, WALK, now, flat ? flatly(CLASS.person) : asPainted);
    drawDog(ctx, walker + 48, WALK, now, flat ? flatly(CLASS.dog) : asPainted);

    drawLayer(ctx, street.near, NEAR.x, NEAR.y);
    if (!flat) {
      drawGlow(ctx, lampGlow, LAMP.x + 25, LAMP.top + 6, 60, 0.8 + Math.sin(now * 9) * 0.03);
    }

    const car = carX(now);
    if (!flat) {
      fillOval(ctx, 'rgba(0, 10, 16, 0.4)', car, ROAD + 2, 80, 6);
      const lights = ctx.createLinearGradient(car - 76, 0, car - 200, 0);
      lights.addColorStop(0, 'rgba(255, 243, 176, 0.34)');
      lights.addColorStop(1, 'rgba(255, 243, 176, 0)');
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      fillPoly(ctx, lights, [car - 76, ROAD - 30, car - 200, ROAD - 44, car - 200, ROAD + 4]);
      ctx.restore();
    }
    drawCar(ctx, car, ROAD, flat ? flatly(CLASS.car) : asPainted);
  }

  /** The class picture, crisp or built from blocks `level` steps short of crisp. */
  function drawMask(ctx: CanvasRenderingContext2D, level: number, now: number): void {
    const rough = coarse[level];
    if (!rough?.ctx) {
      drawStreet(ctx, mask, now);
      return;
    }
    rough.ctx.setTransform(rough.canvas.width / DEMO_W, 0, 0, rough.canvas.height / DEMO_H, 0, 0);
    drawStreet(rough.ctx, rough.street, now);
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(rough.canvas, 0, 0, DEMO_W, DEMO_H);
    ctx.restore();
  }

  /** The stretch of the street, from x to x, that Mask Sweep has turned into classes. */
  function swept(now: number): readonly [number, number] {
    const t = now - sweepAt;
    if (t < 0 || t > SWEEP_IN + SWEEP_HOLD + SWEEP_OUT) {
      return [0, 0];
    }
    if (t < SWEEP_IN) {
      return [0, smoothstep(0, 1, t / SWEEP_IN) * DEMO_W];
    }
    if (t < SWEEP_IN + SWEEP_HOLD) {
      return [0, DEMO_W];
    }
    return [smoothstep(0, 1, (t - SWEEP_IN - SWEEP_HOLD) / SWEEP_OUT) * DEMO_W, DEMO_W];
  }

  return {
    step(dt, now): void {
      const point = gaze.point;
      // Left alone, the lens looks from one thing to the next
      const sights = [
        { x: walkerX(now) + 20, y: WALK - 44 },
        { x: 470, y: 232 },
        { x: clamp(carX(now), 80, DEMO_W - 80), y: ROAD - 30 },
        { x: 604, y: 140 },
        { x: 246, y: 214 },
        { x: 76, y: 228 },
      ];
      const sight = sights[Math.floor(now / 3.6) % sights.length];
      const target = point ?? sight ?? lens;
      const ease = 1 - Math.exp(-dt * (point ? 14 : 3));
      lens.x += (clamp(target.x, 20, DEMO_W - 20) - lens.x) * ease;
      lens.y += (clamp(target.y, 20, DEMO_H - 20) - lens.y) * ease;
      const skipping = now - skipAt < SKIP_STEP * 3 + 1.2;
      const wanted = skipping && skipWide ? 104 : 70;
      lens.r += (wanted - lens.r) * (1 - Math.exp(-dt * 8));
    },

    draw(ctx, now): void {
      drawStreet(ctx, art, now);
      const [from, to] = swept(now);
      if (to > from) {
        ctx.save();
        ctx.beginPath();
        ctx.rect(from, 0, to - from, DEMO_H);
        ctx.clip();
        drawStreet(ctx, mask, now);
        ctx.restore();
      }

      // Inside the lens: the other picture. Classes over the street, the street over classes.
      const stage = Math.floor((now - skipAt) / SKIP_STEP);
      const level = stage >= 0 && stage < coarse.length ? stage : -1;
      ctx.save();
      ctx.beginPath();
      ctx.arc(lens.x, lens.y, lens.r, 0, Math.PI * 2);
      ctx.clip();
      drawMask(ctx, level, now);
      if (to > from) {
        ctx.beginPath();
        ctx.rect(from, 0, to - from, DEMO_H);
        ctx.clip();
        drawStreet(ctx, art, now);
      }
      ctx.restore();

      if (to > from && to - from < DEMO_W) {
        const edge = from > 0 ? from : to;
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        drawLayer(ctx, beam, edge - 15, 0);
        ctx.restore();
        strokeLine(ctx, '#f2fffb', 1.8, edge, 0, edge, DEMO_H);
      }

      // The lens ring: four arcs, one for each step back up to full sharpness
      const sharpened = stage >= 0 && stage < coarse.length ? stage + 1 : 4;
      const stepped = (now - skipAt) % SKIP_STEP;
      const kick = stage >= 0 && stage <= coarse.length ? Math.max(0, 1 - stepped / SKIP_STEP) : 0;
      ctx.lineCap = 'round';
      ctx.strokeStyle = 'rgba(2, 20, 26, 0.55)';
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.arc(lens.x, lens.y, lens.r, 0, Math.PI * 2);
      ctx.stroke();
      for (let arc = 0; arc < 4; arc += 1) {
        const start = -Math.PI / 2 + arc * (Math.PI / 2) + 0.09;
        const on = arc < sharpened;
        ctx.strokeStyle = on ? '#e9fffa' : 'rgba(140, 220, 215, 0.35)';
        ctx.lineWidth = on && arc === sharpened - 1 ? 3 + kick * 3 : 3;
        ctx.beginPath();
        ctx.arc(lens.x, lens.y, lens.r, start, start + Math.PI / 2 - 0.18);
        ctx.stroke();
      }
      for (let node = 0; node < 4; node += 1) {
        const angle = -Math.PI / 2 + node * (Math.PI / 2);
        const x = lens.x + Math.cos(angle) * lens.r;
        const y = lens.y + Math.sin(angle) * lens.r;
        fillDisc(ctx, '#06222a', x, y, 5);
        fillDisc(ctx, '#5eead4', x, y, 3.2);
      }
      if (kick > 0) {
        ctx.strokeStyle = `rgba(94, 234, 212, ${kick * 0.7})`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(lens.x, lens.y, lens.r + (1 - kick) * 26, 0, Math.PI * 2);
        ctx.stroke();
      }
    },

    click(_x, _y, now): void {
      // A tap runs the sharpening where the lens is
      skipAt = now;
      skipWide = false;
    },

    move(index, now): void {
      if (index === 0) {
        // Skip Connect: coarse blocks sharpen, step by step, to clean edges
        skipAt = now;
        skipWide = true;
        return;
      }
      // Mask Sweep: the whole street becomes classes, then comes back
      sweepAt = now;
    },
  };
}

export const createUnetScene = stageScene(build);
