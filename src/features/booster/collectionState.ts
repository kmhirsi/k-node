import type { CardRarity, ProjectCardData } from '../../data/site';

export const BOOSTER_PACK_SIZE = 4;
const COLLECTION_STORAGE_KEY = 'k-node:booster-collection:v1';

const RARITY_ORDER: Record<CardRarity, number> = {
  common: 0,
  rare: 1,
  'ultra-rare': 2,
};

interface RarityBucketProgress {
  readonly found: number;
  readonly total: number;
}

interface CollectionSnapshot {
  readonly totalCount: number;
  readonly discoveredCount: number;
  readonly packsOpened: number;
  readonly ownedCounts: Readonly<Record<string, number>>;
  readonly lastNewIds: ReadonlySet<string>;
  readonly rarityProgress: Readonly<Record<CardRarity, RarityBucketProgress>>;
}

interface PackPullOutcome {
  readonly newlyDiscoveredIds: ReadonlySet<string>;
  readonly duplicateIds: ReadonlySet<string>;
}

interface CardPullOutcome {
  readonly isNew: boolean;
  readonly count: number;
}

export interface CollectionStore {
  dealPack(): readonly ProjectCardData[];
  startPack(): void;
  recordCardPull(card: ProjectCardData): CardPullOutcome;
  completePack(): void;
  recordPackPull(cards: readonly ProjectCardData[]): PackPullOutcome;
  resetCollection(): void;
  getSnapshot(): CollectionSnapshot;
}

function pickWeighted(
  pool: readonly ProjectCardData[],
  ownedCounts: Readonly<Record<string, number>>,
  rng: () => number,
): ProjectCardData | null {
  if (pool.length === 0) {
    return null;
  }
  const weights = pool.map((card) => ((ownedCounts[card.id] ?? 0) === 0 ? 2.4 : 1.0));
  const totalWeight = weights.reduce((sum, w) => sum + w, 0);
  let target = rng() * totalWeight;
  for (let i = 0; i < pool.length; i += 1) {
    target -= weights[i] ?? 1;
    if (target <= 0) {
      return pool[i] ?? pool[pool.length - 1] ?? null;
    }
  }
  return pool[pool.length - 1] ?? null;
}

/**
 * Deals a single TCG booster pack of up to 4 unique cards from the catalog.
 * Duplicates ARE allowed across separate booster packs, with guaranteed Rare / Ultra Rare
 * excitement in the final hit slot and cards ordered Common -> Rare -> Ultra Rare.
 */
export function drawBoosterPack(
  catalog: readonly ProjectCardData[],
  ownedCounts: Readonly<Record<string, number>> = {},
  rng: () => number = Math.random,
): readonly ProjectCardData[] {
  const packSize = Math.min(BOOSTER_PACK_SIZE, catalog.length);
  if (packSize <= 0) {
    return [];
  }
  if (catalog.length <= packSize) {
    return [...catalog].toSorted((a, b) => RARITY_ORDER[a.rarity] - RARITY_ORDER[b.rarity]);
  }

  const slotRarities: CardRarity[] = [
    'common',
    'common',
    rng() < 0.48 ? 'rare' : 'common',
    rng() < 0.56 ? 'ultra-rare' : 'rare',
  ];

  const picked: ProjectCardData[] = [];
  const pickedIds = new Set<string>();

  for (let s = 0; s < packSize; s += 1) {
    const desired = slotRarities[s] ?? 'common';
    const matching = catalog.filter((c) => c.rarity === desired && !pickedIds.has(c.id));
    const fallback = catalog.filter((c) => !pickedIds.has(c.id));
    const chosen = pickWeighted(matching.length > 0 ? matching : fallback, ownedCounts, rng);
    if (chosen) {
      picked.push(chosen);
      pickedIds.add(chosen.id);
    }
  }

  return picked.toSorted((a, b) => RARITY_ORDER[a.rarity] - RARITY_ORDER[b.rarity]);
}

function clearLegacyStorage(): void {
  try {
    if (typeof window !== 'undefined') {
      window.localStorage.removeItem(COLLECTION_STORAGE_KEY);
    }
  } catch {
    /* ignore blocked storage */
  }
}

export function createCollectionStore(
  catalog: readonly ProjectCardData[],
  options: { readonly rng?: () => number } = {},
): CollectionStore {
  const rng = options.rng ?? Math.random;
  const validIds = new Set(catalog.map((c) => c.id));

  clearLegacyStorage();

  let ownedCounts: Record<string, number> = {};
  let packsOpened = 0;
  let lastNewIds = new Set<string>();

  return {
    dealPack(): readonly ProjectCardData[] {
      return drawBoosterPack(catalog, ownedCounts, rng);
    },
    startPack(): void {
      lastNewIds = new Set();
    },
    recordCardPull(card: ProjectCardData): CardPullOutcome {
      if (!validIds.has(card.id)) {
        return { isNew: false, count: 0 };
      }
      const prev = ownedCounts[card.id] ?? 0;
      const isNew = prev === 0;
      const count = prev + 1;
      ownedCounts[card.id] = count;
      if (isNew) {
        lastNewIds.add(card.id);
      }
      return { isNew, count };
    },
    completePack(): void {
      packsOpened += 1;
    },
    recordPackPull(cards: readonly ProjectCardData[]): PackPullOutcome {
      packsOpened += 1;
      const newlyDiscovered = new Set<string>();
      const duplicates = new Set<string>();
      for (const card of cards) {
        if (!validIds.has(card.id)) {
          continue;
        }
        const prev = ownedCounts[card.id] ?? 0;
        if (prev === 0) {
          newlyDiscovered.add(card.id);
        } else {
          duplicates.add(card.id);
        }
        ownedCounts[card.id] = prev + 1;
      }
      lastNewIds = newlyDiscovered;
      return { newlyDiscoveredIds: newlyDiscovered, duplicateIds: duplicates };
    },
    resetCollection(): void {
      ownedCounts = {};
      packsOpened = 0;
      lastNewIds = new Set();
    },
    getSnapshot(): CollectionSnapshot {
      const countsByRarity: Record<CardRarity, { found: number; total: number }> = {
        common: { found: 0, total: 0 },
        rare: { found: 0, total: 0 },
        'ultra-rare': { found: 0, total: 0 },
      };
      let discoveredCount = 0;
      for (const card of catalog) {
        countsByRarity[card.rarity].total += 1;
        if ((ownedCounts[card.id] ?? 0) > 0) {
          discoveredCount += 1;
          countsByRarity[card.rarity].found += 1;
        }
      }
      return {
        totalCount: catalog.length,
        discoveredCount,
        packsOpened,
        ownedCounts: { ...ownedCounts },
        lastNewIds: new Set(lastNewIds),
        rarityProgress: countsByRarity,
      };
    },
  };
}
