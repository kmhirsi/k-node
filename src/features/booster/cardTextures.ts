import { CanvasTexture, LinearFilter, LinearMipmapLinearFilter, SRGBColorSpace } from 'three';
import type { CardTypeId, ProjectCardData } from '../../data/site';

export const CARD_TEX_W = 756;
export const CARD_TEX_H = 1056;

const BORDER = 28;

/** Where the live demo sits on the front face, in texture pixels. */
export const ART_RECT = { x: 54, y: 120, w: 648, h: 360 } as const;

export interface TexRect {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

/** Hitboxes for Move 0 and Move 1 on the card front, in texture pixels. */
export const MOVE_HIT_RECTS: readonly [TexRect, TexRect] = [
  { x: 46, y: 552, w: CARD_TEX_W - 92, h: 152 },
  { x: 46, y: 724, w: CARD_TEX_W - 92, h: 152 },
];

const MONO = '"JetBrains Mono", ui-monospace, monospace';
const SANS = '"Space Grotesk", ui-sans-serif, system-ui, sans-serif';

interface CardTypeTheme {
  readonly bgTop: string;
  readonly bgMid: string;
  readonly bgBottom: string;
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
    glow: 'rgba(192, 132, 252, 0.34)',
    orbLight: '#d8b4fe',
    orbDark: '#7e22ce',
    accent: '#e9d5ff',
  },
  vision: {
    bgTop: '#0d6b7a',
    bgMid: '#1393a3',
    bgBottom: '#094554',
    glow: 'rgba(94, 234, 212, 0.32)',
    orbLight: '#99f6e4',
    orbDark: '#0f766e',
    accent: '#ccfbf1',
  },
  robotics: {
    bgTop: '#9c3614',
    bgMid: '#d45a1e',
    bgBottom: '#6a220c',
    glow: 'rgba(253, 186, 116, 0.34)',
    orbLight: '#fed7aa',
    orbDark: '#c2410c',
    accent: '#ffedd5',
  },
  systems: {
    bgTop: '#0f6c4a',
    bgMid: '#169666',
    bgBottom: '#0a4832',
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
    // 3-node connected synapse triangle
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
    // Stylized eye / aperture lens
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
    // 6-tooth precision gear with bright core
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
    // Hexagonal systems node + chevron bolt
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
): void {
  const theme = CARD_TYPE_THEMES[type];
  ctx.save();

  // Drop shadow under energy orb
  ctx.fillStyle = 'rgba(0, 0, 0, 0.32)';
  ctx.beginPath();
  ctx.arc(cx, cy + r * 0.08, r + 1.5, 0, Math.PI * 2);
  ctx.fill();

  // Glossy radial energy orb
  const orb = ctx.createRadialGradient(cx - r * 0.32, cy - r * 0.34, r * 0.1, cx, cy, r);
  orb.addColorStop(0, theme.orbLight);
  orb.addColorStop(0.55, theme.bgMid);
  orb.addColorStop(1, theme.orbDark);
  ctx.fillStyle = orb;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();

  // Crisp platinum rim
  ctx.strokeStyle = 'rgba(241, 245, 249, 0.88)';
  ctx.lineWidth = Math.max(1.5, r * 0.1);
  ctx.stroke();

  // Inner vector icon
  drawTypeGlyph(ctx, type, cx, cy, r);

  ctx.restore();
}

function paintSilverBorderAndPlate(ctx: CanvasRenderingContext2D, type: CardTypeId): void {
  const w = CARD_TEX_W;
  const h = CARD_TEX_H;
  const theme = CARD_TYPE_THEMES[type];
  ctx.save();

  // 1. Brushed silver/platinum outer TCG border
  const silver = ctx.createLinearGradient(0, 0, w, h);
  silver.addColorStop(0, '#dfe6ec');
  silver.addColorStop(0.22, '#a3b1bc');
  silver.addColorStop(0.48, '#eef3f7');
  silver.addColorStop(0.74, '#98a6b2');
  silver.addColorStop(1, '#d4dde5');
  ctx.fillStyle = silver;
  ctx.fillRect(0, 0, w, h);

  // Fine brushed metallic horizontal grain across the silver border
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.09)';
  ctx.lineWidth = 1;
  for (let y = 2; y < h; y += 6) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }

  // Subtle dark bevel seam right around the inner card plate
  roundRectPath(ctx, BORDER - 2, BORDER - 2, w - (BORDER - 2) * 2, h - (BORDER - 2) * 2, 20);
  ctx.strokeStyle = 'rgba(15, 23, 30, 0.55)';
  ctx.lineWidth = 3;
  ctx.stroke();

  // 2. Vibrant colored inner card plate
  const plateGrad = ctx.createLinearGradient(BORDER, BORDER, w - BORDER, h - BORDER);
  plateGrad.addColorStop(0, theme.bgTop);
  plateGrad.addColorStop(0.48, theme.bgMid);
  plateGrad.addColorStop(1, theme.bgBottom);
  ctx.fillStyle = plateGrad;
  roundRectPath(ctx, BORDER, BORDER, w - BORDER * 2, h - BORDER * 2, 18);
  ctx.fill();

  // Clipped inner foil sheen, radial depth glow, and subtle geometric pattern
  ctx.save();
  roundRectPath(ctx, BORDER, BORDER, w - BORDER * 2, h - BORDER * 2, 18);
  ctx.clip();

  // Soft radial highlight behind upper half of card
  const radial = ctx.createRadialGradient(w * 0.5, h * 0.3, 30, w * 0.5, h * 0.32, w * 0.68);
  radial.addColorStop(0, theme.glow);
  radial.addColorStop(0.65, 'rgba(255, 255, 255, 0.04)');
  radial.addColorStop(1, 'rgba(0, 0, 0, 0.24)');
  ctx.fillStyle = radial;
  ctx.fillRect(BORDER, BORDER, w - BORDER * 2, h - BORDER * 2);

  // Subtle diagonal holo foil micro-stripes
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.04)';
  ctx.lineWidth = 1.5;
  for (let d = -h; d < w + h; d += 22) {
    ctx.beginPath();
    ctx.moveTo(d, 0);
    ctx.lineTo(d + h, h);
    ctx.stroke();
  }

  // Subtle architectural grid
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.028)';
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

  // Inner top-left specular bevel highlight on the colored plate
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
  ctx.lineWidth = 2;
  roundRectPath(ctx, BORDER + 1, BORDER + 1, w - (BORDER + 1) * 2, h - (BORDER + 1) * 2, 17);
  ctx.stroke();

  ctx.restore();
  ctx.restore();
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
  const theme = CARD_TYPE_THEMES[card.cardType];
  paintSilverBorderAndPlate(ctx, card.cardType);

  const innerL = 52;
  const innerR = CARD_TEX_W - 52;
  const serial = `${String(index + 1).padStart(2, '0')}/${String(total).padStart(2, '0')}`;

  // --- 1. Pokémon-style single-row header: [STAGE] Card Name        HP 200 (◎) ---
  const headerBaseline = 94;

  // Classic metallic stage pill (BASIC / STAGE 1 / STAGE 2)
  ctx.font = `700 14px ${MONO}`;
  const stageText = card.stage;
  const stageW = ctx.measureText(stageText).width + 20;
  const stageGrad = ctx.createLinearGradient(innerL, 68, innerL, 98);
  stageGrad.addColorStop(0, '#eef3f7');
  stageGrad.addColorStop(1, '#b6c2cc');
  ctx.fillStyle = stageGrad;
  roundRectPath(ctx, innerL, 70, stageW, 28, 6);
  ctx.fill();
  ctx.strokeStyle = 'rgba(15, 23, 30, 0.35)';
  ctx.lineWidth = 1.2;
  ctx.stroke();

  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';
  ctx.fillStyle = '#0f171e';
  ctx.fillText(stageText, innerL + 10, 89);

  // Right-side Energy Emblem + uniform Pokémon HP stat
  const orbR = 22;
  const orbCx = innerR - orbR;
  const orbCy = 82;
  drawTypeEmblem(ctx, card.cardType, orbCx, orbCy, orbR);

  const hpText = String(card.hp);
  ctx.textAlign = 'right';
  ctx.font = `700 34px ${SANS}`;
  const statRight = orbCx - orbR - 12;
  ctx.fillStyle = 'rgba(0, 0, 0, 0.3)';
  ctx.fillText(hpText, statRight, headerBaseline + 2);
  ctx.fillStyle = '#ffffff';
  ctx.fillText(hpText, statRight, headerBaseline);
  const hpValW = ctx.measureText(hpText).width;

  ctx.fillStyle = theme.accent;
  ctx.font = `700 15px ${SANS}`;
  ctx.fillText('HP', statRight - hpValW - 5, headerBaseline - 1);
  const hpLabelW = ctx.measureText('HP').width;

  // Card Name (crisp 1-line title fitted between stage pill and HP)
  const nameX = innerL + stageW + 14;
  const maxNameW = Math.max(120, statRight - hpValW - hpLabelW - 22 - nameX);
  ctx.textAlign = 'left';
  ctx.font = `700 35px ${SANS}`;
  const fittedName = fitSingleLine(ctx, card.cardName, maxNameW);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.32)';
  ctx.fillText(fittedName, nameX, headerBaseline + 2);
  ctx.fillStyle = '#ffffff';
  ctx.fillText(fittedName, nameX, headerBaseline);

  // --- 2. Beveled Metallic Art / Live Demo Window ---
  const framePad = 7;
  const frameGrad = ctx.createLinearGradient(
    ART_RECT.x - framePad,
    ART_RECT.y - framePad,
    ART_RECT.x + ART_RECT.w + framePad,
    ART_RECT.y + ART_RECT.h + framePad,
  );
  frameGrad.addColorStop(0, '#eef3f7');
  frameGrad.addColorStop(0.5, '#96a5b2');
  frameGrad.addColorStop(1, '#dce4eb');

  // Outer drop shadow behind art frame
  ctx.fillStyle = 'rgba(0, 0, 0, 0.34)';
  roundRectPath(
    ctx,
    ART_RECT.x - framePad,
    ART_RECT.y - framePad + 4,
    ART_RECT.w + framePad * 2,
    ART_RECT.h + framePad * 2,
    12,
  );
  ctx.fill();

  // Silver metallic frame lip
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

  // --- 3. Classic Pokémon Metallic Dex / Spec Strip ---
  const stripY = ART_RECT.y + ART_RECT.h + 15;
  const stripH = 28;
  const stripGrad = ctx.createLinearGradient(ART_RECT.x, stripY, ART_RECT.x + ART_RECT.w, stripY);
  stripGrad.addColorStop(0, '#b5c2cc');
  stripGrad.addColorStop(0.5, '#e8eef3');
  stripGrad.addColorStop(1, '#aebbc6');
  ctx.fillStyle = stripGrad;
  roundRectPath(ctx, ART_RECT.x + 8, stripY, ART_RECT.w - 16, stripH, 5);
  ctx.fill();
  ctx.strokeStyle = 'rgba(15, 23, 30, 0.3)';
  ctx.lineWidth = 1;
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.fillStyle = '#111920';
  ctx.font = `600 15px ${MONO}`;
  ctx.fillText(
    `NO. ${serial}  ·  ${card.category}  ·  ${card.period}`,
    CARD_TEX_W / 2,
    stripY + 19,
  );

  // --- 4. Open, Airy Pokémon Moves Area (no boxed clutter, no skills list) ---
  const movesTop = stripY + stripH + 40;
  const movesToDraw = card.moves.slice(0, 2);
  const movePadX = innerL + 8;
  const moveRightX = innerR - 8;
  const slotStep = 172;

  movesToDraw.forEach((move, idx) => {
    const titleY = movesTop + 34 + idx * slotStep;
    const hitRect = MOVE_HIT_RECTS[idx];
    const isActive = idx === activeMove;
    const isHovered = idx === hoveredMove;

    // Subtle hairline divider between Move 1 and Move 2 (hidden if either slot is highlighted)
    if (idx > 0 && activeMove < 0 && hoveredMove < 0) {
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      ctx.moveTo(movePadX, titleY - 62);
      ctx.lineTo(moveRightX, titleY - 62);
      ctx.stroke();
    }

    // Interactive attack highlight plate when hovered or executing
    if (hitRect && (isActive || isHovered)) {
      ctx.save();
      roundRectPath(ctx, hitRect.x, hitRect.y, hitRect.w, hitRect.h, 14);
      ctx.fillStyle = isActive ? 'rgba(255, 255, 255, 0.16)' : 'rgba(255, 255, 255, 0.08)';
      ctx.fill();
      ctx.strokeStyle = isActive ? theme.accent : 'rgba(255, 255, 255, 0.42)';
      ctx.lineWidth = isActive ? 2.5 : 1.5;
      ctx.stroke();

      if (isActive) {
        roundRectPath(ctx, hitRect.x + 3, hitRect.y + 14, 5, hitRect.h - 28, 3);
        ctx.fillStyle = theme.orbLight;
        ctx.fill();
      }
      ctx.restore();
    }

    // Energy cost pips (1 or 2 tiny Type emblems)
    const pipR = 13;
    const pipCount = Math.max(1, Math.min(3, move.cost));
    for (let p = 0; p < pipCount; p += 1) {
      drawTypeEmblem(ctx, card.cardType, movePadX + pipR + p * (pipR * 2 + 8), titleY - 10, pipR);
    }

    // Right-aligned uniform numeric Pokémon attack damage
    ctx.textAlign = 'right';
    ctx.font = `700 32px ${SANS}`;
    ctx.fillStyle = 'rgba(0, 0, 0, 0.3)';
    ctx.fillText(move.damage, moveRightX, titleY + 2);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(move.damage, moveRightX, titleY);
    const dmgW = ctx.measureText(move.damage).width + 18;

    // Move title
    const nameOffsetX = movePadX + pipCount * (pipR * 2 + 8) + 14;
    const maxMoveNameW = Math.max(120, moveRightX - dmgW - nameOffsetX);
    ctx.textAlign = 'left';
    ctx.font = `700 30px ${SANS}`;
    const fittedMove = fitSingleLine(ctx, move.name, maxMoveNameW);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
    ctx.fillText(fittedMove, nameOffsetX, titleY + 2);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(fittedMove, nameOffsetX, titleY);

    // Crisp 1-line move flavor / effect text
    ctx.font = `400 22px ${SANS}`;
    ctx.fillStyle = 'rgba(248, 250, 252, 0.9)';
    wrapText(ctx, move.description, movePadX, titleY + 42, moveRightX - movePadX, 30, 2);
  });

  // --- 5. Clean Classic Bottom Set Bar ---
  const footerRuleY = 936;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.26)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(innerL, footerRuleY);
  ctx.lineTo(innerR, footerRuleY);
  ctx.stroke();

  // Left: k-node brand mark + series tag
  if (logo && logo.complete && logo.naturalWidth > 0) {
    ctx.drawImage(logo, innerL, 954, 28, 28);
  }
  ctx.textAlign = 'left';
  ctx.fillStyle = 'rgba(241, 245, 249, 0.86)';
  ctx.font = `600 18px ${MONO}`;
  ctx.fillText('K-NODE · S01', innerL + 38, 975);

  // Right: set number + rarity star
  ctx.textAlign = 'right';
  ctx.fillStyle = theme.accent;
  ctx.font = `700 18px ${MONO}`;
  ctx.fillText(`${serial} ★`, innerR, 975);
}

function drawBack(ctx: CanvasRenderingContext2D, logo: HTMLImageElement | null): void {
  const w = CARD_TEX_W;
  const h = CARD_TEX_H;
  const cx = w / 2;
  const cy = h / 2;

  ctx.save();

  // 1. Matching brushed silver/platinum outer TCG border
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

  // 2. Deep collectible navy-carbon TCG back plate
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

  // Central electric-teal radial energy burst
  const burst = ctx.createRadialGradient(cx, cy, 24, cx, cy, w * 0.62);
  burst.addColorStop(0, 'rgba(45, 212, 191, 0.32)');
  burst.addColorStop(0.42, 'rgba(20, 184, 166, 0.12)');
  burst.addColorStop(1, 'rgba(7, 13, 19, 0)');
  ctx.fillStyle = burst;
  ctx.fillRect(BORDER, BORDER, w - BORDER * 2, h - BORDER * 2);

  // Subtle sunburst rays radiating from center emblem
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

  // Subtle diagonal micro-foil lines
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.028)';
  ctx.lineWidth = 1.5;
  for (let d = -h; d < w + h; d += 22) {
    ctx.beginPath();
    ctx.moveTo(d, 0);
    ctx.lineTo(d + h, h);
    ctx.stroke();
  }

  // 3. Ornamental inner geometric frames
  ctx.strokeStyle = 'rgba(45, 212, 191, 0.55)';
  ctx.lineWidth = 2.5;
  roundRectPath(ctx, BORDER + 18, BORDER + 18, w - (BORDER + 18) * 2, h - (BORDER + 18) * 2, 14);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(226, 232, 240, 0.22)';
  ctx.lineWidth = 1.5;
  roundRectPath(ctx, BORDER + 30, BORDER + 30, w - (BORDER + 30) * 2, h - (BORDER + 30) * 2, 10);
  ctx.stroke();

  // Corner brackets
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

  // 4. Concentric orbital rings around center medallion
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

  // Central obsidian medallion with metallic platinum + teal rings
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

  // Centered K-Node K2.4 logo
  if (logo && logo.complete && logo.naturalWidth > 0) {
    ctx.drawImage(logo, cx - 72, cy - 72, 144, 144);
  } else {
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#f1f4f5';
    ctx.font = `700 84px ${SANS}`;
    ctx.fillText('K', cx, cy + 4);
  }

  // 5. Classic mirrored top & bottom TCG wordmarks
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
 * Shared PBR maps for all collector cards: metallic brushed silver outer border,
 * satin foil colored inner plate, raised metallic bezel around the live demo window,
 * and subtle recessed metallic Dex strip.
 */
export function createCardPbrMaps(compact = false, includeArtWindow = true): CardPbrMaps {
  const w = compact ? 256 : 384;
  const h = compact ? 358 : 536;
  const sx = w / CARD_TEX_W;
  const sy = h / CARD_TEX_H;
  const bX = BORDER * sx;
  const bY = BORDER * sy;

  // 1. Roughness map (glossy brushed platinum border + bezel, satin foil inner plate)
  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = w;
  roughCanvas.height = h;
  const rCtx = roughCanvas.getContext('2d');
  if (rCtx) {
    rCtx.fillStyle = 'rgb(62, 62, 62)'; // ~0.24 brushed silver/platinum border
    rCtx.fillRect(0, 0, w, h);

    rCtx.fillStyle = 'rgb(122, 122, 122)'; // ~0.48 satin colored foil inner plate
    roundRectPath(rCtx, bX, bY, w - bX * 2, h - bY * 2, 10);
    rCtx.fill();

    if (includeArtWindow) {
      // Metallic bezel around the live demo window
      rCtx.strokeStyle = 'rgb(56, 56, 56)';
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

  // 2. Metalness map (high-metalness silver border & art frame, medium-satin inner foil)
  const metalCanvas = document.createElement('canvas');
  metalCanvas.width = w;
  metalCanvas.height = h;
  const mCtx = metalCanvas.getContext('2d');
  if (mCtx) {
    mCtx.fillStyle = 'rgb(235, 235, 235)'; // ~0.92 brushed platinum border
    mCtx.fillRect(0, 0, w, h);

    mCtx.fillStyle = 'rgb(88, 88, 88)'; // ~0.35 satin colored foil body
    roundRectPath(mCtx, bX, bY, w - bX * 2, h - bY * 2, 10);
    mCtx.fill();

    if (includeArtWindow) {
      // Metallic silver frame around the live demo window
      mCtx.strokeStyle = 'rgb(228, 228, 228)';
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

  // 3. Procedural normal map (raised silver border bevel, micro-grain, optional recessed demo window)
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

    for (let y = 0; y < h; y += 1) {
      for (let x = 0; x < w; x += 1) {
        let hVal = Math.sin((x + y) * 0.85) * Math.sin((x - y) * 0.85) * 0.04;

        // Slight raised step for the outer silver/platinum border
        const inInner = x >= bX && x <= w - bX && y >= bY && y <= h - bY;
        if (!inInner) {
          hVal += 0.18;
        }

        // Raised metallic lip & recessed OLED demo window (front face only)
        if (includeArtWindow && x >= artL && x <= artR && y >= artT && y <= artB) {
          const inset = Math.min(x - artL, artR - x, y - artT, artB - y);
          if (inset < 3.5) {
            hVal += 0.22;
          } else {
            const ramp = Math.min(1, (inset - 3.5) / 3.5);
            hVal -= ramp * 0.36;
          }
        }

        heights[y * w + x] = hVal;
      }
    }

    const strength = 1.9;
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

export interface SharedCardBack {
  readonly texture: CanvasTexture;
  dispose(): void;
}

/** Single shared card back texture reused by all cards in the deck (saves 3x texture uploads & VRAM). */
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

  let logo: HTMLImageElement | null = null;
  function redrawBack(): void {
    const bCtx = backCanvas.getContext('2d');
    if (bCtx) {
      bCtx.setTransform(scale, 0, 0, scale, 0, 0);
      drawBack(bCtx, logo);
    }
    texture.needsUpdate = true;
  }

  redrawBack();

  if (typeof Image !== 'undefined') {
    logo = new Image();
    logo.addEventListener('load', redrawBack);
    logo.src = '/logos/k-node.svg';
  }
  if (typeof document !== 'undefined' && document.fonts?.ready) {
    void document.fonts.ready.then(redrawBack);
  }

  return {
    texture,
    dispose(): void {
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

  let logo: HTMLImageElement | null = null;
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

  if (typeof Image !== 'undefined') {
    logo = new Image();
    logo.addEventListener('load', redrawFront);
    logo.src = '/logos/k-node.svg';
  }
  if (typeof document !== 'undefined' && document.fonts?.ready) {
    void document.fonts.ready.then(redrawFront);
  }

  return {
    front,
    back,
    setMoveState,
    redraw,
    dispose(): void {
      front.dispose();
      ownedBack?.dispose();
    },
  };
}
