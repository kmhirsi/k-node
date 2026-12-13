/**
 * The pictures of the SpriteGen card: for each Pokémon the artwork the network is given and the
 * Gen 5 sprite it is trained to draw. They are the project's own input and output, supplied by
 * the site's owner; nothing in them is drawn for this site.
 *
 * To add a Pokémon, put `<id>-art.webp` and `<id>-sprite.png` in `public/demos/spritegen/` and add
 * a line below. Both have a transparent background. The artwork is about 512 pixels wide. The
 * sprite is stored at its own resolution, one pixel of the file for each pixel of the sprite (at
 * most 96 a side); the card enlarges it with hard edges. Trim the empty margins of both: the card
 * fits the whole file into the space it has.
 */
import type { Backdrop } from './spriteWorlds';

export interface SpritePair {
  readonly id: string;
  /** The place the card sets this Pokémon in. */
  readonly backdrop: Backdrop;
}

export const SPRITE_PAIRS: readonly SpritePair[] = [{ id: 'lugia', backdrop: 'sea' }];

export function pairFiles(id: string): { readonly art: string; readonly sprite: string } {
  return { art: `/demos/spritegen/${id}-art.webp`, sprite: `/demos/spritegen/${id}-sprite.png` };
}

/** The largest size a `w` by `h` picture can have inside a box without changing its shape. */
export function fitInside(
  w: number,
  h: number,
  boxW: number,
  boxH: number,
): { readonly w: number; readonly h: number } {
  const scale = Math.min(boxW / w, boxH / h);
  return { w: w * scale, h: h * scale };
}

/**
 * How large one pixel of a sprite is drawn, in scene units: the largest size that keeps the sprite
 * inside the box and covers a whole number of the canvas's own pixels, so that every pixel of the
 * sprite comes out the same size and stays sharp.
 */
export function spriteCell(
  w: number,
  h: number,
  boxW: number,
  boxH: number,
  density: number,
): number {
  const fit = Math.min(boxW / w, boxH / h);
  return Math.max(1, Math.floor(fit * density)) / density;
}

/** A sprite as loaded: its picture, and its pixels for the parts of the scene that read them. */
export interface SpritePixels {
  readonly canvas: HTMLCanvasElement;
  readonly w: number;
  readonly h: number;
  /** Red, green, blue and alpha of every pixel, row by row. */
  readonly data: Uint8ClampedArray;
}

/** Both pictures of one Pokémon. Each is null until it has loaded. */
export interface PairPictures {
  art: HTMLImageElement | null;
  sprite: SpritePixels | null;
}

function whenLoaded(src: string, done: (image: HTMLImageElement) => void): void {
  const image = new Image();
  image.addEventListener(
    'load',
    () => {
      done(image);
    },
    { once: true },
  );
  image.src = src;
}

function readSprite(image: HTMLImageElement): SpritePixels | null {
  const canvas = document.createElement('canvas');
  canvas.width = image.naturalWidth;
  canvas.height = image.naturalHeight;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx || canvas.width === 0 || canvas.height === 0) {
    return null;
  }
  ctx.drawImage(image, 0, 0);
  return {
    canvas,
    w: canvas.width,
    h: canvas.height,
    data: ctx.getImageData(0, 0, canvas.width, canvas.height).data,
  };
}

const loaded = new Map<string, PairPictures>();

/** The pictures of a pair. They are fetched the first time they are asked for, once per page. */
export function pairPictures(id: string): PairPictures {
  const known = loaded.get(id);
  if (known) {
    return known;
  }
  const pictures: PairPictures = { art: null, sprite: null };
  loaded.set(id, pictures);
  const files = pairFiles(id);
  whenLoaded(files.art, (image) => {
    pictures.art = image;
  });
  whenLoaded(files.sprite, (image) => {
    pictures.sprite = readSprite(image);
  });
  return pictures;
}
