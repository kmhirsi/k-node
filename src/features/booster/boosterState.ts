export type DeckViewMode = 'stack' | 'spread';

interface BoosterSnapshot {
  readonly isOpen: boolean;
  readonly viewMode: DeckViewMode;
  readonly activeIndex: number;
  readonly cardCount: number;
  readonly viewedIndices: ReadonlySet<number>;
  readonly flippedIds: ReadonlySet<string>;
}

export interface BoosterController {
  open(): void;
  reseal(): void;
  nextCard(): number;
  prevCard(): number;
  selectCard(index: number): number;
  setViewMode(mode: DeckViewMode): void;
  toggleFlip(cardId: string): boolean;
  getState(): BoosterSnapshot;
}

export function createBoosterController(cardCount = 4): BoosterController {
  const safeCount = Math.max(1, cardCount);
  let isOpen = false;
  let viewMode: DeckViewMode = 'stack';
  let activeIndex = 0;
  const viewedIndices = new Set<number>();
  const flipped = new Set<string>();

  function setIndex(index: number): number {
    activeIndex = ((index % safeCount) + safeCount) % safeCount;
    viewedIndices.add(activeIndex);
    return activeIndex;
  }

  return {
    open(): void {
      isOpen = true;
      viewMode = 'stack';
      activeIndex = 0;
      viewedIndices.clear();
      viewedIndices.add(0);
    },
    reseal(): void {
      isOpen = false;
      viewMode = 'stack';
      activeIndex = 0;
      viewedIndices.clear();
      flipped.clear();
    },
    nextCard(): number {
      return setIndex(activeIndex + 1);
    },
    prevCard(): number {
      return setIndex(activeIndex - 1);
    },
    selectCard(index: number): number {
      return setIndex(index);
    },
    setViewMode(mode: DeckViewMode): void {
      viewMode = mode;
    },
    toggleFlip(cardId: string): boolean {
      if (flipped.has(cardId)) {
        flipped.delete(cardId);
        return false;
      }
      flipped.add(cardId);
      return true;
    },
    getState(): BoosterSnapshot {
      return {
        isOpen,
        viewMode,
        activeIndex,
        cardCount: safeCount,
        viewedIndices: new Set(viewedIndices),
        flippedIds: new Set(flipped),
      };
    },
  };
}
