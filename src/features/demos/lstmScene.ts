/**
 * LSTM Forecast: a lantern-bearer walks a mountain ridge whose outline is a price history. Behind
 * lies the ground already covered, its waymarks fading the further back they are, as memory does.
 * Ahead is mist; the lantern throws a widening cone into it, the forecast and its band, and the
 * real ridge firms up underfoot as the walk goes on.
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
  drawRepeating,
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
  scatter,
  seeded,
  smoothstep,
  stageScene,
  strokeLine,
} from './artKit';
import { DEMO_H, DEMO_W } from './surface';

/** Where the bearer stands, and how far apart two days are along the ridge. */
const HERE = 384;
const STEP = 11;
/** Days walked a second. */
const RATE = 1.7;
const BEHIND = 40;
const NEAR_DAYS = 12;
const FAR_DAYS = 27;

const WARM = rgb('#ffcf8a');
const COOL = rgb('#8f78d8');
const GATES: readonly Rgb[] = [rgb('#7fb8ff'), rgb('#7ff0dc'), rgb('#ffd27a')];

interface Ticker {
  readonly seed: number;
  readonly phase: readonly [number, number, number];
  readonly swing: readonly [number, number, number];
  readonly rough: number;
  /** Its sign in the sky: stars as x, y pairs, joined in order. */
  readonly sign: readonly number[];
}

const TICKERS: readonly Ticker[] = [
  {
    seed: 11,
    phase: [0.4, 1.9, 4.2],
    swing: [0.2, 0.11, 0.05],
    rough: 0.05,
    sign: [0, 44, 24, 30, 40, 38, 62, 10, 92, 0],
  },
  {
    seed: 23,
    phase: [2.6, 0.3, 1.1],
    swing: [0.12, 0.16, 0.09],
    rough: 0.13,
    sign: [0, 20, 22, 2, 44, 36, 66, 6, 88, 30],
  },
  {
    seed: 37,
    phase: [5.1, 3.3, 0.2],
    swing: [0.27, 0.05, 0.03],
    rough: 0.03,
    sign: [0, 8, 30, 0, 54, 14, 70, 40, 44, 48, 30, 0],
  },
];

/** The price on a whole day, as 0..1. */
function priceOn(ticker: Ticker, day: number): number {
  const [p0, p1, p2] = ticker.phase;
  const [a0, a1, a2] = ticker.swing;
  return clamp(
    0.5 +
      a0 * Math.sin(day * 0.085 + p0) +
      a1 * Math.sin(day * 0.23 + p1) +
      a2 * Math.sin(day * 0.71 + p2) +
      (scatter(day, ticker.seed, 3) - 0.5) * ticker.rough,
    0.04,
    0.96,
  );
}

/** How high the ridge stands on screen for a price. */
function ridgeY(price: number): number {
  return 264 - price * 152;
}

/** The scenery ridge behind the real one. It follows no price. */
function backdropY(day: number): number {
  return (
    204 -
    Math.sin(day * 0.05 + 1) * 26 -
    Math.sin(day * 0.13 + 4) * 15 -
    (scatter(day, 5, 9) - 0.5) * 8
  );
}

/** Draws a ticker's constellation: its stars, joined in order. */
function drawSign(
  ctx: CanvasRenderingContext2D,
  sign: readonly number[],
  shown: number,
  now: number,
  x: number,
): void {
  ctx.strokeStyle = `rgba(214, 196, 255, ${0.3 * shown})`;
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let i = 0; i + 1 < sign.length; i += 2) {
    ctx.lineTo(x + (sign[i] ?? 0), 34 + (sign[i + 1] ?? 0));
  }
  ctx.stroke();
  for (let i = 0; i + 1 < sign.length; i += 2) {
    const twinkle = 0.75 + Math.sin(now * 2.2 + i * 1.7) * 0.25;
    fillDisc(
      ctx,
      `rgba(255, 244, 220, ${shown * twinkle})`,
      x + (sign[i] ?? 0),
      34 + (sign[i + 1] ?? 0),
      1.9,
    );
  }
}

/** Shades the rock under one stretch of ridge: lighter where it faces the light, darker where not. */
function shadeFace(
  ctx: CanvasRenderingContext2D,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  strength: number,
): void {
  const lean = -0.42;
  fillPoly(
    ctx,
    y1 > y0 ? `rgba(150, 110, 240, ${0.17 * strength})` : `rgba(6, 2, 24, ${0.22 * strength})`,
    [x0, y0, x1, y1, x1 + lean * (DEMO_H - y1), DEMO_H, x0 + lean * (DEMO_H - y0), DEMO_H],
  );
}

function paintSky(density: number): Layer | null {
  return paintLayer(density, DEMO_W, DEMO_H, (ctx) => {
    const random = seeded(64);
    ctx.fillStyle = fadeDown(ctx, 0, DEMO_H, [
      [0, '#0d0726'],
      [0.4, '#24125a'],
      [0.75, '#5b2c90'],
      [1, '#7a3f9e'],
    ]);
    ctx.fillRect(0, 0, DEMO_W, DEMO_H);
    // First light, in the direction of what has not happened yet
    const dawn = ctx.createRadialGradient(DEMO_W + 30, 196, 20, DEMO_W + 30, 196, 330);
    dawn.addColorStop(0, 'rgba(255, 178, 140, 0.62)');
    dawn.addColorStop(0.5, 'rgba(230, 130, 190, 0.2)');
    dawn.addColorStop(1, 'rgba(230, 130, 190, 0)');
    ctx.fillStyle = dawn;
    ctx.fillRect(0, 0, DEMO_W, DEMO_H);
    for (let star = 0; star < 120; star += 1) {
      const x = random() * DEMO_W;
      const y = random() * random() * 170;
      const fade = clamp(1.25 - x / 500, 0, 1);
      fillDisc(ctx, `rgba(240, 228, 255, ${(0.25 + random() * 0.6) * fade})`, x, y, 0.5 + random());
    }
  });
}

function paintRange(density: number): Layer | null {
  return paintLayer(density, DEMO_W, 120, (ctx) => {
    const random = seeded(18);
    for (let peak = 0; peak < 8; peak += 1) {
      const x = ((peak + 0.5 + (random() - 0.5) * 0.6) * DEMO_W) / 8;
      const tall = 44 + random() * 64;
      const half = 50 + random() * 40;
      for (const at of [x - DEMO_W, x, x + DEMO_W]) {
        fillPoly(ctx, '#3b1f78', [at - half, 120, at, 120 - tall, at + half, 120]);
        fillPoly(ctx, '#4d2a90', [at, 120 - tall, at + half, 120, at + half * 0.3, 120]);
      }
    }
  });
}

/** The mist over everything still to come, thicker the further ahead it lies. */
function paintMist(density: number): Layer | null {
  return paintLayer(density, DEMO_W, DEMO_H, (ctx) => {
    const random = seeded(402);
    const wall = ctx.createLinearGradient(HERE - 10, 0, DEMO_W, 0);
    wall.addColorStop(0, 'rgba(216, 186, 246, 0)');
    wall.addColorStop(0.25, 'rgba(216, 186, 246, 0.07)');
    wall.addColorStop(0.55, 'rgba(222, 190, 246, 0.3)');
    wall.addColorStop(1, 'rgba(236, 200, 244, 0.72)');
    ctx.fillStyle = wall;
    ctx.fillRect(HERE - 10, 0, DEMO_W - HERE + 10, DEMO_H);
    ctx.globalCompositeOperation = 'destination-out';
    ctx.fillStyle = fadeDown(ctx, 0, 200, [
      [0, 'rgba(0, 0, 0, 0.9)'],
      [0.5, 'rgba(0, 0, 0, 0.55)'],
      [1, 'rgba(0, 0, 0, 0)'],
    ]);
    ctx.fillRect(0, 0, DEMO_W, 200);
    ctx.globalCompositeOperation = 'source-over';
    for (let wisp = 0; wisp < 22; wisp += 1) {
      const x = HERE + 30 + random() * (DEMO_W - HERE);
      const thick = clamp((x - HERE) / 260, 0.1, 1);
      fillOval(
        ctx,
        `rgba(236, 216, 255, ${0.05 + thick * 0.09})`,
        x,
        110 + random() * 200,
        50 + random() * 80,
        7 + random() * 12,
      );
    }
  });
}

function paintPines(density: number): Layer | null {
  return paintLayer(density, DEMO_W, 90, (ctx) => {
    const random = seeded(77);
    for (let pine = 0; pine < 13; pine += 1) {
      const x = ((pine + random() * 0.8) * DEMO_W) / 13;
      const tall = 34 + random() * 46;
      const wide = tall * 0.3;
      for (const at of [x - DEMO_W, x, x + DEMO_W]) {
        ctx.fillStyle = '#0a0520';
        ctx.fillRect(at - 1.5, 90 - tall * 0.2, 3, tall * 0.2);
        for (let tier = 0; tier < 3; tier += 1) {
          const top = 90 - tall + tier * tall * 0.24;
          const spread = wide * (0.55 + tier * 0.28);
          fillPoly(ctx, '#0a0520', [
            at,
            top,
            at + spread,
            top + tall * 0.42,
            at - spread,
            top + tall * 0.42,
          ]);
        }
      }
    }
    ctx.fillStyle = fadeDown(ctx, 50, 90, [
      [0, 'rgba(10, 5, 32, 0)'],
      [1, 'rgba(10, 5, 32, 0.85)'],
    ]);
    ctx.fillRect(0, 50, DEMO_W, 40);
  });
}

function drawBearer(ctx: CanvasRenderingContext2D, x: number, y: number, now: number): void {
  const swing = Math.sin(now * 6.2);
  strokeLine(ctx, '#150b34', 4, x - 2, y - 16, x - 2 + swing * 6, y);
  strokeLine(ctx, '#21123f', 4, x + 2, y - 16, x + 2 - swing * 6, y);
  // Cloak: the back of it trails, the front catches the lantern
  fillPoly(ctx, '#2a1858', [
    x - 4,
    y - 41,
    x - 11,
    y - 14,
    x - 21 - swing * 2,
    y - 17 + Math.sin(now * 3.1) * 2,
  ]);
  fillPoly(ctx, '#3a2470', [x - 11, y - 14, x - 4, y - 43, x + 5, y - 43, x + 10, y - 14]);
  fillPoly(ctx, '#6a44a8', [x + 1, y - 43, x + 5, y - 43, x + 10, y - 14, x + 5, y - 14]);
  fillPoly(ctx, '#3a2470', [x - 7, y - 44, x - 2, y - 60, x + 8, y - 50, x + 7, y - 42]);
  fillOval(ctx, '#f2cda8', x + 4.6, y - 47.5, 3, 4);
  ctx.fillStyle = '#ff7fb5';
  ctx.fillRect(x - 5, y - 43, 11, 3.6);
  strokeLine(ctx, '#3a2470', 4, x + 4, y - 37, x + 13, y - 33);
  strokeLine(ctx, '#c8a878', 2.2, x + 10, y - 1, x + 18, y - 60);
  strokeLine(ctx, '#c8a878', 1.4, x + 18, y - 60, x + 25, y - 58);
  strokeLine(ctx, '#6b4a20', 1, x + 25, y - 58, x + 25, y - 54);
  ctx.fillStyle = '#6b4a20';
  ctx.fillRect(x + 20, y - 55, 10, 13);
  ctx.fillStyle = '#fff3c0';
  ctx.fillRect(x + 21.5, y - 53, 7, 9);
}

/** Where the lantern hangs, measured from the bearer's feet. */
const BEARER = 1.5;
const LANTERN = { x: 25 * BEARER, y: -48 * BEARER } as const;

function build({ density, gaze }: Stage): Scene {
  const sky = paintSky(density);
  const range = paintRange(density);
  const mist = paintMist(density);
  const pines = paintPines(density);
  const warmGlow = paintGlow(density, 48, WARM);
  const gateGlows = GATES.map((colour) => paintGlow(density, 24, colour));

  let ticker = 0;
  let before = 0;
  let changedAt = -100;
  let gateAt = -100;
  let horizonAt = -100;
  let today = 0;
  let hovered = -1;
  let ridgeFill: CanvasGradient | null = null;

  function price(day: number, now: number): number {
    const next = TICKERS[ticker];
    const last = TICKERS[before];
    if (!next || !last) {
      return 0.5;
    }
    const morph = smoothstep(0, 1, (now - changedAt) / 0.9);
    return morph >= 1 ? priceOn(next, day) : lerp(priceOn(last, day), priceOn(next, day), morph);
  }

  /** The price at any moment between two days. */
  function priceAt(day: number, now: number): number {
    const whole = Math.floor(day);
    return lerp(price(whole, now), price(whole + 1, now), day - whole);
  }

  function screenX(day: number): number {
    return HERE + (day - today) * STEP;
  }

  return {
    step(_dt, now): void {
      today = now * RATE;
      const point = gaze.point;
      hovered = -1;
      if (point && point.x < HERE + 6) {
        const day = Math.round(today + (point.x - HERE) / STEP);
        if (today - day < BEHIND - 2 && day <= today) {
          hovered = day;
        }
      }
    },

    draw(ctx, now): void {
      const first = Math.floor(today) - BEHIND;
      const last = Math.floor(today);
      const here = priceAt(today, now);
      const footY = ridgeY(here);
      const lantern = { x: HERE + LANTERN.x, y: footY + LANTERN.y };

      const sinceGate = now - gateAt;
      const forget = pulse(now, gateAt, 0.55);
      const input = pulse(now, gateAt + 0.5, 0.55);
      const output = pulse(now, gateAt + 1, 0.8);
      // After the forget gate fires, less of the walk is kept for a while
      const narrowed = smoothstep(0, 0.3, sinceGate) * (1 - smoothstep(1.6, 4.5, sinceGate));
      const memory = 14 - 9 * narrowed;
      // Each new day ticks the three gates in turn
      const tick = (today - last) / RATE;

      const stretched =
        smoothstep(0, 0.5, now - horizonAt) * (1 - smoothstep(3.4, 4.3, now - horizonAt));
      const days = lerp(NEAR_DAYS, FAR_DAYS, stretched);

      drawLayer(ctx, sky, 0, 0);

      // The ticker's sign, a constellation
      const morph = smoothstep(0, 1, (now - changedAt) / 0.9);
      const shift = 64 - gaze.x * 3;
      if (before !== ticker && morph < 1) {
        drawSign(ctx, TICKERS[before]?.sign ?? [], 1 - morph, now, shift);
      }
      drawSign(ctx, TICKERS[ticker]?.sign ?? [], before === ticker ? 1 : morph, now, shift);

      drawRepeating(ctx, range, today * STEP * 0.12 + gaze.x * 5, 118, density);

      // A nearer ridge that is only scenery
      const drift = today * 0.45;
      const start = Math.floor(drift) - 1;
      ctx.beginPath();
      ctx.moveTo(-20, DEMO_H);
      for (let day = start; day <= start + 52; day += 1) {
        ctx.lineTo((day - drift) * 14 - gaze.x * 9, backdropY(day));
      }
      ctx.lineTo(DEMO_W + 20, DEMO_H);
      ctx.closePath();
      ctx.fillStyle = '#2a1662';
      ctx.fill();

      // The forecast: where the ridge is expected to run, and how sure that is
      const slope = (here - priceAt(today - 5, now)) / 5;
      const ahead: { x: number; mid: number; high: number; low: number }[] = [];
      const reach = Math.ceil(FAR_DAYS + 3);
      for (let h = 0; h <= reach; h += 1) {
        const guess = here + (slope * h) / (1 + h * 0.14);
        const truth =
          (priceAt(today + h - 2, now) + priceAt(today + h, now) + priceAt(today + h + 2, now)) / 3;
        const mean = lerp(guess, truth, 0.6 * smoothstep(0, 6, h));
        const band = h === 0 ? 0 : 0.02 + 0.045 * Math.sqrt(h);
        ahead.push({
          x: HERE + h * STEP,
          mid: ridgeY(mean),
          high: ridgeY(clamp(mean + band, 0, 1.05)),
          low: ridgeY(clamp(mean - band, -0.05, 1)),
        });
      }

      // The ground ahead, not yet firm: it runs where the forecast expects it
      ridgeFill ??= fadeDown(ctx, 110, DEMO_H, [
        [0, '#33197a'],
        [0.5, '#1f0f52'],
        [1, '#0e0628'],
      ]);
      // and joins the ridge already walked in one body of rock
      ctx.beginPath();
      ctx.moveTo(screenX(first), DEMO_H);
      for (let day = first; day <= last; day += 1) {
        ctx.lineTo(screenX(day), ridgeY(price(day, now)));
      }
      for (const spot of ahead) {
        ctx.lineTo(spot.x, spot.mid);
      }
      ctx.lineTo(HERE + reach * STEP, DEMO_H);
      ctx.closePath();
      ctx.fillStyle = ridgeFill;
      ctx.fill();
      for (let h = 0; h + 1 < ahead.length; h += 1) {
        const from = ahead[h];
        const to = ahead[h + 1];
        if (from && to) {
          shadeFace(ctx, from.x, from.mid, to.x, to.mid, 1 - (h / ahead.length) * 0.7);
        }
      }
      for (let day = first; day <= last; day += 1) {
        shadeFace(
          ctx,
          screenX(day),
          ridgeY(price(day, now)),
          day === last ? HERE : screenX(day + 1),
          day === last ? footY : ridgeY(price(day + 1, now)),
          1,
        );
      }
      ctx.lineCap = 'round';
      for (let day = first; day <= last; day += 1) {
        const age = today - day;
        const x0 = screenX(day);
        const y0 = ridgeY(price(day, now));
        const x1 = day === last ? HERE : screenX(day + 1);
        const y1 = day === last ? footY : ridgeY(price(day + 1, now));
        ctx.strokeStyle = css(mix(WARM, COOL, clamp(age / 9, 0, 1)), 0.9);
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(x0, y0);
        ctx.lineTo(x1, y1);
        ctx.stroke();
      }
      // Waymarks: one for each day, as bright as it is still remembered
      for (let day = first; day <= last; day += 1) {
        const age = today - day;
        const kept = Math.exp(-age / memory);
        const x = screenX(day);
        const y = ridgeY(price(day, now));
        const flare = day === hovered ? 1 : 0;
        if (kept > 0.03 || flare > 0) {
          drawGlow(ctx, warmGlow, x, y - 3, 7 + kept * 9 + flare * 10, kept * 0.9 + flare);
          fillDisc(ctx, css(WARM, Math.min(1, kept * 1.4 + flare)), x, y - 3, 1.6 + kept * 1.4);
        } else {
          fillDisc(ctx, 'rgba(143, 120, 216, 0.4)', x, y - 3, 1.2);
        }
        if (forget > 0 && age > 5) {
          // Forgotten days go out, their light drifting up and away
          drawGlow(ctx, gateGlows[0] ?? null, x, y - 3 - (1 - forget) * 18, 8, forget * 0.7);
        }
        if (input > 0 && age < 6) {
          // Recent days are gathered into the lantern
          const t = clamp(sinceGate - 0.5, 0, 0.55) / 0.55;
          drawGlow(
            ctx,
            gateGlows[1] ?? null,
            lerp(x, lantern.x, t),
            lerp(y - 3, lantern.y, t) - Math.sin(t * Math.PI) * 22,
            8,
            input,
          );
        }
      }
      if (hovered >= 0) {
        // How much of the day under the pointer the lantern still holds
        const x = screenX(hovered);
        const y = ridgeY(price(hovered, now)) - 3;
        const kept = Math.exp(-(today - hovered) / memory);
        ctx.strokeStyle = css(WARM, 0.15 + kept * 0.75);
        ctx.lineWidth = 0.8 + kept * 2.4;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.quadraticCurveTo(
          (x + lantern.x) / 2,
          Math.min(y, lantern.y) - 30 - (lantern.x - x) * 0.12,
          lantern.x,
          lantern.y,
        );
        ctx.stroke();
      }

      drawLayer(ctx, mist, Math.sin(now * 0.4) * 5, Math.sin(now * 0.27) * 3);

      // The lantern's cone
      const shown = Math.min(ahead.length - 1, Math.floor(days));
      const tip = ahead[shown];
      if (tip) {
        const endX = HERE + days * STEP;
        const light = ctx.createLinearGradient(lantern.x, 0, endX, 0);
        light.addColorStop(0, css(WARM, 0.8));
        light.addColorStop(0.5, css(WARM, 0.36 + output * 0.2));
        light.addColorStop(0.86, css(WARM, 0.14 + output * 0.1));
        light.addColorStop(1, css(WARM, 0));
        ctx.save();
        ctx.beginPath();
        ctx.rect(0, 0, endX, DEMO_H);
        ctx.clip();
        ctx.globalCompositeOperation = 'lighter';
        ctx.beginPath();
        ctx.moveTo(lantern.x, lantern.y);
        for (let h = 1; h <= shown + 1; h += 1) {
          const spot = ahead[h];
          if (spot) {
            ctx.lineTo(spot.x, spot.high);
          }
        }
        for (let h = shown + 1; h >= 1; h -= 1) {
          const spot = ahead[h];
          if (spot) {
            ctx.lineTo(spot.x, spot.low);
          }
        }
        ctx.closePath();
        ctx.fillStyle = light;
        ctx.fill();
        if (output > 0) {
          // The output gate sends a brighter band out along the cone
          const frontX = lerp(lantern.x, endX, clamp((sinceGate - 1) / 0.8, 0, 1));
          const band = ctx.createLinearGradient(frontX - 40, 0, frontX + 12, 0);
          band.addColorStop(0, css(WARM, 0));
          band.addColorStop(0.8, css(WARM, output * 0.6));
          band.addColorStop(1, css(WARM, 0));
          ctx.fillStyle = band;
          ctx.fill();
        }
        ctx.restore();
        // The expected path, a mark for each day
        for (let h = 1; h <= shown; h += 1) {
          const spot = ahead[h];
          if (spot) {
            const fade = 1 - (h / (days + 1)) * 0.6;
            fillDisc(
              ctx,
              css([255, 244, 214], fade),
              spot.x,
              spot.mid - 3,
              h % 5 === 0 ? 2.4 : 1.5,
            );
          }
        }
        if (stretched > 0.05) {
          // 30d Horizon: the far end of the forecast, marked with a star
          const star = ahead[Math.min(ahead.length - 1, Math.round(days))] ?? tip;
          const size = 5 + stretched * 5 + Math.sin(now * 5) * 1.2;
          drawGlow(ctx, warmGlow, star.x, star.mid - 3, 34 * stretched, stretched);
          ctx.fillStyle = `rgba(255, 250, 230, ${stretched})`;
          ctx.beginPath();
          for (let point = 0; point < 8; point += 1) {
            const far = point % 2 === 0 ? size : size * 0.32;
            const angle = (point * Math.PI) / 4 - Math.PI / 2;
            ctx.lineTo(star.x + Math.cos(angle) * far, star.mid - 3 + Math.sin(angle) * far);
          }
          ctx.closePath();
          ctx.fill();
          ctx.strokeStyle = css(WARM, 0.5 * stretched);
          ctx.lineWidth = 1;
          ctx.setLineDash([3, 4]);
          ctx.beginPath();
          ctx.moveTo(star.x, star.high);
          ctx.lineTo(star.x, star.low);
          ctx.stroke();
          ctx.setLineDash([]);
        }
      }

      ctx.save();
      ctx.translate(HERE, footY);
      ctx.scale(BEARER, BEARER);
      drawBearer(ctx, 0, 0, now);
      ctx.restore();
      drawGlow(ctx, warmGlow, lantern.x, lantern.y, 58 + output * 30, 0.95);
      // The three gates, around the lantern: forget, input, output
      for (const [gate, colour] of GATES.entries()) {
        const angle = -Math.PI / 2 + (gate - 1) * 1.15;
        const x = lantern.x + Math.cos(angle) * 21;
        const y = lantern.y + Math.sin(angle) * 21;
        const fired = [forget, input, output][gate] ?? 0;
        const ticked = pulse(tick, gate * 0.08, 0.16) * 0.6;
        const lit = Math.max(fired, ticked);
        fillDisc(ctx, css(colour, 0.55 + lit * 0.45), x, y, 2.8 + lit * 2);
        if (fired > 0) {
          drawGlow(ctx, gateGlows[gate] ?? null, x, y, 12 + fired * 14, fired);
          ctx.strokeStyle = css(colour, fired * 0.8);
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(lantern.x, lantern.y, 24 + (1 - fired) * 34 + gate * 4, 0, Math.PI * 2);
          ctx.stroke();
        }
      }

      drawRepeating(ctx, pines, today * STEP * 1.5 + gaze.x * 26, DEMO_H - 84, density);
    },

    click(_x, _y, now): void {
      // A tap changes the ticker: the ridge becomes another price history
      before = ticker;
      ticker = (ticker + 1) % TICKERS.length;
      changedAt = now;
    },

    move(index, now): void {
      if (index === 0) {
        // Gate Memory: forget the far days, take in the recent ones, light the way ahead
        gateAt = now;
        return;
      }
      // 30d Horizon: throw the cone a month out
      horizonAt = now;
    },
  };
}

export const createLstmScene = stageScene(build);
