/**
 * SpriteGen: one Pokémon and a line of light that turns it from one version into the other. On
 * one side of the line it is the artwork the network is given; on the other it is the Gen 5 sprite
 * the network draws of it. Both pictures are the project's real input and output
 * (`spritePairs.ts`). The place around it follows: smooth on the artwork's side, and on the
 * sprite's side drawn small, cut down to a short list of colours and blown back up with hard
 * pixels, on every frame.
 */
import {
  type Layer,
  type Scene,
  type Stage,
  clamp,
  drawLayer,
  fillDisc,
  paintLayer,
  pulse,
  rgb,
  seeded,
  smoothstep,
  stageScene,
  strokeLine,
} from './artKit';
import {
  SPRITE_PAIRS,
  type SpritePair,
  type SpritePixels,
  fitInside,
  pairPictures,
  spriteCell,
} from './spritePairs';
import { type Backdrop, SPOT, type World, paintWorld } from './spriteWorlds';
import { DEMO_H, DEMO_W } from './surface';

/** The size of the pixel side of the place; each of its pixels covers six of the scene's. */
const TINY_W = 114;
const TINY_H = 56;
const PIXEL = DEMO_W / TINY_W;

/** The room the artwork and the sprite are fitted into, around the spot the Pokémon hovers at. */
const ROOM = { y: 140, w: 270, h: 204 } as const;

/** Where the line rests with the whole artwork on show, and with the whole sprite. */
const ALL_ARTWORK = DEMO_W - 92;
const ALL_SPRITE = 92;
/** Left alone, the line crosses the picture and back once in this many seconds. */
const SWEEP_PERIOD = 11;
/** How long Pixel Translate holds the whole picture as pixels, and Palette Quantize its colours. */
const TRANSLATE_HOLD = 2.6;
const PALETTE_HOLD = 6;
const CROSS_FADE = 0.45;

/** The colour lists a sprite can be cut down to. The first is the scene's own sixteen. */
const PALETTES: readonly (readonly string[])[] = [
  [
    '#170e3c',
    '#24155e',
    '#38227a',
    '#4d2c92',
    '#6a35a8',
    '#7250c0',
    '#9a62cc',
    '#d870b8',
    '#e3b4ee',
    '#ffb9a6',
    '#fff6cf',
    '#4fd6b8',
    '#2f9a8c',
    '#ff7f6e',
    '#ffd34d',
    '#ffffff',
  ],
  ['#12301c', '#2f6a3c', '#7fb14a', '#d6e89a'],
  ['#0b1026', '#27346e', '#4a6fd0', '#7fc4f0', '#d8f4ff', '#ff7fb0'],
  ['#1b0b14', '#4a1630', '#8c2440', '#d2493c', '#f58a3c', '#ffd36a', '#fff3c8', '#3a7d7a'],
];
/** How strongly each list is dithered: the shorter the list, the more it needs. */
const SPREADS = [0.6, 3.6, 2.8, 2.2] as const;

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5] as const;

interface Inks {
  readonly bytes: Uint8Array;
  /** For every colour at five bits a channel, which ink is nearest. */
  readonly nearest: Uint8Array;
  readonly spread: number;
}

function prepareInks(colours: readonly string[], spread: number): Inks {
  const bytes = new Uint8Array(colours.length * 3);
  for (const [index, colour] of colours.entries()) {
    const [r, g, b] = rgb(colour);
    bytes[index * 3] = r;
    bytes[index * 3 + 1] = g;
    bytes[index * 3 + 2] = b;
  }
  const nearest = new Uint8Array(32 * 32 * 32);
  for (let cell = 0; cell < nearest.length; cell += 1) {
    const r = ((cell >> 10) & 31) * 8 + 4;
    const g = ((cell >> 5) & 31) * 8 + 4;
    const b = (cell & 31) * 8 + 4;
    let best = 0;
    let least = Infinity;
    for (let index = 0; index < colours.length; index += 1) {
      const dr = r - (bytes[index * 3] ?? 0);
      const dg = g - (bytes[index * 3 + 1] ?? 0);
      const db = b - (bytes[index * 3 + 2] ?? 0);
      const distance = 3 * dr * dr + 4 * dg * dg + 2 * db * db;
      if (distance < least) {
        least = distance;
        best = index;
      }
    }
    nearest[cell] = best;
  }
  return { bytes, nearest, spread };
}

/** Where in `inks.bytes` the ink nearest to a colour starts. */
function inkAt(inks: Inks, r: number, g: number, b: number): number {
  return (inks.nearest[((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3)] ?? 0) * 3;
}

/** Replaces every pixel of the small picture with the nearest ink, dithered in a fixed pattern. */
function quantise(ctx: CanvasRenderingContext2D, inks: Inks): void {
  const image = ctx.getImageData(0, 0, TINY_W, TINY_H);
  const data = image.data;
  let i = 0;
  for (let y = 0; y < TINY_H; y += 1) {
    for (let x = 0; x < TINY_W; x += 1) {
      const nudge = ((BAYER[(y & 3) * 4 + (x & 3)] ?? 0) - 7.5) * inks.spread;
      const ink = inkAt(
        inks,
        clamp((data[i] ?? 0) + nudge, 0, 255),
        clamp((data[i + 1] ?? 0) + nudge, 0, 255),
        clamp((data[i + 2] ?? 0) + nudge, 0, 255),
      );
      data[i] = inks.bytes[ink] ?? 0;
      data[i + 1] = inks.bytes[ink + 1] ?? 0;
      data[i + 2] = inks.bytes[ink + 2] ?? 0;
      data[i + 3] = 255;
      i += 4;
    }
  }
  ctx.putImageData(image, 0, 0);
}

/** The colour of one pixel of a sprite, as it is or in the nearest ink; null where it is clear. */
function pixelColour(
  pixels: SpritePixels,
  column: number,
  row: number,
  inks: Inks | null,
): string | null {
  const at = (row * pixels.w + column) * 4;
  if ((pixels.data[at + 3] ?? 0) < 128) {
    return null;
  }
  const r = pixels.data[at] ?? 0;
  const g = pixels.data[at + 1] ?? 0;
  const b = pixels.data[at + 2] ?? 0;
  if (!inks) {
    return `rgb(${r}, ${g}, ${b})`;
  }
  const ink = inkAt(inks, r, g, b);
  return `rgb(${inks.bytes[ink] ?? 0}, ${inks.bytes[ink + 1] ?? 0}, ${inks.bytes[ink + 2] ?? 0})`;
}

/** A copy of a sprite with every pixel in the nearest ink of a list. */
function inkSprite(pixels: SpritePixels, inks: Inks): HTMLCanvasElement | null {
  const canvas = document.createElement('canvas');
  canvas.width = pixels.w;
  canvas.height = pixels.h;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return null;
  }
  const image = ctx.createImageData(pixels.w, pixels.h);
  for (let at = 0; at < pixels.data.length; at += 4) {
    if ((pixels.data[at + 3] ?? 0) >= 128) {
      const ink = inkAt(
        inks,
        pixels.data[at] ?? 0,
        pixels.data[at + 1] ?? 0,
        pixels.data[at + 2] ?? 0,
      );
      image.data[at] = inks.bytes[ink] ?? 0;
      image.data[at + 1] = inks.bytes[ink + 1] ?? 0;
      image.data[at + 2] = inks.bytes[ink + 2] ?? 0;
      image.data[at + 3] = 255;
    }
  }
  ctx.putImageData(image, 0, 0);
  return canvas;
}

interface Placed {
  readonly left: number;
  readonly top: number;
  readonly w: number;
  readonly h: number;
}

interface PlacedSprite extends Placed {
  readonly pixels: SpritePixels;
  /** The size one pixel of the sprite is drawn at. */
  readonly cell: number;
}

/**
 * Puts a sprite on whole pixels of the canvas, `lift` of its own pixels above where it rests, so
 * that it moves the way a sprite does: a pixel at a time.
 */
function placeSprite(
  pixels: SpritePixels,
  density: number,
  shift: number,
  lift: number,
): PlacedSprite {
  const cell = spriteCell(pixels.w, pixels.h, ROOM.w, ROOM.h, density);
  const w = pixels.w * cell;
  const h = pixels.h * cell;
  return {
    pixels,
    cell,
    w,
    h,
    left: Math.round((SPOT.x + shift - w / 2) * density) / density,
    top: Math.round((ROOM.y - h / 2) * density) / density - lift * cell,
  };
}

/** Where the line is headed when nobody steers it: across the picture and back, with a rest. */
function idleLine(now: number): number {
  const phase = (now % SWEEP_PERIOD) / SWEEP_PERIOD;
  const towardsSprite = smoothstep(0.26, 0.5, phase) - smoothstep(0.76, 1, phase);
  return ALL_ARTWORK + (ALL_SPRITE - ALL_ARTWORK) * towardsSprite + Math.sin(now * 0.9) * 7;
}

interface Bit {
  x: number;
  y: number;
  readonly vx: number;
  readonly vy: number;
  readonly born: number;
  readonly colour: string;
  readonly size: number;
}

const BIT_LIFE = 0.9;

interface Worlds {
  readonly fine: World;
  readonly coarse: World;
}

function build({ density, gaze }: Stage): Scene {
  const tiny = document.createElement('canvas');
  tiny.width = TINY_W;
  tiny.height = TINY_H;
  const tinyCtx = tiny.getContext('2d', { willReadFrequently: true });
  const beam = paintLayer(density, 30, DEMO_H, (ctx) => {
    const across = ctx.createLinearGradient(0, 0, 30, 0);
    across.addColorStop(0, 'rgba(140, 255, 236, 0)');
    across.addColorStop(0.5, 'rgba(140, 255, 236, 0.85)');
    across.addColorStop(1, 'rgba(140, 255, 236, 0)');
    ctx.fillStyle = across;
    ctx.fillRect(0, 0, 30, DEMO_H);
  });

  const worlds = new Map<Backdrop, Worlds>();
  const inks: (Inks | undefined)[] = [];
  /** The artwork of each Pokémon, at the size it is shown here. */
  const arts = new Map<string, Layer | null>();
  const inked = new Map<string, HTMLCanvasElement | null>();
  const random = seeded(808);

  let split = ALL_ARTWORK;
  let translateAt = -100;
  let palette = 0;
  let paletteAt = -100;
  let flashAt = -100;
  let hopAt = -100;
  let index = 0;
  let previous: SpritePair | null = null;
  let changedAt = -100;
  let owed = 0;
  const bits: Bit[] = [];
  let art: Placed | null = null;
  let sprite: PlacedSprite | null = null;

  function worldsOf(backdrop: Backdrop): Worlds {
    let painted = worlds.get(backdrop);
    if (!painted) {
      painted = { fine: paintWorld(backdrop, density), coarse: paintWorld(backdrop, 1 / PIXEL) };
      worlds.set(backdrop, painted);
    }
    return painted;
  }

  function inksOf(list: number): Inks {
    let chosen = inks[list];
    if (!chosen) {
      chosen = prepareInks(PALETTES[list] ?? [], SPREADS[list] ?? 1);
      inks[list] = chosen;
    }
    return chosen;
  }

  function artOf(id: string): Layer | null {
    const fitted = arts.get(id);
    if (fitted !== undefined) {
      return fitted;
    }
    const image = pairPictures(id).art;
    if (!image) {
      return null;
    }
    const size = fitInside(image.naturalWidth, image.naturalHeight, ROOM.w, ROOM.h);
    const layer = paintLayer(density, size.w, size.h, (ctx) => {
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(image, 0, 0, size.w, size.h);
    });
    arts.set(id, layer);
    return layer;
  }

  /** The sprite's picture in the colours now in use. */
  function spriteCanvas(id: string, pixels: SpritePixels): HTMLCanvasElement {
    if (palette === 0) {
      return pixels.canvas;
    }
    const key = `${id}/${palette}`;
    let canvas = inked.get(key);
    if (canvas === undefined) {
      canvas = inkSprite(pixels, inksOf(palette));
      inked.set(key, canvas);
    }
    return canvas ?? pixels.canvas;
  }

  /** How far the Pokémon now on show has come in over the one before it, from 0 to 1. */
  function arrived(now: number): number {
    return clamp((now - changedAt) / CROSS_FADE, 0, 1);
  }

  function drawPlace(
    ctx: CanvasRenderingContext2D,
    which: keyof Worlds,
    part: keyof World,
    now: number,
  ): void {
    const pair = SPRITE_PAIRS[index];
    if (!pair) {
      return;
    }
    const fade = arrived(now);
    if (previous && previous.backdrop !== pair.backdrop && fade < 1) {
      worldsOf(previous.backdrop)[which][part](ctx, now, gaze.x);
      ctx.globalAlpha = fade;
    }
    worldsOf(pair.backdrop)[which][part](ctx, now, gaze.x);
    ctx.globalAlpha = 1;
  }

  /** The pixel side of the place: drawn small, then cut down to the inks. */
  function renderTiny(now: number): boolean {
    if (!tinyCtx) {
      return false;
    }
    tinyCtx.setTransform(TINY_W / DEMO_W, 0, 0, TINY_H / DEMO_H, 0, 0);
    drawPlace(tinyCtx, 'coarse', 'back', now);
    drawPlace(tinyCtx, 'coarse', 'front', now);
    tinyCtx.setTransform(1, 0, 0, 1, 0, 0);
    quantise(tinyCtx, inksOf(palette));
    return true;
  }

  /** Brings on the next Pokémon, if there is another and its pictures have arrived. */
  function showNext(now: number): void {
    const next = (index + 1) % SPRITE_PAIRS.length;
    const pair = SPRITE_PAIRS[next];
    if (!pair || next === index) {
      return;
    }
    const pictures = pairPictures(pair.id);
    if (!pictures.art || !pictures.sprite) {
      return;
    }
    previous = SPRITE_PAIRS[index] ?? null;
    index = next;
    changedAt = now;
    // Have the one after it on its way
    const after = SPRITE_PAIRS[(index + 1) % SPRITE_PAIRS.length];
    if (after) {
      pairPictures(after.id);
    }
  }

  function shed(
    x: number,
    y: number,
    vx: number,
    vy: number,
    colour: string,
    size: number,
    now: number,
  ): void {
    bits.push({ x, y, vx, vy, born: now, colour, size });
  }

  for (const pair of SPRITE_PAIRS.slice(0, 2)) {
    pairPictures(pair.id);
  }

  return {
    step(dt, now): void {
      const point = gaze.point;
      const translating = now - translateAt < TRANSLATE_HOLD;
      if (palette !== 0 && now - paletteAt > PALETTE_HOLD) {
        palette = 0;
        flashAt = now;
      }
      let target = idleLine(now);
      let haste = 3;
      if (translating) {
        target = 12;
        haste = 5;
      } else if (point) {
        target = clamp(point.x, 12, DEMO_W - 12);
        haste = 12;
      } else if (palette !== 0) {
        // The new colours are on the sprite's side, so that is the side to show
        target = ALL_SPRITE;
      }
      split += (target - split) * (1 - Math.exp(-dt * haste));

      // Where the two pictures are: the artwork floats, the sprite moves a pixel at a time
      const pair = SPRITE_PAIRS[index];
      const pictures = pair ? pairPictures(pair.id) : null;
      const layer = pair ? artOf(pair.id) : null;
      const hop = pulse(now, hopAt, 0.45);
      const sway = Math.sin(now * 1.7);
      art = layer
        ? {
            left: SPOT.x - layer.w / 2 + gaze.x * 5,
            top: ROOM.y - layer.h / 2 + gaze.y * 3 + sway * 3 - hop * 12,
            w: layer.w,
            h: layer.h,
          }
        : null;
      sprite = pictures?.sprite
        ? placeSprite(
            pictures.sprite,
            density,
            gaze.x * 5,
            (sway < 0 ? 1 : 0) + Math.round(hop * 2),
          )
        : null;

      // Pixels come loose where the line passes: the place's all along it, the sprite's across it
      owed += dt * 22;
      const colours = PALETTES[palette] ?? [];
      while (owed >= 1) {
        owed -= 1;
        const across = sprite ? Math.floor((split - sprite.left) / sprite.cell) : -1;
        if (sprite && across >= 0 && across < sprite.pixels.w && random() < 0.55) {
          const row = Math.floor(random() * sprite.pixels.h);
          const colour = pixelColour(
            sprite.pixels,
            across,
            row,
            palette === 0 ? null : inksOf(palette),
          );
          if (colour) {
            shed(
              split,
              sprite.top + row * sprite.cell,
              (random() - 0.35) * 110,
              (random() - 0.5) * 30,
              colour,
              sprite.cell,
              now,
            );
          }
        } else {
          shed(
            split,
            14 + random() * (DEMO_H - 28),
            24 + random() * 54,
            (random() - 0.5) * 22,
            colours[Math.floor(random() * colours.length)] ?? '#ffffff',
            PIXEL,
            now,
          );
        }
      }
      for (let at = bits.length - 1; at >= 0; at -= 1) {
        const bit = bits[at];
        if (!bit || now - bit.born > BIT_LIFE) {
          bits.splice(at, 1);
        } else {
          bit.x += bit.vx * dt;
          bit.y += bit.vy * dt;
        }
      }
    },

    draw(ctx, now): void {
      const pair = SPRITE_PAIRS[index];
      const fade = arrived(now);
      const leaving = previous && fade < 1 ? previous : null;

      // The artwork's side, all the way across; the sprite's side is then laid over its part
      drawPlace(ctx, 'fine', 'back', now);
      if (leaving) {
        const layer = artOf(leaving.id);
        if (layer) {
          ctx.globalAlpha = 1 - fade;
          drawLayer(ctx, layer, SPOT.x - layer.w / 2, ROOM.y - layer.h / 2);
        }
      }
      if (pair && art) {
        ctx.globalAlpha = fade;
        drawLayer(ctx, artOf(pair.id), art.left, art.top);
      }
      ctx.globalAlpha = 1;
      drawPlace(ctx, 'fine', 'front', now);

      ctx.save();
      ctx.beginPath();
      ctx.rect(split, 0, DEMO_W - split, DEMO_H);
      ctx.clip();
      ctx.imageSmoothingEnabled = false;
      if (renderTiny(now)) {
        ctx.drawImage(tiny, 0, 0, TINY_W, TINY_H, 0, 0, DEMO_W, DEMO_H);
      }
      if (leaving) {
        const pixels = pairPictures(leaving.id).sprite;
        if (pixels) {
          const placed = placeSprite(pixels, density, 0, 0);
          ctx.globalAlpha = 1 - fade;
          ctx.drawImage(
            spriteCanvas(leaving.id, pixels),
            placed.left,
            placed.top,
            placed.w,
            placed.h,
          );
        }
      }
      if (pair && sprite) {
        ctx.globalAlpha = fade;
        ctx.drawImage(
          spriteCanvas(pair.id, sprite.pixels),
          sprite.left,
          sprite.top,
          sprite.w,
          sprite.h,
        );
      }
      ctx.globalAlpha = 1;
      const flash = 1 - (now - flashAt) / 0.4;
      if (flash > 0) {
        ctx.fillStyle = `rgba(255, 255, 255, ${flash * 0.55})`;
        ctx.fillRect(split, 0, DEMO_W - split, DEMO_H);
      }
      ctx.restore();

      for (const bit of bits) {
        ctx.globalAlpha = 1 - (now - bit.born) / BIT_LIFE;
        ctx.fillStyle = bit.colour;
        ctx.fillRect(
          Math.round(bit.x / bit.size) * bit.size,
          Math.round(bit.y / bit.size) * bit.size,
          bit.size,
          bit.size,
        );
      }
      ctx.globalAlpha = 1;

      // The line itself
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      drawLayer(ctx, beam, split - 15, 0);
      ctx.restore();
      strokeLine(ctx, '#f2fffb', 1.8, split, 0, split, DEMO_H);
      for (const y of [18, DEMO_H - 18]) {
        fillDisc(ctx, '#0d2a33', split, y, 8);
        fillDisc(ctx, '#7ff0dc', split, y, 5.6);
        fillDisc(ctx, '#0d2a33', split, y, 2.2);
      }
    },

    click(_x, _y, now): void {
      // A tap startles the Pokémon into a jump, and brings on the next one if there is another
      if (now - hopAt > 0.5) {
        hopAt = now;
        showNext(now);
      }
    },

    move(move, now): void {
      if (move === 0) {
        // Pixel Translate: the line sweeps the whole picture into a sprite
        translateAt = now;
        return;
      }
      // Palette Quantize: cut the sprite and its place down to the next, shorter list of colours
      palette = (palette + 1) % PALETTES.length;
      paletteAt = now;
      flashAt = now;
    },
  };
}

export const createSpriteGenScene = stageScene(build, 0.14);
