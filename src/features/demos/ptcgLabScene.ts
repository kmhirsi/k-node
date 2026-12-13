/**
 * PTCG Lab: a card table under a lamp, seen from the player's seat. A hand of seven is dealt from a
 * sixty-card deck and held up; a hand with no creature in it is a mulligan and goes back. Two jars
 * at the back keep count of every opening dealt: kept hands in one, mulligans in the other.
 */
import {
  type Layer,
  type Rgb,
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
  mix,
  paintGlow,
  paintLayer,
  pulse,
  rgb,
  roundedRect,
  scatter,
  seeded,
  smoothstep,
  stageScene,
  strokeLine,
} from './artKit';
import {
  CARD_H,
  CARD_KINDS,
  CARD_W,
  CREATURE_KINDS,
  paintCardBack,
  paintCardFace,
} from './cardArt';
import { DEMO_H, DEMO_W } from './surface';

const DECK_SIZE = 60;
const HAND_SIZE = 7;
/** Copies of each creature card in the deck; every other card is an energy. */
const CREATURE_COPIES = 3;

function buildDeck(): number[] {
  const deck: number[] = [];
  for (let kind = 0; kind < CREATURE_KINDS; kind += 1) {
    for (let copy = 0; copy < CREATURE_COPIES; copy += 1) {
      deck.push(kind);
    }
  }
  const energies = CARD_KINDS - CREATURE_KINDS;
  for (let card = 0; deck.length < DECK_SIZE; card += 1) {
    deck.push(CREATURE_KINDS + (card % energies));
  }
  return deck;
}

/** Shuffles a sixty-card deck and deals its top seven cards, as card kinds. */
export function dealOpeningHand(random: () => number): number[] {
  const deck = buildDeck();
  const hand: number[] = [];
  for (let drawn = 0; drawn < HAND_SIZE; drawn += 1) {
    const pick = drawn + Math.floor(random() * (deck.length - drawn));
    const card = deck[pick] ?? 0;
    deck[pick] = deck[drawn] ?? 0;
    deck[drawn] = card;
    hand.push(card);
  }
  return hand;
}

/** A hand with no creature in it cannot be played, and is dealt again. */
export function isMulligan(hand: readonly number[]): boolean {
  return hand.every((kind) => kind >= CREATURE_KINDS);
}

const KEEP: Rgb = rgb('#63e6a4');
const TOSS: Rgb = rgb('#ff7b66');
const WARM: Rgb = rgb('#ffe9b8');
const PALE: Rgb = [226, 240, 232];
const SHADE: Rgb = [6, 20, 16];
const WHITE: Rgb = [255, 255, 255];

/** The table is painted a little larger than the picture, so it can shift under the gaze. */
const PAD = 12;
const MAT_TOP = 62;
/** Size of a card held up to the viewer, and of one lying at the back of the table. */
const HELD = 0.92;
const LYING = 0.7;
const SQUASH = 0.58;
const DECK = { x: 548, y: 124, thick: 18 } as const;
const JAR = { w: 54, h: 88, base: 110, fill: 70 } as const;
const JAR_AT = [132, 204] as const;
const FAN = { x: 342, y: 648, radius: 392, step: 0.125 } as const;
/** How many openings one Monte Carlo run deals, and what a full jar stands for. */
const SAMPLE = 1000;

const GATHER = 0.36;
const DEAL_GAP = 0.1;
const DEAL_FLIGHT = 0.44;
const DEAL = DEAL_GAP * (HAND_SIZE - 1) + DEAL_FLIGHT;
const STORM = 3.4;
const FLICK = 0.07;
const GHOST_EVERY = 0.05;
const DROP_LIFE = 0.28;

interface Slot {
  readonly x: number;
  readonly y: number;
  readonly turn: number;
}

const SLOTS: readonly Slot[] = Array.from({ length: HAND_SIZE }, (_, index) => {
  const turn = (index - (HAND_SIZE - 1) / 2) * FAN.step;
  return {
    x: FAN.x + Math.sin(turn) * FAN.radius,
    y: FAN.y - Math.cos(turn) * FAN.radius,
    turn,
  };
});

/** The topmost held card under a point, or -1. */
function cardUnder(x: number, y: number): number {
  for (let index = HAND_SIZE - 1; index >= 0; index -= 1) {
    const slot = SLOTS[index];
    if (!slot) {
      continue;
    }
    const dx = x - slot.x;
    const dy = y - slot.y;
    const across = dx * Math.cos(slot.turn) + dy * Math.sin(slot.turn);
    const down = -dx * Math.sin(slot.turn) + dy * Math.cos(slot.turn);
    const halfH = (CARD_H * HELD) / 2;
    if (Math.abs(across) <= (CARD_W * HELD) / 2 && down >= -halfH - 24 && down <= halfH) {
      return index;
    }
  }
  return -1;
}

/** Half the width of the playmat at a height on screen: it widens towards the viewer. */
function matHalf(y: number): number {
  return 262 + (y - MAT_TOP) * 0.37;
}

function matOutline(inset: number): number[] {
  const top = MAT_TOP + inset * 0.7;
  const bottom = DEMO_H + PAD;
  return [
    342 - matHalf(top) + inset,
    top,
    342 + matHalf(top) - inset,
    top,
    342 + matHalf(bottom) - inset,
    bottom,
    342 - matHalf(bottom) + inset,
    bottom,
  ];
}

function paintTable(density: number): Layer | null {
  return paintLayer(density, DEMO_W + PAD * 2, DEMO_H + PAD * 2, (ctx) => {
    ctx.translate(PAD, PAD);
    const random = seeded(88);
    // The room behind the table, out of focus
    ctx.fillStyle = fadeDown(ctx, -PAD, 60, [
      [0, '#030d0a'],
      [1, '#0a2119'],
    ]);
    ctx.fillRect(-PAD, -PAD, DEMO_W + PAD * 2, 80);
    const lamp = ctx.createRadialGradient(250, -40, 10, 250, -40, 230);
    lamp.addColorStop(0, 'rgba(255, 226, 170, 0.5)');
    lamp.addColorStop(1, 'rgba(255, 226, 170, 0)');
    ctx.fillStyle = lamp;
    ctx.fillRect(-PAD, -PAD, DEMO_W + PAD * 2, 80);
    for (let light = 0; light < 16; light += 1) {
      fillDisc(
        ctx,
        `rgba(255, 214, 150, ${0.04 + random() * 0.08})`,
        random() * DEMO_W,
        random() * 40 - 6,
        5 + random() * 13,
      );
    }

    // The table top
    ctx.fillStyle = fadeDown(ctx, 40, DEMO_H, [
      [0, '#2b1a10'],
      [1, '#412817'],
    ]);
    ctx.fillRect(-PAD, 40, DEMO_W + PAD * 2, DEMO_H + PAD - 40);
    ctx.fillStyle = 'rgba(255, 220, 170, 0.22)';
    ctx.fillRect(-PAD, 40, DEMO_W + PAD * 2, 1.5);
    for (let seam = -7; seam <= 7; seam += 1) {
      strokeLine(
        ctx,
        'rgba(0, 0, 0, 0.28)',
        1,
        342 + seam * 64,
        41,
        342 + seam * 104,
        DEMO_H + PAD,
      );
    }

    // The playmat
    const mat = matOutline(0);
    ctx.save();
    ctx.beginPath();
    for (let i = 0; i < mat.length; i += 2) {
      ctx.lineTo(mat[i] ?? 0, mat[i + 1] ?? 0);
    }
    ctx.closePath();
    ctx.clip();
    ctx.fillStyle = fadeDown(ctx, MAT_TOP, DEMO_H, [
      [0, '#0a4b36'],
      [0.5, '#0f6c4a'],
      [1, '#0c5a3f'],
    ]);
    ctx.fillRect(-PAD, MAT_TOP, DEMO_W + PAD * 2, DEMO_H);
    const pool = ctx.createRadialGradient(300, 176, 10, 300, 176, 300);
    pool.addColorStop(0, 'rgba(170, 255, 200, 0.34)');
    pool.addColorStop(0.5, 'rgba(120, 240, 180, 0.12)');
    pool.addColorStop(1, 'rgba(120, 240, 180, 0)');
    ctx.fillStyle = pool;
    ctx.fillRect(-PAD, MAT_TOP, DEMO_W + PAD * 2, DEMO_H);
    for (let fibre = 0; fibre < 1500; fibre += 1) {
      ctx.fillStyle = fibre % 2 === 0 ? 'rgba(255, 255, 255, 0.04)' : 'rgba(0, 0, 0, 0.07)';
      ctx.fillRect(random() * DEMO_W, MAT_TOP + random() * (DEMO_H - MAT_TOP), 1.2, 1.2);
    }
    // Its bound edge, and the stitching inside it
    ctx.strokeStyle = '#083c2c';
    ctx.lineWidth = 12;
    ctx.beginPath();
    for (let i = 0; i < mat.length; i += 2) {
      ctx.lineTo(mat[i] ?? 0, mat[i + 1] ?? 0);
    }
    ctx.closePath();
    ctx.stroke();
    ctx.restore();
    const stitch = matOutline(13);
    ctx.strokeStyle = 'rgba(200, 255, 230, 0.34)';
    ctx.lineWidth = 1.2;
    ctx.setLineDash([5, 4]);
    ctx.beginPath();
    for (let i = 0; i < stitch.length; i += 2) {
      ctx.lineTo(stitch[i] ?? 0, stitch[i + 1] ?? 0);
    }
    ctx.closePath();
    ctx.stroke();
    ctx.setLineDash([]);

    // Marks printed on the mat: a ring in the middle, and the two places cards are put down
    ctx.strokeStyle = 'rgba(200, 255, 230, 0.15)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(342, 154, 78, 31, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(342, 154, 50, 20, 0, 0, Math.PI * 2);
    ctx.stroke();
    fillPoly(ctx, 'rgba(200, 255, 230, 0.1)', [342, 140, 368, 154, 342, 168, 316, 154]);
    for (const y of [DECK.y, DECK.y + 74]) {
      const w = CARD_W * LYING * (y === DECK.y ? 1.12 : 1.2);
      const h = CARD_H * LYING * SQUASH * (y === DECK.y ? 1.12 : 1.2);
      roundedRect(ctx, DECK.x - w / 2, y - h / 2, w, h, 6);
      ctx.stroke();
    }

    // What stands on it throws a shadow away from the lamp
    fillOval(ctx, 'rgba(0, 0, 0, 0.34)', DECK.x + 9, DECK.y + 24, 44, 13);
    for (const x of JAR_AT) {
      fillOval(ctx, 'rgba(0, 0, 0, 0.36)', x + 7, JAR.base + 1, 33, 8);
    }
    // The near edge falls into the player's own shadow, which sets the held cards off
    ctx.fillStyle = fadeDown(ctx, 236, DEMO_H + PAD, [
      [0, 'rgba(2, 12, 9, 0)'],
      [1, 'rgba(2, 12, 9, 0.62)'],
    ]);
    ctx.fillRect(-PAD, 236, DEMO_W + PAD * 2, DEMO_H);
  });
}

function traceJar(ctx: CanvasRenderingContext2D): void {
  const { w, h } = JAR;
  ctx.beginPath();
  ctx.moveTo(9, 3);
  ctx.lineTo(9, 13);
  ctx.quadraticCurveTo(0, 17, 0, 28);
  ctx.lineTo(0, h - 9);
  ctx.quadraticCurveTo(0, h, 9, h);
  ctx.lineTo(w - 9, h);
  ctx.quadraticCurveTo(w, h, w, h - 9);
  ctx.lineTo(w, 28);
  ctx.quadraticCurveTo(w, 17, w - 9, 13);
  ctx.lineTo(w - 9, 3);
  ctx.closePath();
}

/** Room around a jar's outline for its strokes. */
const JAR_EDGE = 3;

function paintJarBack(density: number): Layer | null {
  return paintLayer(density, JAR.w + JAR_EDGE * 2, JAR.h + JAR_EDGE * 2, (ctx) => {
    ctx.translate(JAR_EDGE, JAR_EDGE);
    traceJar(ctx);
    ctx.fillStyle = 'rgba(6, 26, 21, 0.6)';
    ctx.fill();
  });
}

/** The glass in front of what a jar holds, and the tag that says which hands it counts. */
function paintJarFront(density: number, keeps: boolean): Layer | null {
  return paintLayer(density, JAR.w + JAR_EDGE * 2, JAR.h + JAR_EDGE * 2, (ctx) => {
    ctx.translate(JAR_EDGE, JAR_EDGE);
    const { w, h } = JAR;
    traceJar(ctx);
    ctx.strokeStyle = 'rgba(214, 255, 240, 0.62)';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    roundedRect(ctx, 5, 30, 4.5, h - 46, 2);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.3)';
    ctx.fill();
    roundedRect(ctx, w - 8, 34, 2.4, h - 60, 1.2);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.15)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(234, 255, 246, 0.85)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.ellipse(w / 2, 3, w / 2 - 9, 2.6, 0, 0, Math.PI * 2);
    ctx.stroke();

    const cx = w / 2;
    const cy = 46;
    fillDisc(ctx, 'rgba(10, 30, 24, 0.5)', cx + 0.8, cy + 1.2, 10.5);
    fillDisc(ctx, '#fbf6ea', cx, cy, 10);
    if (keeps) {
      // A hand with a creature in it
      const ink = '#128a5c';
      fillPoly(ctx, ink, [cx - 5.4, cy - 1, cx - 4.6, cy - 7, cx - 1, cy - 3.4]);
      fillPoly(ctx, ink, [cx + 5.4, cy - 1, cx + 4.6, cy - 7, cx + 1, cy - 3.4]);
      fillDisc(ctx, ink, cx, cy + 1, 5.4);
      fillDisc(ctx, '#fbf6ea', cx - 2, cy + 0.4, 1);
      fillDisc(ctx, '#fbf6ea', cx + 2, cy + 0.4, 1);
      return;
    }
    // A hand that went back to be dealt again
    const ink = '#d9483a';
    ctx.strokeStyle = ink;
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(cx, cy, 5, 0.9, 5.6);
    ctx.stroke();
    const tipX = cx + Math.cos(5.6) * 5;
    const tipY = cy + Math.sin(5.6) * 5;
    fillPoly(ctx, ink, [tipX - 3.4, tipY - 2.6, tipX + 3.2, tipY - 1.4, tipX - 0.4, tipY + 3.6]);
  });
}

function paintBeads(density: number, colour: Rgb): Layer | null {
  return paintLayer(density, JAR.w, JAR.h, (ctx) => {
    const random = seeded(Math.round(colour[0] * 7 + colour[1]));
    ctx.fillStyle = css(mix(colour, SHADE, 0.72));
    ctx.fillRect(0, 0, JAR.w, JAR.h);
    for (let row = 0; row * 5.2 < JAR.h + 4; row += 1) {
      for (let col = -1; col * 6 < JAR.w + 6; col += 1) {
        const x = col * 6 + (row % 2) * 3 + (random() - 0.5) * 1.6;
        const y = JAR.h - row * 5.2 + (random() - 0.5) * 1.4;
        fillDisc(ctx, css(mix(mix(colour, SHADE, 0.34), colour, random())), x, y, 3.3);
        fillDisc(ctx, css(mix(colour, WHITE, 0.6), 0.85), x - 1, y - 1.1, 1);
      }
    }
  });
}

function drawCard(
  ctx: CanvasRenderingContext2D,
  layer: Layer | null,
  x: number,
  y: number,
  turn: number,
  scaleX: number,
  scaleY: number,
): void {
  if (!layer) {
    return;
  }
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(turn);
  ctx.scale(scaleX, scaleY);
  ctx.drawImage(layer.canvas, -CARD_W / 2, -CARD_H / 2, CARD_W, CARD_H);
  ctx.restore();
}

/** Fills the outline of a card with one colour: its shadow, or a wash of colour over it. */
function shadeCard(
  ctx: CanvasRenderingContext2D,
  colour: string,
  x: number,
  y: number,
  turn: number,
  scaleX: number,
  scaleY: number,
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(turn);
  ctx.scale(scaleX, scaleY);
  roundedRect(ctx, -CARD_W / 2, -CARD_H / 2, CARD_W, CARD_H, 7);
  ctx.fillStyle = colour;
  ctx.fill();
  ctx.restore();
}

/** A stack of cards lying on the table, `thick` high, standing on (x, y). */
function drawStack(
  ctx: CanvasRenderingContext2D,
  back: Layer | null,
  x: number,
  y: number,
  thick: number,
): void {
  const w = CARD_W * LYING;
  const h = CARD_H * LYING * SQUASH;
  roundedRect(ctx, x - w / 2, y - h / 2, w, h, 5);
  ctx.fillStyle = '#cfd8e2';
  ctx.fill();
  ctx.fillRect(x - w / 2, y - thick, w, thick);
  for (let line = 1.6; line < thick; line += 2.2) {
    strokeLine(
      ctx,
      'rgba(24, 44, 62, 0.34)',
      0.6,
      x - w / 2 + 3,
      y + h / 2 - line,
      x + w / 2 - 3,
      y + h / 2 - line,
    );
  }
  drawCard(ctx, back, x, y - thick, 0, LYING, LYING * SQUASH);
}

/** The deck cut in two and let fall together again, card over card. */
function drawRiffle(ctx: CanvasRenderingContext2D, back: Layer | null, progress: number): void {
  const apart = smoothstep(0, 0.22, progress) * (1 - smoothstep(0.82, 1, progress));
  const merged = smoothstep(0.24, 0.86, progress);
  const off = apart * 46;
  const side = DECK.thick * 0.5 * (1 - merged);
  if (side > 0.4) {
    drawStack(ctx, back, DECK.x - off, DECK.y, side);
    drawStack(ctx, back, DECK.x + off, DECK.y - side * (1 - apart), side);
  }
  if (merged > 0) {
    drawStack(ctx, back, DECK.x, DECK.y, DECK.thick * merged);
  }
  if (merged > 0 && merged < 1) {
    for (let card = 0; card < 4; card += 1) {
      const t = (progress * 9 + card * 0.25) % 1;
      const from = card % 2 === 0 ? -off : off;
      drawCard(
        ctx,
        back,
        DECK.x + lerp(from, 0, t),
        DECK.y - lerp(side, DECK.thick * merged, t) - Math.sin(t * Math.PI) * 16,
        Math.sign(from) * (1 - t) * 0.45,
        LYING,
        LYING * SQUASH,
      );
    }
  }
}

/** A whole hand made small: seven slips in a fan. */
function drawGhost(
  ctx: CanvasRenderingContext2D,
  colour: string,
  x: number,
  y: number,
  turn: number,
  size: number,
): void {
  ctx.save();
  ctx.translate(x, y + 12 * size);
  ctx.rotate(turn);
  ctx.fillStyle = colour;
  for (let card = 0; card < HAND_SIZE; card += 1) {
    ctx.save();
    ctx.rotate((card - 3) * 0.17);
    ctx.fillRect(-2.1 * size, -15 * size, 4.2 * size, 6.2 * size);
    ctx.restore();
  }
  ctx.restore();
}

/** A point on a curve from a through b's pull to c. */
function bend(a: number, b: number, c: number, t: number): number {
  return (1 - t) * (1 - t) * a + 2 * (1 - t) * t * b + t * t * c;
}

type Phase = 'gather' | 'riffle' | 'deal' | 'show' | 'storm';

interface Ghost {
  readonly born: number;
  readonly life: number;
  readonly jar: number;
  readonly fromX: number;
  readonly fromY: number;
  readonly viaX: number;
  readonly viaY: number;
  readonly lane: number;
}

interface Drop {
  readonly born: number;
  readonly jar: number;
  readonly x: number;
}

function build({ density, gaze }: Stage): Scene {
  const random = seeded(2023);
  const table = paintTable(density);
  const back = paintCardBack(density);
  const faces = Array.from({ length: CARD_KINDS }, (_, kind) => paintCardFace(density, kind));
  const jarBack = paintJarBack(density);
  const jarFronts = [paintJarFront(density, true), paintJarFront(density, false)];
  const beads = [paintBeads(density, KEEP), paintBeads(density, TOSS)];
  const glows = [paintGlow(density, 40, KEEP), paintGlow(density, 40, TOSS)];
  const warm = paintGlow(density, 30, WARM);

  // The jars open on the result of a run already made
  let kept = 0;
  let tossed = 0;
  for (let run = 0; run < SAMPLE; run += 1) {
    if (isMulligan(dealOpeningHand(random))) {
      tossed += 1;
    } else {
      kept += 1;
    }
  }
  let hand = dealOpeningHand(random);
  while (isMulligan(hand)) {
    hand = dealOpeningHand(random);
  }
  let playable = true;
  let phase: Phase = 'show';
  let since = 1;
  let riffle = 0.7;
  let keptLevel = kept / SAMPLE;
  let tossedLevel = tossed / SAMPLE;
  let hovered = -1;
  let poked = -1;
  let pokedAt = -100;
  let stormDone = 0;
  let flickAt = -100;
  let ghostAt = -100;
  const lifts = Array.from({ length: HAND_SIZE }, () => 0);
  const jarLit = [-100, -100];
  let ghosts: Ghost[] = [];
  let drops: Drop[] = [];

  const record = (now: number): void => {
    // The hand just judged goes to its jar, small
    ghosts.push({
      born: now,
      life: 0.75,
      jar: playable ? 0 : 1,
      fromX: FAN.x,
      fromY: 204,
      viaX: 250,
      viaY: 50,
      lane: 0.5,
    });
  };

  const gather = (shuffle: number): void => {
    if (phase === 'gather' || phase === 'riffle') {
      riffle = Math.max(riffle, shuffle);
      return;
    }
    phase = 'gather';
    since = 0;
    riffle = shuffle;
  };

  return {
    step(dt, now): void {
      since += dt;
      if (phase === 'gather' && since >= GATHER) {
        phase = 'riffle';
        since = 0;
      } else if (phase === 'riffle' && since >= riffle) {
        hand = dealOpeningHand(random);
        phase = 'deal';
        since = 0;
      } else if (phase === 'deal' && since >= DEAL) {
        playable = !isMulligan(hand);
        if (playable) {
          kept += 1;
        } else {
          tossed += 1;
        }
        record(now);
        phase = 'show';
        since = 0;
      } else if (phase === 'show' && since >= (playable ? 5.6 : 1.35)) {
        gather(playable ? 0.7 : 0.45);
      } else if (phase === 'storm') {
        // Monte Carlo: a thousand real openings, the held hand flickering through them
        const due = Math.round(SAMPLE * smoothstep(0, 1, since / STORM));
        let latest = hand;
        while (stormDone < due) {
          latest = dealOpeningHand(random);
          if (isMulligan(latest)) {
            tossed += 1;
          } else {
            kept += 1;
          }
          stormDone += 1;
        }
        if (now - flickAt >= FLICK && latest !== hand) {
          hand = latest;
          playable = !isMulligan(hand);
          flickAt = now;
        }
        if (now - ghostAt >= GHOST_EVERY && stormDone < SAMPLE) {
          const lane = random();
          ghosts.push({
            born: now,
            life: 0.6,
            jar: playable ? 0 : 1,
            fromX: DECK.x,
            fromY: DECK.y - DECK.thick - 8,
            viaX: lerp(310, 410, lane),
            viaY: -34 + lane * 40,
            lane,
          });
          ghostAt = now;
        }
        if (since >= STORM) {
          gather(0.7);
        }
      }

      const landed = ghosts.filter((ghost) => now - ghost.born >= ghost.life);
      for (const ghost of landed) {
        drops.push({
          born: now,
          jar: ghost.jar,
          x: (JAR_AT[ghost.jar] ?? 0) + (ghost.lane - 0.5) * 24,
        });
        jarLit[ghost.jar] = now;
      }
      if (landed.length > 0) {
        ghosts = ghosts.filter((ghost) => now - ghost.born < ghost.life);
      }
      drops = drops.filter((drop) => now - drop.born < DROP_LIFE);

      const full = Math.max(SAMPLE, kept + tossed);
      const settle = 1 - Math.exp(-dt * 7);
      keptLevel += (kept / full - keptLevel) * settle;
      tossedLevel += (tossed / full - tossedLevel) * settle;

      const held = phase === 'show' || phase === 'storm';
      hovered = held && gaze.point ? cardUnder(gaze.point.x, gaze.point.y) : -1;
      const ease = 1 - Math.exp(-dt * 14);
      for (let index = 0; index < HAND_SIZE; index += 1) {
        const creature = (hand[index] ?? 0) < CREATURE_KINDS;
        const proud = phase === 'show' && playable && creature && since > index * 0.05;
        const target = (hovered === index ? 22 : 0) + (proud ? 14 : 0);
        lifts[index] = lerp(lifts[index] ?? 0, held ? target : 0, ease);
      }
    },

    draw(ctx, now): void {
      const tableX = -gaze.x * 5;
      const tableY = -gaze.y * 3;
      const handX = gaze.x * 9;
      const handY = gaze.y * 4;
      drawLayer(ctx, table, -PAD + tableX, -PAD + tableY);

      ctx.save();
      ctx.translate(tableX, tableY);
      for (const [jar, x] of JAR_AT.entries()) {
        const left = x - JAR.w / 2;
        const top = JAR.base - JAR.h;
        const level = jar === 0 ? keptLevel : tossedLevel;
        const high = clamp(level, 0, 1) * JAR.fill;
        drawLayer(ctx, jarBack, left - JAR_EDGE, top - JAR_EDGE);
        ctx.save();
        ctx.translate(left, top);
        traceJar(ctx);
        ctx.clip();
        const heap = beads[jar];
        if (heap && high > 0.5) {
          const scale = heap.canvas.height / JAR.h;
          ctx.drawImage(
            heap.canvas,
            0,
            (JAR.h - high) * scale,
            heap.canvas.width,
            high * scale,
            0,
            JAR.h - high,
            JAR.w,
            high,
          );
        }
        for (const drop of drops) {
          if (drop.jar === jar) {
            const fall = (now - drop.born) / DROP_LIFE;
            fillDisc(
              ctx,
              css(jar === 0 ? KEEP : TOSS),
              drop.x - left,
              lerp(6, JAR.h - high - 2, fall * fall),
              3.2,
            );
          }
        }
        ctx.restore();
        drawLayer(ctx, jarFronts[jar] ?? null, left - JAR_EDGE, top - JAR_EDGE);
        drawGlow(ctx, glows[jar] ?? null, x, top + 4, 30, pulse(now, jarLit[jar] ?? -100, 0.35));
      }

      if (phase === 'riffle') {
        drawRiffle(ctx, back, clamp(since / riffle, 0, 1));
      } else {
        drawStack(ctx, back, DECK.x, DECK.y, DECK.thick);
      }

      for (const ghost of ghosts) {
        const t = clamp((now - ghost.born) / ghost.life, 0, 1);
        const eased = t * t * (3 - 2 * t);
        const x = bend(ghost.fromX, ghost.viaX, JAR_AT[ghost.jar] ?? 0, eased);
        const y = bend(ghost.fromY, ghost.viaY, JAR.base - JAR.h - 4, eased);
        const told = smoothstep(0.15, 0.6, t);
        const colour = mix(PALE, ghost.jar === 0 ? KEEP : TOSS, told);
        drawGlow(ctx, glows[ghost.jar] ?? null, x, y, 16, told * 0.6);
        drawGhost(
          ctx,
          css(colour, smoothstep(0, 0.12, t)),
          x,
          y,
          (ghost.lane - 0.5) * 0.7,
          lerp(1.3, 0.75, eased),
        );
      }
      ctx.restore();

      // Dust in the lamp light
      for (let mote = 0; mote < 14; mote += 1) {
        const x = 110 + scatter(mote, 1, 0) * 430 + Math.sin(now * 0.3 + mote) * 14;
        const y = 50 + ((scatter(mote, 2, 0) * 190 + now * (3 + (mote % 3) * 2)) % 190);
        drawGlow(ctx, warm, x + tableX * 2, y, 3 + (mote % 3), 0.2 + scatter(mote, 3, 0) * 0.2);
      }

      // The hand: in flight from the deck, held up, or on its way back
      const washed =
        phase === 'storm'
          ? 0.34 * (1 - clamp((now - flickAt) / 0.1, 0, 1))
          : phase === 'show' && !playable
            ? 0.4 * (1 - clamp(since / 1.1, 0, 1)) + 0.1
            : 0;
      const shake =
        phase === 'show' && !playable ? Math.sin(since * 46) * 5 * Math.exp(-since * 5) : 0;
      for (let index = 0; index < HAND_SIZE; index += 1) {
        const slot = SLOTS[index];
        if (!slot) {
          continue;
        }
        let t = 1;
        if (phase === 'deal') {
          t = clamp((since - index * DEAL_GAP) / DEAL_FLIGHT, 0, 1);
        } else if (phase === 'gather') {
          t = 1 - clamp((since - (HAND_SIZE - 1 - index) * 0.025) / (GATHER - 0.16), 0, 1);
        } else if (phase === 'riffle') {
          t = 0;
        }
        if (t <= 0) {
          continue;
        }
        const eased = easeOutCubic(t);
        const lift = lifts[index] ?? 0;
        const spin = index === poked ? clamp((now - pokedAt) / 0.5, 0, 1) : 1;
        const hop = Math.sin(spin * Math.PI) * 34;
        const reach = (t >= 1 ? lift : 0) + hop;
        const x =
          lerp(DECK.x + tableX, slot.x + handX, eased) + Math.sin(slot.turn) * reach + shake;
        const y =
          lerp(DECK.y - DECK.thick + tableY, slot.y + handY, eased) -
          Math.sin(t * Math.PI) * 46 -
          Math.cos(slot.turn) * reach;
        const turn = slot.turn * eased;
        const scale = lerp(LYING, HELD, eased);
        const squash = lerp(SQUASH, 1, eased);
        // Half a turn on the way over shows the face; a poked card turns right round
        const flip =
          t < 1 ? Math.cos(Math.PI * clamp(t * 1.4, 0, 1)) : -Math.cos(spin * Math.PI * 2);
        const wide = scale * Math.max(0.05, Math.abs(flip));
        const kind = hand[index] ?? 0;
        if (phase === 'show' && playable && kind < CREATURE_KINDS) {
          const rise = easeOutBack(clamp((since - index * 0.05) / 0.4, 0, 1));
          drawGlow(ctx, glows[0] ?? null, x, y - 6, 82, 0.5 * rise);
        }
        shadeCard(ctx, 'rgba(0, 0, 0, 0.3)', x - 3, y + 3, turn, wide, scale * squash);
        drawCard(ctx, flip <= 0 ? (faces[kind] ?? null) : back, x, y, turn, wide, scale * squash);
        if (washed > 0 && t >= 1) {
          shadeCard(ctx, css(playable ? KEEP : TOSS, washed), x, y, turn, wide, scale);
        }
        if (index === hovered && t >= 1) {
          shadeCard(ctx, 'rgba(255, 255, 255, 0.14)', x, y, turn, wide, scale);
        }
      }
    },

    click(x, y, now): void {
      const card = phase === 'show' ? cardUnder(x, y) : -1;
      if (card >= 0) {
        // A tap on a held card flicks it right round
        poked = card;
        pokedAt = now;
        return;
      }
      if (phase === 'show') {
        gather(0.45);
      }
    },

    move(index): void {
      if (index === 0) {
        // Draw 7: a proper riffle, then seven off the top
        gather(1.1);
        return;
      }
      // Monte Carlo: empty the jars and deal a thousand openings
      kept = 0;
      tossed = 0;
      stormDone = 0;
      phase = 'storm';
      since = 0;
    },
  };
}

export const createPtcgLabScene = stageScene(build);
