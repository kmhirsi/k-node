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

export interface CardTrackingState {
  readonly x: number;
  readonly y: number;
  readonly confidence: number;
}

export function computeCardTracking(pointerX: number, pointerY: number): CardTrackingState {
  const x = Math.max(80, Math.min(400, pointerX));
  const y = Math.max(38, Math.min(88, pointerY));
  const confidence = Number((96.4 + Math.sin(x * 0.05) * 2.3).toFixed(1));
  return { x, y, confidence };
}

type AttackMode = 'idle' | 'perspective' | 'collect';

// Spacious Camera Viewfinder (left) & Clean Matched Card (right)
const CAM_CENTER_X = 188;
const CAM_CENTER_Y = 172;
const CAM_CARD_W = 152;
const CAM_CARD_H = 212;

const RECT_X = 456;
const RECT_Y = 34;
const RECT_W = 152;
const RECT_H = 212;

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function drawCardArt(
  c: CanvasRenderingContext2D,
  img: HTMLImageElement | null,
  x: number,
  y: number,
  w: number,
  h: number,
): void {
  c.save();
  roundRect(c, x, y, w, h, 9);
  c.clip();
  if (img && img.complete && img.naturalWidth > 0) {
    c.drawImage(img, x, y, w, h);
  } else {
    const fallback = c.createLinearGradient(x, y, x, y + h);
    fallback.addColorStop(0, '#7c2d12');
    fallback.addColorStop(0.5, '#c2410c');
    fallback.addColorStop(1, '#1e293b');
    c.fillStyle = fallback;
    c.fillRect(x, y, w, h);
  }
  c.restore();
}

function drawCornerBracket(
  c: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  sx: number,
  sy: number,
  len: number,
): void {
  c.beginPath();
  c.moveTo(cx, cy + sy * len);
  c.lineTo(cx, cy);
  c.lineTo(cx + sx * len, cy);
  c.stroke();
}

function easeOutBack(t: number): number {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
}

function drawSavedToast(
  c: CanvasRenderingContext2D,
  elapsedSec: number,
  collectionCount: number,
): void {
  if (elapsedSec < 0.14 || elapsedSec > 2.2) {
    return;
  }
  const enter = clamp01((elapsedSec - 0.14) / 0.24);
  const exit = elapsedSec > 1.75 ? clamp01(1 - (elapsedSec - 1.75) / 0.45) : 1;
  const scale = 0.85 + 0.15 * easeOutBack(enter);
  const alpha = Math.min(1, enter * 2.2) * exit;

  const popW = 294;
  const popH = 84;

  c.save();
  c.globalAlpha = alpha;
  c.translate(DEMO_W / 2, DEMO_H / 2);
  c.scale(scale, scale);

  c.shadowColor = 'rgba(45, 212, 191, 0.52)';
  c.shadowBlur = 24;
  roundRect(c, -popW / 2, -popH / 2, popW, popH, 14);
  c.fillStyle = 'rgba(5, 28, 36, 0.97)';
  c.fill();
  c.shadowBlur = 0;

  c.strokeStyle = '#5eead4';
  c.lineWidth = 2.4;
  c.stroke();

  const badgeX = -popW / 2 + 38;
  c.fillStyle = 'rgba(45, 212, 191, 0.22)';
  c.beginPath();
  c.arc(badgeX, 0, 20, 0, Math.PI * 2);
  c.fill();
  c.strokeStyle = '#5eead4';
  c.lineWidth = 2.2;
  c.stroke();

  c.strokeStyle = '#ffffff';
  c.lineWidth = 3;
  c.lineCap = 'round';
  c.lineJoin = 'round';
  c.beginPath();
  c.moveTo(badgeX - 8, 1);
  c.lineTo(badgeX - 2, 7);
  c.lineTo(badgeX + 9, -6);
  c.stroke();

  const textX = badgeX + 32;
  c.textAlign = 'left';
  c.textBaseline = 'middle';
  c.font = `700 13px ${MONO}`;
  c.fillStyle = '#5eead4';
  c.fillText('SAVED TO COLLECTION!', textX, -14);

  c.font = `700 18px ${SANS}`;
  c.fillStyle = '#ffffff';
  c.fillText(`Charizard ex · #${collectionCount}`, textX, 14);
  c.restore();
}

export const createPtcgCvSurface: DemoFactory = (): DemoSurface => {
  const { canvas, ctx } = createSurfaceCanvas();
  let cardImg: HTMLImageElement | null = null;
  if (typeof Image !== 'undefined') {
    cardImg = new Image();
    cardImg.src = '/demos/charizard-ex.jpg';
  }

  let targetX = CAM_CENTER_X;
  let targetY = CAM_CENTER_Y;
  let curX = targetX;
  let curY = targetY;
  let confidence = 98.6;
  let lastTimeMs = 0;
  let mode: AttackMode = 'idle';
  let attackStartMs = -10000;
  let pointerInside = false;
  let collectionCount = 142;

  function draw(timeMs: number): void {
    lastTimeMs = timeMs;
    if (!ctx) {
      return;
    }
    const tSec = timeMs / 1000;
    const attackElapsed = Math.max(0, (timeMs - attackStartMs) / 1000);
    const isPerspective = mode === 'perspective' && attackElapsed < 1.5;
    const isCollect = mode === 'collect' && attackElapsed < 2.2;

    const desiredX = isPerspective
      ? CAM_CENTER_X
      : pointerInside
        ? targetX
        : CAM_CENTER_X + Math.sin(tSec * 0.9) * 20;
    const desiredY = isPerspective
      ? CAM_CENTER_Y
      : pointerInside
        ? targetY
        : CAM_CENTER_Y + Math.cos(tSec * 0.7) * 8;

    curX += (desiredX - curX) * 0.16;
    curY += (desiredY - curY) * 0.16;

    let rot: number;
    let skewX: number;
    let skewY: number;
    if (isPerspective) {
      const snap = clamp01(attackElapsed / 0.42);
      const decay = 1 - (1 - Math.pow(1 - snap, 3));
      rot = -0.22 * decay;
      skewX = 0.18 * decay;
      skewY = -0.08 * decay;
    } else {
      const offsetNorm = (curX - CAM_CENTER_X) / 110;
      rot = -0.14 + offsetNorm * 0.14 + Math.sin(tSec * 0.8) * 0.04;
      skewX = 0.08 - offsetNorm * 0.09;
      skewY = ((curY - CAM_CENTER_Y) / 120) * 0.06;
    }

    // Deep Electric Teal Camera Backdrop
    const bg = ctx.createLinearGradient(0, 0, 0, DEMO_H);
    bg.addColorStop(0, '#07242e');
    bg.addColorStop(1, '#030c10');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, DEMO_W, DEMO_H);

    const glow = ctx.createRadialGradient(
      CAM_CENTER_X,
      CAM_CENTER_Y,
      20,
      CAM_CENTER_X,
      CAM_CENTER_Y,
      240,
    );
    glow.addColorStop(0, 'rgba(20, 184, 166, 0.22)');
    glow.addColorStop(1, 'rgba(3, 12, 16, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, DEMO_W, DEMO_H);

    // Subtle Camera Frame Corner Ticks (left side)
    ctx.strokeStyle = 'rgba(94, 234, 212, 0.34)';
    ctx.lineWidth = 2;
    drawCornerBracket(ctx, 20, 20, 1, 1, 18);
    drawCornerBracket(ctx, 354, 20, -1, 1, 18);
    drawCornerBracket(ctx, 20, DEMO_H - 20, 1, -1, 18);
    drawCornerBracket(ctx, 354, DEMO_H - 20, -1, -1, 18);

    // Clean top label
    ctx.textBaseline = 'alphabetic';
    ctx.font = `700 15px ${MONO}`;
    ctx.textAlign = 'left';
    ctx.fillStyle = '#99f6e4';
    ctx.fillText('CAMERA SCAN', 36, 42);

    // Center bold animated transfer arrow (Tilted Scan -> Straight Match)
    const arrowX = 396;
    const arrowY = 148;
    const arrowPulse = 0.5 + 0.5 * Math.sin(tSec * 4);
    ctx.strokeStyle = `rgba(94, 234, 212, ${(0.5 + arrowPulse * 0.45).toFixed(2)})`;
    ctx.lineWidth = 3.5;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(arrowX - 24, arrowY);
    ctx.lineTo(arrowX + 18, arrowY);
    ctx.moveTo(arrowX + 6, arrowY - 12);
    ctx.lineTo(arrowX + 20, arrowY);
    ctx.lineTo(arrowX + 6, arrowY + 12);
    ctx.stroke();

    // 1. Left: Tilted Real Card in Camera View with Clean Scanner Laser
    const hw = CAM_CARD_W / 2;
    const hh = CAM_CARD_H / 2;
    const perspFlash = isPerspective ? Math.pow(Math.max(0, 1 - attackElapsed / 0.75), 1.6) : 0;

    ctx.save();
    ctx.translate(curX, curY);
    ctx.rotate(rot);
    ctx.transform(1, skewY, skewX, 1, 0, 0);

    ctx.fillStyle = 'rgba(0, 0, 0, 0.5)';
    roundRect(ctx, -hw + 6, -hh + 10, CAM_CARD_W, CAM_CARD_H, 9);
    ctx.fill();

    drawCardArt(ctx, cardImg, -hw, -hh, CAM_CARD_W, CAM_CARD_H);

    // Crisp outer lock border + corners
    ctx.strokeStyle = perspFlash > 0.25 ? '#ffffff' : '#2dd4bf';
    ctx.lineWidth = 2.4;
    roundRect(ctx, -hw, -hh, CAM_CARD_W, CAM_CARD_H, 9);
    ctx.stroke();

    ctx.strokeStyle = '#99f6e4';
    ctx.lineWidth = 3;
    drawCornerBracket(ctx, -hw - 6, -hh - 6, 1, 1, 20);
    drawCornerBracket(ctx, hw + 6, -hh - 6, -1, 1, 20);
    drawCornerBracket(ctx, hw + 6, hh + 6, -1, -1, 20);
    drawCornerBracket(ctx, -hw - 6, hh + 6, 1, -1, 20);

    // Single smooth cyan laser scan bar
    const scanPeriod = isPerspective ? 0.5 : 2.1;
    const scanNorm = (tSec % scanPeriod) / scanPeriod;
    const scanY = -hh + 12 + scanNorm * (CAM_CARD_H - 24);
    const laserGrad = ctx.createLinearGradient(0, scanY - 18, 0, scanY + 2);
    laserGrad.addColorStop(0, 'rgba(45, 212, 191, 0)');
    laserGrad.addColorStop(1, 'rgba(94, 234, 212, 0.42)');
    ctx.fillStyle = laserGrad;
    ctx.fillRect(-hw + 3, scanY - 18, CAM_CARD_W - 6, 18);
    ctx.strokeStyle = '#ccfbf1';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(-hw + 4, scanY);
    ctx.lineTo(hw - 4, scanY);
    ctx.stroke();

    ctx.restore();

    // 2. Right: Clean Straightened Card + Single Bold Match Badge
    ctx.save();
    if (isCollect || perspFlash > 0.2) {
      ctx.shadowColor = '#2dd4bf';
      ctx.shadowBlur = 18;
    }
    drawCardArt(ctx, cardImg, RECT_X, RECT_Y, RECT_W, RECT_H);
    ctx.shadowBlur = 0;

    ctx.strokeStyle = isCollect ? '#99f6e4' : '#2dd4bf';
    ctx.lineWidth = 2.6;
    roundRect(ctx, RECT_X, RECT_Y, RECT_W, RECT_H, 9);
    ctx.stroke();
    ctx.restore();

    // Single bold readable Match Pill beneath straightened card
    const liveConf = isCollect ? 99.6 : confidence;
    const pillW = 216;
    const pillH = 42;
    const pillX = RECT_X + RECT_W / 2 - pillW / 2;
    const pillY = RECT_Y + RECT_H + 18;

    roundRect(ctx, pillX, pillY, pillW, pillH, 10);
    ctx.fillStyle = 'rgba(20, 184, 166, 0.22)';
    ctx.fill();
    ctx.strokeStyle = '#5eead4';
    ctx.lineWidth = 1.8;
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffffff';
    ctx.font = `700 15px ${SANS}`;
    ctx.fillText(
      `✓ Charizard ex · ${Math.round(liveConf)}%`,
      pillX + pillW / 2,
      pillY + pillH / 2 + 1,
    );

    if (isCollect) {
      drawSavedToast(ctx, attackElapsed, collectionCount);
    }
  }

  function triggerMove(moveIndex: number): void {
    attackStartMs = lastTimeMs;
    if (moveIndex === 0) {
      mode = 'perspective';
      targetX = CAM_CENTER_X;
      targetY = CAM_CENTER_Y;
    } else {
      mode = 'collect';
      confidence = 99.6;
      collectionCount += 1;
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
        pointerInside = false;
        return;
      }
      if (kind === 'click') {
        if (inRect(x, y, { x: RECT_X - 30, y: RECT_Y, w: RECT_W + 60, h: RECT_H + 70 })) {
          triggerMove(1);
        } else {
          triggerMove(0);
        }
        return;
      }
      if (kind === 'move' && x < 365) {
        pointerInside = true;
        const tracked = computeCardTracking((x / 365) * 480, (y / DEMO_H) * 126);
        confidence = tracked.confidence;
        targetX = Math.max(115, Math.min(265, x));
        targetY = Math.max(132, Math.min(DEMO_H - 120, y));
      }
    },
    dispose(): void {
      /* nothing to release */
    },
  };
};
