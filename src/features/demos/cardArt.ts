/**
 * The site's own creature and its trading cards, shared by the scenes about card games. The
 * creature is an original design: a round two-legged animal with a crown of three glowing nodes.
 */
import {
  type Layer,
  type Rgb,
  css,
  fillDisc,
  fillOval,
  mix,
  paintLayer,
  rgb,
  roundedRect,
} from './artKit';

interface CritterColours {
  readonly body: Rgb;
  readonly belly: Rgb;
  readonly feet: Rgb;
  readonly node: Rgb;
}

const CRITTERS: readonly CritterColours[] = [
  { body: rgb('#4fd6b8'), belly: rgb('#effff7'), feet: rgb('#ff8a6b'), node: rgb('#ffd34d') },
  { body: rgb('#ff9478'), belly: rgb('#fff3e2'), feet: rgb('#2fb7a4'), node: rgb('#ffe27a') },
  { body: rgb('#a488f0'), belly: rgb('#f4eeff'), feet: rgb('#ffc24d'), node: rgb('#7ff0dc') },
  { body: rgb('#f7c552'), belly: rgb('#fff8e0'), feet: rgb('#f0765a'), node: rgb('#8ff2e0') },
];

interface CritterPose {
  /** Where in its walk it is, in radians; legs and body follow. */
  readonly stride: number;
  /** 0 with eyes open, 1 with them shut. */
  readonly blink: number;
}

const INK: Rgb = [22, 30, 52];

function drawFoot(
  ctx: CanvasRenderingContext2D,
  colours: CritterColours,
  x: number,
  swing: number,
  far: boolean,
): void {
  const reach = Math.sin(swing) * 9;
  const lift = Math.max(0, Math.cos(swing)) * 7;
  fillOval(
    ctx,
    css(far ? mix(colours.feet, INK, 0.3) : colours.feet),
    x + reach + 3,
    -5 - lift,
    12,
    6.5,
  );
}

/**
 * Draws the creature standing on (0, 0) and facing right, about 118 units tall with its crown.
 * The caller places and scales it.
 */
function drawCritter(
  ctx: CanvasRenderingContext2D,
  colours: CritterColours,
  pose: CritterPose,
): void {
  const bob = Math.abs(Math.sin(pose.stride)) * 3;
  const shade = css(mix(colours.body, INK, 0.34));
  const line = css(mix(colours.body, INK, 0.62));

  // Tail, with a node at its tip
  ctx.strokeStyle = shade;
  ctx.lineWidth = 7;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-26, -24 - bob);
  ctx.quadraticCurveTo(-42, -22 - bob, -46, -38 - bob);
  ctx.stroke();
  fillDisc(ctx, css(colours.node), -46, -40 - bob, 6);
  fillDisc(ctx, 'rgba(255, 255, 255, 0.7)', -47.5, -42 - bob, 2);

  drawFoot(ctx, colours, -10, pose.stride + Math.PI, true);

  ctx.save();
  ctx.translate(0, -bob);
  // Far arm
  ctx.save();
  ctx.translate(-30, -44);
  ctx.rotate(0.5 + Math.sin(pose.stride) * 0.25);
  fillOval(ctx, shade, 0, 0, 6, 11);
  ctx.restore();

  // Body: an egg, wider at the bottom
  ctx.beginPath();
  ctx.moveTo(0, -94);
  ctx.bezierCurveTo(26, -94, 38, -64, 38, -38);
  ctx.bezierCurveTo(38, -16, 22, -6, 0, -6);
  ctx.bezierCurveTo(-22, -6, -38, -16, -38, -38);
  ctx.bezierCurveTo(-38, -64, -26, -94, 0, -94);
  ctx.closePath();
  ctx.fillStyle = css(colours.body);
  ctx.fill();
  ctx.save();
  ctx.clip();
  // Shadow down the side away from the light, and a highlight on the brow
  fillOval(ctx, css(mix(colours.body, INK, 0.3), 0.75), 30, -24, 30, 52, 0.3);
  fillOval(ctx, 'rgba(255, 255, 255, 0.3)', -14, -78, 16, 9, -0.5);
  fillOval(ctx, css(colours.belly), 8, -32, 21, 25);
  ctx.restore();

  // Three joined dots on the belly
  ctx.strokeStyle = css(mix(colours.body, INK, 0.2), 0.8);
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(1, -44);
  ctx.lineTo(15, -35);
  ctx.lineTo(6, -22);
  ctx.stroke();
  for (const [x, y] of [
    [1, -44],
    [15, -35],
    [6, -22],
  ] as const) {
    fillDisc(ctx, css(mix(colours.body, INK, 0.2)), x, y, 2.6);
  }

  // Face
  const open = 1 - pose.blink * 0.9;
  for (const x of [6, 25]) {
    fillOval(ctx, css(INK), x, -66, 6.4, 8.6 * open);
    if (open > 0.5) {
      fillDisc(ctx, '#ffffff', x + 2, -69.5, 2.3);
      fillDisc(ctx, 'rgba(255, 255, 255, 0.7)', x - 2, -62.5, 1.1);
    }
  }
  fillOval(ctx, css(colours.feet, 0.5), -4, -55, 5.5, 3.4);
  fillOval(ctx, css(colours.feet, 0.5), 33, -55, 4, 3.4);
  ctx.strokeStyle = line;
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.arc(15.5, -57, 4, 0.2, Math.PI - 0.2);
  ctx.stroke();

  // The crown: one tall stalk and two short ones, each ending in a node
  ctx.strokeStyle = line;
  ctx.lineWidth = 2.6;
  for (const [x0, cx, cy, x1, y1, size] of [
    [-9, -18, -98, -20, -106, 4.4],
    [0, 0, -108, 11, -116, 6.6],
    [9, 20, -96, 27, -103, 4.4],
  ] as const) {
    ctx.beginPath();
    ctx.moveTo(x0, -91);
    ctx.quadraticCurveTo(cx, cy, x1, y1);
    ctx.stroke();
    fillDisc(ctx, css(colours.node), x1, y1, size);
    fillDisc(ctx, 'rgba(255, 255, 255, 0.75)', x1 - size * 0.3, y1 - size * 0.3, size * 0.36);
  }

  // Near arm
  ctx.save();
  ctx.translate(31, -42);
  ctx.rotate(-0.45 - Math.sin(pose.stride) * 0.25);
  fillOval(ctx, css(mix(colours.body, INK, 0.12)), 0, 0, 6, 11);
  ctx.restore();
  ctx.restore();

  drawFoot(ctx, colours, 8, pose.stride, false);
}

export const CARD_W = 100;
export const CARD_H = 140;

interface CardKind {
  readonly frame: string;
  readonly sky: readonly [string, string];
  /** Which creature is pictured, or -1 for a plain energy card. */
  readonly critter: number;
  readonly emblem: Rgb;
}

const KINDS: readonly CardKind[] = [
  { frame: '#e8c55c', sky: ['#ffc48a', '#ff7f7a'], critter: 0, emblem: rgb('#2fb7a4') },
  { frame: '#c3cddd', sky: ['#8fdcff', '#4f86ff'], critter: 1, emblem: rgb('#ff8a6b') },
  { frame: '#e8c55c', sky: ['#c8b4ff', '#6d52d6'], critter: 3, emblem: rgb('#f7c552') },
  { frame: '#8fe0cc', sky: ['#ffe79a', '#ffa25e'], critter: 2, emblem: rgb('#a488f0') },
  { frame: '#c3cddd', sky: ['#7ff0dc', '#2fa2c2'], critter: -1, emblem: rgb('#2fb7a4') },
  { frame: '#c3cddd', sky: ['#ffd28a', '#ff8a5c'], critter: -1, emblem: rgb('#ff8a6b') },
  { frame: '#c3cddd', sky: ['#d9c8ff', '#8468e0'], critter: -1, emblem: rgb('#a488f0') },
  { frame: '#c3cddd', sky: ['#fff0a8', '#f2b63c'], critter: -1, emblem: rgb('#e9a92a') },
];

/** How many different cards there are; the first CREATURE_KINDS of them picture a creature. */
export const CARD_KINDS = KINDS.length;
export const CREATURE_KINDS = KINDS.filter((kind) => kind.critter !== -1).length;

/** The face of one of the site's own trading cards, CARD_W by CARD_H, with no writing on it. */
export function paintCardFace(density: number, kindIndex: number): Layer | null {
  const kind = KINDS[kindIndex % KINDS.length];
  if (!kind) {
    return null;
  }
  return paintLayer(density, CARD_W, CARD_H, (ctx) => {
    roundedRect(ctx, 0, 0, CARD_W, CARD_H, 7);
    ctx.fillStyle = kind.frame;
    ctx.fill();
    roundedRect(ctx, 5, 5, CARD_W - 10, CARD_H - 10, 4);
    ctx.fillStyle = '#fbf6ea';
    ctx.fill();

    // The picture window
    const top = kind.critter === -1 ? 14 : 20;
    const height = kind.critter === -1 ? CARD_H - 28 : 62;
    ctx.save();
    roundedRect(ctx, 10, top, CARD_W - 20, height, 3);
    ctx.clip();
    const sky = ctx.createLinearGradient(0, top, 0, top + height);
    sky.addColorStop(0, kind.sky[0]);
    sky.addColorStop(1, kind.sky[1]);
    ctx.fillStyle = sky;
    ctx.fillRect(10, top, CARD_W - 20, height);
    const critter = CRITTERS[kind.critter];
    if (critter) {
      fillDisc(ctx, 'rgba(255, 255, 255, 0.4)', 68, top + 18, 13);
      fillOval(ctx, 'rgba(40, 30, 80, 0.3)', 36, top + height + 6, 46, 18);
      fillOval(ctx, 'rgba(40, 30, 80, 0.22)', 82, top + height + 2, 30, 14);
      ctx.translate(47, top + height - 3);
      ctx.scale(0.46, 0.46);
      drawCritter(ctx, critter, { stride: 0.5, blink: 0 });
    } else {
      // An energy card: one large emblem
      const cx = CARD_W / 2;
      const cy = CARD_H / 2;
      fillDisc(ctx, 'rgba(255, 255, 255, 0.5)', cx, cy, 30);
      fillDisc(ctx, css(kind.emblem), cx, cy, 25);
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      for (let point = 0; point < 8; point += 1) {
        const reach = point % 2 === 0 ? 16 : 6;
        const angle = (point * Math.PI) / 4 - Math.PI / 2;
        ctx.lineTo(cx + Math.cos(angle) * reach, cy + Math.sin(angle) * reach);
      }
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
    ctx.strokeStyle = 'rgba(60, 50, 30, 0.35)';
    ctx.lineWidth = 1;
    roundedRect(ctx, 10, top, CARD_W - 20, height, 3);
    ctx.stroke();

    if (critter) {
      // A name bar, a type mark, and two moves as marks, not words
      ctx.fillStyle = '#3d3a4a';
      ctx.fillRect(11, 10, 34, 5);
      fillDisc(ctx, css(kind.emblem), CARD_W - 16, 12.5, 4.6);
      for (const [row, width] of [
        [0, 40],
        [1, 30],
      ] as const) {
        const y = 92 + row * 15;
        fillDisc(ctx, css(kind.emblem), 16, y + 3, 3.6);
        ctx.fillStyle = '#3d3a4a';
        ctx.fillRect(24, y, width, 4);
        ctx.fillStyle = 'rgba(61, 58, 74, 0.4)';
        ctx.fillRect(24, y + 6.5, width + 12, 2);
        ctx.fillStyle = '#3d3a4a';
        ctx.fillRect(CARD_W - 24, y, 12, 5);
      }
      ctx.fillStyle = 'rgba(61, 58, 74, 0.3)';
      ctx.fillRect(11, 124, CARD_W - 22, 1.5);
      ctx.fillRect(11, 128, 30, 2);
    }
  });
}

/** The back every card shares: a dark field with the node mark. */
export function paintCardBack(density: number): Layer | null {
  return paintLayer(density, CARD_W, CARD_H, (ctx) => {
    roundedRect(ctx, 0, 0, CARD_W, CARD_H, 7);
    ctx.fillStyle = '#e9edf2';
    ctx.fill();
    roundedRect(ctx, 5, 5, CARD_W - 10, CARD_H - 10, 4);
    const field = ctx.createLinearGradient(0, 0, CARD_W, CARD_H);
    field.addColorStop(0, '#14506a');
    field.addColorStop(1, '#0b2740');
    ctx.fillStyle = field;
    ctx.fill();
    ctx.strokeStyle = 'rgba(126, 240, 220, 0.7)';
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(38, 44);
    ctx.lineTo(38, 96);
    ctx.moveTo(66, 46);
    ctx.lineTo(38, 70);
    ctx.lineTo(68, 96);
    ctx.stroke();
    for (const [x, y] of [
      [38, 44],
      [38, 96],
      [38, 70],
      [66, 46],
      [68, 96],
    ] as const) {
      fillDisc(ctx, '#7ef0dc', x, y, 5);
      fillDisc(ctx, '#0b2740', x, y, 2);
    }
  });
}
