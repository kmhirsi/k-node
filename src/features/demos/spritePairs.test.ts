import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { fitInside, pairFiles, SPRITE_PAIRS, spriteCell } from './spritePairs';

function fileOf(path: string): Buffer {
  return readFileSync(`public${path}`);
}

function ascii(bytes: Buffer, from: number, to: number): string {
  return bytes.subarray(from, to).toString('latin1');
}

describe('sprite pairs', () => {
  it('names every Pokémon once', () => {
    const ids = SPRITE_PAIRS.map((pair) => pair.id);
    expect(ids.length).toBeGreaterThan(0);
    expect(new Set(ids).size).toBe(ids.length);
  });

  // The card enlarges the sprite with hard edges, so the file has to hold the sprite at its own
  // resolution, and both pictures are laid over a painted backdrop.
  it('ships a native-resolution sprite with an alpha channel for every Pokémon', () => {
    for (const { id } of SPRITE_PAIRS) {
      const png = fileOf(pairFiles(id).sprite);
      expect(ascii(png, 1, 4), id).toBe('PNG');
      expect(png.readUInt32BE(16), `${id} width`).toBeLessThanOrEqual(96);
      expect(png.readUInt32BE(20), `${id} height`).toBeLessThanOrEqual(96);
      // Colour type 6 is red, green, blue and alpha; 4 is grey and alpha.
      expect([4, 6], `${id} colour type`).toContain(png.readUInt8(25));
    }
  });

  it('ships a cut-out WebP artwork for every Pokémon', () => {
    for (const { id } of SPRITE_PAIRS) {
      const webp = fileOf(pairFiles(id).art);
      expect(ascii(webp, 0, 4), id).toBe('RIFF');
      expect(ascii(webp, 8, 12), id).toBe('WEBP');
      // The extended format carries a flag for transparency in the byte after its header.
      expect(ascii(webp, 12, 16), id).toBe('VP8X');
      expect(webp.readUInt8(20) & 0x10, `${id} alpha`).toBe(0x10);
    }
  });
});

describe('fitInside', () => {
  it('fills the box along the tighter side and keeps the shape', () => {
    expect(fitInside(512, 398, 256, 400)).toEqual({ w: 256, h: 199 });
    expect(fitInside(100, 400, 300, 200)).toEqual({ w: 50, h: 200 });
  });
});

describe('spriteCell', () => {
  it('covers a whole number of canvas pixels at every density', () => {
    for (const density of [1, 1.5, 2, 3]) {
      const onCanvas = spriteCell(32, 29, 270, 204, density) * density;
      expect(onCanvas).toBeCloseTo(Math.round(onCanvas), 9);
    }
  });

  it('is the largest such size that keeps the sprite inside the box', () => {
    expect(spriteCell(32, 29, 270, 204, 1)).toBe(7);
    expect(spriteCell(32, 29, 270, 204, 1.5)).toBeCloseTo(10 / 1.5, 9);
    expect(spriteCell(96, 96, 270, 204, 1)).toBe(2);
  });

  it('never goes below one canvas pixel', () => {
    expect(spriteCell(96, 96, 40, 40, 1)).toBe(1);
  });
});
