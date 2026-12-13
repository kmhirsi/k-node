/**
 * GPT-200M: a line of paper lanterns on a night lake is the text so far, the oldest far away.
 * Threads of light run from every earlier lantern to the one being read, brighter where it attends
 * more. Ahead of the line a few unlit lanterns hover as candidates; one catches and joins the line.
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
  fadeDown,
  fillDisc,
  fillOval,
  fillPoly,
  lerp,
  paintGlow,
  paintLayer,
  rgb,
  roundedRect,
  scatter,
  seeded,
  smoothstep,
  stageScene,
  tracePoly,
} from './artKit';
import { DEMO_H, DEMO_W } from './surface';

const HORIZON = 148;
const VANISH = { x: 34, y: HORIZON } as const;
const NEAR = { x: 546, y: 274 } as const;
const MOON = { x: 262, y: 56 } as const;
const BACK_PAD = 12;
const HILL_PAD = 20;
const REED_PAD = 40;

const LANTERN_W = 60;
const LANTERN_H = 84;
/** Where the waterline sits in a lantern's own picture. */
const FOOT = 78;
const SIZE = 1.12;
const KEPT = 11;

/** One colour for each attention head. */
const HEADS: readonly Rgb[] = [rgb('#ffcf7a'), rgb('#ff8fc4'), rgb('#8fe8ff')];

/** How long a candidate takes to drop into the line, and the line to make room for the next. */
const CHOOSE = 0.6;
const SETTLE = 0.75;
const OFFER = 2.8;
const SPIN = 1.3;

/** The marks painted on the lanterns: strokes in a box about 18 across. The last is a ring. */
const GLYPH_STROKES: readonly (readonly (readonly number[])[])[] = [
  [
    [-8, -4, 8, -4],
    [-8, 5, 8, 5],
  ],
  [[0, -9, 9, 7, -9, 7, 0, -9]],
  [
    [-7, -8, 7, 8],
    [7, -8, -7, 8],
  ],
  [[-9, 6, -3, -7, 3, 6, 9, -7]],
  [[0, -9, 8, 0, 0, 9, -8, 0, 0, -9]],
  [
    [-8, -8, -8, 8, 8, 8],
    [1, -8, 8, -8, 8, 0],
  ],
  [[-9, -6, 0, -6, 0, 7, 9, 7]],
  [
    [-8, 8, 0, -9, 8, 8],
    [-4, 1, 4, 1],
  ],
];
const GLYPHS = GLYPH_STROKES.length + 1;

function drawGlyph(ctx: CanvasRenderingContext2D, which: number): void {
  const strokes = GLYPH_STROKES[which];
  if (!strokes) {
    ctx.beginPath();
    ctx.arc(0, 0, 8, 0, Math.PI * 2);
    ctx.stroke();
    fillDisc(ctx, ctx.strokeStyle as string, 0, 0, 2.2);
    return;
  }
  for (const stroke of strokes) {
    tracePoly(ctx, stroke, false);
    ctx.stroke();
  }
}

function paintLantern(density: number, glyph: number, lit: boolean): Layer | null {
  return paintLayer(density, LANTERN_W, LANTERN_H, (ctx) => {
    // The raft it floats on
    fillOval(ctx, '#170c2e', 30, 77, 25, 5);
    fillOval(ctx, lit ? '#6a3c58' : '#2c1a4c', 30, 75.5, 22, 3.6);
    // The paper
    tracePoly(ctx, [9, 14, 51, 14, 46, 73, 14, 73]);
    if (lit) {
      const fire = ctx.createRadialGradient(30, 52, 3, 30, 46, 42);
      fire.addColorStop(0, '#fffbe6');
      fire.addColorStop(0.35, '#ffdf8e');
      fire.addColorStop(0.75, '#ffab6a');
      fire.addColorStop(1, '#f0718c');
      ctx.fillStyle = fire;
    } else {
      ctx.fillStyle = fadeDown(ctx, 14, 73, [
        [0, '#7d69aa'],
        [1, '#46366c'],
      ]);
    }
    ctx.fill();
    fillPoly(
      ctx,
      lit ? 'rgba(160, 40, 90, 0.16)' : 'rgba(20, 8, 50, 0.24)',
      [40, 14, 51, 14, 46, 73, 37, 73],
    );
    ctx.strokeStyle = lit ? 'rgba(150, 60, 70, 0.3)' : 'rgba(20, 10, 40, 0.3)';
    ctx.lineWidth = 1;
    for (const across of [0.33, 0.67]) {
      ctx.beginPath();
      ctx.moveTo(9 + 42 * across, 14);
      ctx.lineTo(14 + 32 * across, 73);
      ctx.stroke();
    }
    // Frame and handle
    ctx.fillStyle = lit ? '#4a2440' : '#231440';
    roundedRect(ctx, 6, 10, 48, 5, 2);
    ctx.fill();
    roundedRect(ctx, 12, 71, 36, 4, 2);
    ctx.fill();
    ctx.strokeStyle = lit ? '#4a2440' : '#231440';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(30, 10.5, 8, Math.PI, 0);
    ctx.stroke();
    // The mark
    ctx.translate(30, 43);
    ctx.scale(1.18, 1.18);
    ctx.strokeStyle = lit ? '#5a1f3c' : '#211440';
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    drawGlyph(ctx, glyph);
  });
}

function paintBack(density: number): Layer | null {
  const w = DEMO_W + 2 * BACK_PAD;
  return paintLayer(density, w, DEMO_H, (ctx) => {
    const random = seeded(311);
    ctx.fillStyle = fadeDown(ctx, 0, HORIZON, [
      [0, '#0b0720'],
      [0.55, '#2a1458'],
      [0.88, '#5c2c8e'],
      [1, '#a358ac'],
    ]);
    ctx.fillRect(0, 0, w, HORIZON);
    for (let star = 0; star < 120; star += 1) {
      const x = random() * w;
      const y = random() * random() * (HORIZON - 16);
      fillDisc(ctx, `rgba(240, 225, 255, ${0.25 + random() * 0.6})`, x, y, 0.5 + random() * 0.9);
    }
    const mx = MOON.x + BACK_PAD;
    const halo = ctx.createRadialGradient(mx, MOON.y, 18, mx, MOON.y, 140);
    halo.addColorStop(0, 'rgba(232, 200, 255, 0.36)');
    halo.addColorStop(1, 'rgba(232, 200, 255, 0)');
    fillDisc(ctx, halo, mx, MOON.y, 140);
    fillDisc(ctx, '#f7ebff', mx, MOON.y, 30);
    fillDisc(ctx, 'rgba(190, 160, 230, 0.4)', mx - 9, MOON.y - 7, 7);
    fillDisc(ctx, 'rgba(190, 160, 230, 0.3)', mx + 10, MOON.y + 8, 5);
    fillDisc(ctx, 'rgba(190, 160, 230, 0.3)', mx + 6, MOON.y - 14, 3);

    ctx.fillStyle = fadeDown(ctx, HORIZON, DEMO_H, [
      [0, '#8f4aa0'],
      [0.12, '#4c2484'],
      [0.5, '#22104c'],
      [1, '#0b0620'],
    ]);
    ctx.fillRect(0, HORIZON, w, DEMO_H - HORIZON);
    // The moon's path on the water
    for (let y = HORIZON + 3; y < DEMO_H; y += 4 + (y - HORIZON) * 0.05) {
      const depth = (y - HORIZON) / (DEMO_H - HORIZON);
      const width = 10 + depth * 96 * (0.4 + random() * 0.6);
      ctx.fillStyle = `rgba(245, 225, 255, ${0.2 * (1 - depth) + 0.03})`;
      ctx.fillRect(mx - width / 2 + (random() - 0.5) * 16 * depth, y, width, 1 + depth * 1.6);
    }
    ctx.fillStyle = 'rgba(255, 205, 250, 0.3)';
    ctx.fillRect(0, HORIZON - 0.6, w, 1.2);
  });
}

function paintHills(density: number): Layer | null {
  const w = DEMO_W + 2 * HILL_PAD;
  const h = 70;
  return paintLayer(density, w, h, (ctx) => {
    for (const [colour, base, swell, phase] of [
      ['#4a2382', 34, 20, 1.3],
      ['#2b1458', 50, 15, 4.1],
    ] as const) {
      ctx.fillStyle = colour;
      ctx.beginPath();
      ctx.moveTo(0, h);
      for (let x = 0; x <= w; x += 6) {
        ctx.lineTo(
          x,
          base -
            Math.sin(x * 0.011 + phase) * swell * 0.6 -
            Math.sin(x * 0.027 + phase * 2) * swell * 0.4,
        );
      }
      ctx.lineTo(w, h);
      ctx.closePath();
      ctx.fill();
    }
  });
}

function paintReeds(density: number): Layer | null {
  const w = DEMO_W + 2 * REED_PAD;
  const h = 120;
  return paintLayer(density, w, h, (ctx) => {
    const random = seeded(77);
    ctx.lineCap = 'round';
    for (let blade = 0; blade < 50; blade += 1) {
      const left = blade % 2 === 0;
      const root = left ? random() * 170 : w - random() * 110;
      const tall = 34 + random() * 66;
      const lean = (random() - 0.5) * 40 + (left ? 14 : -14);
      ctx.strokeStyle = random() > 0.5 ? '#090416' : '#150a2c';
      ctx.lineWidth = 2 + random() * 2.5;
      ctx.beginPath();
      ctx.moveTo(root, h + 4);
      ctx.quadraticCurveTo(root + lean * 0.2, h - tall * 0.6, root + lean, h - tall);
      ctx.stroke();
      if (blade % 5 === 0) {
        fillOval(ctx, '#1d0f38', root + lean, h - tall - 4, 3, 9, lean * 0.012);
      }
    }
  });
}

interface Token {
  readonly glyph: number;
  readonly id: number;
}

interface Candidate {
  readonly glyph: number;
  /** Its share of the probability. */
  readonly weight: number;
  /** Outside the top few, so it cannot be drawn. */
  readonly cut: boolean;
}

interface Place {
  readonly x: number;
  readonly y: number;
  readonly scale: number;
}

type Phase = 'offer' | 'choose' | 'settle';

function build({ density, gaze }: Stage): Scene {
  const back = paintBack(density);
  const hills = paintHills(density);
  const reeds = paintReeds(density);
  const dark = Array.from({ length: GLYPHS }, (_, glyph) => paintLantern(density, glyph, false));
  const bright = Array.from({ length: GLYPHS }, (_, glyph) => paintLantern(density, glyph, true));
  const warm = paintGlow(density, 48, rgb('#ffb56a'));
  const sparks = HEADS.map((colour) => paintGlow(density, 16, colour));
  const random = seeded(90_210);

  let nextId = 1;
  const tokens: Token[] = [];
  for (let i = 0; i < 8; i += 1) {
    tokens.push({ glyph: Math.floor(random() * GLYPHS), id: nextId });
    nextId += 1;
  }
  let candidates: Candidate[] = [];
  let phase: Phase = 'offer';
  let phaseAt = 0;
  let chosen = 0;
  /** The Next Token move: the choice is drawn out as a spin through the candidates. */
  let spinning = false;
  let spinNext = false;
  let attendAt = -100;
  let hover = -1;
  let hoverGhost = -1;
  const pull: number[][] = HEADS.map(() => []);

  function deal(count: number, keep: number): void {
    const logits = Array.from({ length: count }, () => random() * 2.4);
    let total = 0;
    for (const logit of logits) {
      total += Math.exp(logit);
    }
    const floor = logits.toSorted((a, b) => b - a)[keep - 1] ?? 0;
    const first = Math.floor(random() * GLYPHS);
    candidates = logits.map((logit, slot) => ({
      glyph: (first + slot * 2) % GLYPHS,
      weight: Math.exp(logit) / total,
      cut: logit < floor,
    }));
  }

  /** Draws one candidate by its share, as sampling does. */
  function pick(): number {
    let total = 0;
    for (const candidate of candidates) {
      total += candidate.cut ? 0 : candidate.weight;
    }
    let roll = random() * total;
    for (const [slot, candidate] of candidates.entries()) {
      if (!candidate.cut) {
        roll -= candidate.weight;
        if (roll <= 0) {
          return slot;
        }
      }
    }
    return Math.max(
      0,
      candidates.findIndex((candidate) => !candidate.cut),
    );
  }

  function offer(now: number): void {
    phase = 'offer';
    phaseAt = now;
    spinning = spinNext;
    spinNext = false;
    deal(spinning ? 6 : 4, 4);
    chosen = pick();
  }

  function choose(slot: number, now: number): void {
    chosen = slot;
    phase = 'choose';
    phaseAt = now;
    spinning = false;
  }

  /** Where a lantern floats when it is `slot` places back from the front of the line. */
  function place(slot: number): Place {
    const scale = 1 / (1 + 0.3 * slot);
    return {
      x: lerp(VANISH.x, NEAR.x, scale) - gaze.x * 16 * scale,
      y: lerp(VANISH.y, NEAR.y, scale),
      scale,
    };
  }

  function tokenPlace(index: number, now: number): Place {
    const made = phase === 'settle' ? smoothstep(0, 1, (now - phaseAt) / SETTLE) : 1;
    const at = place(tokens.length - 1 - index + made);
    const id = tokens[index]?.id ?? 0;
    return { x: at.x, y: at.y + Math.sin(now * 1.3 + id * 1.7) * 1.6 * at.scale, scale: at.scale };
  }

  function ghostPlace(slot: number, now: number): Place {
    const candidate = candidates[slot];
    const across = slot - (candidates.length - 1) / 2;
    const wobble = spinning ? 1 + Math.sin(now * 15 + slot * 2.3) * 0.07 : 1;
    return {
      x: NEAR.x + across * (candidates.length > 4 ? 37 : 47) - gaze.x * 20,
      y: 134 + across * across * 5 + Math.sin(now * 1.6 + slot * 1.9) * 3,
      scale: (0.42 + (candidate?.weight ?? 0) * 0.8) * wobble,
    };
  }

  function lanternAt(x: number, y: number, now: number): number {
    let found = -1;
    for (let index = 0; index < tokens.length; index += 1) {
      const at = tokenPlace(index, now);
      const size = at.scale * SIZE;
      if (Math.hypot(x - at.x, y - (at.y - 38 * size)) < 32 * size + 6) {
        found = index;
      }
    }
    return found;
  }

  function ghostAt(x: number, y: number, now: number): number {
    if (phase !== 'offer') {
      return -1;
    }
    for (const [slot, candidate] of candidates.entries()) {
      const at = ghostPlace(slot, now);
      const size = at.scale * SIZE;
      if (!candidate.cut && Math.hypot(x - at.x, y - (at.y - 38 * size)) < 30 * size + 6) {
        return slot;
      }
    }
    return -1;
  }

  /** How much the lantern being read draws on each earlier one, strongest as 1, for one head. */
  function weigh(query: number, head: number): void {
    const into = pull[head];
    const reader = tokens[query];
    if (!into || !reader) {
      return;
    }
    let most = 0;
    for (const [index, source] of tokens.entries()) {
      const raw = index < query ? scatter(reader.id, source.id, head) ** 3 + 0.02 : 0;
      into[index] = raw;
      most = Math.max(most, raw);
    }
    for (let index = 0; index < tokens.length; index += 1) {
      into[index] = most > 0 ? (into[index] ?? 0) / most : 0;
    }
  }

  function drawLantern(
    ctx: CanvasRenderingContext2D,
    glyph: number,
    at: Place,
    glow: number,
    alpha: number,
    afloat: boolean,
  ): void {
    const unlit = dark[glyph];
    const lit = bright[glyph];
    if (!unlit || !lit || alpha <= 0.01) {
      return;
    }
    const size = at.scale * SIZE;
    if (afloat) {
      // Its picture and its light in the water
      ctx.save();
      ctx.translate(at.x, at.y + 3 * size);
      ctx.scale(size, -size * 0.6);
      ctx.globalAlpha = alpha * (0.14 + glow * 0.2);
      ctx.drawImage((glow > 0.4 ? lit : unlit).canvas, -LANTERN_W / 2, -FOOT, LANTERN_W, LANTERN_H);
      ctx.restore();
      ctx.save();
      ctx.translate(at.x, at.y + 6 * size);
      ctx.scale(1, 0.3);
      drawGlow(ctx, warm, 0, 0, 56 * size, glow * 0.55 * alpha);
      ctx.restore();
    }
    ctx.save();
    ctx.translate(at.x, at.y);
    ctx.scale(size, size);
    ctx.globalAlpha = alpha;
    ctx.drawImage(unlit.canvas, -LANTERN_W / 2, -FOOT, LANTERN_W, LANTERN_H);
    if (glow > 0.01) {
      ctx.globalAlpha = alpha * Math.min(1, glow);
      ctx.drawImage(lit.canvas, -LANTERN_W / 2, -FOOT, LANTERN_W, LANTERN_H);
    }
    ctx.restore();
    drawGlow(ctx, warm, at.x, at.y - 38 * size, 60 * size, glow * 0.62 * alpha);
  }

  deal(4, 4);
  chosen = pick();

  return {
    step(_dt, now): void {
      const since = now - phaseAt;
      if (phase === 'offer') {
        if (since > (spinning ? SPIN : OFFER)) {
          choose(chosen, now);
        }
      } else if (phase === 'choose') {
        if (since > CHOOSE) {
          const joined = candidates[chosen];
          tokens.push({ glyph: joined?.glyph ?? 0, id: nextId });
          nextId += 1;
          if (tokens.length > KEPT) {
            tokens.shift();
          }
          phase = 'settle';
          phaseAt = now;
        }
      } else if (since > SETTLE) {
        offer(now);
      }
      const point = gaze.point;
      hover = point ? lanternAt(point.x, point.y, now) : -1;
      hoverGhost = point ? ghostAt(point.x, point.y, now) : -1;
    },

    draw(ctx, now): void {
      const since = now - phaseAt;
      drawLayer(ctx, back, -BACK_PAD - gaze.x * 4, 0);
      drawLayer(ctx, hills, -HILL_PAD - gaze.x * 9, HORIZON - 69);

      // Glints drifting on the water, slower the further away they are
      for (let glint = 0; glint < 14; glint += 1) {
        const depth = (glint + 1) / 14;
        const y = HORIZON + 6 + depth * depth * (DEMO_H - HORIZON - 10);
        const x = ((glint * 173 + now * (5 + depth * 14)) % (DEMO_W + 200)) - 100;
        ctx.fillStyle = `rgba(214, 180, 255, ${0.05 + depth * 0.05})`;
        ctx.fillRect(x, y, 20 + depth * 90, 1 + depth);
      }

      const query = hover >= 0 ? hover : tokens.length - 1;
      const flare = clamp(1 - (now - attendAt) / 2.6, 0, 1);
      const heads = flare > 0 ? HEADS.length : 1;
      for (let head = 0; head < heads; head += 1) {
        weigh(query, head);
      }

      // The line, furthest lantern first
      for (const [index, token] of tokens.entries()) {
        const drawn = pull[0]?.[index] ?? 0;
        const glow =
          index === query ? 1 : index > query ? 0.08 : 0.26 + 0.6 * drawn + 0.3 * flare * drawn;
        drawLantern(ctx, token.glyph, tokenPlace(index, now), glow, 1, true);
      }

      // Attention: a thread from every earlier lantern to the one being read
      const reader = tokenPlace(query, now);
      const readerTop = reader.y - 72 * reader.scale * SIZE;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.lineCap = 'round';
      for (let head = 0; head < heads; head += 1) {
        const colour = HEADS[head] ?? HEADS[0];
        const shown = head === 0 ? 1 : smoothstep(0, 0.25, flare);
        if (!colour) {
          continue;
        }
        for (let index = 0; index < query; index += 1) {
          const drawn = pull[head]?.[index] ?? 0;
          const from = tokenPlace(index, now);
          const fromTop = from.y - 72 * from.scale * SIZE;
          const midX = (from.x + reader.x) / 2;
          const midY =
            Math.min(fromTop, readerTop) - (16 + (reader.x - from.x) * 0.26) * (1 + head * 0.55);
          ctx.strokeStyle = css(colour, (0.08 + drawn * (0.5 + flare * 0.3)) * shown);
          ctx.lineWidth = 0.8 + drawn * 3;
          ctx.beginPath();
          ctx.moveTo(from.x, fromTop);
          ctx.quadraticCurveTo(midX, midY, reader.x, readerTop);
          ctx.stroke();
          if (drawn > 0.22) {
            // A bead of light running along the thread towards the reader
            const t = (now * (0.5 + flare * 0.5) + index * 0.37 + head * 0.21) % 1;
            const u = 1 - t;
            const bx = u * u * from.x + 2 * u * t * midX + t * t * reader.x;
            const by = u * u * fromTop + 2 * u * t * midY + t * t * readerTop;
            drawGlow(ctx, sparks[head] ?? null, bx, by, 6 + drawn * 9, shown);
          }
        }
      }
      const ring = now - attendAt;
      if (ring < 1.2) {
        ctx.strokeStyle = css(HEADS[0] ?? [255, 255, 255], 0.8 * (1 - ring / 1.2));
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(reader.x, reader.y - 38 * reader.scale * SIZE, 20 + ring * 110, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();

      // Where the next lantern will land, and the candidates hovering over it
      const landing = place(0);
      if (phase !== 'settle') {
        ctx.strokeStyle = `rgba(255, 220, 170, ${0.3 + Math.sin(now * 3) * 0.12})`;
        ctx.lineWidth = 1.6;
        ctx.setLineDash([5, 5]);
        ctx.beginPath();
        ctx.ellipse(landing.x, landing.y, 30, 8, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
      }
      if (phase === 'offer') {
        const arrive = smoothstep(0, 0.4, since);
        const kept = candidates.flatMap((candidate, slot) => (candidate.cut ? [] : [slot]));
        const pointed =
          spinning && since < SPIN - 0.3
            ? (kept[Math.floor(since * 12) % Math.max(1, kept.length)] ?? chosen)
            : spinning
              ? chosen
              : hoverGhost;
        for (const [slot, candidate] of candidates.entries()) {
          const at = ghostPlace(slot, now);
          // Top-k: the weakest candidates drop away before the draw
          const dropped = candidate.cut ? smoothstep(0.15, 0.6, since) : 0;
          const alpha = arrive * (1 - dropped) * 0.9;
          if (alpha > 0.02) {
            ctx.strokeStyle = `rgba(255, 220, 170, ${0.2 * alpha})`;
            ctx.lineWidth = 1;
            ctx.setLineDash([2, 5]);
            ctx.beginPath();
            ctx.moveTo(at.x, at.y + 2);
            ctx.lineTo(landing.x, landing.y - 4);
            ctx.stroke();
            ctx.setLineDash([]);
          }
          drawLantern(
            ctx,
            candidate.glyph,
            { x: at.x, y: at.y + dropped * 40, scale: at.scale },
            slot === pointed ? 0.8 : 0.22,
            alpha,
            false,
          );
        }
      } else if (phase === 'choose') {
        const t = smoothstep(0, 1, since / CHOOSE);
        for (const [slot, candidate] of candidates.entries()) {
          const at = ghostPlace(slot, now);
          if (slot === chosen) {
            drawLantern(
              ctx,
              candidate.glyph,
              {
                x: lerp(at.x, landing.x, t),
                y: lerp(at.y, landing.y, t * t),
                scale: lerp(at.scale, landing.scale, t),
              },
              0.75 + t * 0.25,
              1,
              t > 0.8,
            );
          } else if (!candidate.cut) {
            drawLantern(
              ctx,
              candidate.glyph,
              { x: at.x, y: at.y - t * 26, scale: at.scale },
              0.06,
              0.9 * (1 - t),
              false,
            );
          }
        }
      }

      drawLayer(ctx, reeds, -REED_PAD - gaze.x * 30, DEMO_H - 120 + 6);
    },

    click(x, y, now): void {
      const ghost = ghostAt(x, y, now);
      if (ghost >= 0) {
        choose(ghost, now);
      } else if (lanternAt(x, y, now) >= 0) {
        attendAt = now;
      } else if (phase === 'offer') {
        choose(chosen, now);
      }
    },

    move(index, now): void {
      if (index === 0) {
        // Self-Attention: every head reads the whole line at once
        attendAt = now;
        return;
      }
      // Next Token: cut to the top few, spin through them, and let one catch
      if (phase === 'offer') {
        spinNext = true;
        offer(now);
      } else {
        spinNext = true;
      }
    },
  };
}

export const createGptScene = stageScene(build);
