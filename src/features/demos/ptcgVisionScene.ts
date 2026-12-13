/**
 * PTCG Vision: a camera on an arm looks down at a card lying askew on a desk mat. It finds the
 * card's four corners and holds on to them as the card moves, lifts a straightened copy out of the
 * picture, and files that copy in the next free pocket of the binder standing at the back.
 */
import {
  type Layer,
  type Scene,
  type Stage,
  clamp,
  css,
  drawGlow,
  drawLayer,
  easeOutBack,
  easeOutCubic,
  fadeDown,
  fillDisc,
  fillOval,
  fillPoly,
  lerp,
  paintGlow,
  paintLayer,
  pulse,
  rgb,
  roundedRect,
  seeded,
  smoothstep,
  stageScene,
  strokeLine,
} from './artKit';
import { CARD_H, CARD_W, CREATURE_KINDS, paintCardBack, paintCardFace } from './cardArt';
import { DEMO_H, DEMO_W } from './surface';

const TEAL = rgb('#5eead4');
const WARM = rgb('#fff0d0');

/** How much the desk is foreshortened: a card lying on it is this fraction as tall on screen. */
const SQUASH = 0.56;
const LYING = 0.9;
const WALL = 84;
const MAT = { x: 250, y: 222, w: 330, h: 104 } as const;
const HEAD = { x: 170, y: 30 } as const;
const PILE = { x: 54, y: 262 } as const;
const HOLO = { x: 372, y: 114, scale: 0.9 } as const;
const BINDER = { x: 492, y: 44, shear: -0.05, pocketW: 47, pocketH: 64, gap: 5 } as const;
const FILED = 0.42;
const POCKETS = 9;

/** Points on the card that the matcher holds on to, measured from the card's centre. */
const KEYPOINTS = [
  [-28, -40],
  [24, -46],
  [2, -12],
  [-30, 30],
  [30, 42],
  [14, 14],
] as const;

interface Pose {
  x: number;
  y: number;
  angle: number;
}

/** Where a point on the lying card lands on screen. */
function onDesk(pose: Pose, lx: number, ly: number): { readonly x: number; readonly y: number } {
  const cos = Math.cos(pose.angle);
  const sin = Math.sin(pose.angle);
  return {
    x: pose.x + (lx * cos - ly * sin) * LYING,
    y: pose.y + (lx * sin + ly * cos) * LYING * SQUASH,
  };
}

function pocketCentre(index: number): { readonly x: number; readonly y: number } {
  const col = index % 3;
  const row = Math.floor(index / 3);
  const bx = 26 + col * (BINDER.pocketW + BINDER.gap) + BINDER.pocketW / 2;
  const by = 12 + row * (BINDER.pocketH + BINDER.gap) + BINDER.pocketH / 2;
  return { x: BINDER.x + bx, y: BINDER.y + by + bx * BINDER.shear };
}

function paintDesk(density: number, back: Layer | null): Layer | null {
  return paintLayer(density, DEMO_W, DEMO_H, (ctx) => {
    const random = seeded(2025);
    // The wall
    ctx.fillStyle = fadeDown(ctx, 0, WALL, [
      [0, '#071821'],
      [1, '#103340'],
    ]);
    ctx.fillRect(0, 0, DEMO_W, WALL);
    for (let x = 60; x < DEMO_W; x += 124) {
      ctx.fillStyle = 'rgba(0, 0, 0, 0.14)';
      ctx.fillRect(x, 0, 1.5, WALL);
    }
    // The desk
    ctx.fillStyle = fadeDown(ctx, WALL, DEMO_H, [
      [0, '#17434f'],
      [0.3, '#113540'],
      [1, '#0a1f28'],
    ]);
    ctx.fillRect(0, WALL, DEMO_W, DEMO_H - WALL);
    for (let i = 0; i < 70; i += 1) {
      const y = WALL + 4 + random() * (DEMO_H - WALL);
      ctx.fillStyle = `rgba(160, 230, 240, ${0.02 + random() * 0.04})`;
      ctx.fillRect(random() * DEMO_W, y, 30 + random() * 120, 1);
    }
    ctx.fillStyle = 'rgba(170, 235, 245, 0.35)';
    ctx.fillRect(0, WALL - 0.5, DEMO_W, 1.2);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.25)';
    ctx.fillRect(0, WALL + 0.7, DEMO_W, 5);

    // The mat, and the lamp's pool of light on it
    const left = MAT.x - MAT.w / 2;
    const top = MAT.y - MAT.h / 2;
    roundedRect(ctx, left + 4, top + 5, MAT.w, MAT.h, 12);
    ctx.fillStyle = 'rgba(0, 10, 14, 0.4)';
    ctx.fill();
    roundedRect(ctx, left, top, MAT.w, MAT.h, 12);
    ctx.fillStyle = '#0e5663';
    ctx.fill();
    ctx.save();
    ctx.clip();
    ctx.strokeStyle = 'rgba(140, 235, 240, 0.09)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = left + 30; x < left + MAT.w; x += 30) {
      ctx.moveTo(x, top);
      ctx.lineTo(x, top + MAT.h);
    }
    for (let y = top + 17; y < top + MAT.h; y += 17) {
      ctx.moveTo(left, y);
      ctx.lineTo(left + MAT.w, y);
    }
    ctx.stroke();
    ctx.translate(MAT.x, MAT.y);
    ctx.scale(1, SQUASH);
    const pool = ctx.createRadialGradient(0, 0, 10, 0, 0, 180);
    pool.addColorStop(0, 'rgba(255, 244, 214, 0.34)');
    pool.addColorStop(1, 'rgba(255, 244, 214, 0)');
    fillDisc(ctx, pool, 0, 0, 180);
    ctx.restore();
    roundedRect(ctx, left + 5, top + 4, MAT.w - 10, MAT.h - 8, 9);
    ctx.strokeStyle = 'rgba(94, 234, 212, 0.5)';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    // The camera's stand
    fillOval(ctx, 'rgba(0, 8, 12, 0.5)', 80, 152, 34, 9);
    fillOval(ctx, '#1c3b46', 74, 148, 26, 8);
    fillOval(ctx, '#2c5663', 74, 146, 22, 6);
    strokeLine(ctx, '#1c3b46', 6, 74, 146, 74, 36);
    strokeLine(ctx, 'rgba(190, 240, 250, 0.3)', 1.4, 72.4, 144, 72.4, 38);
    strokeLine(ctx, '#1c3b46', 6, 74, 36, HEAD.x, HEAD.y);
    strokeLine(ctx, 'rgba(190, 240, 250, 0.3)', 1.4, 76, 33.6, HEAD.x - 4, HEAD.y - 2.2);
    fillDisc(ctx, '#2c5663', 74, 36, 6);
    fillDisc(ctx, '#0d2630', 74, 36, 2.4);

    // The pile of cards still to be scanned
    if (back) {
      for (let card = 0; card < 5; card += 1) {
        ctx.save();
        ctx.translate(PILE.x + (card % 2) * 2 - 1, PILE.y - card * 2.6);
        ctx.scale(1, SQUASH);
        ctx.rotate(-0.22 + card * 0.035);
        ctx.fillStyle = 'rgba(0, 8, 12, 0.35)';
        ctx.fillRect(-CARD_W * 0.41, -CARD_H * 0.41 + 4, CARD_W * 0.84, CARD_H * 0.84);
        ctx.drawImage(back.canvas, -CARD_W * 0.42, -CARD_H * 0.42, CARD_W * 0.84, CARD_H * 0.84);
        ctx.restore();
      }
    }

    // The binder, open and leaning on the wall
    const pageW = 26 + 3 * BINDER.pocketW + 2 * BINDER.gap + 10;
    const pageH = 12 + 3 * BINDER.pocketH + 2 * BINDER.gap + 12;
    fillPoly(ctx, 'rgba(0, 8, 12, 0.45)', [
      BINDER.x + 8,
      BINDER.y + pageH + 4,
      BINDER.x + pageW + 30,
      BINDER.y + pageH - 4,
      BINDER.x + pageW + 14,
      BINDER.y + 40,
      BINDER.x + pageW - 4,
      BINDER.y + pageH - 20,
    ]);
    ctx.save();
    ctx.translate(BINDER.x, BINDER.y);
    ctx.transform(1, BINDER.shear, 0, 1, 0, 0);
    roundedRect(ctx, -8, -7, pageW + 16, pageH + 14, 6);
    ctx.fillStyle = '#152a45';
    ctx.fill();
    ctx.strokeStyle = 'rgba(150, 200, 255, 0.25)';
    ctx.lineWidth = 1;
    ctx.stroke();
    roundedRect(ctx, 0, 0, pageW, pageH, 3);
    ctx.fillStyle = '#dbe6ee';
    ctx.fill();
    ctx.fillStyle = 'rgba(20, 50, 80, 0.12)';
    ctx.fillRect(0, 0, 20, pageH);
    for (const y of [36, pageH / 2, pageH - 36]) {
      fillOval(ctx, '#0f2238', 10, y, 4, 5);
      ctx.strokeStyle = '#aebccb';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.ellipse(4, y, 10, 5.5, 0, Math.PI * 0.2, Math.PI * 1.8);
      ctx.stroke();
    }
    for (let pocket = 0; pocket < POCKETS; pocket += 1) {
      const x = 26 + (pocket % 3) * (BINDER.pocketW + BINDER.gap);
      const y = 12 + Math.floor(pocket / 3) * (BINDER.pocketH + BINDER.gap);
      roundedRect(ctx, x, y, BINDER.pocketW, BINDER.pocketH, 3);
      ctx.fillStyle = '#c3d1dc';
      ctx.fill();
      ctx.fillStyle = 'rgba(20, 50, 80, 0.16)';
      ctx.fillRect(x, y, BINDER.pocketW, 4);
    }
    ctx.restore();
  });
}

type Phase = 'enter' | 'seek' | 'track' | 'rise' | 'held' | 'file' | 'turn';

/** How long each phase lasts before the scene moves itself on to the next. */
const LASTS: Readonly<Record<Phase, number>> = {
  enter: 0.7,
  seek: 0.9,
  track: 2.4,
  rise: 0.65,
  held: 1.8,
  file: 0.85,
  turn: 1.1,
};

const AFTER: Readonly<Record<Phase, Phase>> = {
  enter: 'seek',
  seek: 'track',
  track: 'rise',
  rise: 'held',
  held: 'file',
  file: 'enter',
  turn: 'enter',
};

function build({ density, gaze }: Stage): Scene {
  const back = paintCardBack(density);
  const desk = paintDesk(density, back);
  const faces = Array.from({ length: CREATURE_KINDS }, (_, kind) => paintCardFace(density, kind));
  const tealGlow = paintGlow(density, 40, TEAL);
  const warmGlow = paintGlow(density, 30, WARM);

  const card: Pose = { x: MAT.x, y: MAT.y, angle: 0.3 };
  const seen: Pose = { x: MAT.x, y: MAT.y, angle: 0.3 };
  let phase: Phase = 'seek';
  let phaseAt = 0;
  let kind = 0;
  /** Set when a move asks for the card to be filed without waiting. */
  let hurry = false;
  let flashAt = -100;
  let filedAt = -100;
  const pockets: number[] = [2, 0, 3, 1];

  function enter(next: Phase, now: number): void {
    phase = next;
    phaseAt = now;
    if (next === 'enter') {
      kind = (kind + 1) % CREATURE_KINDS;
    }
  }

  function advance(now: number): void {
    if (phase === 'file') {
      pockets.push(kind);
      filedAt = now;
      hurry = false;
      enter(pockets.length >= POCKETS ? 'turn' : 'enter', now);
      return;
    }
    if (phase === 'turn') {
      pockets.length = 0;
    }
    enter(AFTER[phase], now);
  }

  function drawFace(ctx: CanvasRenderingContext2D, which: number, scale: number): void {
    const face = faces[which];
    if (face) {
      ctx.drawImage(
        face.canvas,
        (-CARD_W * scale) / 2,
        (-CARD_H * scale) / 2,
        CARD_W * scale,
        CARD_H * scale,
      );
    }
  }

  return {
    step(dt, now): void {
      const since = now - phaseAt;
      const length = hurry && phase !== 'file' && phase !== 'turn' ? 0.3 : LASTS[phase];
      if (since >= length) {
        advance(now);
      }

      // The card wanders the mat on its own, or goes where it is pointed
      const point = gaze.point;
      const targetX = point
        ? clamp(point.x, MAT.x - 120, MAT.x + 120)
        : MAT.x + Math.sin(now * 0.52) * 78;
      const targetY = point
        ? clamp(point.y, MAT.y - 26, MAT.y + 30)
        : MAT.y + 2 + Math.sin(now * 0.83 + 1) * 13;
      const ease = 1 - Math.exp(-dt * (point ? 7 : 3));
      card.x += (targetX - card.x) * ease;
      card.y += (targetY - card.y) * ease;
      card.angle = 0.22 + Math.sin(now * 0.41) * 0.5 + Math.sin(now * 1.3) * 0.05;
      // What the camera believes follows a moment behind
      const follow = 1 - Math.exp(-dt * 11);
      seen.x += (card.x - seen.x) * follow;
      seen.y += (card.y - seen.y) * follow;
      seen.angle += (card.angle - seen.angle) * follow;
    },

    draw(ctx, now): void {
      const since = now - phaseAt;
      const t = clamp(since / LASTS[phase], 0, 1);
      drawLayer(ctx, desk, 0, 0);

      // Cards already in the binder; when the page is full they slide off it
      const turning = phase === 'turn' ? smoothstep(0.15, 1, t) : 0;
      for (const [index, which] of pockets.entries()) {
        const at = pocketCentre(index);
        const landed = index === pockets.length - 1 ? clamp((now - filedAt) / 0.3, 0, 1) : 1;
        ctx.save();
        ctx.globalAlpha = 1 - turning;
        ctx.translate(at.x - turning * 46, at.y);
        ctx.transform(1, BINDER.shear, 0, 1, 0, 0);
        drawFace(ctx, which, FILED * (0.9 + 0.1 * easeOutBack(landed)));
        ctx.fillStyle = 'rgba(255, 255, 255, 0.16)';
        ctx.beginPath();
        ctx.moveTo(-20, -28);
        ctx.lineTo(-4, -28);
        ctx.lineTo(-20, 4);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
      const lastFiled = now - filedAt;
      if (lastFiled < 0.9 && pockets.length > 0) {
        const at = pocketCentre(pockets.length - 1);
        drawGlow(ctx, tealGlow, at.x, at.y, 60, 1 - lastFiled / 0.9);
        ctx.strokeStyle = css(TEAL, 1 - lastFiled / 0.9);
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(at.x, at.y, 20 + lastFiled * 40, 0, Math.PI * 2);
        ctx.stroke();
      }

      // The lamp's cone, leaning towards wherever the card is
      const lens = {
        x: HEAD.x + Math.cos(headAngle(card)) * 24,
        y: HEAD.y + Math.sin(headAngle(card)) * 24,
      };
      const aim = lerp(MAT.x, card.x, 0.55);
      const cone = ctx.createLinearGradient(lens.x, lens.y, aim, MAT.y);
      cone.addColorStop(0, 'rgba(255, 244, 214, 0.26)');
      cone.addColorStop(1, 'rgba(255, 244, 214, 0.02)');
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      fillPoly(ctx, cone, [lens.x, lens.y, aim - 150, MAT.y + 6, aim + 150, MAT.y + 6]);
      ctx.restore();

      // The card on the mat: it comes in from the pile, and leaves the same way once filed
      const away =
        phase === 'enter'
          ? 1 - easeOutCubic(t)
          : phase === 'file'
            ? smoothstep(0.1, 0.9, t)
            : phase === 'turn'
              ? 1
              : 0;
      const lying: Pose = {
        x: lerp(card.x, PILE.x, away),
        y: lerp(card.y, PILE.y - 14, away),
        angle: lerp(card.angle, -0.2, away),
      };
      const shown = phase === 'file' || phase === 'turn' ? 1 - away : 1;
      if (shown > 0.02) {
        ctx.save();
        ctx.globalAlpha = shown;
        ctx.translate(lying.x, lying.y);
        ctx.scale(1, SQUASH);
        ctx.rotate(lying.angle);
        ctx.fillStyle = 'rgba(0, 10, 14, 0.4)';
        roundedRect(
          ctx,
          (-CARD_W * LYING) / 2 + 5,
          (-CARD_H * LYING) / 2 + 9,
          CARD_W * LYING,
          CARD_H * LYING,
          7,
        );
        ctx.fill();
        drawFace(ctx, kind, LYING);
        if (phase === 'seek') {
          // The first pass over the card
          ctx.globalCompositeOperation = 'lighter';
          ctx.fillStyle = css(TEAL, 0.6);
          ctx.fillRect((-CARD_W * LYING) / 2, lerp(-62, 60, t), CARD_W * LYING, 3);
        }
        ctx.restore();
      }

      // The four corners the camera has found, a little behind the card itself
      const found = phase === 'enter' || phase === 'turn' ? 0 : phase === 'seek' ? t : 1;
      const locked = phase !== 'enter' && phase !== 'seek' && phase !== 'turn';
      const flash = pulse(now, flashAt, 0.5);
      if (found > 0 && shown > 0.5) {
        const spread = locked ? 1.05 + flash * 0.12 : lerp(1.7, 1.05, easeOutCubic(found));
        const corners = (
          [
            [-1, -1],
            [1, -1],
            [1, 1],
            [-1, 1],
          ] as const
        ).map(([sx, sy]) => onDesk(seen, (sx * CARD_W * spread) / 2, (sy * CARD_H * spread) / 2));
        ctx.strokeStyle = locked ? css(TEAL, 0.95) : `rgba(235, 255, 250, ${found * 0.9})`;
        ctx.lineWidth = locked ? 2.4 : 1.6;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        for (const [index, corner] of corners.entries()) {
          const next = corners[(index + 1) % 4] ?? corner;
          const before = corners[(index + 3) % 4] ?? corner;
          ctx.beginPath();
          ctx.moveTo(lerp(corner.x, before.x, 0.2), lerp(corner.y, before.y, 0.2));
          ctx.lineTo(corner.x, corner.y);
          ctx.lineTo(lerp(corner.x, next.x, 0.2), lerp(corner.y, next.y, 0.2));
          ctx.stroke();
          if (locked) {
            fillDisc(ctx, '#f0fffb', corner.x, corner.y, 2.4);
            drawGlow(ctx, tealGlow, corner.x, corner.y, 12 + flash * 16, 0.6 + flash * 0.4);
          }
        }
        if (locked) {
          ctx.setLineDash([4, 5]);
          ctx.strokeStyle = css(TEAL, 0.5);
          ctx.lineWidth = 1;
          ctx.beginPath();
          for (const [index, corner] of corners.entries()) {
            if (index === 0) {
              ctx.moveTo(corner.x, corner.y);
            } else {
              ctx.lineTo(corner.x, corner.y);
            }
          }
          ctx.closePath();
          ctx.stroke();
          ctx.setLineDash([]);
        }
      }

      // The straightened copy: it lifts out of the picture, hangs upright, then flies to the binder
      if (phase === 'rise' || phase === 'held' || phase === 'file') {
        const rise = phase === 'rise' ? easeOutCubic(t) : 1;
        const fly = phase === 'file' ? smoothstep(0, 1, t) : 0;
        const pocket = pocketCentre(Math.min(pockets.length, POCKETS - 1));
        const x = lerp(lerp(seen.x, HOLO.x, rise), pocket.x, fly);
        const y =
          lerp(lerp(seen.y, HOLO.y, rise), pocket.y, fly) -
          Math.sin(rise * Math.PI) * 16 * (phase === 'rise' ? 1 : 0) -
          Math.sin(fly * Math.PI) * 30;
        const scale = lerp(lerp(LYING, HOLO.scale, rise), FILED, fly);
        const bobbing = phase === 'held' ? Math.sin(now * 2.4) * 2 : 0;

        if (phase !== 'file') {
          // Matched points, tied from the card on the mat to its straightened copy
          ctx.lineWidth = 1;
          for (const [lx, ly] of KEYPOINTS) {
            const from = onDesk(seen, lx, ly);
            const toX = x + lx * scale;
            const toY = y + bobbing + ly * scale * lerp(SQUASH, 1, rise);
            ctx.strokeStyle = css(TEAL, 0.34 * rise);
            ctx.beginPath();
            ctx.moveTo(from.x, from.y);
            ctx.lineTo(toX, toY);
            ctx.stroke();
            fillDisc(ctx, css(TEAL, rise), from.x, from.y, 1.8);
          }
        }

        drawGlow(ctx, tealGlow, x, y + bobbing, 96 * scale + 20, 0.5 * (1 - fly));
        ctx.save();
        ctx.translate(x, y + bobbing);
        ctx.transform(1, BINDER.shear * fly, 0, 1, 0, 0);
        ctx.scale(1, lerp(SQUASH, 1, rise));
        ctx.rotate(seen.angle * (1 - rise));
        drawFace(ctx, kind, scale);
        const w = CARD_W * scale;
        const h = CARD_H * scale;
        roundedRect(ctx, -w / 2, -h / 2, w, h, 7 * scale);
        ctx.fillStyle = css(TEAL, 0.42 * (1 - rise));
        ctx.fill();
        ctx.strokeStyle = css(TEAL, 0.9 * (1 - fly));
        ctx.lineWidth = 2;
        ctx.stroke();
        if (phase === 'held') {
          // A band of light crosses the finished copy
          ctx.clip();
          const sweep = lerp(-w, w, (since * 0.9) % 1);
          ctx.fillStyle = 'rgba(255, 255, 255, 0.3)';
          ctx.beginPath();
          ctx.moveTo(sweep - 8, -h / 2);
          ctx.lineTo(sweep + 6, -h / 2);
          ctx.lineTo(sweep - 14, h / 2);
          ctx.lineTo(sweep - 28, h / 2);
          ctx.closePath();
          ctx.fill();
        }
        ctx.restore();
        if (phase !== 'file') {
          for (const [lx, ly] of KEYPOINTS) {
            fillDisc(
              ctx,
              css(TEAL, rise),
              x + lx * scale,
              y + bobbing + ly * scale * lerp(SQUASH, 1, rise),
              1.8,
            );
          }
        }
      }

      // The camera head, turned to keep the card in view
      ctx.save();
      ctx.translate(HEAD.x, HEAD.y);
      ctx.rotate(headAngle(card));
      roundedRect(ctx, -10, -10, 28, 20, 5);
      ctx.fillStyle = '#21434f';
      ctx.fill();
      ctx.fillStyle = 'rgba(190, 240, 250, 0.22)';
      ctx.fillRect(-7, -8, 22, 3);
      ctx.fillStyle = '#12303a';
      ctx.fillRect(16, -7, 8, 14);
      fillOval(ctx, css(WARM), 24, 0, 2.6, 8.4);
      fillOval(ctx, '#06222a', 24.4, 0, 1.6, 5.2);
      fillDisc(ctx, locked ? css(TEAL) : '#ffbe55', -4, 4.5, 1.8);
      ctx.restore();
      fillDisc(ctx, '#2c5663', HEAD.x, HEAD.y, 5);
      drawGlow(ctx, warmGlow, lens.x, lens.y, 18, 0.9);
      if (flash > 0) {
        drawGlow(ctx, tealGlow, lens.x, lens.y, 40, flash);
      }
    },

    click(_x, _y, now): void {
      // A tap pushes the card on to its next step
      if (phase === 'seek' || phase === 'track') {
        flashAt = now;
        enter('rise', now);
      } else if (phase === 'held') {
        enter('file', now);
      }
    },

    move(index, now): void {
      flashAt = now;
      if (index === 0) {
        // Perspective Lock: straighten the card now
        if (phase === 'held') {
          phaseAt = now;
        } else if (phase !== 'rise' && phase !== 'file' && phase !== 'turn') {
          enter('rise', now);
        }
        return;
      }
      // Add to Collection: lock if it has not yet, then file the copy without waiting
      if (phase === 'held') {
        enter('file', now);
      } else if (phase !== 'file' && phase !== 'turn') {
        hurry = true;
      }
    },
  };
}

function headAngle(card: Pose): number {
  return Math.atan2(card.y - HEAD.y, card.x - HEAD.x);
}

export const createPtcgVisionScene = stageScene(build);
