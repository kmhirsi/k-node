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

// 1. PTCG Lab — Fanned Opening Hand of 5 Big Cards + Single Clean Odds Bar
interface MiniCard {
  readonly kind: 'BASIC' | 'ITEM' | 'ENERGY';
  readonly color: string;
}

const DECK_POOL: readonly MiniCard[] = [
  { kind: 'BASIC', color: '#fb923c' },
  { kind: 'BASIC', color: '#fbbf24' },
  { kind: 'BASIC', color: '#c084fc' },
  { kind: 'ITEM', color: '#38bdf8' },
  { kind: 'ITEM', color: '#2dd4bf' },
  { kind: 'ENERGY', color: '#f87171' },
  { kind: 'ENERGY', color: '#e879f9' },
];

function buildHand(seed: number): MiniCard[] {
  const out: MiniCard[] = [];
  for (let i = 0; i < 5; i += 1) {
    const idx = (seed * 5 + i * 3 + ((seed * i) % 2)) % DECK_POOL.length;
    out.push(DECK_POOL[idx] ?? DECK_POOL[0]!);
  }
  return out;
}

function drawCardSymbol(
  ctx: CanvasRenderingContext2D,
  kind: MiniCard['kind'],
  cx: number,
  cy: number,
  color: string,
): void {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = 2.2;

  if (kind === 'BASIC') {
    ctx.beginPath();
    ctx.arc(cx, cy, 24, 0, Math.PI * 2);
    ctx.fillStyle = `${color}28`;
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(cx, cy - 15);
    ctx.lineTo(cx + 5, cy - 5);
    ctx.lineTo(cx + 15, cy);
    ctx.lineTo(cx + 5, cy + 5);
    ctx.lineTo(cx, cy + 15);
    ctx.lineTo(cx - 5, cy + 5);
    ctx.lineTo(cx - 15, cy);
    ctx.lineTo(cx - 5, cy - 5);
    ctx.closePath();
    ctx.fill();
  } else if (kind === 'ITEM') {
    // Iconic Pokéball emblem
    ctx.beginPath();
    ctx.arc(cx, cy, 22, 0, Math.PI * 2);
    ctx.fillStyle = `${color}26`;
    ctx.fill();
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(cx - 22, cy);
    ctx.lineTo(cx + 22, cy);
    ctx.stroke();

    ctx.fillStyle = '#0c1b16';
    ctx.beginPath();
    ctx.arc(cx, cy, 7.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else {
    // Glowing Energy Crystal
    ctx.beginPath();
    ctx.arc(cx, cy, 22, 0, Math.PI * 2);
    ctx.fillStyle = `${color}28`;
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(cx, cy - 14);
    ctx.lineTo(cx + 12, cy);
    ctx.lineTo(cx, cy + 14);
    ctx.lineTo(cx - 12, cy);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

const DEAL_BTN = { x: DEMO_W - 146, y: 266, w: 120, h: 42 };

export const createPtcgLabSurface: DemoFactory = (): DemoSurface => {
  const { canvas, ctx } = createSurfaceCanvas();
  let lastTimeMs = 0;
  let handSeed = 1;
  let dealStart = -10;
  let simStart = -10;
  let hand = buildHand(handSeed);

  function draw(timeMs: number): void {
    lastTimeMs = timeMs;
    if (!ctx) {
      return;
    }
    const tSec = timeMs / 1000;
    const dealAge = tSec - dealStart;
    const simAge = tSec - simStart;
    const simFrac = simAge >= 0 && simAge < 1.0 ? simAge / 1.0 : 1;

    // Rich emerald card-table playmat backdrop
    const bg = ctx.createLinearGradient(0, 0, 0, DEMO_H);
    bg.addColorStop(0, '#08221b');
    bg.addColorStop(1, '#040d0a');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, DEMO_W, DEMO_H);

    const matGlow = ctx.createRadialGradient(DEMO_W / 2, 136, 20, DEMO_W / 2, 136, 290);
    matGlow.addColorStop(0, 'rgba(52, 211, 153, 0.22)');
    matGlow.addColorStop(1, 'rgba(4, 13, 10, 0)');
    ctx.fillStyle = matGlow;
    ctx.fillRect(0, 0, DEMO_W, DEMO_H);

    // 5 Big Fanned Cards arranged in a graceful tabletop hand arc
    const cardW = 108;
    const cardH = 152;
    const centerX = DEMO_W / 2;
    const baseY = 128;

    hand.forEach((card, i) => {
      const offset = i - 2; // -2, -1, 0, 1, 2
      const enter =
        dealAge >= 0 && dealAge < 0.65 ? Math.max(0, Math.min(1, (dealAge - i * 0.06) / 0.28)) : 1;
      const easeOut = 1 - (1 - enter) * (1 - enter);
      const bob = Math.sin(tSec * 2.1 + i * 0.9) * 3;
      const cx = centerX + offset * 106 * easeOut;
      const cy = baseY + Math.abs(offset) * 14 + (1 - easeOut) * 65 + bob;
      const angle = offset * 0.12 * easeOut;

      ctx.save();
      ctx.globalAlpha = easeOut;
      ctx.translate(cx, cy);
      ctx.rotate(angle);

      // Soft card drop shadow
      ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
      roundRect(ctx, -cardW / 2 + 5, -cardH / 2 + 8, cardW, cardH, 11);
      ctx.fill();

      // Glossy dark card body
      roundRect(ctx, -cardW / 2, -cardH / 2, cardW, cardH, 11);
      ctx.fillStyle = '#0d1d18';
      ctx.fill();
      ctx.strokeStyle = card.color;
      ctx.lineWidth = 2.4;
      ctx.stroke();

      // Inner art recess
      roundRect(ctx, -cardW / 2 + 10, -cardH / 2 + 12, cardW - 20, 92, 7);
      ctx.fillStyle = `${card.color}16`;
      ctx.fill();

      drawCardSymbol(ctx, card.kind, 0, -cardH / 2 + 58, card.color);

      // Clean bold bottom tag
      ctx.fillStyle = '#ecfdf5';
      ctx.font = `700 13px ${MONO}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(card.kind, 0, cardH / 2 - 24);
      ctx.restore();
    });

    // Bottom Single Clean "GOOD START ODDS" Bar + Deal Button
    const basicCount = hand.filter((c) => c.kind === 'BASIC').length;
    const rawOdds = Math.min(96, 68 + basicCount * 9 + (handSeed % 4) * 2);
    const displayOdds = Math.round(rawOdds * simFrac);

    const barX = 26;
    const barW = DEAL_BTN.x - barX - 20;

    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = '#d1fae5';
    ctx.font = `700 14px ${SANS}`;
    ctx.fillText('GOOD OPENING HAND ODDS', barX, 276);

    ctx.textAlign = 'right';
    ctx.fillStyle = '#34d399';
    ctx.font = `700 20px ${SANS}`;
    ctx.fillText(`${displayOdds}%`, barX + barW, 278);

    roundRect(ctx, barX, 290, barW, 16, 8);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
    ctx.fill();

    const fillGrad = ctx.createLinearGradient(barX, 0, barX + barW, 0);
    fillGrad.addColorStop(0, '#14b8a6');
    fillGrad.addColorStop(1, '#4ade80');
    roundRect(ctx, barX, 290, Math.max(16, (barW * displayOdds) / 100), 16, 8);
    ctx.fillStyle = fillGrad;
    ctx.fill();

    // Clean clickable DEAL pill
    roundRect(ctx, DEAL_BTN.x, DEAL_BTN.y, DEAL_BTN.w, DEAL_BTN.h, 10);
    ctx.fillStyle = 'rgba(45, 212, 191, 0.22)';
    ctx.fill();
    ctx.strokeStyle = '#5eead4';
    ctx.lineWidth = 1.8;
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffffff';
    ctx.font = `700 14px ${MONO}`;
    ctx.fillText('↻ DEAL', DEAL_BTN.x + DEAL_BTN.w / 2, DEAL_BTN.y + DEAL_BTN.h / 2 + 1);
  }

  function triggerMove(moveIndex: number): void {
    const tSec = lastTimeMs / 1000;
    if (moveIndex === 0) {
      handSeed += 1;
      hand = buildHand(handSeed);
      dealStart = tSec;
    } else {
      simStart = tSec;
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
      if (inRect(x, y, DEAL_BTN) || y < 260) {
        triggerMove(0);
      } else {
        triggerMove(1);
      }
    },
    dispose(): void {
      /* nothing to release */
    },
  };
};

// 2. Shingeki no Tako — Clean Full-Bleed Cosmic Octopus Boss Fight
interface VolleyShot {
  x: number;
  y: number;
  vx: number;
  vy: number;
  friendly: boolean;
}

const STARS: ReadonlyArray<readonly [number, number, number]> = Array.from(
  { length: 28 },
  (_, i) => [
    ((i * 173 + 29) % (DEMO_W - 20)) + 10,
    ((i * 97 + 41) % (DEMO_H - 20)) + 10,
    1 + (i % 3) * 0.7,
  ],
);

export const createOgjTakoSurface: DemoFactory = (): DemoSurface => {
  const { canvas, ctx } = createSurfaceCanvas();
  let lastTimeMs = 0;
  let playerX = DEMO_W / 2;
  let targetX = DEMO_W / 2;
  let bossHp = 82;
  let beamUntil = -10;
  let volleyUntil = -10;
  let spawnAccum = 0;
  const shots: VolleyShot[] = [
    { x: 268, y: 170, vx: -48, vy: 115, friendly: false },
    { x: 416, y: 170, vx: 48, vy: 115, friendly: false },
    { x: 342, y: 224, vx: 0, vy: -260, friendly: true },
  ];

  function draw(timeMs: number): void {
    const dt =
      lastTimeMs > 0 ? Math.min(0.06, Math.max(0.001, (timeMs - lastTimeMs) / 1000)) : 0.016;
    lastTimeMs = timeMs;
    const tSec = timeMs / 1000;
    const beamActive = tSec < beamUntil;
    const volleyActive = tSec < volleyUntil;

    const bossX = DEMO_W / 2 + Math.sin(tSec * 1.05) * 118;
    const bossY = 104;

    const autoX = DEMO_W / 2 - Math.sin(tSec * 1.0) * 145;
    const desired = Math.abs(targetX - DEMO_W / 2) > 4 ? targetX : autoX;
    playerX += (desired - playerX) * Math.min(1, dt * 7);

    spawnAccum += dt * (volleyActive ? 4.2 : 1.5);
    if (spawnAccum >= 1 && shots.length < 18) {
      spawnAccum = 0;
      // Clean rhythmic 2-orb boss pattern
      for (const ang of [-0.34, 0.34]) {
        const speed = 128;
        shots.push({
          x: bossX,
          y: bossY + 40,
          vx: Math.sin(ang + Math.sin(tSec) * 0.18) * speed,
          vy: Math.cos(ang) * speed,
          friendly: false,
        });
      }
      // Crisp twin player lasers
      shots.push({ x: playerX - 10, y: 266, vx: 0, vy: -290, friendly: true });
      shots.push({ x: playerX + 10, y: 266, vx: 0, vy: -290, friendly: true });
    }

    for (let i = shots.length - 1; i >= 0; i -= 1) {
      const s = shots[i]!;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      if (s.friendly && Math.hypot(s.x - bossX, s.y - bossY) < 54) {
        bossHp = bossHp <= 10 ? 100 : bossHp - 3;
        shots.splice(i, 1);
      } else if (s.y < 8 || s.y > DEMO_H - 8 || s.x < 10 || s.x > DEMO_W - 10) {
        shots.splice(i, 1);
      }
    }

    if (!ctx) {
      return;
    }

    // Deep starry ocean-space backdrop
    const bg = ctx.createLinearGradient(0, 0, 0, DEMO_H);
    bg.addColorStop(0, '#06202c');
    bg.addColorStop(0.65, '#04121b');
    bg.addColorStop(1, '#02080e');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, DEMO_W, DEMO_H);

    // Gentle scrolling parallax starfield
    for (const [sx, sy, sr] of STARS) {
      const y = (sy + tSec * 24 * sr) % DEMO_H;
      ctx.fillStyle = `rgba(186, 240, 245, ${0.16 + sr * 0.16})`;
      ctx.beginPath();
      ctx.arc(sx, y, sr * 0.9, 0, Math.PI * 2);
      ctx.fill();
    }

    // Minimal sleek floating Boss HP bar (no chunky text banner!)
    const hpW = 240;
    const hpX = (DEMO_W - hpW) / 2;
    roundRect(ctx, hpX, 16, hpW, 12, 6);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.1)';
    ctx.fill();
    roundRect(ctx, hpX, 16, Math.max(12, (hpW * bossHp) / 100), 12, 6);
    const hpGrad = ctx.createLinearGradient(hpX, 0, hpX + hpW, 0);
    hpGrad.addColorStop(0, '#f43f5e');
    hpGrad.addColorStop(1, '#fb7185');
    ctx.fillStyle = hpGrad;
    ctx.fill();

    // Sweeping Boss Laser Beam (Move 0)
    if (beamActive) {
      const sweepAng = Math.sin(tSec * 5.2) * 0.36;
      ctx.save();
      ctx.translate(bossX, bossY + 28);
      ctx.rotate(sweepAng);
      const beamGrad = ctx.createLinearGradient(-28, 0, 28, 0);
      beamGrad.addColorStop(0, 'rgba(244, 63, 94, 0)');
      beamGrad.addColorStop(0.35, 'rgba(251, 113, 133, 0.72)');
      beamGrad.addColorStop(0.5, '#ffffff');
      beamGrad.addColorStop(0.65, 'rgba(251, 113, 133, 0.72)');
      beamGrad.addColorStop(1, 'rgba(244, 63, 94, 0)');
      ctx.fillStyle = beamGrad;
      ctx.fillRect(-28, 0, 56, 235);
      ctx.restore();
    }

    // Giant Glowing Octopus Boss Aura
    const bossGlow = ctx.createRadialGradient(bossX, bossY, 16, bossX, bossY, 116);
    bossGlow.addColorStop(0, 'rgba(20, 184, 166, 0.38)');
    bossGlow.addColorStop(1, 'rgba(20, 184, 166, 0)');
    ctx.fillStyle = bossGlow;
    ctx.beginPath();
    ctx.arc(bossX, bossY, 116, 0, Math.PI * 2);
    ctx.fill();

    // 6 Bold Undulating Tentacles with glowing golden tips
    for (let t = -3; t <= 3; t += 1) {
      if (t === 0) {
        continue;
      }
      const wave = Math.sin(tSec * 3.8 + t * 0.9) * 18;
      const sx = bossX + t * 16;
      const sy = bossY + 18;
      const cx1 = bossX + t * 42 + wave;
      const cy1 = bossY + 56;
      const ex = bossX + t * 54 - wave * 0.85;
      const ey = bossY + 86;

      ctx.strokeStyle = '#0d9488';
      ctx.lineWidth = 9;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.quadraticCurveTo(cx1, cy1, ex, ey);
      ctx.stroke();

      ctx.strokeStyle = '#5eead4';
      ctx.lineWidth = 2.6;
      ctx.stroke();

      ctx.fillStyle = '#fde047';
      ctx.beginPath();
      ctx.arc(ex, ey, 3.6, 0, Math.PI * 2);
      ctx.fill();
    }

    // Expressive Giant Octopus Head Dome
    const mantle = ctx.createRadialGradient(bossX - 16, bossY - 18, 10, bossX, bossY, 58);
    mantle.addColorStop(0, '#5eead4');
    mantle.addColorStop(0.55, '#0e7490');
    mantle.addColorStop(1, '#082f49');
    ctx.fillStyle = mantle;
    ctx.beginPath();
    ctx.ellipse(bossX, bossY - 4, 56, 44, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#99f6e4';
    ctx.lineWidth = 2.4;
    ctx.stroke();

    // Fierce glowing boss eyes tracking the player
    const lookX = Math.max(-5, Math.min(5, (playerX - bossX) * 0.04));
    for (const dir of [-1, 1] as const) {
      const ex = bossX + dir * 20;
      const ey = bossY + 2;
      ctx.fillStyle = '#04131c';
      ctx.beginPath();
      ctx.ellipse(ex, ey, 11, 13, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = beamActive ? '#fb7185' : '#fde047';
      ctx.beginPath();
      ctx.arc(ex + lookX, ey + 2, 6, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(ex + lookX - 2, ey, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }

    // Crisp Projectiles
    for (const s of shots) {
      if (s.friendly) {
        ctx.fillStyle = '#99f6e4';
        roundRect(ctx, s.x - 2.5, s.y - 11, 5, 18, 2.5);
        ctx.fill();
      } else {
        const orb = ctx.createRadialGradient(s.x, s.y, 1.5, s.x, s.y, 13);
        orb.addColorStop(0, '#fff1f2');
        orb.addColorStop(0.45, '#fb7185');
        orb.addColorStop(1, 'rgba(244, 63, 94, 0)');
        ctx.fillStyle = orb;
        ctx.beginPath();
        ctx.arc(s.x, s.y, 13, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Player Starfighter + Glowing Thruster
    const py = 282;
    const plume = ctx.createLinearGradient(playerX, py + 10, playerX, py + 36);
    plume.addColorStop(0, '#5eead4');
    plume.addColorStop(1, 'rgba(45, 212, 191, 0)');
    ctx.fillStyle = plume;
    ctx.beginPath();
    ctx.moveTo(playerX - 8, py + 12);
    ctx.lineTo(playerX + 8, py + 12);
    ctx.lineTo(playerX, py + 34 + Math.sin(tSec * 24) * 5);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#e0f2fe';
    ctx.strokeStyle = '#2dd4bf';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(playerX, py - 22);
    ctx.lineTo(playerX + 22, py + 14);
    ctx.lineTo(playerX + 7, py + 8);
    ctx.lineTo(playerX, py + 14);
    ctx.lineTo(playerX - 7, py + 8);
    ctx.lineTo(playerX - 22, py + 14);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  function triggerMove(moveIndex: number): void {
    const tSec = lastTimeMs / 1000;
    if (moveIndex === 0) {
      beamUntil = tSec + 1.8;
    } else {
      volleyUntil = tSec + 2.0;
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
        targetX = DEMO_W / 2;
        return;
      }
      targetX = Math.max(44, Math.min(DEMO_W - 44, x));
      if (kind === 'click') {
        volleyUntil = lastTimeMs / 1000 + 1.5;
      }
    },
    dispose(): void {
      /* nothing to release */
    },
  };
};
