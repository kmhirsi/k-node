import { describe, expect, it } from 'vitest';
import { CARD_H, CARD_W } from './deckLayout';
import {
  PACK_DIMS,
  computePackPillowZ,
  computeTearCurlTransform,
  createPackShell,
} from './packGeometry';

describe('packGeometry', () => {
  it('keeps crimp fins flat and the card chamber puffed', () => {
    const crimp = computePackPillowZ(0.5, 0.02);
    const chamber = computePackPillowZ(0.5, 0.5);
    expect(chamber).toBeGreaterThan(crimp * 4);
  });

  it('physically encloses all four corners of the card stack inside the pouch', () => {
    const totalH = PACK_DIMS.bodyHeight + PACK_DIMS.tearHeight;
    const cardCenterY = -0.14;
    const cardHalfZ = 0.0725; // 4 beveled cards * 0.036 spacing + half thickness + art plane
    const uLeft = 0.5 - CARD_W / 2 / PACK_DIMS.width;
    const uRight = 0.5 + CARD_W / 2 / PACK_DIMS.width;
    const vBottom = (cardCenterY - CARD_H / 2) / totalH + 0.5;
    const vTop = (cardCenterY + CARD_H / 2) / totalH + 0.5;

    for (const u of [uLeft, uRight]) {
      for (const v of [vBottom, vTop]) {
        expect(computePackPillowZ(u, v)).toBeGreaterThan(cardHalfZ + 0.02);
      }
    }
  });

  it('only displaces tear strip columns behind the tear front in both directions', () => {
    expect(computeTearCurlTransform(0.8, 0.5, 0.4, 1, 1)).toEqual({ x: 0, y: 0, z: 0 });
    const peeledLeft = computeTearCurlTransform(0.1, 0.5, 0.9, 1, 1);
    expect(peeledLeft.y).toBeGreaterThan(0);
    expect(peeledLeft.x).toBeGreaterThan(0);

    expect(computeTearCurlTransform(0.2, 0.5, 0.4, 1, -1)).toEqual({ x: 0, y: 0, z: 0 });
    const peeledRight = computeTearCurlTransform(0.9, 0.5, 0.9, 1, -1);
    expect(peeledRight.y).toBeGreaterThan(0);
    expect(peeledRight.x).toBeLessThan(0);
  });

  it('builds shells with the expected vertex count', () => {
    const shell = createPackShell('tear', 1);
    expect(shell.uCoords.length).toBe((PACK_DIMS.segX + 1) * (PACK_DIMS.segTearY + 1));
  });
});
