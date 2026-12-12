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

// 1. SpriteGen — Smooth Artwork <-> Pixel Sprite Wipe (User Favorite — kept iconic & clean)
const SPRITE_GRID: readonly string[] = [
  '....11......11....',
  '...1221....1221...',
  '...12521..12521...',
  '..1225211125221...',
  '..1222222222221...',
  '.122213222231221..',
  '.122233222233221..',
  '.122222244222221..',
  '..122225555222111.',
  '..1222555555221421',
  '..1225555555212441',
  '...12555555521221.',
  '..12225555522111..',
  '..1221122211221...',
  '...11..121..11....',
  '......12221.......',
  '.....111.111......',
  '..................',
];

const SPRITE_PALETTES: readonly {
  readonly name: string;
  readonly colors: Record<string, string>;
}[] = [
  {
    name: 'CLASSIC',
    colors: { '1': '#1a1033', '2': '#9333ea', '3': '#fde047', '4': '#fb7185', '5': '#f3e8ff' },
  },
  {
    name: 'SHINY TEAL',
    colors: { '1': '#06283d', '2': '#14b8a6', '3': '#fef08a', '4': '#f43f5e', '5': '#ccfbf1' },
  },
  {
    name: 'SOLAR GOLD',
    colors: { '1': '#3b1506', '2': '#ea580c', '3': '#ffffff', '4': '#fde047', '5': '#fef3c7' },
  },
];

export const createSpriteGenSurface: DemoFactory = (): DemoSurface => {
  const { canvas, ctx } = createSurfaceCanvas();
  let lastTimeMs = 0;
  let paletteIdx = 0;
  let manualSplit: number | null = null;
  let sweepStart = -10;

  function draw(timeMs: number): void {
    lastTimeMs = timeMs;
    if (!ctx) {
      return;
    }
    const tSec = timeMs / 1000;
    const sweepAge = tSec - sweepStart;
    const splitFrac =
      sweepAge >= 0 && sweepAge < 1.3
        ? 0.32 + (sweepAge / 1.3) * 0.36
        : manualSplit !== null
          ? manualSplit
          : 0.5 + 0.05 * Math.sin(tSec * 1.2);

    const palette = SPRITE_PALETTES[paletteIdx] ?? SPRITE_PALETTES[0]!;
    const c1 = palette.colors['1'] ?? '#1a1033';
    const c2 = palette.colors['2'] ?? '#9333ea';
    const c3 = palette.colors['3'] ?? '#fde047';
    const c4 = palette.colors['4'] ?? '#fb7185';
    const c5 = palette.colors['5'] ?? '#f3e8ff';

    const bg = ctx.createLinearGradient(0, 0, 0, DEMO_H);
    bg.addColorStop(0, '#180c2e');
    bg.addColorStop(1, '#090512');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, DEMO_W, DEMO_H);

    // Spacious full-bleed split showcase frame
    const vx = 18;
    const vy = 16;
    const vw = DEMO_W - 36;
    const vh = 264;
    const splitX = vx + vw * Math.max(0.14, Math.min(0.86, splitFrac));

    roundRect(ctx, vx, vy, vw, vh, 12);
    ctx.fillStyle = '#0d061a';
    ctx.fill();
    ctx.strokeStyle = 'rgba(192, 132, 252, 0.36)';
    ctx.lineWidth = 1.4;
    ctx.stroke();

    const cx = vx + vw / 2;
    const cy = vy + vh / 2 + 8;

    ctx.save();
    roundRect(ctx, vx + 1, vy + 1, vw - 2, vh - 2, 11);
    ctx.clip();

    // Ground platform aura
    const platform = ctx.createRadialGradient(cx, cy + 84, 14, cx, cy + 84, 162);
    platform.addColorStop(0, 'rgba(192, 132, 252, 0.3)');
    platform.addColorStop(1, 'rgba(192, 132, 252, 0)');
    ctx.fillStyle = platform;
    ctx.beginPath();
    ctx.ellipse(cx, cy + 84, 162, 34, 0, 0, Math.PI * 2);
    ctx.fill();

    // Left clip: Smooth cel-shaded creature artwork
    ctx.save();
    ctx.beginPath();
    ctx.rect(vx, vy, splitX - vx, vh);
    ctx.clip();

    const artGlow = ctx.createRadialGradient(cx - 10, cy - 10, 14, cx, cy, 140);
    artGlow.addColorStop(0, `${c2}58`);
    artGlow.addColorStop(1, 'rgba(13, 6, 26, 0)');
    ctx.fillStyle = artGlow;
    ctx.fillRect(vx, vy, splitX - vx, vh);

    ctx.fillStyle = c2;
    ctx.strokeStyle = c1;
    ctx.lineWidth = 4.2;
    ctx.beginPath();
    ctx.moveTo(cx - 60, cy - 36);
    ctx.quadraticCurveTo(cx - 70, cy - 102, cx - 24, cy - 62);
    ctx.lineTo(cx + 24, cy - 62);
    ctx.quadraticCurveTo(cx + 70, cy - 102, cx + 60, cy - 36);
    ctx.quadraticCurveTo(cx + 88, cy + 8, cx + 60, cy + 60);
    ctx.quadraticCurveTo(cx, cy + 92, cx - 60, cy + 60);
    ctx.quadraticCurveTo(cx - 88, cy + 8, cx - 60, cy - 36);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Inner ear highlights
    ctx.fillStyle = c5;
    ctx.beginPath();
    ctx.moveTo(cx - 49, cy - 45);
    ctx.lineTo(cx - 51, cy - 77);
    ctx.lineTo(cx - 30, cy - 55);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(cx + 49, cy - 45);
    ctx.lineTo(cx + 51, cy - 77);
    ctx.lineTo(cx + 30, cy - 55);
    ctx.closePath();
    ctx.fill();

    // Chest crest + expressive eyes
    ctx.fillStyle = c5;
    ctx.beginPath();
    ctx.ellipse(cx, cy + 30, 42, 32, 0, 0, Math.PI * 2);
    ctx.fill();

    for (const dir of [-1, 1] as const) {
      ctx.fillStyle = c1;
      ctx.beginPath();
      ctx.ellipse(cx + dir * 30, cy - 13, 14, 16, dir * 0.1, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = c3;
      ctx.beginPath();
      ctx.ellipse(cx + dir * 28, cy - 13, 9, 11.5, dir * 0.1, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(cx + dir * 28 - 3, cy - 18, 3.8, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.fillStyle = c4;
    ctx.beginPath();
    ctx.ellipse(cx, cy + 2, 11, 6.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Right clip: Crisp 18x18 pixel sprite + faint pixel grid
    ctx.save();
    ctx.beginPath();
    ctx.rect(splitX, vy, vx + vw - splitX, vh);
    ctx.clip();

    ctx.strokeStyle = 'rgba(94, 234, 212, 0.06)';
    ctx.lineWidth = 1;
    const px = 12;
    const gx0 = Math.round(cx - 9 * px);
    const gy0 = Math.round(cy - 9 * px);
    for (let x = gx0 - 96; x < vx + vw; x += px) {
      ctx.beginPath();
      ctx.moveTo(x, vy);
      ctx.lineTo(x, vy + vh);
      ctx.stroke();
    }
    for (let y = gy0 - 48; y < vy + vh; y += px) {
      ctx.beginPath();
      ctx.moveTo(splitX, y);
      ctx.lineTo(vx + vw, y);
      ctx.stroke();
    }

    SPRITE_GRID.forEach((row, rIdx) => {
      for (let cIdx = 0; cIdx < row.length; cIdx += 1) {
        const ch = row[cIdx];
        if (!ch || ch === '.') {
          continue;
        }
        ctx.fillStyle = palette.colors[ch] ?? c2;
        ctx.fillRect(gx0 + cIdx * px, gy0 + rIdx * px, px - 0.6, px - 0.6);
      }
    });
    ctx.restore();

    // Clean wipe bar + drag handle
    ctx.strokeStyle = '#e879f9';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(splitX, vy + 2);
    ctx.lineTo(splitX, vy + vh - 2);
    ctx.stroke();

    roundRect(ctx, splitX - 13, vy + vh / 2 - 16, 26, 32, 7);
    ctx.fillStyle = '#180c2e';
    ctx.fill();
    ctx.strokeStyle = '#e879f9';
    ctx.lineWidth = 1.8;
    ctx.stroke();
    ctx.fillStyle = '#f5d0fe';
    ctx.font = `700 13px ${MONO}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('⇄', splitX, vy + vh / 2 + 0.5);

    // Bold readable corner labels
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = '#e9d5ff';
    ctx.font = `700 13px ${MONO}`;
    ctx.textAlign = 'left';
    ctx.fillText('ARTWORK', vx + 16, vy + 26);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#5eead4';
    ctx.fillText('PIXEL SPRITE', vx + vw - 16, vy + 26);
    ctx.restore();

    // Clean uncluttered palette footer
    const footY = 309;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#e9d5ff';
    ctx.font = `700 13px ${MONO}`;
    ctx.fillText(palette.name, 22, footY);

    const vals = [c1, c2, c3, c4, c5];
    const swatchStartX = DEMO_W - 22 - vals.length * 28;
    vals.forEach((col, i) => {
      ctx.fillStyle = col;
      roundRect(ctx, swatchStartX + i * 28, footY - 10, 20, 20, 5);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.45)';
      ctx.lineWidth = 1.2;
      ctx.stroke();
    });
  }

  function triggerMove(moveIndex: number): void {
    if (moveIndex === 0) {
      sweepStart = lastTimeMs / 1000;
      manualSplit = null;
    } else {
      paletteIdx = (paletteIdx + 1) % SPRITE_PALETTES.length;
    }
    draw(lastTimeMs);
  }

  draw(0);

  return {
    canvas,
    update: draw,
    triggerMove,
    pointer(x: number, _y: number, kind: PointerKind): void {
      if (kind === 'leave') {
        manualSplit = null;
        return;
      }
      if (kind === 'move' && x >= 18 && x <= DEMO_W - 18) {
        manualSplit = (x - 18) / (DEMO_W - 36);
      } else if (kind === 'click') {
        paletteIdx = (paletteIdx + 1) % SPRITE_PALETTES.length;
      }
    },
    dispose(): void {
      /* nothing to release */
    },
  };
};

// 2. U-Net Seg — Full-Bleed Scene Split: Raw Photo <-> AI Object Masks
interface SceneObject {
  readonly id: 'plane' | 'person' | 'car' | 'dog';
  readonly label: string;
  readonly color: string;
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

const SCENE_OBJECTS: readonly SceneObject[] = [
  { id: 'plane', label: 'PLANE', color: '#38bdf8', x: 56, y: 54, w: 192, h: 64 },
  { id: 'person', label: 'PERSON', color: '#2dd4bf', x: 244, y: 152, w: 72, h: 132 },
  { id: 'car', label: 'CAR', color: '#fbbf24', x: 344, y: 192, w: 204, h: 94 },
  { id: 'dog', label: 'DOG', color: '#f472b6', x: 554, y: 214, w: 92, h: 68 },
];

function drawSceneSilhouette(
  ctx: CanvasRenderingContext2D,
  obj: SceneObject,
  fill: string,
  stroke: string,
  lineW: number,
): void {
  ctx.save();
  ctx.fillStyle = fill;
  ctx.strokeStyle = stroke;
  ctx.lineWidth = lineW;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  if (obj.id === 'plane') {
    const x = obj.x;
    const y = obj.y + 30;
    ctx.beginPath();
    ctx.moveTo(x + 14, y + 8);
    ctx.lineTo(x + 62, y + 3);
    ctx.lineTo(x + 110, y - 22);
    ctx.lineTo(x + 132, y - 19);
    ctx.lineTo(x + 114, y + 1);
    ctx.lineTo(x + 172, y - 2);
    ctx.quadraticCurveTo(x + 190, y + 5, x + 174, y + 14);
    ctx.lineTo(x + 106, y + 16);
    ctx.lineTo(x + 80, y + 28);
    ctx.lineTo(x + 62, y + 25);
    ctx.lineTo(x + 74, y + 15);
    ctx.lineTo(x + 22, y + 16);
    ctx.lineTo(x + 8, y - 6);
    ctx.lineTo(x + 22, y - 6);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (obj.id === 'person') {
    const cx = obj.x + obj.w / 2;
    const top = obj.y + 4;
    ctx.beginPath();
    ctx.arc(cx, top + 16, 15, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(cx - 20, top + 38);
    ctx.quadraticCurveTo(cx, top + 31, cx + 20, top + 38);
    ctx.lineTo(cx + 28, top + 76);
    ctx.lineTo(cx + 16, top + 79);
    ctx.lineTo(cx + 13, top + 56);
    ctx.lineTo(cx + 17, top + 124);
    ctx.lineTo(cx + 4, top + 124);
    ctx.lineTo(cx, top + 86);
    ctx.lineTo(cx - 4, top + 124);
    ctx.lineTo(cx - 17, top + 124);
    ctx.lineTo(cx - 13, top + 56);
    ctx.lineTo(cx - 16, top + 79);
    ctx.lineTo(cx - 28, top + 76);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (obj.id === 'car') {
    const x = obj.x;
    const y = obj.y;
    ctx.beginPath();
    ctx.moveTo(x + 10, y + 68);
    ctx.lineTo(x + 18, y + 40);
    ctx.lineTo(x + 54, y + 35);
    ctx.lineTo(x + 82, y + 12);
    ctx.lineTo(x + 148, y + 12);
    ctx.lineTo(x + 176, y + 35);
    ctx.lineTo(x + 198, y + 43);
    ctx.lineTo(x + 200, y + 68);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    for (const wx of [x + 48, x + 160]) {
      ctx.beginPath();
      ctx.arc(wx, y + 72, 16, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  } else {
    const x = obj.x;
    const y = obj.y;
    ctx.beginPath();
    ctx.moveTo(x + 12, y + 38);
    ctx.lineTo(x + 4, y + 22);
    ctx.lineTo(x + 16, y + 27);
    ctx.lineTo(x + 56, y + 25);
    ctx.lineTo(x + 68, y + 8);
    ctx.lineTo(x + 80, y + 11);
    ctx.lineTo(x + 90, y + 21);
    ctx.lineTo(x + 85, y + 30);
    ctx.lineTo(x + 73, y + 30);
    ctx.lineTo(x + 70, y + 64);
    ctx.lineTo(x + 60, y + 64);
    ctx.lineTo(x + 59, y + 46);
    ctx.lineTo(x + 28, y + 46);
    ctx.lineTo(x + 26, y + 64);
    ctx.lineTo(x + 16, y + 64);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  ctx.restore();
}

function drawSceneBase(
  c: CanvasRenderingContext2D,
  sx: number,
  sy: number,
  sw: number,
  sh: number,
): void {
  // Twilight sky
  const sky = c.createLinearGradient(0, sy, 0, sy + 185);
  sky.addColorStop(0, '#092430');
  sky.addColorStop(1, '#0e3642');
  c.fillStyle = sky;
  c.fillRect(sx, sy, sw, 186);

  // Soft stylized clouds
  c.fillStyle = 'rgba(153, 246, 228, 0.08)';
  for (const [cx, cy, rx, ry] of [
    [190, 92, 54, 15],
    [485, 76, 68, 17],
    [580, 118, 44, 12],
  ] as const) {
    c.beginPath();
    c.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
    c.fill();
  }

  // Distant horizon hills
  c.fillStyle = '#092028';
  c.beginPath();
  c.moveTo(sx, sy + 186);
  c.quadraticCurveTo(sx + 180, sy + 142, sx + 350, sy + 178);
  c.quadraticCurveTo(sx + 500, sy + 138, sx + sw, sy + 172);
  c.lineTo(sx + sw, sy + 186);
  c.closePath();
  c.fill();

  // Ground / road
  c.fillStyle = '#09151a';
  c.fillRect(sx, sy + 186, sw, sh - 186);

  c.strokeStyle = 'rgba(148, 163, 184, 0.2)';
  c.lineWidth = 2;
  c.setLineDash([18, 16]);
  c.beginPath();
  c.moveTo(sx + 18, sy + 266);
  c.lineTo(sx + sw - 18, sy + 266);
  c.stroke();
  c.setLineDash([]);
}

export const createUnetSegSurface: DemoFactory = (): DemoSurface => {
  const { canvas, ctx } = createSurfaceCanvas();
  let lastTimeMs = 0;
  let manualSplit: number | null = null;
  let sweepStart = -10;
  let edgeFlashStart = -10;

  function draw(timeMs: number): void {
    lastTimeMs = timeMs;
    if (!ctx) {
      return;
    }
    const tSec = timeMs / 1000;
    const sweepAge = tSec - sweepStart;
    const edgeLit = tSec - edgeFlashStart >= 0 && tSec - edgeFlashStart < 1.1;

    const splitFrac =
      sweepAge >= 0 && sweepAge < 1.6
        ? 0.08 + (sweepAge / 1.6) * 0.84
        : manualSplit !== null
          ? manualSplit
          : 0.48 + 0.16 * Math.sin(tSec * 0.75);

    const bg = ctx.createLinearGradient(0, 0, 0, DEMO_H);
    bg.addColorStop(0, '#07222b');
    bg.addColorStop(1, '#040e12');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, DEMO_W, DEMO_H);

    const sx = 18;
    const sy = 16;
    const sw = DEMO_W - 36;
    const sh = DEMO_H - 32;
    const splitX = sx + sw * Math.max(0.08, Math.min(0.92, splitFrac));

    roundRect(ctx, sx, sy, sw, sh, 12);
    ctx.fillStyle = '#071318';
    ctx.fill();
    ctx.strokeStyle = 'rgba(94, 234, 212, 0.36)';
    ctx.lineWidth = 1.4;
    ctx.stroke();

    ctx.save();
    roundRect(ctx, sx + 1, sy + 1, sw - 2, sh - 2, 11);
    ctx.clip();

    drawSceneBase(ctx, sx, sy, sw, sh);

    // LEFT side of scanner: Plain dark scene photo (unlabeled world)
    ctx.save();
    ctx.beginPath();
    ctx.rect(sx, sy, splitX - sx, sh);
    ctx.clip();
    for (const obj of SCENE_OBJECTS) {
      drawSceneSilhouette(ctx, obj, 'rgba(148, 163, 184, 0.34)', 'rgba(203, 213, 225, 0.55)', 1.8);
    }
    ctx.restore();

    // RIGHT side of scanner: Vivid color-coded AI segmentation masks
    ctx.save();
    ctx.beginPath();
    ctx.rect(splitX, sy, sx + sw - splitX, sh);
    ctx.clip();

    // Faint cyan AI scan tint
    ctx.fillStyle = 'rgba(20, 184, 166, 0.08)';
    ctx.fillRect(splitX, sy, sx + sw - splitX, sh);

    for (const obj of SCENE_OBJECTS) {
      drawSceneSilhouette(
        ctx,
        obj,
        `${obj.color}6e`,
        edgeLit ? '#ffffff' : obj.color,
        edgeLit ? 3.4 : 2.5,
      );
    }
    ctx.restore();

    // Crisp object tag pills (only appear once the AI scanner passes the object center)
    for (const obj of SCENE_OBJECTS) {
      const revealed = obj.x + obj.w * 0.45 >= splitX;
      if (!revealed) {
        continue;
      }
      ctx.font = `700 13.5px ${MONO}`;
      const tw = ctx.measureText(obj.label).width + 18;
      const tx = Math.max(sx + 10, Math.min(sx + sw - tw - 10, obj.x + obj.w / 2 - tw / 2));
      const ty = Math.max(sy + 44, obj.y - 28);
      roundRect(ctx, tx, ty, tw, 24, 6);
      ctx.fillStyle = obj.color;
      ctx.fill();
      ctx.fillStyle = '#041216';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(obj.label, tx + tw / 2, ty + 12.5);
    }

    // Glowing AI vision scanner divider (handle sits in clear upper sky so it never covers tags!)
    ctx.strokeStyle = '#5eead4';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(splitX, sy);
    ctx.lineTo(splitX, sy + sh);
    ctx.stroke();

    const handleY = sy + 96;
    roundRect(ctx, splitX - 14, handleY - 16, 28, 32, 7);
    ctx.fillStyle = '#062028';
    ctx.fill();
    ctx.strokeStyle = '#5eead4';
    ctx.lineWidth = 1.8;
    ctx.stroke();
    ctx.fillStyle = '#ccfbf1';
    ctx.font = `700 14px ${MONO}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('⇄', splitX, handleY + 0.5);

    // Clean top corner badges
    ctx.textBaseline = 'alphabetic';
    ctx.font = `700 14.5px ${MONO}`;
    ctx.textAlign = 'left';
    ctx.fillStyle = '#e2e8f0';
    ctx.fillText('PHOTO', sx + 16, sy + 28);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#5eead4';
    ctx.fillText('AI OBJECT MASKS', sx + sw - 16, sy + 28);

    ctx.restore();
  }

  function triggerMove(moveIndex: number): void {
    const tSec = lastTimeMs / 1000;
    if (moveIndex === 0) {
      edgeFlashStart = tSec;
      manualSplit = 0.12;
    } else {
      sweepStart = tSec;
      manualSplit = null;
    }
    draw(lastTimeMs);
  }

  draw(0);

  return {
    canvas,
    update: draw,
    triggerMove,
    pointer(x: number, _y: number, kind: PointerKind): void {
      if (kind === 'leave') {
        manualSplit = null;
        return;
      }
      if (kind === 'move' && x >= 18 && x <= DEMO_W - 18) {
        manualSplit = (x - 18) / (DEMO_W - 36);
      } else if (kind === 'click') {
        sweepStart = lastTimeMs / 1000;
        manualSplit = null;
      }
    },
    dispose(): void {
      /* nothing to release */
    },
  };
};

// 3. LSTM Forecast — Clean Glowing Past Wave -> Future Prediction Beam
interface StockSeries {
  readonly sym: string;
  readonly target: string;
  readonly delta: string;
  readonly points: readonly number[];
  readonly forecast: readonly number[];
}

const STOCKS: readonly StockSeries[] = [
  {
    sym: 'AAPL',
    target: '$241',
    delta: '+11%',
    points: [0.24, 0.34, 0.29, 0.44, 0.52, 0.46, 0.58, 0.65],
    forecast: [0.71, 0.78, 0.85],
  },
  {
    sym: 'TSLA',
    target: '$278',
    delta: '+15%',
    points: [0.54, 0.42, 0.34, 0.48, 0.6, 0.5, 0.56, 0.62],
    forecast: [0.69, 0.74, 0.83],
  },
  {
    sym: 'GOOGL',
    target: '$206',
    delta: '+9%',
    points: [0.34, 0.38, 0.45, 0.42, 0.53, 0.59, 0.57, 0.66],
    forecast: [0.71, 0.76, 0.82],
  },
];

const STOCK_SWITCH_RECT = { x: 24, y: 18, w: 190, h: 42 };

export const createLstmForecastSurface: DemoFactory = (): DemoSurface => {
  const { canvas, ctx } = createSurfaceCanvas();
  let lastTimeMs = 0;
  let stockIdx = 0;
  let wavePulseStart = -10;
  let coneGrowStart = -10;

  function draw(timeMs: number): void {
    lastTimeMs = timeMs;
    if (!ctx) {
      return;
    }
    const tSec = timeMs / 1000;
    const stock = STOCKS[stockIdx] ?? STOCKS[0]!;
    const coneAge = tSec - coneGrowStart;
    const coneFrac = coneAge >= 0 && coneAge < 0.9 ? coneAge / 0.9 : 1;
    const waveAge = tSec - wavePulseStart;
    const waveActive = waveAge >= 0 && waveAge < 1.3;

    // Lush deep violet backdrop
    const bg = ctx.createLinearGradient(0, 0, 0, DEMO_H);
    bg.addColorStop(0, '#190d30');
    bg.addColorStop(1, '#090512');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, DEMO_W, DEMO_H);

    // Top-left Stock Badge (big, clean, clickable)
    roundRect(
      ctx,
      STOCK_SWITCH_RECT.x,
      STOCK_SWITCH_RECT.y,
      STOCK_SWITCH_RECT.w,
      STOCK_SWITCH_RECT.h,
      10,
    );
    ctx.fillStyle = 'rgba(168, 85, 247, 0.2)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(216, 180, 254, 0.45)';
    ctx.lineWidth = 1.4;
    ctx.stroke();

    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffffff';
    ctx.font = `700 20px ${SANS}`;
    ctx.fillText(stock.sym, STOCK_SWITCH_RECT.x + 16, STOCK_SWITCH_RECT.y + 22);

    ctx.textAlign = 'right';
    ctx.fillStyle = '#5eead4';
    ctx.font = `700 15px ${MONO}`;
    ctx.fillText(
      stock.delta,
      STOCK_SWITCH_RECT.x + STOCK_SWITCH_RECT.w - 14,
      STOCK_SWITCH_RECT.y + 22,
    );

    // Top-right Predicted Target Pill
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#c4b5fd';
    ctx.font = `600 13px ${MONO}`;
    ctx.fillText('30-DAY FORECAST', DEMO_W - 26, 30);
    ctx.fillStyle = '#5eead4';
    ctx.font = `700 22px ${SANS}`;
    ctx.fillText(`${stock.target} ↑`, DEMO_W - 26, 54);

    // Wide open chart area
    const plotL = 28;
    const plotR = DEMO_W - 28;
    const plotT = 82;
    const plotB = 278;
    const plotW = plotR - plotL;
    const plotH = plotB - plotT;

    // 2 whisper-quiet horizontal guide lines
    ctx.strokeStyle = 'rgba(216, 180, 254, 0.09)';
    ctx.lineWidth = 1;
    for (const frac of [0.33, 0.67]) {
      const y = plotB - plotH * frac;
      ctx.beginPath();
      ctx.moveTo(plotL, y);
      ctx.lineTo(plotR, y);
      ctx.stroke();
    }

    const histCount = stock.points.length;
    const foreCount = stock.forecast.length;
    const nowX = plotL + plotW * 0.62;
    const toHistX = (i: number): number => plotL + (i / (histCount - 1)) * (nowX - plotL);
    const toForeX = (k: number): number => nowX + ((k + 1) / foreCount) * (plotR - nowX) * coneFrac;
    const toY = (v: number): number => plotB - v * plotH;

    // Vertical glowing TODAY divider
    ctx.strokeStyle = 'rgba(94, 234, 212, 0.42)';
    ctx.lineWidth = 1.6;
    ctx.setLineDash([6, 6]);
    ctx.beginPath();
    ctx.moveTo(nowX, plotT);
    ctx.lineTo(nowX, plotB);
    ctx.stroke();
    ctx.setLineDash([]);

    // Soft area gradient under historical curve
    const areaGrad = ctx.createLinearGradient(0, plotT, 0, plotB);
    areaGrad.addColorStop(0, 'rgba(192, 132, 252, 0.34)');
    areaGrad.addColorStop(1, 'rgba(192, 132, 252, 0)');
    ctx.beginPath();
    ctx.moveTo(toHistX(0), plotB);
    stock.points.forEach((v, i) => {
      ctx.lineTo(toHistX(i), toY(v));
    });
    ctx.lineTo(nowX, plotB);
    ctx.closePath();
    ctx.fillStyle = areaGrad;
    ctx.fill();

    // Thick luminous violet historical price curve
    ctx.strokeStyle = '#c084fc';
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    stock.points.forEach((v, i) => {
      const px = toHistX(i);
      const py = toY(v);
      if (i === 0) {
        ctx.moveTo(px, py);
      } else {
        ctx.lineTo(px, py);
      }
    });
    ctx.stroke();

    // Traveling memory wave pulse along past curve
    const pulsePos = waveActive
      ? (waveAge / 1.3) * (histCount - 1)
      : ((tSec * 0.45) % 1) * (histCount - 1);
    const segIdx = Math.min(histCount - 2, Math.floor(pulsePos));
    const segU = pulsePos - segIdx;
    const pA = stock.points[segIdx] ?? 0.5;
    const pB = stock.points[segIdx + 1] ?? 0.5;
    const pulseX = toHistX(segIdx) + (toHistX(segIdx + 1) - toHistX(segIdx)) * segU;
    const pulseY = toY(pA + (pB - pA) * segU);
    const pGlow = ctx.createRadialGradient(pulseX, pulseY, 2, pulseX, pulseY, waveActive ? 22 : 13);
    pGlow.addColorStop(0, '#ffffff');
    pGlow.addColorStop(0.45, '#e879f9');
    pGlow.addColorStop(1, 'rgba(232, 121, 249, 0)');
    ctx.fillStyle = pGlow;
    ctx.beginPath();
    ctx.arc(pulseX, pulseY, waveActive ? 22 : 13, 0, Math.PI * 2);
    ctx.fill();

    // Luminous Teal Future Forecast Cone
    const lastV = stock.points[histCount - 1] ?? 0.6;
    const fPts = stock.forecast.map((v, k) => ({
      x: toForeX(k),
      y: toY(v),
      spread: (k + 1) * 16 * coneFrac,
    }));

    const coneGrad = ctx.createLinearGradient(nowX, 0, plotR, 0);
    coneGrad.addColorStop(0, 'rgba(45, 212, 191, 0.32)');
    coneGrad.addColorStop(1, 'rgba(45, 212, 191, 0.08)');
    ctx.beginPath();
    ctx.moveTo(nowX, toY(lastV));
    for (const pt of fPts) {
      ctx.lineTo(pt.x, pt.y - pt.spread);
    }
    for (let k = fPts.length - 1; k >= 0; k -= 1) {
      const pt = fPts[k]!;
      ctx.lineTo(pt.x, pt.y + pt.spread);
    }
    ctx.closePath();
    ctx.fillStyle = coneGrad;
    ctx.fill();

    // Dashed bright teal prediction center line
    ctx.strokeStyle = '#5eead4';
    ctx.lineWidth = 3.6;
    ctx.setLineDash([8, 6]);
    ctx.beginPath();
    ctx.moveTo(nowX, toY(lastV));
    for (const pt of fPts) {
      ctx.lineTo(pt.x, pt.y);
    }
    ctx.stroke();
    ctx.setLineDash([]);

    // TODAY beacon orb
    const nowY = toY(lastV);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(nowX, nowY, 6.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#5eead4';
    ctx.lineWidth = 2.5;
    ctx.stroke();

    // Future endpoint glowing dot
    const tip = fPts[fPts.length - 1];
    if (tip) {
      const tipGlow = ctx.createRadialGradient(tip.x, tip.y, 2, tip.x, tip.y, 18);
      tipGlow.addColorStop(0, '#5eead4');
      tipGlow.addColorStop(1, 'rgba(94, 234, 212, 0)');
      ctx.fillStyle = tipGlow;
      ctx.beginPath();
      ctx.arc(tip.x, tip.y, 18, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(tip.x, tip.y, 5.5, 0, Math.PI * 2);
      ctx.fill();
    }

    // Clean simple bottom labels
    ctx.textBaseline = 'alphabetic';
    ctx.font = `700 15px ${MONO}`;
    ctx.textAlign = 'center';
    ctx.fillStyle = '#d8b4fe';
    ctx.fillText('PAST', (plotL + nowX) / 2, 312);

    ctx.fillStyle = '#ffffff';
    ctx.fillText('TODAY', nowX, 312);

    ctx.fillStyle = '#5eead4';
    ctx.fillText('FUTURE', (nowX + plotR) / 2, 312);
  }

  function triggerMove(moveIndex: number): void {
    const tSec = lastTimeMs / 1000;
    if (moveIndex === 0) {
      wavePulseStart = tSec;
    } else {
      stockIdx = (stockIdx + 1) % STOCKS.length;
      coneGrowStart = tSec;
    }
    draw(lastTimeMs);
  }

  draw(0);

  return {
    canvas,
    update: draw,
    triggerMove,
    pointer(x: number, y: number, kind: PointerKind): void {
      if (kind !== 'click') {
        return;
      }
      if (inRect(x, y, STOCK_SWITCH_RECT) || y > 60) {
        triggerMove(1);
      }
    },
    dispose(): void {
      /* nothing to release */
    },
  };
};
