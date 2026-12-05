import {
  DEMO_H,
  DEMO_W,
  type DemoFactory,
  type DemoSurface,
  MONO,
  type PointerKind,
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

const FIELD_H = 282;
const ADD_BTN_RECT = { x: DEMO_W - 178, y: FIELD_H + 6, w: 164, h: DEMO_H - FIELD_H - 12 };

// Camera viewport (left) & Rectified output card (right)
const CAM_CENTER_X = 205;
const CAM_CENTER_Y = 142;
const CAM_CARD_W = 144;
const CAM_CARD_H = 200;

const RECT_X = 466;
const RECT_Y = 26;
const RECT_W = 132;
const RECT_H = 184;

// Normalized keypoint coordinates on the card art [u, v] in [-0.42..0.42]
const ORB_KEYPOINTS: readonly (readonly [number, number])[] = [
  [-0.32, -0.36],
  [0.26, -0.34],
  [-0.08, -0.18],
  [0.18, -0.1],
  [-0.24, 0.02],
  [0.06, 0.08],
  [0.28, 0.14],
  [-0.14, 0.24],
  [0.14, 0.3],
];

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function drawBackdrop(c: CanvasRenderingContext2D, pulse: number): void {
  // Deep Electric Cyan-Teal obsidian camera backdrop matching the Vision card foil
  const bg = c.createLinearGradient(0, 0, 0, DEMO_H);
  bg.addColorStop(0, '#07222b');
  bg.addColorStop(0.55, '#05151c');
  bg.addColorStop(1, '#030c10');
  c.fillStyle = bg;
  c.fillRect(0, 0, DEMO_W, DEMO_H);

  // Subtle cyan radial viewfinder glow
  const glow = c.createRadialGradient(
    CAM_CENTER_X,
    CAM_CENTER_Y,
    16,
    CAM_CENTER_X,
    CAM_CENTER_Y,
    270,
  );
  glow.addColorStop(0, `rgba(20, 184, 166, ${0.2 + pulse * 0.06})`);
  glow.addColorStop(0.55, 'rgba(13, 107, 122, 0.09)');
  glow.addColorStop(1, 'rgba(3, 12, 16, 0)');
  c.fillStyle = glow;
  c.fillRect(0, 0, DEMO_W, FIELD_H);

  // Calibration grid across camera region
  c.strokeStyle = 'rgba(94, 234, 212, 0.06)';
  c.lineWidth = 1;
  for (let x = 24; x < 416; x += 36) {
    c.beginPath();
    c.moveTo(x, 0);
    c.lineTo(x, FIELD_H);
    c.stroke();
  }
  for (let y = 24; y < FIELD_H; y += 36) {
    c.beginPath();
    c.moveTo(0, y);
    c.lineTo(416, y);
    c.stroke();
  }

  // Subtle divider between camera feed and rectified panel
  c.strokeStyle = 'rgba(94, 234, 212, 0.16)';
  c.lineWidth = 1;
  c.beginPath();
  c.moveTo(416, 14);
  c.lineTo(416, FIELD_H - 14);
  c.stroke();

  // Viewfinder corner reticles around camera viewport
  c.strokeStyle = 'rgba(94, 234, 212, 0.35)';
  c.lineWidth = 1.5;
  const rLen = 14;
  const reticles: ReadonlyArray<readonly [number, number, number, number]> = [
    [14, 14, 1, 1],
    [402, 14, -1, 1],
    [14, FIELD_H - 14, 1, -1],
    [402, FIELD_H - 14, -1, -1],
  ];
  for (const [rx, ry, sx, sy] of reticles) {
    c.beginPath();
    c.moveTo(rx, ry + sy * rLen);
    c.lineTo(rx, ry);
    c.lineTo(rx + sx * rLen, ry);
    c.stroke();
  }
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
  roundRect(c, x, y, w, h, 8);
  c.clip();
  if (img && img.complete && img.naturalWidth > 0) {
    c.drawImage(img, x, y, w, h);
  } else {
    // Fallback gradient card silhouette before image finishes loading (or in jsdom tests)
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

function transformPoint(
  px: number,
  py: number,
  cx: number,
  cy: number,
  rot: number,
  skewX: number,
  skewY: number,
): readonly [number, number] {
  const cos = Math.cos(rot);
  const sin = Math.sin(rot);
  // Apply skew then rotate + translate (matches ctx.translate -> ctx.rotate -> ctx.transform)
  const sx = px + skewX * py;
  const sy = skewY * px + py;
  return [cx + sx * cos - sy * sin, cy + sx * sin + sy * cos];
}

function easeOutBack(t: number): number {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
}

function drawCollectionPopup(
  c: CanvasRenderingContext2D,
  elapsedSec: number,
  collectionCount: number,
): void {
  if (elapsedSec < 0.16 || elapsedSec > 2.2) {
    return;
  }
  const enter = clamp01((elapsedSec - 0.16) / 0.24);
  const exit = elapsedSec > 1.75 ? clamp01(1 - (elapsedSec - 1.75) / 0.45) : 1;
  const scale = 0.84 + 0.16 * easeOutBack(enter);
  const alpha = Math.min(1, enter * 2.2) * exit;

  const popW = 284;
  const popH = 82;
  const cx = DEMO_W / 2;
  const cy = FIELD_H / 2 + 4;

  c.save();
  c.globalAlpha = alpha;
  c.translate(cx, cy);
  c.scale(scale, scale);

  // Soft cyan-teal elevation glow
  c.shadowColor = 'rgba(45, 212, 191, 0.5)';
  c.shadowBlur = 22;
  roundRect(c, -popW / 2, -popH / 2, popW, popH, 12);
  c.fillStyle = 'rgba(6, 28, 36, 0.96)';
  c.fill();
  c.shadowBlur = 0;

  c.strokeStyle = '#5eead4';
  c.lineWidth = 2;
  c.stroke();

  // Checkmark badge on left
  const badgeX = -popW / 2 + 34;
  c.fillStyle = 'rgba(45, 212, 191, 0.22)';
  c.beginPath();
  c.arc(badgeX, 0, 18, 0, Math.PI * 2);
  c.fill();
  c.strokeStyle = '#5eead4';
  c.lineWidth = 2;
  c.stroke();

  c.strokeStyle = '#f0fdfa';
  c.lineWidth = 2.6;
  c.lineCap = 'round';
  c.lineJoin = 'round';
  c.beginPath();
  c.moveTo(badgeX - 7, 1);
  c.lineTo(badgeX - 1.5, 6.5);
  c.lineTo(badgeX + 8.5, -5.5);
  c.stroke();

  // Pop-up text
  const textX = badgeX + 28;
  c.textAlign = 'left';
  c.textBaseline = 'alphabetic';
  c.font = `700 12px ${MONO}`;
  c.fillStyle = '#5eead4';
  c.fillText('ADDED TO COLLECTION DB', textX, -12);

  c.font = `700 16px ${MONO}`;
  c.fillStyle = '#ffffff';
  c.fillText('Charizard ex', textX, 10);

  c.font = `500 12px ${MONO}`;
  c.fillStyle = 'rgba(204, 251, 241, 0.8)';
  c.fillText(`MEW 199/165 · Entry #${collectionCount}`, textX, 27);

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
  let confidence = 98.4;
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

    // Gentle camera sway when idle, snappy lock to center during Perspective Lock
    const desiredX = isPerspective
      ? CAM_CENTER_X
      : pointerInside
        ? targetX
        : CAM_CENTER_X + Math.sin(tSec * 0.9) * 26;
    const desiredY = isPerspective
      ? CAM_CENTER_Y
      : pointerInside
        ? targetY
        : CAM_CENTER_Y + Math.cos(tSec * 0.7) * 10;

    curX += (desiredX - curX) * 0.16;
    curY += (desiredY - curY) * 0.16;

    // Perspective skew & rotation: snaps from steep angle -> 0 during Perspective Lock
    let rot: number;
    let skewX: number;
    let skewY: number;
    if (isPerspective) {
      const snap = clamp01(attackElapsed / 0.42);
      const easeOut = 1 - Math.pow(1 - snap, 3);
      const decay = 1 - easeOut;
      rot = -0.24 * decay;
      skewX = 0.2 * decay;
      skewY = -0.09 * decay;
    } else {
      const offsetNorm = (curX - CAM_CENTER_X) / 120;
      rot = offsetNorm * 0.14 + Math.sin(tSec * 0.85) * 0.04;
      skewX = -offsetNorm * 0.11;
      skewY = ((curY - CAM_CENTER_Y) / 120) * 0.07;
    }

    const pulse = 0.5 + 0.5 * Math.sin(tSec * 2.4);
    drawBackdrop(ctx, pulse);

    // 1. Compute live detected 4 corners of the card in camera space
    const hw = CAM_CARD_W / 2;
    const hh = CAM_CARD_H / 2;
    const cTL = transformPoint(-hw, -hh, curX, curY, rot, skewX, skewY);
    const cTR = transformPoint(hw, -hh, curX, curY, rot, skewX, skewY);
    const cBR = transformPoint(hw, hh, curX, curY, rot, skewX, skewY);
    const cBL = transformPoint(-hw, hh, curX, curY, rot, skewX, skewY);

    // 2. Snappy Homography Projection Rays (from tilted card corners -> rectified output)
    const perspFlash = isPerspective ? Math.pow(Math.max(0, 1 - attackElapsed / 0.75), 1.6) : 0;
    const matchFlash = isCollect ? Math.pow(Math.max(0, 1 - attackElapsed / 0.9), 1.5) : 0;
    const rayAlpha = clamp01(0.18 + perspFlash * 0.72 + matchFlash * 0.55);

    ctx.save();
    ctx.setLineDash(perspFlash > 0.25 ? [] : [5, 5]);
    ctx.strokeStyle =
      perspFlash > 0.35 ? `rgba(204, 251, 241, ${rayAlpha})` : `rgba(45, 212, 191, ${rayAlpha})`;
    ctx.lineWidth = perspFlash > 0.35 ? 2 : 1.1;
    const rayPairs: ReadonlyArray<readonly [readonly [number, number], readonly [number, number]]> =
      [
        [cTR, [RECT_X, RECT_Y]],
        [cBR, [RECT_X, RECT_Y + RECT_H]],
      ];
    for (const [from, to] of rayPairs) {
      ctx.beginPath();
      ctx.moveTo(from[0], from[1]);
      ctx.lineTo(to[0], to[1]);
      ctx.stroke();
    }
    ctx.restore();

    // 3. Draw the tilted Charizard ex card in the camera viewport
    ctx.save();
    ctx.translate(curX, curY);
    ctx.rotate(rot);
    ctx.transform(1, skewY, skewX, 1, 0, 0);

    // Soft drop shadow behind tilted card
    ctx.fillStyle = 'rgba(0, 0, 0, 0.48)';
    roundRect(ctx, -hw + 6, -hh + 10, CAM_CARD_W, CAM_CARD_H, 8);
    ctx.fill();

    drawCardArt(ctx, cardImg, -hw, -hh, CAM_CARD_W, CAM_CARD_H);

    // Subtle homography wireframe grid flash during Perspective Lock
    if (perspFlash > 0.08) {
      ctx.strokeStyle = `rgba(94, 234, 212, ${perspFlash * 0.65})`;
      ctx.lineWidth = 1;
      for (let gx = -hw + 24; gx < hw; gx += 24) {
        ctx.beginPath();
        ctx.moveTo(gx, -hh);
        ctx.lineTo(gx, hh);
        ctx.stroke();
      }
      for (let gy = -hh + 28; gy < hh; gy += 28) {
        ctx.beginPath();
        ctx.moveTo(-hw, gy);
        ctx.lineTo(hw, gy);
        ctx.stroke();
      }
    }

    // Crisp outer CV contour quad
    ctx.strokeStyle = perspFlash > 0.3 ? '#f0fdfa' : '#2dd4bf';
    ctx.lineWidth = perspFlash > 0.3 ? 2.6 : 1.8;
    roundRect(ctx, -hw, -hh, CAM_CARD_W, CAM_CARD_H, 8);
    ctx.stroke();

    // Corner lock brackets
    const bLen = 18;
    ctx.strokeStyle = perspFlash > 0.25 ? '#ffffff' : '#5eead4';
    ctx.lineWidth = 2.6;
    drawCornerBracket(ctx, -hw - 4, -hh - 4, 1, 1, bLen);
    drawCornerBracket(ctx, hw + 4, -hh - 4, -1, 1, bLen);
    drawCornerBracket(ctx, hw + 4, hh + 4, -1, -1, bLen);
    drawCornerBracket(ctx, -hw - 4, hh + 4, 1, -1, bLen);

    // Snappy CV laser scan line
    const scanPeriod = isPerspective ? 0.45 : 2.1;
    const scanNorm = (tSec % scanPeriod) / scanPeriod;
    const scanY = -hh + 10 + scanNorm * (CAM_CARD_H - 20);
    const laserGrad = ctx.createLinearGradient(0, scanY - 14, 0, scanY + 2);
    laserGrad.addColorStop(0, 'rgba(45, 212, 191, 0)');
    laserGrad.addColorStop(1, 'rgba(94, 234, 212, 0.35)');
    ctx.fillStyle = laserGrad;
    ctx.fillRect(-hw + 3, scanY - 14, CAM_CARD_W - 6, 14);
    ctx.strokeStyle = '#99f6e4';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-hw + 4, scanY);
    ctx.lineTo(hw - 4, scanY);
    ctx.stroke();

    // Crisp ORB / deep feature keypoints flashing on the card artwork
    const kpTick = Math.floor(tSec * (isCollect ? 24 : 8));
    ORB_KEYPOINTS.forEach(([ku, kv], idx) => {
      const kx = ku * CAM_CARD_W;
      const ky = kv * CAM_CARD_H;
      const activeKp = isCollect || (kpTick + idx * 3) % 5 === 0;
      if (!activeKp) {
        return;
      }
      const kpAlpha = isCollect ? clamp01(0.45 + matchFlash * 0.55) : 0.72;
      ctx.strokeStyle = isCollect
        ? `rgba(240, 253, 250, ${kpAlpha})`
        : `rgba(94, 234, 212, ${kpAlpha})`;
      ctx.lineWidth = 1.4;
      const s = isCollect ? 5.5 : 4.2;
      ctx.beginPath();
      ctx.moveTo(kx - s, ky);
      ctx.lineTo(kx + s, ky);
      ctx.moveTo(kx, ky - s);
      ctx.lineTo(kx, ky + s);
      ctx.stroke();
    });

    ctx.restore();

    // Glowing corner vertex markers in screen space
    for (const [vx, vy] of [cTL, cTR, cBR, cBL]) {
      ctx.fillStyle = perspFlash > 0.3 ? '#ffffff' : '#5eead4';
      ctx.beginPath();
      ctx.arc(vx, vy, perspFlash > 0.3 ? 4.5 : 3.2, 0, Math.PI * 2);
      ctx.fill();
    }

    // 4. Right Panel: Rectified Card Preview + Match Telemetry
    ctx.save();
    ctx.font = `600 10.5px ${MONO}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = isCollect ? '#99f6e4' : 'rgba(153, 246, 228, 0.65)';
    ctx.fillText(
      isCollect ? 'INDEXED · COLLECTION DB' : 'WARPED · RECTIFIED',
      RECT_X + RECT_W / 2,
      18,
    );

    // Rectified card glow frame
    if (isCollect || perspFlash > 0.2) {
      ctx.shadowColor = '#2dd4bf';
      ctx.shadowBlur = isCollect ? 16 : 10;
    }
    drawCardArt(ctx, cardImg, RECT_X, RECT_Y, RECT_W, RECT_H);
    ctx.shadowBlur = 0;

    ctx.strokeStyle = isCollect ? '#99f6e4' : '#2dd4bf';
    ctx.lineWidth = isCollect ? 2.4 : 1.6;
    roundRect(ctx, RECT_X, RECT_Y, RECT_W, RECT_H, 8);
    ctx.stroke();

    // Match metadata directly beneath the rectified preview
    const liveConf = isCollect ? 99.6 : confidence;
    const metaX = 434;
    const metaW = 232;
    const metaY = RECT_Y + RECT_H + 14;

    ctx.textAlign = 'left';
    ctx.font = `700 14px ${MONO}`;
    ctx.fillStyle = '#f0fdfa';
    ctx.fillText('CHARIZARD ex', metaX, metaY + 8);

    ctx.textAlign = 'right';
    ctx.font = `700 13px ${MONO}`;
    ctx.fillStyle = '#5eead4';
    ctx.fillText(`${liveConf.toFixed(1)}%`, metaX + metaW, metaY + 8);

    ctx.textAlign = 'left';
    ctx.font = `500 11.5px ${MONO}`;
    ctx.fillStyle = 'rgba(204, 251, 241, 0.72)';
    ctx.fillText('MEW 199/165 · SIR', metaX, metaY + 26);

    // Confidence bar
    const barY = metaY + 34;
    roundRect(ctx, metaX, barY, metaW, 8, 4);
    ctx.fillStyle = 'rgba(15, 118, 110, 0.28)';
    ctx.fill();
    const fillW = Math.max(12, metaW * (liveConf / 100));
    const barGrad = ctx.createLinearGradient(metaX, barY, metaX + fillW, barY);
    barGrad.addColorStop(0, '#0d9488');
    barGrad.addColorStop(1, '#5eead4');
    roundRect(ctx, metaX, barY, fillW, 8, 4);
    ctx.fillStyle = barGrad;
    ctx.fill();
    ctx.restore();

    // Pop-up toast animation when Add to Collection executes
    if (isCollect) {
      drawCollectionPopup(ctx, attackElapsed, collectionCount);
    }

    // 5. Bottom Status & Collection DB Counter Bar
    ctx.strokeStyle = 'rgba(94, 234, 212, 0.2)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(0, FIELD_H);
    ctx.lineTo(DEMO_W, FIELD_H);
    ctx.stroke();

    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#5eead4';
    ctx.font = `600 14.5px ${MONO}`;
    const footerText = isPerspective
      ? 'HOMOGRAPHY LOCK · PERSPECTIVE RECTIFIED'
      : isCollect
        ? `SAVED TO COLLECTION · #${collectionCount} INDEXED`
        : `TRACKING · keypoints + embedding (${liveConf.toFixed(1)}%)`;
    ctx.fillText(footerText, 16, FIELD_H + 26);

    // Collection DB counter / quick-add pill
    roundRect(ctx, ADD_BTN_RECT.x, ADD_BTN_RECT.y + 4, ADD_BTN_RECT.w, ADD_BTN_RECT.h - 8, 8);
    ctx.fillStyle = isCollect ? 'rgba(45, 212, 191, 0.3)' : 'rgba(19, 147, 163, 0.2)';
    ctx.fill();
    ctx.strokeStyle = isCollect ? '#99f6e4' : 'rgba(94, 234, 212, 0.55)';
    ctx.lineWidth = isCollect ? 1.8 : 1.2;
    ctx.stroke();

    ctx.fillStyle = '#f0fdfa';
    ctx.font = `700 13.5px ${MONO}`;
    ctx.textAlign = 'center';
    ctx.fillText(
      `+ DB · ${collectionCount} CARDS`,
      ADD_BTN_RECT.x + ADD_BTN_RECT.w / 2,
      FIELD_H + 26,
    );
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
        if (inRect(x, y, ADD_BTN_RECT)) {
          triggerMove(1);
        }
        return;
      }
      if (kind === 'move' && y < FIELD_H && x < 416) {
        pointerInside = true;
        const tracked = computeCardTracking((x / 416) * 480, (y / FIELD_H) * 126);
        confidence = tracked.confidence;
        targetX = Math.max(96, Math.min(320, x));
        targetY = Math.max(108, Math.min(FIELD_H - 108, y));
      }
    },
    dispose(): void {
      /* nothing to release */
    },
  };
};
