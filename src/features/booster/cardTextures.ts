import { CanvasTexture, LinearFilter, LinearMipmapLinearFilter, SRGBColorSpace } from 'three';
import type { CardRarity, CardTypeId, ProjectCardData } from '../../data/site';

export const CARD_TEX_W = 756;
export const CARD_TEX_H = 1056;

const BORDER = 28;

/** Where the live demo sits on the front face, in texture pixels (exact 2.05:1 ratio matching DEMO_W x DEMO_H). */
export const ART_RECT = { x: 46, y: 132, w: 664, h: 324 } as const;

export interface TexRect {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

/** Hitboxes for Move 0 and Move 1 on the card front, in texture pixels. */
export const MOVE_HIT_RECTS: readonly [TexRect, TexRect] = [
  { x: 46, y: 536, w: CARD_TEX_W - 92, h: 162 },
  { x: 46, y: 716, w: CARD_TEX_W - 92, h: 162 },
];

const MONO = '"JetBrains Mono", ui-monospace, monospace';
const SANS = '"Space Grotesk", ui-sans-serif, system-ui, sans-serif';

interface CardTypeTheme {
  readonly bgTop: string;
  readonly bgMid: string;
  readonly bgBottom: string;
  readonly ultraTop: string;
  readonly ultraMid: string;
  readonly ultraBottom: string;
  readonly glow: string;
  readonly orbLight: string;
  readonly orbDark: string;
  readonly accent: string;
}

const CARD_TYPE_THEMES: Record<CardTypeId, CardTypeTheme> = {
  neural: {
    bgTop: '#4c2889',
    bgMid: '#6b34b5',
    bgBottom: '#331960',
    ultraTop: '#26104a',
    ultraMid: '#5821a3',
    ultraBottom: '#140826',
    glow: 'rgba(192, 132, 252, 0.34)',
    orbLight: '#d8b4fe',
    orbDark: '#7e22ce',
    accent: '#e9d5ff',
  },
  vision: {
    bgTop: '#0d6b7a',
    bgMid: '#1393a3',
    bgBottom: '#094554',
    ultraTop: '#06333e',
    ultraMid: '#0f7485',
    ultraBottom: '#041a21',
    glow: 'rgba(94, 234, 212, 0.32)',
    orbLight: '#99f6e4',
    orbDark: '#0f766e',
    accent: '#ccfbf1',
  },
  robotics: {
    bgTop: '#9c3614',
    bgMid: '#d45a1e',
    bgBottom: '#6a220c',
    ultraTop: '#3c1306',
    ultraMid: '#9a3412',
    ultraBottom: '#1c0803',
    glow: 'rgba(253, 186, 116, 0.34)',
    orbLight: '#fed7aa',
    orbDark: '#c2410c',
    accent: '#ffedd5',
  },
  systems: {
    bgTop: '#0f6c4a',
    bgMid: '#169666',
    bgBottom: '#0a4832',
    ultraTop: '#062c1f',
    ultraMid: '#0e7450',
    ultraBottom: '#041812',
    glow: 'rgba(110, 231, 183, 0.32)',
    orbLight: '#a7f3d0',
    orbDark: '#047857',
    accent: '#d1fae5',
  },
};

export interface CardTextures {
  readonly front: CanvasTexture;
  readonly back: CanvasTexture;
  setMoveState(hovered: number, active: number): void;
  redraw(): void;
  dispose(): void;
}

export interface CardPbrMaps {
  readonly roughnessMap: CanvasTexture;
  readonly metalnessMap: CanvasTexture;
  readonly normalMap: CanvasTexture;
  dispose(): void;
}

function roundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  lineHeight: number,
  maxLines: number,
): number {
  const words = text.split(' ');
  let line = '';
  let lines = 0;
  let cursorY = y;
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && line) {
      ctx.fillText(line, x, cursorY);
      cursorY += lineHeight;
      lines += 1;
      line = word;
      if (lines >= maxLines) {
        return cursorY;
      }
    } else {
      line = test;
    }
  }
  if (line && lines < maxLines) {
    ctx.fillText(line, x, cursorY);
    cursorY += lineHeight;
  }
  return cursorY;
}

function fitSingleLine(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  if (ctx.measureText(text).width <= maxWidth) {
    return text;
  }
  let cut = text.length;
  while (cut > 4 && ctx.measureText(`${text.slice(0, cut)}…`).width > maxWidth) {
    cut -= 1;
  }
  return `${text.slice(0, cut)}…`;
}

function drawTypeGlyph(
  ctx: CanvasRenderingContext2D,
  type: CardTypeId,
  cx: number,
  cy: number,
  r: number,
): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = '#ffffff';
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if (type === 'neural') {
    const p0: readonly [number, number] = [0, -r * 0.56];
    const p1: readonly [number, number] = [-r * 0.52, r * 0.4];
    const p2: readonly [number, number] = [r * 0.52, r * 0.4];
    ctx.lineWidth = Math.max(1.5, r * 0.13);
    ctx.beginPath();
    ctx.moveTo(p0[0], p0[1]);
    ctx.lineTo(p1[0], p1[1]);
    ctx.lineTo(p2[0], p2[1]);
    ctx.closePath();
    ctx.stroke();
    for (const [px, py] of [p0, p1, p2]) {
      ctx.beginPath();
      ctx.arc(px, py, r * 0.2, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (type === 'vision') {
    ctx.lineWidth = Math.max(1.5, r * 0.14);
    ctx.beginPath();
    ctx.moveTo(-r * 0.66, 0);
    ctx.quadraticCurveTo(0, -r * 0.64, r * 0.66, 0);
    ctx.quadraticCurveTo(0, r * 0.64, -r * 0.66, 0);
    ctx.closePath();
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.24, 0, Math.PI * 2);
    ctx.fill();
  } else if (type === 'robotics') {
    ctx.lineWidth = Math.max(1.6, r * 0.16);
    for (let i = 0; i < 6; i += 1) {
      const a = (i * Math.PI) / 3;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * r * 0.34, Math.sin(a) * r * 0.34);
      ctx.lineTo(Math.cos(a) * r * 0.66, Math.sin(a) * r * 0.66);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.36, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(0, 0, 0, 0.38)';
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.15, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.lineWidth = Math.max(1.5, r * 0.13);
    ctx.beginPath();
    for (let i = 0; i < 6; i += 1) {
      const a = (i * Math.PI) / 3 - Math.PI / 6;
      const px = Math.cos(a) * r * 0.62;
      const py = Math.sin(a) * r * 0.62;
      if (i === 0) {
        ctx.moveTo(px, py);
      } else {
        ctx.lineTo(px, py);
      }
    }
    ctx.closePath();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-r * 0.2, -r * 0.24);
    ctx.lineTo(r * 0.12, 0);
    ctx.lineTo(-r * 0.2, r * 0.24);
    ctx.stroke();
  }

  ctx.restore();
}

function drawTypeEmblem(
  ctx: CanvasRenderingContext2D,
  type: CardTypeId,
  cx: number,
  cy: number,
  r: number,
  rarity: CardRarity,
): void {
  const theme = CARD_TYPE_THEMES[type];
  ctx.save();

  ctx.fillStyle = 'rgba(0, 0, 0, 0.32)';
  ctx.beginPath();
  ctx.arc(cx, cy + r * 0.08, r + 1.5, 0, Math.PI * 2);
  ctx.fill();

  const orb = ctx.createRadialGradient(cx - r * 0.32, cy - r * 0.34, r * 0.1, cx, cy, r);
  orb.addColorStop(0, theme.orbLight);
  orb.addColorStop(0.55, theme.bgMid);
  orb.addColorStop(1, theme.orbDark);
  ctx.fillStyle = orb;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle =
    rarity === 'ultra-rare'
      ? '#fef08a'
      : rarity === 'rare'
        ? 'rgba(241, 245, 249, 0.92)'
        : 'rgba(226, 232, 240, 0.65)';
  ctx.lineWidth = Math.max(1.5, r * (rarity === 'ultra-rare' ? 0.12 : 0.1));
  ctx.stroke();

  drawTypeGlyph(ctx, type, cx, cy, r);
  ctx.restore();
}

function drawStarGlint(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  color: string,
): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, -r);
  ctx.quadraticCurveTo(r * 0.16, -r * 0.16, r, 0);
  ctx.quadraticCurveTo(r * 0.16, r * 0.16, 0, r);
  ctx.quadraticCurveTo(-r * 0.16, r * 0.16, -r, 0);
  ctx.quadraticCurveTo(-r * 0.16, -r * 0.16, 0, -r);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function paintCardBorderAndPlate(
  ctx: CanvasRenderingContext2D,
  type: CardTypeId,
  rarity: CardRarity,
): void {
  const w = CARD_TEX_W;
  const h = CARD_TEX_H;
  const theme = CARD_TYPE_THEMES[type];
  ctx.save();

  // 1. Rarity-tiered outer TCG border
  const borderGrad = ctx.createLinearGradient(0, 0, w, h);
  if (rarity === 'ultra-rare') {
    // Forged champagne gold & brushed bronze-gold collector border
    borderGrad.addColorStop(0, '#fff4c2');
    borderGrad.addColorStop(0.2, '#c89a38');
    borderGrad.addColorStop(0.45, '#fef3c7');
    borderGrad.addColorStop(0.68, '#a6761f');
    borderGrad.addColorStop(0.88, '#f8dd82');
    borderGrad.addColorStop(1, '#c99732');
  } else if (rarity === 'rare') {
    // Bright gleaming brushed platinum/silver border
    borderGrad.addColorStop(0, '#eef4f8');
    borderGrad.addColorStop(0.22, '#9eb0be');
    borderGrad.addColorStop(0.48, '#f6fafe');
    borderGrad.addColorStop(0.74, '#92a3b1');
    borderGrad.addColorStop(1, '#dce6ee');
  } else {
    // Common: clean satin-matte slate cardstock border
    borderGrad.addColorStop(0, '#a9b5bf');
    borderGrad.addColorStop(0.5, '#8c99a5');
    borderGrad.addColorStop(1, '#9ca8b4');
  }
  ctx.fillStyle = borderGrad;
  ctx.fillRect(0, 0, w, h);

  // Border surface grain (diagonal etched gold for Ultra, brushed silver for Rare, light stock for Common)
  if (rarity === 'ultra-rare') {
    ctx.strokeStyle = 'rgba(255, 250, 220, 0.18)';
    ctx.lineWidth = 1.2;
    for (let d = -h; d < w + h; d += 14) {
      ctx.beginPath();
      ctx.moveTo(d, 0);
      ctx.lineTo(d + h, h);
      ctx.stroke();
    }
  } else if (rarity === 'rare') {
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
    ctx.lineWidth = 1;
    for (let y = 2; y < h; y += 5) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }
  }

  // Dark bevel seam around the inner plate
  roundRectPath(ctx, BORDER - 2, BORDER - 2, w - (BORDER - 2) * 2, h - (BORDER - 2) * 2, 20);
  ctx.strokeStyle = rarity === 'ultra-rare' ? 'rgba(28, 18, 6, 0.72)' : 'rgba(15, 23, 30, 0.55)';
  ctx.lineWidth = 3;
  ctx.stroke();

  // 2. Inner card plate
  const plateGrad = ctx.createLinearGradient(BORDER, BORDER, w - BORDER, h - BORDER);
  if (rarity === 'ultra-rare') {
    plateGrad.addColorStop(0, theme.ultraTop);
    plateGrad.addColorStop(0.46, theme.ultraMid);
    plateGrad.addColorStop(1, theme.ultraBottom);
  } else {
    plateGrad.addColorStop(0, theme.bgTop);
    plateGrad.addColorStop(0.48, theme.bgMid);
    plateGrad.addColorStop(1, theme.bgBottom);
  }
  ctx.fillStyle = plateGrad;
  roundRectPath(ctx, BORDER, BORDER, w - BORDER * 2, h - BORDER * 2, 18);
  ctx.fill();

  ctx.save();
  roundRectPath(ctx, BORDER, BORDER, w - BORDER * 2, h - BORDER * 2, 18);
  ctx.clip();

  // Radial depth glow
  const radial = ctx.createRadialGradient(w * 0.5, h * 0.3, 30, w * 0.5, h * 0.32, w * 0.7);
  if (rarity === 'ultra-rare') {
    radial.addColorStop(0, 'rgba(254, 240, 138, 0.24)');
    radial.addColorStop(0.35, theme.glow);
    radial.addColorStop(0.75, 'rgba(45, 212, 191, 0.08)');
    radial.addColorStop(1, 'rgba(0, 0, 0, 0.38)');
  } else if (rarity === 'rare') {
    radial.addColorStop(0, theme.glow);
    radial.addColorStop(0.65, 'rgba(255, 255, 255, 0.05)');
    radial.addColorStop(1, 'rgba(0, 0, 0, 0.24)');
  } else {
    radial.addColorStop(0, 'rgba(255, 255, 255, 0.09)');
    radial.addColorStop(1, 'rgba(0, 0, 0, 0.26)');
  }
  ctx.fillStyle = radial;
  ctx.fillRect(BORDER, BORDER, w - BORDER * 2, h - BORDER * 2);

  // Foil pattern strictly differentiated by tier
  if (rarity === 'rare') {
    // Crisp diagonal holo foil micro-stripes
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.055)';
    ctx.lineWidth = 1.6;
    for (let d = -h; d < w + h; d += 20) {
      ctx.beginPath();
      ctx.moveTo(d, 0);
      ctx.lineTo(d + h, h);
      ctx.stroke();
    }
    // Corner silver filigree ticks
    ctx.strokeStyle = 'rgba(241, 245, 249, 0.36)';
    ctx.lineWidth = 2;
    const inset = BORDER + 12;
    const tick = 18;
    const corners: ReadonlyArray<readonly [number, number, number, number]> = [
      [inset, inset, 1, 1],
      [w - inset, inset, -1, 1],
      [inset, h - inset, 1, -1],
      [w - inset, h - inset, -1, -1],
    ];
    for (const [bx, by, sx, sy] of corners) {
      ctx.beginPath();
      ctx.moveTo(bx, by + sy * tick);
      ctx.lineTo(bx, by);
      ctx.lineTo(bx + sx * tick, by);
      ctx.stroke();
    }
  } else if (rarity === 'ultra-rare') {
    // Etched cross-diagonal prismatic foil rays + concentric watermark rings + starlight glints
    ctx.strokeStyle = 'rgba(254, 240, 138, 0.075)';
    ctx.lineWidth = 1.4;
    for (let d = -h; d < w + h; d += 18) {
      ctx.beginPath();
      ctx.moveTo(d, 0);
      ctx.lineTo(d + h, h);
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(94, 234, 212, 0.055)';
    ctx.lineWidth = 1.2;
    for (let d = -h; d < w + h; d += 26) {
      ctx.beginPath();
      ctx.moveTo(d + h, 0);
      ctx.lineTo(d, h);
      ctx.stroke();
    }
    // Etched concentric guilloché arcs radiating behind the art window
    ctx.strokeStyle = 'rgba(254, 240, 138, 0.08)';
    ctx.lineWidth = 1.3;
    for (let rad = 110; rad <= 520; rad += 38) {
      ctx.beginPath();
      ctx.arc(w / 2, 310, rad, 0, Math.PI * 2);
      ctx.stroke();
    }
    // Starlight glints on the plate
    const glints: ReadonlyArray<readonly [number, number, number]> = [
      [88, 540, 11],
      [668, 520, 13],
      [648, 875, 10],
      [104, 898, 9],
      [386, 514, 8],
    ];
    for (const [gx, gy, gr] of glints) {
      drawStarGlint(ctx, gx, gy, gr, 'rgba(254, 243, 199, 0.42)');
    }
    // Inner gilded double frame hairline
    ctx.strokeStyle = 'rgba(254, 240, 138, 0.52)';
    ctx.lineWidth = 2;
    roundRectPath(ctx, BORDER + 10, BORDER + 10, w - (BORDER + 10) * 2, h - (BORDER + 10) * 2, 13);
    ctx.stroke();
  }

  // Subtle architectural grid (clean & universal across all cards)
  ctx.strokeStyle =
    rarity === 'common' ? 'rgba(255, 255, 255, 0.024)' : 'rgba(255, 255, 255, 0.032)';
  ctx.lineWidth = 1;
  for (let x = BORDER; x < w - BORDER; x += 36) {
    ctx.beginPath();
    ctx.moveTo(x, BORDER);
    ctx.lineTo(x, h - BORDER);
    ctx.stroke();
  }
  for (let y = BORDER; y < h - BORDER; y += 36) {
    ctx.beginPath();
    ctx.moveTo(BORDER, y);
    ctx.lineTo(w - BORDER, y);
    ctx.stroke();
  }

  // Inner specular bevel highlight
  ctx.strokeStyle =
    rarity === 'ultra-rare'
      ? 'rgba(254, 240, 138, 0.55)'
      : rarity === 'rare'
        ? 'rgba(255, 255, 255, 0.28)'
        : 'rgba(255, 255, 255, 0.14)';
  ctx.lineWidth = rarity === 'ultra-rare' ? 2.6 : 2;
  roundRectPath(ctx, BORDER + 1, BORDER + 1, w - (BORDER + 1) * 2, h - (BORDER + 1) * 2, 17);
  ctx.stroke();

  ctx.restore();
  ctx.restore();
}

function parseCollectionSerial(
  card: ProjectCardData,
  fallbackIndex: number,
  total: number,
): string {
  const num = Number.parseInt(card.number.replaceAll('#', ''), 10);
  const idx = Number.isFinite(num) && num > 0 ? num : fallbackIndex + 1;
  return `${String(idx).padStart(2, '0')}/${String(total).padStart(2, '0')}`;
}

function drawFront(
  ctx: CanvasRenderingContext2D,
  card: ProjectCardData,
  index: number,
  total: number,
  logo: HTMLImageElement | null,
  hoveredMove: number,
  activeMove: number,
): void {
  const rarity = card.rarity;
  const theme = CARD_TYPE_THEMES[card.cardType];
  paintCardBorderAndPlate(ctx, card.cardType, rarity);

  const innerL = 52;
  const innerR = CARD_TEX_W - 52;
  const serial = parseCollectionSerial(card, index, total);

  // --- 1. Single-row header: [STAGE] Card Name        HP XXX (◎) ---
  const headerBaseline = 94;

  ctx.font = `700 14px ${MONO}`;
  const stageText = rarity === 'ultra-rare' ? `★ ${card.stage}` : card.stage;
  const stageW = ctx.measureText(stageText).width + 20;
  const stageGrad = ctx.createLinearGradient(innerL, 68, innerL, 98);
  if (rarity === 'ultra-rare') {
    stageGrad.addColorStop(0, '#fef08a');
    stageGrad.addColorStop(1, '#ca8a04');
  } else if (rarity === 'rare') {
    stageGrad.addColorStop(0, '#f8fafc');
    stageGrad.addColorStop(1, '#b6c2cc');
  } else {
    stageGrad.addColorStop(0, '#dce4eb');
    stageGrad.addColorStop(1, '#aebac4');
  }
  ctx.fillStyle = stageGrad;
  roundRectPath(ctx, innerL, 70, stageW, 28, 6);
  ctx.fill();
  ctx.strokeStyle = rarity === 'ultra-rare' ? 'rgba(67, 20, 7, 0.55)' : 'rgba(15, 23, 30, 0.35)';
  ctx.lineWidth = 1.2;
  ctx.stroke();

  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';
  ctx.fillStyle = '#0f171e';
  ctx.fillText(stageText, innerL + 10, 89);

  // Right-side Energy Emblem + HP stat
  const orbR = 22;
  const orbCx = innerR - orbR;
  const orbCy = 82;
  drawTypeEmblem(ctx, card.cardType, orbCx, orbCy, orbR, rarity);

  const hpText = String(card.hp);
  ctx.textAlign = 'right';
  ctx.font = `700 34px ${SANS}`;
  const statRight = orbCx - orbR - 12;
  ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
  ctx.fillText(hpText, statRight, headerBaseline + 2);
  ctx.fillStyle = rarity === 'ultra-rare' ? '#fef9c3' : '#ffffff';
  ctx.fillText(hpText, statRight, headerBaseline);
  const hpValW = ctx.measureText(hpText).width;

  ctx.fillStyle = rarity === 'ultra-rare' ? '#fde047' : theme.accent;
  ctx.font = `700 15px ${SANS}`;
  ctx.fillText('HP', statRight - hpValW - 5, headerBaseline - 1);
  const hpLabelW = ctx.measureText('HP').width;

  // Card Name
  const nameX = innerL + stageW + 14;
  const maxNameW = Math.max(120, statRight - hpValW - hpLabelW - 22 - nameX);
  ctx.textAlign = 'left';
  ctx.font = `700 35px ${SANS}`;
  const fittedName = fitSingleLine(ctx, card.cardName, maxNameW);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.38)';
  ctx.fillText(fittedName, nameX, headerBaseline + 2);
  ctx.fillStyle = rarity === 'ultra-rare' ? '#fffbeb' : '#ffffff';
  ctx.fillText(fittedName, nameX, headerBaseline);

  // --- 2. Rarity-Tiered Art / Live Demo Window Bezel ---
  const framePad = rarity === 'ultra-rare' ? 8 : 7;
  const frameGrad = ctx.createLinearGradient(
    ART_RECT.x - framePad,
    ART_RECT.y - framePad,
    ART_RECT.x + ART_RECT.w + framePad,
    ART_RECT.y + ART_RECT.h + framePad,
  );
  if (rarity === 'ultra-rare') {
    frameGrad.addColorStop(0, '#fef08a');
    frameGrad.addColorStop(0.32, '#b45309');
    frameGrad.addColorStop(0.55, '#fef9c3');
    frameGrad.addColorStop(0.82, '#ca8a04');
    frameGrad.addColorStop(1, '#fde68a');
  } else if (rarity === 'rare') {
    frameGrad.addColorStop(0, '#f4f8fb');
    frameGrad.addColorStop(0.5, '#96a5b2');
    frameGrad.addColorStop(1, '#e2eaf0');
  } else {
    frameGrad.addColorStop(0, '#b5c1cb');
    frameGrad.addColorStop(0.5, '#6b7884');
    frameGrad.addColorStop(1, '#98a6b2');
  }

  ctx.fillStyle = 'rgba(0, 0, 0, 0.36)';
  roundRectPath(
    ctx,
    ART_RECT.x - framePad,
    ART_RECT.y - framePad + 4,
    ART_RECT.w + framePad * 2,
    ART_RECT.h + framePad * 2,
    12,
  );
  ctx.fill();

  ctx.fillStyle = frameGrad;
  roundRectPath(
    ctx,
    ART_RECT.x - framePad,
    ART_RECT.y - framePad,
    ART_RECT.w + framePad * 2,
    ART_RECT.h + framePad * 2,
    12,
  );
  ctx.fill();

  // Dark inner recess behind live demo canvas
  ctx.fillStyle = '#070a0d';
  roundRectPath(ctx, ART_RECT.x - 1, ART_RECT.y - 1, ART_RECT.w + 2, ART_RECT.h + 2, 7);
  ctx.fill();

  // --- 3. Dex / Spec Strip ---
  const stripY = ART_RECT.y + ART_RECT.h + 18;
  const stripH = 28;
  const stripGrad = ctx.createLinearGradient(ART_RECT.x, stripY, ART_RECT.x + ART_RECT.w, stripY);
  if (rarity === 'ultra-rare') {
    stripGrad.addColorStop(0, '#1f1609');
    stripGrad.addColorStop(0.5, '#33230d');
    stripGrad.addColorStop(1, '#1f1609');
  } else if (rarity === 'rare') {
    stripGrad.addColorStop(0, '#b5c2cc');
    stripGrad.addColorStop(0.5, '#eff4f8');
    stripGrad.addColorStop(1, '#aebbc6');
  } else {
    stripGrad.addColorStop(0, '#9faab4');
    stripGrad.addColorStop(0.5, '#cbd4dc');
    stripGrad.addColorStop(1, '#98a4ae');
  }
  ctx.fillStyle = stripGrad;
  roundRectPath(ctx, ART_RECT.x + 8, stripY, ART_RECT.w - 16, stripH, 5);
  ctx.fill();
  ctx.strokeStyle = rarity === 'ultra-rare' ? 'rgba(253, 224, 71, 0.7)' : 'rgba(15, 23, 30, 0.3)';
  ctx.lineWidth = rarity === 'ultra-rare' ? 1.4 : 1;
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.fillStyle = rarity === 'ultra-rare' ? '#fef3c7' : '#111920';
  ctx.font = `600 15px ${MONO}`;
  ctx.fillText(
    `NO. ${serial}  ·  ${card.category}  ·  ${card.period}`,
    CARD_TEX_W / 2,
    stripY + 19,
  );

  // --- 4. Moves Area ---
  const movesTop = stripY + stripH + 34;
  const movesToDraw = card.moves.slice(0, 2);
  const movePadX = innerL + 8;
  const moveRightX = innerR - 8;
  const slotStep = 180;

  // Subtle dark scrim under moves on Ultra Rare cards so foil glints never dim text legibility
  if (rarity === 'ultra-rare') {
    roundRectPath(ctx, innerL - 4, stripY + stripH + 16, innerR - innerL + 8, 378, 14);
    ctx.fillStyle = 'rgba(8, 10, 14, 0.28)';
    ctx.fill();
  }

  movesToDraw.forEach((move, idx) => {
    const titleY = movesTop + 34 + idx * slotStep;
    const hitRect = MOVE_HIT_RECTS[idx];
    const isActive = idx === activeMove;
    const isHovered = idx === hoveredMove;

    if (idx > 0 && activeMove < 0 && hoveredMove < 0) {
      ctx.strokeStyle =
        rarity === 'ultra-rare' ? 'rgba(254, 240, 138, 0.28)' : 'rgba(255, 255, 255, 0.22)';
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      ctx.moveTo(movePadX, titleY - 62);
      ctx.lineTo(moveRightX, titleY - 62);
      ctx.stroke();
    }

    if (hitRect && (isActive || isHovered)) {
      ctx.save();
      roundRectPath(ctx, hitRect.x, hitRect.y, hitRect.w, hitRect.h, 14);
      ctx.fillStyle = isActive
        ? rarity === 'ultra-rare'
          ? 'rgba(254, 240, 138, 0.18)'
          : 'rgba(255, 255, 255, 0.16)'
        : 'rgba(255, 255, 255, 0.08)';
      ctx.fill();
      ctx.strokeStyle = isActive
        ? rarity === 'ultra-rare'
          ? '#fde047'
          : theme.accent
        : 'rgba(255, 255, 255, 0.42)';
      ctx.lineWidth = isActive ? 2.5 : 1.5;
      ctx.stroke();

      if (isActive) {
        roundRectPath(ctx, hitRect.x + 3, hitRect.y + 14, 5, hitRect.h - 28, 3);
        ctx.fillStyle = rarity === 'ultra-rare' ? '#fde047' : theme.orbLight;
        ctx.fill();
      }
      ctx.restore();
    }

    const pipR = 13;
    const pipCount = Math.max(1, Math.min(3, move.cost));
    for (let p = 0; p < pipCount; p += 1) {
      drawTypeEmblem(
        ctx,
        card.cardType,
        movePadX + pipR + p * (pipR * 2 + 8),
        titleY - 10,
        pipR,
        rarity,
      );
    }

    ctx.textAlign = 'right';
    ctx.font = `700 32px ${SANS}`;
    ctx.fillStyle = 'rgba(0, 0, 0, 0.34)';
    ctx.fillText(move.damage, moveRightX, titleY + 2);
    ctx.fillStyle = rarity === 'ultra-rare' ? '#fef08a' : '#ffffff';
    ctx.fillText(move.damage, moveRightX, titleY);
    const dmgW = ctx.measureText(move.damage).width + 18;

    const nameOffsetX = movePadX + pipCount * (pipR * 2 + 8) + 14;
    const maxMoveNameW = Math.max(120, moveRightX - dmgW - nameOffsetX);
    ctx.textAlign = 'left';
    ctx.font = `700 30px ${SANS}`;
    const fittedMove = fitSingleLine(ctx, move.name, maxMoveNameW);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.32)';
    ctx.fillText(fittedMove, nameOffsetX, titleY + 2);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(fittedMove, nameOffsetX, titleY);

    ctx.font = `400 22px ${SANS}`;
    ctx.fillStyle = 'rgba(248, 250, 252, 0.9)';
    wrapText(ctx, move.description, movePadX, titleY + 42, moveRightX - movePadX, 30, 2);
  });

  // --- 5. Bottom Set Bar with Tiered Rarity Stamp ---
  const footerRuleY = 936;
  ctx.strokeStyle =
    rarity === 'ultra-rare' ? 'rgba(254, 240, 138, 0.42)' : 'rgba(255, 255, 255, 0.26)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(innerL, footerRuleY);
  ctx.lineTo(innerR, footerRuleY);
  ctx.stroke();

  if (logo && logo.complete && logo.naturalWidth > 0) {
    ctx.drawImage(logo, innerL, 954, 28, 28);
  }
  ctx.textAlign = 'left';
  ctx.fillStyle = 'rgba(241, 245, 249, 0.86)';
  ctx.font = `600 18px ${MONO}`;
  ctx.fillText('K-NODE · S01', innerL + 38, 975);

  ctx.textAlign = 'right';
  ctx.font = `700 18px ${MONO}`;
  if (rarity === 'ultra-rare') {
    ctx.fillStyle = '#fde047';
    ctx.fillText(`${serial}  ★★★ ULTRA`, innerR, 975);
  } else if (rarity === 'rare') {
    ctx.fillStyle = theme.accent;
    ctx.fillText(`${serial}  ◆ RARE`, innerR, 975);
  } else {
    ctx.fillStyle = 'rgba(226, 232, 240, 0.78)';
    ctx.fillText(`${serial}  ● COMMON`, innerR, 975);
  }
}

function drawBack(ctx: CanvasRenderingContext2D, logo: HTMLImageElement | null): void {
  const w = CARD_TEX_W;
  const h = CARD_TEX_H;
  const cx = w / 2;
  const cy = h / 2;

  ctx.save();

  const silver = ctx.createLinearGradient(0, 0, w, h);
  silver.addColorStop(0, '#dfe6ec');
  silver.addColorStop(0.22, '#a3b1bc');
  silver.addColorStop(0.48, '#eef3f7');
  silver.addColorStop(0.74, '#98a6b2');
  silver.addColorStop(1, '#d4dde5');
  ctx.fillStyle = silver;
  ctx.fillRect(0, 0, w, h);

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.09)';
  ctx.lineWidth = 1;
  for (let y = 2; y < h; y += 6) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }

  roundRectPath(ctx, BORDER - 2, BORDER - 2, w - (BORDER - 2) * 2, h - (BORDER - 2) * 2, 20);
  ctx.strokeStyle = 'rgba(15, 23, 30, 0.55)';
  ctx.lineWidth = 3;
  ctx.stroke();

  const plateGrad = ctx.createLinearGradient(BORDER, BORDER, w - BORDER, h - BORDER);
  plateGrad.addColorStop(0, '#0b1924');
  plateGrad.addColorStop(0.5, '#102938');
  plateGrad.addColorStop(1, '#08131c');
  ctx.fillStyle = plateGrad;
  roundRectPath(ctx, BORDER, BORDER, w - BORDER * 2, h - BORDER * 2, 18);
  ctx.fill();

  ctx.save();
  roundRectPath(ctx, BORDER, BORDER, w - BORDER * 2, h - BORDER * 2, 18);
  ctx.clip();

  const burst = ctx.createRadialGradient(cx, cy, 24, cx, cy, w * 0.62);
  burst.addColorStop(0, 'rgba(45, 212, 191, 0.32)');
  burst.addColorStop(0.42, 'rgba(20, 184, 166, 0.12)');
  burst.addColorStop(1, 'rgba(7, 13, 19, 0)');
  ctx.fillStyle = burst;
  ctx.fillRect(BORDER, BORDER, w - BORDER * 2, h - BORDER * 2);

  ctx.save();
  ctx.translate(cx, cy);
  ctx.strokeStyle = 'rgba(45, 212, 191, 0.06)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 24; i += 1) {
    const a = (i * Math.PI) / 12;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * 124, Math.sin(a) * 124);
    ctx.lineTo(Math.cos(a) * 560, Math.sin(a) * 560);
    ctx.stroke();
  }
  ctx.restore();

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.028)';
  ctx.lineWidth = 1.5;
  for (let d = -h; d < w + h; d += 22) {
    ctx.beginPath();
    ctx.moveTo(d, 0);
    ctx.lineTo(d + h, h);
    ctx.stroke();
  }

  ctx.strokeStyle = 'rgba(45, 212, 191, 0.55)';
  ctx.lineWidth = 2.5;
  roundRectPath(ctx, BORDER + 18, BORDER + 18, w - (BORDER + 18) * 2, h - (BORDER + 18) * 2, 14);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(226, 232, 240, 0.22)';
  ctx.lineWidth = 1.5;
  roundRectPath(ctx, BORDER + 30, BORDER + 30, w - (BORDER + 30) * 2, h - (BORDER + 30) * 2, 10);
  ctx.stroke();

  const cInset = BORDER + 36;
  const cTick = 26;
  ctx.strokeStyle = '#2dd4bf';
  ctx.lineWidth = 3;
  const corners: ReadonlyArray<readonly [number, number, number, number]> = [
    [cInset, cInset, 1, 1],
    [w - cInset, cInset, -1, 1],
    [cInset, h - cInset, 1, -1],
    [w - cInset, h - cInset, -1, -1],
  ];
  for (const [bx, by, sx, sy] of corners) {
    ctx.beginPath();
    ctx.moveTo(bx, by + sy * cTick);
    ctx.lineTo(bx, by);
    ctx.lineTo(bx + sx * cTick, by);
    ctx.stroke();
  }

  ctx.strokeStyle = 'rgba(45, 212, 191, 0.18)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(cx, cy, 224, 0, Math.PI * 2);
  ctx.stroke();

  ctx.save();
  ctx.setLineDash([8, 10]);
  ctx.strokeStyle = 'rgba(226, 232, 240, 0.28)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(cx, cy, 178, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  const medGrad = ctx.createRadialGradient(cx - 24, cy - 28, 12, cx, cy, 130);
  medGrad.addColorStop(0, '#162833');
  medGrad.addColorStop(0.7, '#0b141b');
  medGrad.addColorStop(1, '#070c10');
  ctx.fillStyle = medGrad;
  ctx.beginPath();
  ctx.arc(cx, cy, 130, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = 'rgba(226, 232, 240, 0.72)';
  ctx.lineWidth = 4;
  ctx.stroke();

  ctx.strokeStyle = '#2dd4bf';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(cx, cy, 114, 0, Math.PI * 2);
  ctx.stroke();

  if (logo && logo.complete && logo.naturalWidth > 0) {
    ctx.drawImage(logo, cx - 72, cy - 72, 144, 144);
  } else {
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#f1f4f5';
    ctx.font = `700 84px ${SANS}`;
    ctx.fillText('K', cx, cy + 4);
  }

  const drawWordmark = (): void => {
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = '#f1f4f5';
    ctx.font = `700 32px ${SANS}`;
    ctx.fillText('K-NODE', cx, 132);
    ctx.fillStyle = '#2dd4bf';
    ctx.font = `600 15px ${MONO}`;
    ctx.fillText('SERIES 01 · COLLECTOR DECK', cx, 162);
  };

  drawWordmark();
  ctx.save();
  ctx.translate(w, h);
  ctx.rotate(Math.PI);
  drawWordmark();
  ctx.restore();

  ctx.restore();
  ctx.restore();
}

/**
 * Rarity-differentiated PBR maps:
 * - common: smooth matte cardstock with subtle satin border
 * - rare: brushed platinum border + satin foil inner plate with diagonal micro-grooves
 * - ultra-rare: mirror-brushed gold border + physically etched guilloché holographic relief
 */
export function createCardPbrMaps(
  compact = false,
  includeArtWindow = true,
  rarity: CardRarity = 'rare',
): CardPbrMaps {
  const w = compact ? 256 : 384;
  const h = compact ? 358 : 536;
  const sx = w / CARD_TEX_W;
  const sy = h / CARD_TEX_H;
  const bX = BORDER * sx;
  const bY = BORDER * sy;

  const roughBorder = rarity === 'ultra-rare' ? 48 : rarity === 'rare' ? 58 : 116;
  const roughPlate = rarity === 'ultra-rare' ? 98 : rarity === 'rare' ? 118 : 172;
  const metalBorder = rarity === 'ultra-rare' ? 242 : rarity === 'rare' ? 232 : 88;
  // Keep inner card plate satin/dielectric so ink colors and move typography stay vibrant and crisp
  const metalPlate = rarity === 'ultra-rare' ? 74 : rarity === 'rare' ? 56 : 24;

  // 1. Roughness map
  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = w;
  roughCanvas.height = h;
  const rCtx = roughCanvas.getContext('2d');
  if (rCtx) {
    rCtx.fillStyle = `rgb(${roughBorder}, ${roughBorder}, ${roughBorder})`;
    rCtx.fillRect(0, 0, w, h);

    rCtx.fillStyle = `rgb(${roughPlate}, ${roughPlate}, ${roughPlate})`;
    roundRectPath(rCtx, bX, bY, w - bX * 2, h - bY * 2, 10);
    rCtx.fill();

    if (rarity === 'ultra-rare') {
      // Subtle satin diagonal micro-bands on Ultra Rare plate (never harsh glossy streaks)
      rCtx.strokeStyle = 'rgb(82, 82, 82)';
      rCtx.lineWidth = 1.5;
      for (let d = -h; d < w + h; d += 14) {
        rCtx.beginPath();
        rCtx.moveTo(d, bY);
        rCtx.lineTo(d + h, h - bY);
        rCtx.stroke();
      }
    }

    if (includeArtWindow) {
      const bezelRough = rarity === 'ultra-rare' ? 42 : rarity === 'rare' ? 54 : 108;
      rCtx.strokeStyle = `rgb(${bezelRough}, ${bezelRough}, ${bezelRough})`;
      rCtx.lineWidth = 5;
      roundRectPath(
        rCtx,
        (ART_RECT.x - 6) * sx,
        (ART_RECT.y - 6) * sy,
        (ART_RECT.w + 12) * sx,
        (ART_RECT.h + 12) * sy,
        6,
      );
      rCtx.stroke();
    }
  }

  // 2. Metalness map
  const metalCanvas = document.createElement('canvas');
  metalCanvas.width = w;
  metalCanvas.height = h;
  const mCtx = metalCanvas.getContext('2d');
  if (mCtx) {
    mCtx.fillStyle = `rgb(${metalBorder}, ${metalBorder}, ${metalBorder})`;
    mCtx.fillRect(0, 0, w, h);

    mCtx.fillStyle = `rgb(${metalPlate}, ${metalPlate}, ${metalPlate})`;
    roundRectPath(mCtx, bX, bY, w - bX * 2, h - bY * 2, 10);
    mCtx.fill();

    if (includeArtWindow) {
      const bezelMetal = rarity === 'ultra-rare' ? 242 : rarity === 'rare' ? 224 : 88;
      mCtx.strokeStyle = `rgb(${bezelMetal}, ${bezelMetal}, ${bezelMetal})`;
      mCtx.lineWidth = 5;
      roundRectPath(
        mCtx,
        (ART_RECT.x - 6) * sx,
        (ART_RECT.y - 6) * sy,
        (ART_RECT.w + 12) * sx,
        (ART_RECT.h + 12) * sy,
        6,
      );
      mCtx.stroke();
    }
  }

  // 3. Procedural normal map (gentle cardstock / fine brushed foil / refined micro-guilloché)
  const normCanvas = document.createElement('canvas');
  normCanvas.width = w;
  normCanvas.height = h;
  const nCtx = normCanvas.getContext('2d');
  if (nCtx) {
    const imgData = nCtx.createImageData(w, h);
    const data = imgData.data;
    const heights = new Float32Array(w * h);

    const artL = (ART_RECT.x - 6) * sx;
    const artR = (ART_RECT.x + ART_RECT.w + 6) * sx;
    const artT = (ART_RECT.y - 6) * sy;
    const artB = (ART_RECT.y + ART_RECT.h + 6) * sy;
    const cx = w * 0.5;
    const cy = h * 0.34;

    for (let y = 0; y < h; y += 1) {
      for (let x = 0; x < w; x += 1) {
        let hVal = 0;
        if (rarity === 'ultra-rare') {
          const dist = Math.hypot(x - cx, y - cy);
          hVal = Math.sin(dist * 0.92) * 0.045 + Math.sin((x + y) * 1.15) * 0.032;
        } else if (rarity === 'rare') {
          hVal = Math.sin((x + y) * 1.1) * 0.025;
        } else {
          hVal = Math.sin(x * 1.3) * Math.sin(y * 1.3) * 0.014;
        }

        const inInner = x >= bX && x <= w - bX && y >= bY && y <= h - bY;
        if (!inInner) {
          hVal += rarity === 'ultra-rare' ? 0.18 : 0.14;
        }

        if (includeArtWindow && x >= artL && x <= artR && y >= artT && y <= artB) {
          const inset = Math.min(x - artL, artR - x, y - artT, artB - y);
          if (inset < 3.5) {
            hVal += rarity === 'ultra-rare' ? 0.22 : 0.18;
          } else {
            const ramp = Math.min(1, (inset - 3.5) / 3.5);
            hVal -= ramp * 0.32;
          }
        }

        heights[y * w + x] = hVal;
      }
    }

    const strength = rarity === 'ultra-rare' ? 1.45 : rarity === 'rare' ? 1.25 : 0.95;
    for (let y = 0; y < h; y += 1) {
      const ym = Math.max(0, y - 1);
      const yp = Math.min(h - 1, y + 1);
      for (let x = 0; x < w; x += 1) {
        const xm = Math.max(0, x - 1);
        const xp = Math.min(w - 1, x + 1);
        const dx = ((heights[y * w + xp] ?? 0) - (heights[y * w + xm] ?? 0)) * strength;
        const dy = ((heights[yp * w + x] ?? 0) - (heights[ym * w + x] ?? 0)) * strength;
        const invLen = 1 / Math.hypot(dx, dy, 1);
        const idx = (y * w + x) * 4;
        data[idx] = Math.round((-dx * invLen * 0.5 + 0.5) * 255);
        data[idx + 1] = Math.round((dy * invLen * 0.5 + 0.5) * 255);
        data[idx + 2] = Math.round((invLen * 0.5 + 0.5) * 255);
        data[idx + 3] = 255;
      }
    }
    nCtx.putImageData(imgData, 0, 0);
  }

  const roughnessMap = new CanvasTexture(roughCanvas);
  const metalnessMap = new CanvasTexture(metalCanvas);
  const normalMap = new CanvasTexture(normCanvas);
  for (const tex of [roughnessMap, metalnessMap, normalMap]) {
    tex.minFilter = LinearMipmapLinearFilter;
    tex.magFilter = LinearFilter;
    tex.anisotropy = compact ? 4 : 8;
    tex.needsUpdate = true;
  }

  return {
    roughnessMap,
    metalnessMap,
    normalMap,
    dispose(): void {
      roughnessMap.dispose();
      metalnessMap.dispose();
      normalMap.dispose();
    },
  };
}

let sharedLogo: HTMLImageElement | null = null;

/** One decoded logo for every card face and thumbnail, so a card is not redrawn per logo load. */
function getSharedLogo(): HTMLImageElement | null {
  if (typeof Image === 'undefined') {
    return null;
  }
  if (!sharedLogo) {
    sharedLogo = new Image();
    sharedLogo.src = '/logos/k-node.svg';
  }
  return sharedLogo;
}

/**
 * Redraws a face only when something it was drawn without turns up: the logo, or a web font.
 * A face made after both have loaded is drawn exactly once, so dealing a pack uploads each
 * texture a single time. Returns the unsubscribe.
 */
function redrawWhenAssetsArrive(logo: HTMLImageElement | null, redraw: () => void): () => void {
  const stops: (() => void)[] = [];
  if (logo && !logo.complete) {
    logo.addEventListener('load', redraw, { once: true });
    stops.push(() => {
      logo.removeEventListener('load', redraw);
    });
  }
  const fonts = typeof document === 'undefined' ? undefined : document.fonts;
  if (fonts && typeof fonts.addEventListener === 'function') {
    fonts.addEventListener('loadingdone', redraw);
    stops.push(() => {
      fonts.removeEventListener('loadingdone', redraw);
    });
  }
  return () => {
    for (const stop of stops) {
      stop();
    }
  };
}

export interface SharedCardBack {
  readonly texture: CanvasTexture;
  dispose(): void;
}

/** Single shared card back texture reused by all cards in the deck. */
export function createSharedCardBack(compact = false): SharedCardBack {
  const scale = compact ? 0.7 : 1;
  const backCanvas = document.createElement('canvas');
  backCanvas.width = Math.round(CARD_TEX_W * scale);
  backCanvas.height = Math.round(CARD_TEX_H * scale);

  const texture = new CanvasTexture(backCanvas);
  texture.colorSpace = SRGBColorSpace;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.magFilter = LinearFilter;
  texture.anisotropy = compact ? 4 : 8;

  const logo = getSharedLogo();
  function redrawBack(): void {
    const bCtx = backCanvas.getContext('2d');
    if (bCtx) {
      bCtx.setTransform(scale, 0, 0, scale, 0, 0);
      drawBack(bCtx, logo);
    }
    texture.needsUpdate = true;
  }

  redrawBack();
  const stopWatchingAssets = redrawWhenAssetsArrive(logo, redrawBack);

  return {
    texture,
    dispose(): void {
      stopWatchingAssets();
      texture.dispose();
    },
  };
}

export function createCardTextures(
  card: ProjectCardData,
  index: number,
  total: number,
  options: { readonly sharedBack?: CanvasTexture; readonly compact?: boolean } = {},
): CardTextures {
  const compact = options.compact ?? false;
  const scale = compact ? 0.7 : 1;

  const frontCanvas = document.createElement('canvas');
  frontCanvas.width = Math.round(CARD_TEX_W * scale);
  frontCanvas.height = Math.round(CARD_TEX_H * scale);

  const front = new CanvasTexture(frontCanvas);
  front.colorSpace = SRGBColorSpace;
  front.minFilter = LinearMipmapLinearFilter;
  front.magFilter = LinearFilter;
  front.anisotropy = compact ? 4 : 8;

  const ownsBack = !options.sharedBack;
  const ownedBack = ownsBack ? createSharedCardBack(compact) : null;
  const back = options.sharedBack ?? ownedBack!.texture;

  const logo = getSharedLogo();
  let hoveredMove = -1;
  let activeMove = -1;

  function redrawFront(): void {
    const fCtx = frontCanvas.getContext('2d');
    if (fCtx) {
      fCtx.setTransform(scale, 0, 0, scale, 0, 0);
      drawFront(fCtx, card, index, total, logo, hoveredMove, activeMove);
    }
    front.needsUpdate = true;
  }

  function redraw(): void {
    redrawFront();
  }

  function setMoveState(hovered: number, active: number): void {
    if (hovered === hoveredMove && active === activeMove) {
      return;
    }
    hoveredMove = hovered;
    activeMove = active;
    redrawFront();
  }

  redrawFront();
  const stopWatchingAssets = redrawWhenAssetsArrive(logo, redrawFront);

  return {
    front,
    back,
    setMoveState,
    redraw,
    dispose(): void {
      stopWatchingAssets();
      front.dispose();
      ownedBack?.dispose();
    },
  };
}

/**
 * Renders a crisp miniature front-face PNG data URL for the Collection Binder grid,
 * compositing the real card frame together with a mid-action snapshot of its live demo canvas.
 */
export function renderCardThumbnailDataUrl(
  card: ProjectCardData,
  artCanvas: HTMLCanvasElement | null,
  collectionTotal: number,
  width = 168,
): string | null {
  if (typeof document === 'undefined') {
    return null;
  }
  const scale = width / CARD_TEX_W;
  const height = Math.round(CARD_TEX_H * scale);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;

  let ctx: CanvasRenderingContext2D | null = null;
  try {
    ctx = canvas.getContext('2d');
  } catch {
    return null;
  }
  if (!ctx) {
    return null;
  }

  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  drawFront(ctx, card, 0, collectionTotal, getSharedLogo(), -1, -1);

  if (artCanvas && artCanvas.width > 0 && artCanvas.height > 0) {
    ctx.save();
    roundRectPath(ctx, ART_RECT.x, ART_RECT.y, ART_RECT.w, ART_RECT.h, 6);
    ctx.clip();
    ctx.drawImage(artCanvas, ART_RECT.x, ART_RECT.y, ART_RECT.w, ART_RECT.h);
    ctx.restore();
  }

  try {
    return canvas.toDataURL('image/png');
  } catch {
    return null;
  }
}
