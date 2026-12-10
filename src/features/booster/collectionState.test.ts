import { describe, expect, it } from 'vitest';
import { INITIAL_PROJECT_DECK } from '../../data/site';
import { BOOSTER_PACK_SIZE, createCollectionStore, drawBoosterPack } from './collectionState';

function seededRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 0x100000000;
  };
}

describe('collectionState', () => {
  it('deals 4 unique cards per pack ordered from common to hit slot with guaranteed rare or ultra-rare', () => {
    const rng = seededRng(42);
    for (let p = 0; p < 12; p += 1) {
      const pack = drawBoosterPack(INITIAL_PROJECT_DECK, {}, rng);
      expect(pack).toHaveLength(BOOSTER_PACK_SIZE);
      expect(new Set(pack.map((c) => c.id)).size).toBe(BOOSTER_PACK_SIZE);
      expect(pack[0]?.rarity).toBe('common');
      const hit = pack[pack.length - 1];
      expect(hit?.rarity === 'rare' || hit?.rarity === 'ultra-rare').toBe(true);
    }
  });

  it('tracks multi-pack discovery, allows duplicates across packs, and resets cleanly', () => {
    const store = createCollectionStore(INITIAL_PROJECT_DECK, {
      rng: seededRng(1337),
    });

    expect(store.getSnapshot().totalCount).toBe(16);
    expect(store.getSnapshot().discoveredCount).toBe(0);
    expect(store.getSnapshot().packsOpened).toBe(0);

    let sawDuplicate = false;
    for (let i = 0; i < 6; i += 1) {
      const pack = store.dealPack();
      const outcome = store.recordPackPull(pack);
      if (outcome.duplicateIds.size > 0) {
        sawDuplicate = true;
      }
    }

    const snap = store.getSnapshot();
    expect(snap.packsOpened).toBe(6);
    expect(snap.discoveredCount).toBeGreaterThanOrEqual(8);
    expect(sawDuplicate).toBe(true);
    expect(Object.values(snap.ownedCounts).some((n) => n >= 2)).toBe(true);

    store.resetCollection();
    const afterReset = store.getSnapshot();
    expect(afterReset.packsOpened).toBe(0);
    expect(afterReset.discoveredCount).toBe(0);
    expect(Object.keys(afterReset.ownedCounts)).toHaveLength(0);
  });

  it('records cards progressively one flick at a time and increments packsOpened on completion', () => {
    const store = createCollectionStore(INITIAL_PROJECT_DECK, {
      rng: seededRng(7),
    });
    const pack = store.dealPack();
    store.startPack();
    expect(store.getSnapshot().discoveredCount).toBe(0);

    const first = store.recordCardPull(pack[0]!);
    expect(first).toEqual({ isNew: true, count: 1 });
    expect(store.getSnapshot().discoveredCount).toBe(1);
    expect(store.getSnapshot().packsOpened).toBe(0);

    const dupe = store.recordCardPull(pack[0]!);
    expect(dupe).toEqual({ isNew: false, count: 2 });
    expect(store.getSnapshot().discoveredCount).toBe(1);

    store.completePack();
    expect(store.getSnapshot().packsOpened).toBe(1);
  });
});
