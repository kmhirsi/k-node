import {
  DEMO_H,
  DEMO_W,
  type DemoFactory,
  type DemoSurface,
  MONO,
  type PointerKind,
  createSurfaceCanvas,
  roundRect,
} from './surface';

// 1. PTCG Lab (PokemonTCGLab + PTCGToolScalaEdition) — 7-Card Opening Hand & Odds Simulator
interface MiniCard {
  readonly kind: 'BASIC' | 'TRAINER' | 'ENERGY';
  readonly label: string;
  readonly color: string;
}

const DECK_POOL: readonly MiniCard[] = [
  { kind: 'BASIC', label: 'Charmander', color: '#fb923c' },
  { kind: 'BASIC', label: 'Pidgey', color: '#fbbf24' },
  { kind: 'BASIC', label: 'Dreepy', color: '#c084fc' },
  { kind: 'TRAINER', label: 'Iono', color: '#38bdf8' },
  { kind: 'TRAINER', label: 'Nest Ball', color: '#2dd4bf' },
  { kind: 'TRAINER', label: 'Ultra Ball', color: '#60a5fa' },
  { kind: 'TRAINER', label: 'Rare Candy', color: '#a78bfa' },
  { kind: 'ENERGY', label: 'Fire', color: '#f87171' },
  { kind: 'ENERGY', label: 'Psychic', color: '#e879f9' },
];

function buildHand(seed: number): MiniCard[] {
  const out: MiniCard[] = [];
  for (let i = 0; i < 7; i += 1) {
    const idx = (seed * 7 + i * 5 + ((seed * i) % 3)) % DECK_POOL.length;
    out.push(DECK_POOL[idx] ?? DECK_POOL[0]!);
  }
  return out;
}

function drawMiniCardIcon(
  ctx: CanvasRenderingContext2D,
  kind: MiniCard['kind'],
  cx: number,
  cy: number,
  color: string,
): void {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = 1.6;
  if (kind === 'BASIC') {
    // 4-point creature spark + halo
    ctx.beginPath();
    ctx.arc(cx, cy, 16, 0, Math.PI * 2);
    ctx.fillStyle = `${color}22`;
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(cx, cy - 10);
    ctx.lineTo(cx + 3.5, cy - 3.5);
    ctx.lineTo(cx + 10, cy);
    ctx.lineTo(cx + 3.5, cy + 3.5);
    ctx.lineTo(cx, cy + 10);
    ctx.lineTo(cx - 3.5, cy + 3.5);
    ctx.lineTo(cx - 10, cy);
    ctx.lineTo(cx - 3.5, cy - 3.5);
    ctx.closePath();
    ctx.fill();
  } else if (kind === 'TRAINER') {
    // Pokéball item emblem
    ctx.beginPath();
    ctx.arc(cx, cy, 15, 0, Math.PI * 2);
    ctx.fillStyle = `${color}24`;
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx - 15, cy);
    ctx.lineTo(cx + 15, cy);
    ctx.stroke();
    ctx.fillStyle = '#0e1815';
    ctx.beginPath();
    ctx.arc(cx, cy, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else {
    // Energy crystal diamond
    ctx.beginPath();
    ctx.arc(cx, cy, 15, 0, Math.PI * 2);
    ctx.fillStyle = `${color}26`;
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(cx, cy - 9);
    ctx.lineTo(cx + 8, cy);
    ctx.lineTo(cx, cy + 9);
    ctx.lineTo(cx - 8, cy);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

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
    const simProgress = simAge >= 0 && simAge < 1.2 ? simAge / 1.2 : 1;

    const bg = ctx.createLinearGradient(0, 0, 0, DEMO_H);
    bg.addColorStop(0, '#071b16');
    bg.addColorStop(1, '#040b09');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, DEMO_W, DEMO_H);

    ctx.fillStyle = '#6ee7b7';
    ctx.font = `700 11px ${MONO}`;
    ctx.textAlign = 'left';
    ctx.fillText('PTCG LAB · 60-CARD OPENING HAND SIM', 22, 26);

    roundRect(ctx, DEMO_W - 142, 11, 120, 22, 5);
    ctx.fillStyle = 'rgba(45, 212, 191, 0.16)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(45, 212, 191, 0.55)';
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.fillStyle = '#5eead4';
    ctx.font = `700 9.5px ${MONO}`;
    ctx.fillText('↻ DEAL NEW 7', DEMO_W - 82, 25);

    // 7 crisp miniature TCG cards
    const cardW = 82;
    const cardH = 118;
    const gap = 11;
    const startX = (DEMO_W - (7 * cardW + 6 * gap)) / 2;
    let basicCount = 0;
    let trainerCount = 0;

    hand.forEach((card, i) => {
      if (card.kind === 'BASIC') {
        basicCount += 1;
      } else if (card.kind === 'TRAINER') {
        trainerCount += 1;
      }
      const enter =
        dealAge >= 0 && dealAge < 0.7 ? Math.max(0, Math.min(1, (dealAge - i * 0.05) / 0.25)) : 1;
      const x = startX + i * (cardW + gap);
      const y = 48 + (1 - enter) * 24;

      ctx.save();
      ctx.globalAlpha = enter;
      roundRect(ctx, x, y, cardW, cardH, 7);
      ctx.fillStyle = '#0d1916';
      ctx.fill();
      ctx.strokeStyle = card.color;
      ctx.lineWidth = 1.7;
      ctx.stroke();

      roundRect(ctx, x + 6, y + 7, cardW - 12, 17, 3);
      ctx.fillStyle = `${card.color}30`;
      ctx.fill();
      ctx.fillStyle = card.color;
      ctx.font = `700 8.5px ${MONO}`;
      ctx.textAlign = 'center';
      ctx.fillText(card.kind, x + cardW / 2, y + 18.5);

      // Art box inside mini card
      roundRect(ctx, x + 7, y + 29, cardW - 14, 54, 4);
      ctx.fillStyle = 'rgba(255,255,255,0.03)';
      ctx.fill();
      drawMiniCardIcon(ctx, card.kind, x + cardW / 2, y + 56, card.color);

      // Mini card label (cleanly fits inside 82px width!)
      ctx.fillStyle = '#ecfdf5';
      ctx.font = `600 9.5px ${MONO}`;
      ctx.fillText(card.label, x + cardW / 2, y + 103);
      ctx.restore();
    });

    // Bottom probability stats
    const t1Basic = Math.round((81.5 + (handSeed % 5) * 1.4) * simProgress);
    const mulligan = Math.max(4, Math.round((100 - t1Basic) * 0.85));
    const statsRows = [
      { label: `OPENING BASIC HIT (${basicCount} in hand)`, pct: t1Basic, color: '#34d399' },
      {
        label: `T1 SUPPORTER / ITEM (${trainerCount} in hand)`,
        pct: Math.round(76 * simProgress),
        color: '#2dd4bf',
      },
      { label: 'MULLIGAN RISK (1,000 TRIALS)', pct: mulligan, color: '#fbbf24' },
    ];

    statsRows.forEach((row, idx) => {
      const y = 192 + idx * 42;
      ctx.textAlign = 'left';
      ctx.fillStyle = '#d1fae5';
      ctx.font = `600 10px ${MONO}`;
      ctx.fillText(row.label, 24, y + 12);
      ctx.textAlign = 'right';
      ctx.fillStyle = row.color;
      ctx.font = `700 10.5px ${MONO}`;
      ctx.fillText(`${row.pct}%`, DEMO_W - 24, y + 12);
      roundRect(ctx, 24, y + 18, DEMO_W - 48, 10, 4);
      ctx.fillStyle = 'rgba(255,255,255,0.06)';
      ctx.fill();
      roundRect(ctx, 24, y + 18, ((DEMO_W - 48) * row.pct) / 100, 10, 4);
      ctx.fillStyle = row.color;
      ctx.fill();
    });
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
    pointer(_x: number, _y: number, kind: PointerKind): void {
      if (kind === 'click') {
        triggerMove(0);
      }
    },
    dispose(): void {
      /* nothing to release */
    },
  };
};

// 2. Shingeki no Tako (OGJ2022) — Stylized Starfield Bullet-Hell Octopus Titan Boss Arena
interface VolleyShot {
  x: number;
  y: number;
  vx: number;
  vy: number;
  friendly: boolean;
}

const STARS: ReadonlyArray<readonly [number, number, number]> = Array.from(
  { length: 34 },
  (_, i) => [
    ((i * 173 + 29) % (DEMO_W - 20)) + 10,
    ((i * 97 + 41) % (DEMO_H - 40)) + 28,
    1 + (i % 3) * 0.65,
  ],
);

export const createOgjTakoSurface: DemoFactory = (): DemoSurface => {
  const { canvas, ctx } = createSurfaceCanvas();
  let lastTimeMs = 0;
  let playerX = DEMO_W / 2;
  let targetX = DEMO_W / 2;
  let bossHp = 78;
  let beamUntil = -10;
  let volleyUntil = -10;
  let spawnAccum = 0;
  const shots: VolleyShot[] = [
    { x: 260, y: 155, vx: -58, vy: 120, friendly: false },
    { x: 342, y: 170, vx: 0, vy: 135, friendly: false },
    { x: 420, y: 155, vx: 58, vy: 120, friendly: false },
    { x: 342, y: 215, vx: 0, vy: -240, friendly: true },
  ];

  function draw(timeMs: number): void {
    const dt =
      lastTimeMs > 0 ? Math.min(0.06, Math.max(0.001, (timeMs - lastTimeMs) / 1000)) : 0.016;
    lastTimeMs = timeMs;
    const tSec = timeMs / 1000;
    const beamActive = tSec < beamUntil;
    const volleyActive = tSec < volleyUntil;

    const bossX = DEMO_W / 2 + Math.sin(tSec * 1.15) * 115;
    const bossY = 96;

    const autoX = DEMO_W / 2 - Math.sin(tSec * 1.1) * 150;
    const desired = Math.abs(targetX - DEMO_W / 2) > 4 ? targetX : autoX;
    playerX += (desired - playerX) * Math.min(1, dt * 7);

    spawnAccum += dt * (volleyActive ? 5.2 : 2.2);
    if (spawnAccum >= 1 && shots.length < 30) {
      spawnAccum = 0;
      // 3-way radial boss bullet fan
      for (const ang of [-0.42, 0, 0.42]) {
        const speed = 135;
        shots.push({
          x: bossX,
          y: bossY + 34,
          vx: Math.sin(ang + Math.sin(tSec) * 0.25) * speed,
          vy: Math.cos(ang) * speed,
          friendly: false,
        });
      }
      // Twin player counter-lasers
      shots.push({ x: playerX - 8, y: 256, vx: 0, vy: -270, friendly: true });
      shots.push({ x: playerX + 8, y: 256, vx: 0, vy: -270, friendly: true });
    }

    for (let i = shots.length - 1; i >= 0; i -= 1) {
      const s = shots[i]!;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      if (s.friendly && Math.hypot(s.x - bossX, s.y - bossY) < 46) {
        bossHp = bossHp <= 10 ? 100 : bossHp - 2;
        shots.splice(i, 1);
      } else if (s.y < 26 || s.y > DEMO_H - 18 || s.x < 12 || s.x > DEMO_W - 12) {
        shots.splice(i, 1);
      }
    }

    if (!ctx) {
      return;
    }

    // Deep cosmic space backdrop
    const bg = ctx.createLinearGradient(0, 0, 0, DEMO_H);
    bg.addColorStop(0, '#051a24');
    bg.addColorStop(0.6, '#041018');
    bg.addColorStop(1, '#02070c');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, DEMO_W, DEMO_H);

    // Scrolling parallax starfield
    for (const [sx, sy, sr] of STARS) {
      const y = ((sy + tSec * 28 * sr) % (DEMO_H - 36)) + 30;
      ctx.fillStyle = `rgba(148, 232, 240, ${0.18 + sr * 0.16})`;
      ctx.beginPath();
      ctx.arc(sx, y, sr * 0.85, 0, Math.PI * 2);
      ctx.fill();
    }

    // Subtle perspective arena floor lines
    ctx.strokeStyle = 'rgba(45, 212, 191, 0.08)';
    ctx.lineWidth = 1;
    for (let y = 215; y < DEMO_H; y += 22) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(DEMO_W, y);
      ctx.stroke();
    }

    // Top Arcade Boss HUD
    ctx.fillStyle = 'rgba(4, 15, 22, 0.85)';
    ctx.fillRect(0, 0, DEMO_W, 34);
    ctx.fillStyle = '#99f6e4';
    ctx.font = `700 10.5px ${MONO}`;
    ctx.textAlign = 'left';
    ctx.fillText('TAKO TITAN // OGJ4 BOSS', 20, 21);

    roundRect(ctx, 210, 12, 340, 12, 4);
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    ctx.fill();
    roundRect(ctx, 210, 12, (340 * bossHp) / 100, 12, 4);
    const hpGrad = ctx.createLinearGradient(210, 0, 550, 0);
    hpGrad.addColorStop(0, '#f43f5e');
    hpGrad.addColorStop(1, '#fb7185');
    ctx.fillStyle = hpGrad;
    ctx.fill();

    ctx.textAlign = 'right';
    ctx.fillStyle = '#fde047';
    ctx.fillText(`HP ${bossHp}%`, DEMO_W - 20, 21);

    // Sweeping HLSL Titan Laser Beam
    if (beamActive) {
      const sweepAng = Math.sin(tSec * 5.8) * 0.36;
      ctx.save();
      ctx.translate(bossX, bossY + 24);
      ctx.rotate(sweepAng);
      const beamGrad = ctx.createLinearGradient(-22, 0, 22, 0);
      beamGrad.addColorStop(0, 'rgba(244, 63, 94, 0)');
      beamGrad.addColorStop(0.35, 'rgba(251, 113, 133, 0.65)');
      beamGrad.addColorStop(0.5, '#ffffff');
      beamGrad.addColorStop(0.65, 'rgba(251, 113, 133, 0.65)');
      beamGrad.addColorStop(1, 'rgba(244, 63, 94, 0)');
      ctx.fillStyle = beamGrad;
      ctx.fillRect(-24, 0, 48, 220);
      ctx.restore();
    }

    // Boss Radiant Aura
    const bossGlow = ctx.createRadialGradient(bossX, bossY, 12, bossX, bossY, 92);
    bossGlow.addColorStop(0, 'rgba(20, 184, 166, 0.36)');
    bossGlow.addColorStop(1, 'rgba(20, 184, 166, 0)');
    ctx.fillStyle = bossGlow;
    ctx.beginPath();
    ctx.arc(bossX, bossY, 92, 0, Math.PI * 2);
    ctx.fill();

    // 6 Articulated Undulating Tentacles with Glowing Suction Nodes
    for (let t = -3; t <= 3; t += 1) {
      if (t === 0) {
        continue;
      }
      const wave = Math.sin(tSec * 4.2 + t * 0.9) * 16;
      const sx = bossX + t * 13;
      const sy = bossY + 14;
      const cx1 = bossX + t * 34 + wave;
      const cy1 = bossY + 46;
      const ex = bossX + t * 44 - wave * 0.8;
      const ey = bossY + 72;
      ctx.strokeStyle = '#0d9488';
      ctx.lineWidth = 6.5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.quadraticCurveTo(cx1, cy1, ex, ey);
      ctx.stroke();

      ctx.strokeStyle = '#5eead4';
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.fillStyle = '#fde047';
      ctx.beginPath();
      ctx.arc(ex, ey, 2.8, 0, Math.PI * 2);
      ctx.fill();
    }

    // Armored Octopus Titan Mantle + Visor Core
    const mantle = ctx.createRadialGradient(bossX - 12, bossY - 14, 8, bossX, bossY, 44);
    mantle.addColorStop(0, '#2dd4bf');
    mantle.addColorStop(0.55, '#0e7490');
    mantle.addColorStop(1, '#082f49');
    ctx.fillStyle = mantle;
    ctx.beginPath();
    ctx.ellipse(bossX, bossY - 4, 44, 34, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#99f6e4';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Armored Visor Slit + Pulsing Core Eye
    roundRect(ctx, bossX - 24, bossY - 6, 48, 16, 8);
    ctx.fillStyle = '#06131c';
    ctx.fill();
    ctx.strokeStyle = '#5eead4';
    ctx.lineWidth = 1.4;
    ctx.stroke();

    ctx.fillStyle = beamActive ? '#fb7185' : '#fde047';
    ctx.beginPath();
    ctx.arc(bossX, bossY + 2, 6.5, 0, Math.PI * 2);
    ctx.fill();

    // Glowing Projectiles (enemy orbs with halos + player cyan bolts)
    for (const s of shots) {
      if (s.friendly) {
        ctx.fillStyle = '#5eead4';
        roundRect(ctx, s.x - 2, s.y - 8, 4, 14, 2);
        ctx.fill();
      } else {
        const orbGlow = ctx.createRadialGradient(s.x, s.y, 1, s.x, s.y, 10);
        orbGlow.addColorStop(0, '#fff1f2');
        orbGlow.addColorStop(0.45, '#fb7185');
        orbGlow.addColorStop(1, 'rgba(244, 63, 94, 0)');
        ctx.fillStyle = orbGlow;
        ctx.beginPath();
        ctx.arc(s.x, s.y, 10, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Player Fighter Craft + HLSL Thruster Plume
    const py = 274;
    const plume = ctx.createLinearGradient(playerX, py + 8, playerX, py + 30);
    plume.addColorStop(0, '#5eead4');
    plume.addColorStop(1, 'rgba(45, 212, 191, 0)');
    ctx.fillStyle = plume;
    ctx.beginPath();
    ctx.moveTo(playerX - 6, py + 10);
    ctx.lineTo(playerX + 6, py + 10);
    ctx.lineTo(playerX, py + 28 + Math.sin(tSec * 24) * 4);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#e0f2fe';
    ctx.strokeStyle = '#2dd4bf';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(playerX, py - 18);
    ctx.lineTo(playerX + 18, py + 12);
    ctx.lineTo(playerX + 6, py + 7);
    ctx.lineTo(playerX, py + 12);
    ctx.lineTo(playerX - 6, py + 7);
    ctx.lineTo(playerX - 18, py + 12);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.textAlign = 'left';
    ctx.fillStyle = '#94a3b8';
    ctx.font = `600 9.5px ${MONO}`;
    ctx.fillText('MOVE TO DODGE · CLICK FOR COUNTER VOLLEY', 20, DEMO_H - 10);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#5eead4';
    ctx.fillText('UNITY C# · HLSL SHADERS', DEMO_W - 20, DEMO_H - 10);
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
      targetX = Math.max(40, Math.min(DEMO_W - 40, x));
      if (kind === 'click') {
        volleyUntil = lastTimeMs / 1000 + 1.5;
      }
    },
    dispose(): void {
      /* nothing to release */
    },
  };
};
