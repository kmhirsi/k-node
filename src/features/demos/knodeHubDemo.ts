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

interface AppTile {
  readonly id: 'ptcg' | 'budget' | 'pipelinecity';
  readonly label: string;
  readonly color: string;
  readonly x: number;
  readonly y: number;
}

const YOU_POS = { x: 74, y: 167 };
const LOCK_POS = { x: 180, y: 167 };
const HUB_POS = { x: 318, y: 167, r: 54 };

const TILE_W = 198;
const TILE_H = 72;

const APP_TILES: readonly AppTile[] = [
  { id: 'ptcg', label: 'Card Sim', color: '#38bdf8', x: 558, y: 68 },
  { id: 'budget', label: 'Life Budget', color: '#4ade80', x: 558, y: 167 },
  { id: 'pipelinecity', label: 'Pipeline City', color: '#fb923c', x: 558, y: 266 },
];

function drawUserIcon(ctx: CanvasRenderingContext2D, cx: number, cy: number): void {
  ctx.save();
  ctx.strokeStyle = '#f1f5f9';
  ctx.fillStyle = '#f1f5f9';
  ctx.lineWidth = 2.2;
  // Head
  ctx.beginPath();
  ctx.arc(cx, cy - 8, 8, 0, Math.PI * 2);
  ctx.stroke();
  // Shoulders arc
  ctx.beginPath();
  ctx.arc(cx, cy + 16, 14, Math.PI * 1.15, Math.PI * 1.85);
  ctx.stroke();
  ctx.restore();
}

function drawPadlock(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  glowing: boolean,
): void {
  ctx.save();
  ctx.fillStyle = '#071c19';
  ctx.beginPath();
  ctx.arc(cx, cy, 22, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = glowing ? '#99f6e4' : '#2dd4bf';
  ctx.lineWidth = glowing ? 2.6 : 1.8;
  ctx.stroke();

  // Shackle
  ctx.strokeStyle = '#5eead4';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.arc(cx, cy - 4, 6.5, Math.PI, 0);
  ctx.stroke();

  // Lock body
  roundRect(ctx, cx - 9, cy - 3, 18, 13, 3);
  ctx.fillStyle = '#2dd4bf';
  ctx.fill();
  ctx.fillStyle = '#041210';
  ctx.beginPath();
  ctx.arc(cx, cy + 3.5, 2.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawAppIcon(
  ctx: CanvasRenderingContext2D,
  id: AppTile['id'],
  cx: number,
  cy: number,
  color: string,
): void {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = 2;

  if (id === 'ptcg') {
    // Pokéball icon
    ctx.beginPath();
    ctx.arc(cx, cy, 13, 0, Math.PI * 2);
    ctx.fillStyle = `${color}24`;
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx - 13, cy);
    ctx.lineTo(cx + 13, cy);
    ctx.stroke();
    ctx.fillStyle = '#081814';
    ctx.beginPath();
    ctx.arc(cx, cy, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else if (id === 'budget') {
    // Rising bar chart icon
    ctx.fillRect(cx - 11, cy + 1, 5, 10);
    ctx.fillRect(cx - 2.5, cy - 5, 5, 16);
    ctx.fillRect(cx + 6, cy - 11, 5, 22);
  } else {
    // Stylized microchip icon
    roundRect(ctx, cx - 9, cy - 9, 18, 18, 3);
    ctx.fillStyle = `${color}28`;
    ctx.fill();
    ctx.stroke();
    for (const off of [-5, 5]) {
      ctx.beginPath();
      ctx.moveTo(cx + off, cy - 14);
      ctx.lineTo(cx + off, cy - 9);
      ctx.moveTo(cx + off, cy + 9);
      ctx.lineTo(cx + off, cy + 14);
      ctx.moveTo(cx - 14, cy + off);
      ctx.lineTo(cx - 9, cy + off);
      ctx.moveTo(cx + 9, cy + off);
      ctx.lineTo(cx + 14, cy + off);
      ctx.stroke();
    }
  }
  ctx.restore();
}

export const createKnodeHubSurface: DemoFactory = (): DemoSurface => {
  const { canvas, ctx } = createSurfaceCanvas();
  let lastTimeMs = 0;
  let selectedIdx = 0;
  let tlsWaveStart = -10;
  let cycleUntil = -10;

  function draw(timeMs: number): void {
    lastTimeMs = timeMs;
    if (!ctx) {
      return;
    }
    const tSec = timeMs / 1000;
    const tlsAge = tSec - tlsWaveStart;
    const cycling = tSec < cycleUntil;
    const activeIdx = cycling ? Math.floor(tSec * 3.5) % APP_TILES.length : selectedIdx;

    const bg = ctx.createLinearGradient(0, 0, 0, DEMO_H);
    bg.addColorStop(0, '#061c1d');
    bg.addColorStop(1, '#040a0c');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, DEMO_W, DEMO_H);

    // Soft central hub aura
    const aura = ctx.createRadialGradient(HUB_POS.x, HUB_POS.y, 18, HUB_POS.x, HUB_POS.y, 165);
    aura.addColorStop(0, 'rgba(45, 212, 191, 0.28)');
    aura.addColorStop(1, 'rgba(4, 10, 12, 0)');
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.arc(HUB_POS.x, HUB_POS.y, 165, 0, Math.PI * 2);
    ctx.fill();

    // Clean luminous bridge: YOU -> LOCK -> K-NODE
    ctx.strokeStyle = 'rgba(45, 212, 191, 0.35)';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(YOU_POS.x + 34, YOU_POS.y);
    ctx.lineTo(HUB_POS.x - HUB_POS.r, HUB_POS.y);
    ctx.stroke();

    ctx.strokeStyle = '#2dd4bf';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Flowing light beads from YOU -> K-NODE
    for (let b = 0; b < 2; b += 1) {
      const u = (tSec * 0.72 + b * 0.5) % 1;
      const bx = YOU_POS.x + 36 + u * (HUB_POS.x - HUB_POS.r - (YOU_POS.x + 36));
      ctx.fillStyle = '#ccfbf1';
      ctx.beginPath();
      ctx.arc(bx, YOU_POS.y, 4, 0, Math.PI * 2);
      ctx.fill();
    }

    // Smooth glowing cables: K-NODE -> 3 App Tiles
    APP_TILES.forEach((app, idx) => {
      const isSelected = idx === activeIdx;
      const startX = HUB_POS.x + HUB_POS.r;
      const startY = HUB_POS.y;
      const endX = app.x - TILE_W / 2;
      const endY = app.y;
      const midX = (startX + endX) / 2;

      ctx.strokeStyle = isSelected ? '#5eead4' : 'rgba(45, 212, 191, 0.24)';
      ctx.lineWidth = isSelected ? 3.5 : 2;
      ctx.beginPath();
      ctx.moveTo(startX, startY);
      ctx.bezierCurveTo(midX, startY, midX, endY, endX, endY);
      ctx.stroke();

      // Animated data bead along curve
      const u = (tSec * (isSelected ? 1.15 : 0.45) + idx * 0.33) % 1;
      const inv = 1 - u;
      const px =
        inv * inv * inv * startX +
        3 * inv * inv * u * midX +
        3 * inv * u * u * midX +
        u * u * u * endX;
      const py =
        inv * inv * inv * startY +
        3 * inv * inv * u * startY +
        3 * inv * u * u * endY +
        u * u * u * endY;
      ctx.fillStyle = isSelected ? '#ffffff' : '#2dd4bf';
      ctx.beginPath();
      ctx.arc(px, py, isSelected ? 4.5 : 2.8, 0, Math.PI * 2);
      ctx.fill();
    });

    // Expanding HTTPS security ring (Move 0)
    if (tlsAge >= 0 && tlsAge < 1.3) {
      const r = HUB_POS.r + tlsAge * 170;
      ctx.save();
      ctx.globalAlpha = Math.max(0, 1 - tlsAge / 1.3);
      ctx.strokeStyle = '#5eead4';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(HUB_POS.x, HUB_POS.y, r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Left: Friendly YOU beacon
    ctx.fillStyle = '#0a1c20';
    ctx.beginPath();
    ctx.arc(YOU_POS.x, YOU_POS.y, 34, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 2.2;
    ctx.stroke();
    drawUserIcon(ctx, YOU_POS.x, YOU_POS.y);

    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = '#f1f5f9';
    ctx.font = `700 14.5px ${MONO}`;
    ctx.fillText('YOU', YOU_POS.x, YOU_POS.y + 58);

    // Bridge Padlock icon + HTTPS tag
    drawPadlock(ctx, LOCK_POS.x, LOCK_POS.y, tlsAge >= 0 && tlsAge < 1.2);
    ctx.fillStyle = '#5eead4';
    ctx.font = `700 13.5px ${MONO}`;
    ctx.fillText('HTTPS', LOCK_POS.x, LOCK_POS.y + 44);

    // Center Hero: k-node Server Core
    ctx.fillStyle = '#091a1f';
    ctx.beginPath();
    ctx.arc(HUB_POS.x, HUB_POS.y, HUB_POS.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#2dd4bf';
    ctx.lineWidth = 3.2;
    ctx.stroke();

    // Subtle server rack LED bars inside hub
    for (let row = 0; row < 2; row += 1) {
      const ry = HUB_POS.y - 26 + row * 12;
      roundRect(ctx, HUB_POS.x - 24, ry, 48, 8, 3);
      ctx.fillStyle = 'rgba(45, 212, 191, 0.22)';
      ctx.fill();
      const ledOn = Math.floor(tSec * 4 + row) % 2 === 0;
      ctx.fillStyle = ledOn ? '#5eead4' : '#0f766e';
      ctx.beginPath();
      ctx.arc(HUB_POS.x + 17, ry + 4, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffffff';
    ctx.font = `700 19px ${SANS}`;
    ctx.fillText('k-node', HUB_POS.x, HUB_POS.y + 13);
    ctx.fillStyle = '#99f6e4';
    ctx.font = `700 12px ${MONO}`;
    ctx.fillText('SERVER', HUB_POS.x, HUB_POS.y + 34);

    // Right: 3 Clean Clickable App Tiles
    APP_TILES.forEach((app, idx) => {
      const active = idx === activeIdx;
      const rx = app.x - TILE_W / 2;
      const ry = app.y - TILE_H / 2;

      roundRect(ctx, rx, ry, TILE_W, TILE_H, 12);
      ctx.fillStyle = active ? 'rgba(20, 184, 166, 0.22)' : 'rgba(10, 24, 26, 0.94)';
      ctx.fill();
      ctx.strokeStyle = active ? '#5eead4' : 'rgba(45, 212, 191, 0.32)';
      ctx.lineWidth = active ? 2.4 : 1.4;
      ctx.stroke();

      drawAppIcon(ctx, app.id, rx + 30, app.y, app.color);

      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = active ? '#ffffff' : '#d1fae5';
      ctx.font = `700 16px ${SANS}`;
      ctx.fillText(app.label, rx + 56, app.y + 1);
    });
  }

  function triggerMove(moveIndex: number): void {
    const tSec = lastTimeMs / 1000;
    if (moveIndex === 0) {
      tlsWaveStart = tSec;
    } else {
      selectedIdx = (selectedIdx + 1) % APP_TILES.length;
      cycleUntil = tSec + 1.5;
      tlsWaveStart = tSec;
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
      APP_TILES.forEach((app, idx) => {
        if (inRect(x, y, { x: app.x - TILE_W / 2, y: app.y - TILE_H / 2, w: TILE_W, h: TILE_H })) {
          selectedIdx = idx;
          tlsWaveStart = lastTimeMs / 1000;
        }
      });
    },
    dispose(): void {
      /* nothing to release */
    },
  };
};
