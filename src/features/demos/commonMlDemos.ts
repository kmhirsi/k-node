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

// 1. SpriteGen (DNN/pokemon_sprites) — Detailed Artwork -> Gen 5 18x18 Pixel Sprite Wipe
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
    name: 'GEN5 CLASSIC',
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
        ? 0.36 + (sweepAge / 1.3) * 0.28
        : manualSplit !== null
          ? manualSplit
          : 0.5 + 0.045 * Math.sin(tSec * 1.2);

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

    // Wide crisp split comparison frame
    const vx = 24;
    const vy = 20;
    const vw = DEMO_W - 48;
    const vh = 258;
    const splitX = vx + vw * Math.max(0.14, Math.min(0.86, splitFrac));

    roundRect(ctx, vx, vy, vw, vh, 10);
    ctx.fillStyle = '#0d061a';
    ctx.fill();
    ctx.strokeStyle = 'rgba(192, 132, 252, 0.36)';
    ctx.lineWidth = 1.3;
    ctx.stroke();

    const cx = vx + vw / 2;
    const cy = vy + vh / 2 + 8;

    // Subtle Gen-5 battle ground platform ellipse
    ctx.save();
    roundRect(ctx, vx + 1, vy + 1, vw - 2, vh - 2, 9);
    ctx.clip();

    const platform = ctx.createRadialGradient(cx, cy + 78, 12, cx, cy + 78, 150);
    platform.addColorStop(0, 'rgba(192, 132, 252, 0.28)');
    platform.addColorStop(1, 'rgba(192, 132, 252, 0)');
    ctx.fillStyle = platform;
    ctx.beginPath();
    ctx.ellipse(cx, cy + 78, 150, 32, 0, 0, Math.PI * 2);
    ctx.fill();

    // Left clip: High-res cel-shaded creature artwork
    ctx.save();
    ctx.beginPath();
    ctx.rect(vx, vy, splitX - vx, vh);
    ctx.clip();

    // Soft studio glow behind smooth artwork
    const artGlow = ctx.createRadialGradient(cx - 10, cy - 10, 14, cx, cy, 130);
    artGlow.addColorStop(0, `${c2}55`);
    artGlow.addColorStop(1, 'rgba(13, 6, 26, 0)');
    ctx.fillStyle = artGlow;
    ctx.fillRect(vx, vy, splitX - vx, vh);

    // Smooth pointed ears
    ctx.fillStyle = c2;
    ctx.strokeStyle = c1;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(cx - 56, cy - 34);
    ctx.quadraticCurveTo(cx - 66, cy - 96, cx - 22, cy - 58);
    ctx.lineTo(cx + 22, cy - 58);
    ctx.quadraticCurveTo(cx + 66, cy - 96, cx + 56, cy - 34);
    ctx.quadraticCurveTo(cx + 82, cy + 8, cx + 56, cy + 56);
    ctx.quadraticCurveTo(cx, cy + 86, cx - 56, cy + 56);
    ctx.quadraticCurveTo(cx - 82, cy + 8, cx - 56, cy - 34);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Inner ear highlights (both sides)
    ctx.fillStyle = c5;
    ctx.beginPath();
    ctx.moveTo(cx - 46, cy - 42);
    ctx.lineTo(cx - 48, cy - 72);
    ctx.lineTo(cx - 28, cy - 52);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(cx + 46, cy - 42);
    ctx.lineTo(cx + 48, cy - 72);
    ctx.lineTo(cx + 28, cy - 52);
    ctx.closePath();
    ctx.fill();

    // Chest crest + both eyes
    ctx.fillStyle = c5;
    ctx.beginPath();
    ctx.ellipse(cx, cy + 28, 40, 30, 0, 0, Math.PI * 2);
    ctx.fill();

    for (const dir of [-1, 1] as const) {
      ctx.fillStyle = c1;
      ctx.beginPath();
      ctx.ellipse(cx + dir * 28, cy - 12, 13, 15, dir * 0.1, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = c3;
      ctx.beginPath();
      ctx.ellipse(cx + dir * 26, cy - 12, 8.5, 11, dir * 0.1, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(cx + dir * 26 - 3, cy - 17, 3.5, 0, Math.PI * 2);
      ctx.fill();
    }

    // Blush gem
    ctx.fillStyle = c4;
    ctx.beginPath();
    ctx.ellipse(cx, cy + 2, 10, 6, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Right clip: Crisp 18x18 Gen 5 pixel sprite + pixel grid overlay
    ctx.save();
    ctx.beginPath();
    ctx.rect(splitX, vy, vx + vw - splitX, vh);
    ctx.clip();

    // Retro pixel grid background on right half
    ctx.strokeStyle = 'rgba(94, 234, 212, 0.06)';
    ctx.lineWidth = 1;
    const px = 11;
    const gx0 = Math.round(cx - 9 * px);
    const gy0 = Math.round(cy - 9 * px);
    for (let x = gx0 - 88; x < vx + vw; x += px) {
      ctx.beginPath();
      ctx.moveTo(x, vy);
      ctx.lineTo(x, vy + vh);
      ctx.stroke();
    }
    for (let y = gy0 - 44; y < vy + vh; y += px) {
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
        ctx.fillRect(gx0 + cIdx * px, gy0 + rIdx * px, px - 0.5, px - 0.5);
      }
    });
    ctx.restore();

    // Crisp wipe divider + drag handle pill
    ctx.strokeStyle = '#e879f9';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(splitX, vy + 2);
    ctx.lineTo(splitX, vy + vh - 2);
    ctx.stroke();

    roundRect(ctx, splitX - 11, vy + vh / 2 - 14, 22, 28, 6);
    ctx.fillStyle = '#180c2e';
    ctx.fill();
    ctx.strokeStyle = '#e879f9';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.fillStyle = '#f5d0fe';
    ctx.font = `700 10px ${MONO}`;
    ctx.textAlign = 'center';
    ctx.fillText('⇄', splitX, vy + vh / 2 + 4);

    // Top-left & top-right corner labels inside frame
    ctx.fillStyle = '#e9d5ff';
    ctx.font = `700 10.5px ${MONO}`;
    ctx.textAlign = 'left';
    ctx.fillText('HD ARTWORK INPUT', vx + 14, vy + 22);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#5eead4';
    ctx.fillText('GEN-5 SPRITE (64×64)', vx + vw - 14, vy + 22);
    ctx.restore();

    // Clean non-overlapping bottom bar: Left label | Center swatches | Right hint
    const footY = 306;
    ctx.textAlign = 'left';
    ctx.fillStyle = '#d8b4fe';
    ctx.font = `700 11px ${MONO}`;
    ctx.fillText(`PALETTE: ${palette.name}`, 24, footY);

    const vals = [c1, c2, c3, c4, c5];
    const swatchStartX = 278;
    vals.forEach((col, i) => {
      ctx.fillStyle = col;
      roundRect(ctx, swatchStartX + i * 26, footY - 14, 18, 18, 4);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.45)';
      ctx.lineWidth = 1;
      ctx.stroke();
    });

    ctx.textAlign = 'right';
    ctx.fillStyle = '#94a3b8';
    ctx.font = `600 10px ${MONO}`;
    ctx.fillText('MOVE WIPE · CLICK PALETTE', DEMO_W - 24, footY);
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
      if (kind === 'move' && x >= 24 && x <= DEMO_W - 24) {
        manualSplit = (x - 24) / (DEMO_W - 48);
      } else if (kind === 'click') {
        paletteIdx = (paletteIdx + 1) % SPRITE_PALETTES.length;
      }
    },
    dispose(): void {
      /* nothing to release */
    },
  };
};

// 2. U-Net Seg (DNN/segmentation) — Labeled U-Net + Real Object Silhouette Masks (PASCAL VOC)
interface VocRegion {
  readonly id: 'plane' | 'person' | 'car' | 'dog';
  readonly label: string;
  readonly color: string;
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
  readonly iou: string;
}

const VOC_REGIONS: readonly VocRegion[] = [
  { id: 'plane', label: 'aeroplane', color: '#38bdf8', x: 64, y: 146, w: 148, h: 46, iou: '0.84' },
  { id: 'person', label: 'person', color: '#2dd4bf', x: 244, y: 186, w: 56, h: 102, iou: '0.88' },
  { id: 'car', label: 'car', color: '#fbbf24', x: 342, y: 214, w: 162, h: 74, iou: '0.81' },
  { id: 'dog', label: 'dog', color: '#f472b6', x: 536, y: 230, w: 82, h: 58, iou: '0.79' },
];

function drawVocSilhouette(
  ctx: CanvasRenderingContext2D,
  reg: VocRegion,
  fill: string,
  stroke: string,
  lineW: number,
): void {
  ctx.save();
  ctx.fillStyle = fill;
  ctx.strokeStyle = stroke;
  ctx.lineWidth = lineW;
  ctx.lineJoin = 'round';

  if (reg.id === 'plane') {
    const x = reg.x;
    const y = reg.y + 22;
    ctx.beginPath();
    ctx.moveTo(x + 12, y + 6);
    ctx.lineTo(x + 48, y + 2);
    ctx.lineTo(x + 84, y - 16);
    ctx.lineTo(x + 100, y - 14);
    ctx.lineTo(x + 88, y + 1);
    ctx.lineTo(x + 132, y - 1);
    ctx.quadraticCurveTo(x + 146, y + 4, x + 134, y + 10);
    ctx.lineTo(x + 82, y + 12);
    ctx.lineTo(x + 62, y + 20);
    ctx.lineTo(x + 48, y + 18);
    ctx.lineTo(x + 56, y + 11);
    ctx.lineTo(x + 18, y + 12);
    ctx.lineTo(x + 6, y - 4);
    ctx.lineTo(x + 16, y - 4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (reg.id === 'person') {
    const cx = reg.x + reg.w / 2;
    const top = reg.y + 4;
    // Head
    ctx.beginPath();
    ctx.arc(cx, top + 12, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Torso & legs silhouette
    ctx.beginPath();
    ctx.moveTo(cx - 16, top + 28);
    ctx.quadraticCurveTo(cx, top + 23, cx + 16, top + 28);
    ctx.lineTo(cx + 22, top + 58);
    ctx.lineTo(cx + 13, top + 60);
    ctx.lineTo(cx + 10, top + 42);
    ctx.lineTo(cx + 13, top + 96);
    ctx.lineTo(cx + 3, top + 96);
    ctx.lineTo(cx, top + 66);
    ctx.lineTo(cx - 3, top + 96);
    ctx.lineTo(cx - 13, top + 96);
    ctx.lineTo(cx - 10, top + 42);
    ctx.lineTo(cx - 13, top + 60);
    ctx.lineTo(cx - 22, top + 58);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (reg.id === 'car') {
    const x = reg.x;
    const y = reg.y;
    ctx.beginPath();
    ctx.moveTo(x + 8, y + 54);
    ctx.lineTo(x + 14, y + 32);
    ctx.lineTo(x + 42, y + 28);
    ctx.lineTo(x + 64, y + 10);
    ctx.lineTo(x + 116, y + 10);
    ctx.lineTo(x + 138, y + 28);
    ctx.lineTo(x + 156, y + 34);
    ctx.lineTo(x + 158, y + 54);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Wheels
    for (const wx of [x + 38, x + 126]) {
      ctx.beginPath();
      ctx.arc(wx, y + 58, 12, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  } else {
    // Dog silhouette
    const x = reg.x;
    const y = reg.y;
    ctx.beginPath();
    ctx.moveTo(x + 10, y + 34);
    ctx.lineTo(x + 4, y + 20);
    ctx.lineTo(x + 14, y + 24);
    ctx.lineTo(x + 50, y + 22);
    ctx.lineTo(x + 60, y + 8);
    ctx.lineTo(x + 70, y + 10);
    ctx.lineTo(x + 78, y + 18);
    ctx.lineTo(x + 74, y + 25);
    ctx.lineTo(x + 64, y + 25);
    ctx.lineTo(x + 62, y + 54);
    ctx.lineTo(x + 53, y + 54);
    ctx.lineTo(x + 52, y + 39);
    ctx.lineTo(x + 26, y + 39);
    ctx.lineTo(x + 24, y + 54);
    ctx.lineTo(x + 15, y + 54);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
}

export const createUnetSegSurface: DemoFactory = (): DemoSurface => {
  const { canvas, ctx } = createSurfaceCanvas();
  let lastTimeMs = 0;
  let activeRegion = 1;
  let skipPulseStart = -10;
  let maskSweepStart = -10;

  function draw(timeMs: number): void {
    lastTimeMs = timeMs;
    if (!ctx) {
      return;
    }
    const tSec = timeMs / 1000;
    const skipAge = tSec - skipPulseStart;
    const maskAge = tSec - maskSweepStart;

    const bg = ctx.createLinearGradient(0, 0, 0, DEMO_H);
    bg.addColorStop(0, '#07222b');
    bg.addColorStop(1, '#040e12');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, DEMO_W, DEMO_H);

    // Header
    ctx.fillStyle = '#99f6e4';
    ctx.font = `700 10.5px ${MONO}`;
    ctx.textAlign = 'left';
    ctx.fillText('U-NET · RESNET50 ENCODER → DECODER', 24, 22);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#5eead4';
    ctx.fillText('PASCAL VOC 21 · mIoU 0.83', DEMO_W - 24, 22);

    // Top U-shaped Encoder -> Bottleneck -> Decoder diagram
    const encX = [104, 174, 244, 342, 440, 510, 580];
    const ys = [46, 56, 66, 76, 66, 56, 46];
    const hs = [42, 34, 26, 20, 26, 34, 42];
    const skipLit = skipAge >= 0 && skipAge < 1.2;

    for (let i = 0; i < 3; i += 1) {
      const y = ys[i] ?? 50;
      ctx.strokeStyle = skipLit ? '#5eead4' : 'rgba(94, 234, 212, 0.28)';
      ctx.lineWidth = skipLit ? 2.1 : 1.1;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo((encX[i] ?? 0) + 18, y);
      ctx.lineTo((encX[6 - i] ?? 0) - 18, y);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    encX.forEach((x, idx) => {
      const y = ys[idx] ?? 55;
      const h = hs[idx] ?? 28;
      const wave = Math.floor(tSec * 4.2) % 7 === idx;
      roundRect(ctx, x - 16, y - h / 2, 32, h, 4);
      ctx.fillStyle =
        idx === 3
          ? 'rgba(45, 212, 191, 0.36)'
          : wave
            ? 'rgba(94, 234, 212, 0.32)'
            : 'rgba(13, 107, 122, 0.28)';
      ctx.fill();
      ctx.strokeStyle = wave || idx === 3 ? '#5eead4' : 'rgba(94, 234, 212, 0.5)';
      ctx.lineWidth = 1.3;
      ctx.stroke();
    });
    ctx.fillStyle = '#85939a';
    ctx.font = `600 9px ${MONO}`;
    ctx.textAlign = 'center';
    ctx.fillText('ENC', 174, 96);
    ctx.fillStyle = '#5eead4';
    ctx.fillText('BOTTLENECK', 342, 101);
    ctx.fillStyle = '#85939a';
    ctx.fillText('DEC', 510, 96);

    // Bottom Scene Viewport with real stylized skyline/road + semantic pixel silhouettes
    const sx = 24;
    const sy = 114;
    const sw = DEMO_W - 48;
    const sh = 202;
    roundRect(ctx, sx, sy, sw, sh, 8);
    ctx.fillStyle = '#071318';
    ctx.fill();
    ctx.strokeStyle = 'rgba(94, 234, 212, 0.34)';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    ctx.save();
    roundRect(ctx, sx + 1, sy + 1, sw - 2, sh - 2, 7);
    ctx.clip();

    // Subtle sky & ground plane horizon
    const skyGrad = ctx.createLinearGradient(0, sy, 0, sy + 125);
    skyGrad.addColorStop(0, '#0a1f28');
    skyGrad.addColorStop(1, '#0d2a34');
    ctx.fillStyle = skyGrad;
    ctx.fillRect(sx, sy, sw, 126);

    ctx.fillStyle = '#0a1418';
    ctx.fillRect(sx, sy + 126, sw, sh - 126);
    ctx.strokeStyle = 'rgba(94, 234, 212, 0.14)';
    ctx.beginPath();
    ctx.moveTo(sx, sy + 126);
    ctx.lineTo(sx + sw, sy + 126);
    ctx.stroke();

    // Dashed road line
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.16)';
    ctx.setLineDash([14, 14]);
    ctx.beginPath();
    ctx.moveTo(sx + 16, sy + 178);
    ctx.lineTo(sx + sw - 16, sy + 178);
    ctx.stroke();
    ctx.setLineDash([]);

    const sweepFrac = maskAge >= 0 && maskAge < 1.5 ? maskAge / 1.5 : 1;
    const sweepRight = sx + sw * sweepFrac;

    VOC_REGIONS.forEach((reg, idx) => {
      const revealed = reg.x + reg.w * 0.35 <= sweepRight;
      const focused = idx === activeRegion;

      // Base grayscale raw scene object + semantic mask fill when revealed
      drawVocSilhouette(
        ctx,
        reg,
        revealed ? `${reg.color}${focused ? '68' : '42'}` : 'rgba(148, 163, 184, 0.24)',
        revealed ? reg.color : 'rgba(148, 163, 184, 0.45)',
        focused ? 2.4 : 1.5,
      );

      if (revealed) {
        const tag = `${reg.label} ${reg.iou}`;
        ctx.font = `700 9.5px ${MONO}`;
        const tw = ctx.measureText(tag).width + 10;
        const tx = Math.min(sx + sw - tw - 8, reg.x);
        const ty = Math.max(sy + 8, reg.y - 18);
        roundRect(ctx, tx, ty, tw, 15, 3);
        ctx.fillStyle = reg.color;
        ctx.fill();
        ctx.fillStyle = '#041014';
        ctx.textAlign = 'left';
        ctx.fillText(tag, tx + 5, ty + 11);
      }
    });

    if (maskAge >= 0 && maskAge < 1.5) {
      ctx.strokeStyle = '#5eead4';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(sweepRight, sy);
      ctx.lineTo(sweepRight, sy + sh);
      ctx.stroke();
    }
    ctx.restore();
  }

  function triggerMove(moveIndex: number): void {
    const tSec = lastTimeMs / 1000;
    if (moveIndex === 0) {
      skipPulseStart = tSec;
    } else {
      maskSweepStart = tSec;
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
        return;
      }
      VOC_REGIONS.forEach((reg, idx) => {
        if (inRect(x, y, reg)) {
          activeRegion = idx;
        }
      });
    },
    dispose(): void {
      /* nothing to release */
    },
  };
};

// 3. LSTM Forecast (DNN/time_series) — Rich Grid, Area Gradient, Wider Forecast Cone & Gate Bars
interface TickerSeries {
  readonly sym: string;
  readonly low: number;
  readonly high: number;
  readonly target: number;
  readonly points: readonly number[];
  readonly forecast: readonly number[];
  readonly rmse: string;
}

const TICKERS: readonly TickerSeries[] = [
  {
    sym: 'AAPL',
    low: 180,
    high: 250,
    target: 241,
    points: [0.3, 0.36, 0.33, 0.43, 0.51, 0.47, 0.57, 0.62, 0.59, 0.68],
    forecast: [0.72, 0.77, 0.81, 0.86],
    rmse: '2.14',
  },
  {
    sym: 'GOOGL',
    low: 155,
    high: 215,
    target: 204,
    points: [0.4, 0.37, 0.44, 0.49, 0.46, 0.55, 0.61, 0.58, 0.66, 0.7],
    forecast: [0.73, 0.77, 0.8, 0.84],
    rmse: '1.92',
  },
  {
    sym: 'META',
    low: 470,
    high: 610,
    target: 594,
    points: [0.26, 0.35, 0.44, 0.4, 0.52, 0.6, 0.58, 0.67, 0.73, 0.71],
    forecast: [0.75, 0.8, 0.84, 0.88],
    rmse: '4.05',
  },
  {
    sym: 'TSLA',
    low: 200,
    high: 290,
    target: 271,
    points: [0.56, 0.48, 0.4, 0.5, 0.62, 0.54, 0.47, 0.57, 0.63, 0.6],
    forecast: [0.65, 0.71, 0.69, 0.77],
    rmse: '5.18',
  },
];

function tickerPillRect(idx: number): { x: number; y: number; w: number; h: number } {
  return { x: 24 + idx * 80, y: 16, w: 72, h: 26 };
}

export const createLstmForecastSurface: DemoFactory = (): DemoSurface => {
  const { canvas, ctx } = createSurfaceCanvas();
  let lastTimeMs = 0;
  let tickerIdx = 0;
  let gatePulseUntil = -10;
  let coneGrowStart = -10;

  function draw(timeMs: number): void {
    lastTimeMs = timeMs;
    if (!ctx) {
      return;
    }
    const tSec = timeMs / 1000;
    const series = TICKERS[tickerIdx] ?? TICKERS[0]!;
    const gateHot = tSec < gatePulseUntil;
    const coneFrac =
      tSec - coneGrowStart >= 0 && tSec - coneGrowStart < 1.0 ? (tSec - coneGrowStart) / 1.0 : 1;

    const bg = ctx.createLinearGradient(0, 0, 0, DEMO_H);
    bg.addColorStop(0, '#180c2e');
    bg.addColorStop(1, '#090512');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, DEMO_W, DEMO_H);

    // Ticker pills
    TICKERS.forEach((tk, idx) => {
      const r = tickerPillRect(idx);
      const active = idx === tickerIdx;
      roundRect(ctx, r.x, r.y, r.w, r.h, 5);
      ctx.fillStyle = active ? 'rgba(168, 85, 247, 0.38)' : 'rgba(255, 255, 255, 0.05)';
      ctx.fill();
      ctx.strokeStyle = active ? '#e879f9' : 'rgba(192, 132, 252, 0.28)';
      ctx.lineWidth = active ? 1.5 : 1;
      ctx.stroke();
      ctx.fillStyle = active ? '#ffffff' : '#c4b5fd';
      ctx.font = `700 11px ${MONO}`;
      ctx.textAlign = 'center';
      ctx.fillText(tk.sym, r.x + r.w / 2, r.y + 17);
    });

    // Animated LSTM cell gate pills with visual fill bars (f_t, i_t, o_t)
    const gates = ['f_t', 'i_t', 'o_t'];
    gates.forEach((g, idx) => {
      const gx = DEMO_W - 224 + idx * 68;
      const val = 0.35 + 0.55 * (0.5 + 0.5 * Math.sin(tSec * (gateHot ? 9 : 2.1) + idx * 2.1));
      roundRect(ctx, gx, 16, 60, 26, 5);
      ctx.fillStyle = 'rgba(26, 13, 46, 0.9)';
      ctx.fill();
      roundRect(ctx, gx + 2, 18, 56 * val, 22, 3);
      ctx.fillStyle = gateHot ? 'rgba(45, 212, 191, 0.36)' : 'rgba(168, 85, 247, 0.34)';
      ctx.fill();
      roundRect(ctx, gx, 16, 60, 26, 5);
      ctx.strokeStyle = gateHot ? '#5eead4' : 'rgba(192, 132, 252, 0.42)';
      ctx.stroke();
      ctx.fillStyle = '#f3e8ff';
      ctx.font = `600 10px ${MONO}`;
      ctx.textAlign = 'center';
      ctx.fillText(`${g} ${val.toFixed(1)}`, gx + 30, 33);
    });

    // Main Chart Viewport
    const cx = 24;
    const cy = 56;
    const cw = DEMO_W - 48;
    const ch = 236;
    roundRect(ctx, cx, cy, cw, ch, 8);
    ctx.fillStyle = 'rgba(11, 5, 22, 0.92)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(192, 132, 252, 0.28)';
    ctx.stroke();

    const plotL = cx + 52;
    const plotR = cx + cw - 20;
    const plotT = cy + 20;
    const plotB = cy + ch - 30;
    const plotW = plotR - plotL;
    const plotH = plotB - plotT;

    // Horizontal price gridlines + $ labels
    for (let row = 0; row <= 3; row += 1) {
      const f = row / 3;
      const gy = plotB - f * plotH;
      const price = Math.round(series.low + f * (series.high - series.low));
      ctx.strokeStyle = 'rgba(192, 132, 252, 0.1)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(plotL, gy);
      ctx.lineTo(plotR, gy);
      ctx.stroke();
      ctx.textAlign = 'right';
      ctx.fillStyle = '#94a3b8';
      ctx.font = `500 9.5px ${MONO}`;
      ctx.fillText(`$${price}`, plotL - 8, gy + 3);
    }

    const histCount = series.points.length;
    const foreCount = series.forecast.length;
    // Allocate 68% width to history, 32% width to 30-day forecast cone!
    const histEndX = plotL + plotW * 0.68;
    const toHistX = (i: number): number => plotL + (i / (histCount - 1)) * (histEndX - plotL);
    const toForeX = (k: number): number =>
      histEndX + ((k + 1) / foreCount) * (plotR - histEndX) * coneFrac;
    const toY = (v: number): number => plotB - v * plotH;

    // Vertical NOW separator line
    ctx.strokeStyle = 'rgba(94, 234, 212, 0.34)';
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(histEndX, plotT);
    ctx.lineTo(histEndX, plotB);
    ctx.stroke();
    ctx.setLineDash([]);

    // X-axis labels
    ctx.textAlign = 'center';
    ctx.fillStyle = '#94a3b8';
    ctx.font = `500 9px ${MONO}`;
    ctx.fillText('-90d', plotL + 10, plotB + 17);
    ctx.fillText('-45d', (plotL + histEndX) / 2, plotB + 17);
    ctx.fillStyle = '#5eead4';
    ctx.fillText('NOW', histEndX, plotB + 17);
    ctx.fillText('+30d', plotR - 14, plotB + 17);

    // Gradient area fill under historical line
    const areaGrad = ctx.createLinearGradient(0, plotT, 0, plotB);
    areaGrad.addColorStop(0, 'rgba(192, 132, 252, 0.28)');
    areaGrad.addColorStop(1, 'rgba(192, 132, 252, 0.01)');
    ctx.beginPath();
    ctx.moveTo(toHistX(0), plotB);
    series.points.forEach((v, i) => {
      ctx.lineTo(toHistX(i), toY(v));
    });
    ctx.lineTo(histEndX, plotB);
    ctx.closePath();
    ctx.fillStyle = areaGrad;
    ctx.fill();

    // Historical price line + nodes
    ctx.strokeStyle = '#c084fc';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    series.points.forEach((v, i) => {
      const px = toHistX(i);
      const py = toY(v);
      if (i === 0) {
        ctx.moveTo(px, py);
      } else {
        ctx.lineTo(px, py);
      }
    });
    ctx.stroke();

    series.points.forEach((v, i) => {
      ctx.fillStyle = i === histCount - 1 ? '#ffffff' : '#d8b4fe';
      ctx.beginPath();
      ctx.arc(toHistX(i), toY(v), i === histCount - 1 ? 4 : 2.4, 0, Math.PI * 2);
      ctx.fill();
    });

    // Forecast confidence cone + dashed median projection
    const lastHistV = series.points[histCount - 1] ?? 0.6;
    const fPts = series.forecast.map((v, k) => ({
      x: toForeX(k),
      y: toY(v),
      spread: (k + 1) * 10 * coneFrac,
    }));

    ctx.beginPath();
    ctx.moveTo(histEndX, toY(lastHistV));
    for (const pt of fPts) {
      ctx.lineTo(pt.x, pt.y - pt.spread);
    }
    for (let k = fPts.length - 1; k >= 0; k -= 1) {
      const pt = fPts[k]!;
      ctx.lineTo(pt.x, pt.y + pt.spread);
    }
    ctx.closePath();
    ctx.fillStyle = 'rgba(45, 212, 191, 0.22)';
    ctx.fill();

    ctx.strokeStyle = '#5eead4';
    ctx.lineWidth = 2.4;
    ctx.setLineDash([5, 4]);
    ctx.beginPath();
    ctx.moveTo(histEndX, toY(lastHistV));
    for (const pt of fPts) {
      ctx.lineTo(pt.x, pt.y);
    }
    ctx.stroke();
    ctx.setLineDash([]);

    // Target price callout pill at forecast tip
    const tip = fPts[fPts.length - 1];
    if (tip) {
      roundRect(ctx, tip.x - 54, Math.max(plotT + 2, tip.y - 26), 54, 18, 4);
      ctx.fillStyle = 'rgba(20, 184, 166, 0.92)';
      ctx.fill();
      ctx.fillStyle = '#041214';
      ctx.font = `700 9.5px ${MONO}`;
      ctx.textAlign = 'center';
      ctx.fillText(`$${series.target} ↑`, tip.x - 27, Math.max(plotT + 14, tip.y - 14));
    }

    // Bottom readout
    ctx.textAlign = 'left';
    ctx.fillStyle = '#e9d5ff';
    ctx.font = `600 10.5px ${MONO}`;
    ctx.fillText(`${series.sym} · 2-LAYER LSTM · RMSE ${series.rmse}`, 24, 315);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#5eead4';
    ctx.fillText('CLICK TICKER TO SWITCH', DEMO_W - 24, 315);
  }

  function triggerMove(moveIndex: number): void {
    const tSec = lastTimeMs / 1000;
    if (moveIndex === 0) {
      gatePulseUntil = tSec + 1.8;
    } else {
      tickerIdx = (tickerIdx + 1) % TICKERS.length;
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
      TICKERS.forEach((_, idx) => {
        if (inRect(x, y, tickerPillRect(idx))) {
          tickerIdx = idx;
          coneGrowStart = lastTimeMs / 1000;
        }
      });
    },
    dispose(): void {
      /* nothing to release */
    },
  };
};
