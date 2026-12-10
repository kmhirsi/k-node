export type DeckViewMode = 'stack' | 'spread';

interface BoosterSnapshot {
  readonly isOpen: boolean;
  readonly viewMode: DeckViewMode;
  readonly activeIndex: number;
  readonly cardCount: number;
  readonly viewedIndices: ReadonlySet<number>;
  readonly flippedIds: ReadonlySet<string>;
  readonly dismissedIndices: ReadonlySet<number>;
  readonly isPackComplete: boolean;
}

export interface BoosterController {
  open(): void;
  reseal(): void;
  setCardCount(count: number, initialIndex?: number): void;
  dismissActiveCard(): { readonly dismissedIndex: number; readonly complete: boolean };
  nextCard(): number;
  prevCard(): number;
  selectCard(index: number): number;
  setViewMode(mode: DeckViewMode): void;
  toggleFlip(cardId: string): boolean;
  getState(): BoosterSnapshot;
}

export function createBoosterController(cardCount = 4): BoosterController {
  let safeCount = Math.max(1, cardCount);
  let isOpen = false;
  let viewMode: DeckViewMode = 'stack';
  let activeIndex = 0;
  const viewedIndices = new Set<number>();
  const flipped = new Set<string>();
  const dismissed = new Set<number>();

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
      dismissed.clear();
    },
    reseal(): void {
      isOpen = false;
      viewMode = 'stack';
      activeIndex = 0;
      viewedIndices.clear();
      flipped.clear();
      dismissed.clear();
    },
    setCardCount(count: number, initialIndex = 0): void {
      safeCount = Math.max(1, count);
      flipped.clear();
      viewedIndices.clear();
      dismissed.clear();
      activeIndex = ((initialIndex % safeCount) + safeCount) % safeCount;
      viewedIndices.add(activeIndex);
    },
    dismissActiveCard(): { readonly dismissedIndex: number; readonly complete: boolean } {
      if (dismissed.size >= safeCount) {
        return { dismissedIndex: -1, complete: true };
      }
      const current = activeIndex;
      dismissed.add(current);
      if (dismissed.size >= safeCount) {
        return { dismissedIndex: current, complete: true };
      }
      // Advance sequentially to the next undismissed card (never wrapping back to dismissed cards)
      for (let step = 1; step <= safeCount; step += 1) {
        const candidate = (current + step) % safeCount;
        if (!dismissed.has(candidate)) {
          activeIndex = candidate;
          viewedIndices.add(candidate);
          break;
        }
      }
      return { dismissedIndex: current, complete: false };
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
        dismissedIndices: new Set(dismissed),
        isPackComplete: dismissed.size >= safeCount,
      };
    },
  };
}
