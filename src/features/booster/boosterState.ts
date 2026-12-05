export const TEAR_DRAG_THRESHOLD_PX = 45;

export interface BoosterState {
  readonly isOpen: boolean;
  readonly phase: 'sealed' | 'opened';
  readonly flippedCardIds: ReadonlySet<string>;
}

export interface BoosterController {
  open(): BoosterState;
  reseal(): BoosterState;
  toggleFlip(cardId: string): BoosterState;
  isFlipped(cardId: string): boolean;
  getState(): BoosterState;
  subscribe(listener: (state: BoosterState) => void): () => void;
}

export function shouldOpenFromTearDrag(deltaX: number): boolean {
  return Math.abs(deltaX) > TEAR_DRAG_THRESHOLD_PX;
}

export function createBoosterController(): BoosterController {
  let isOpen = false;
  const flipped = new Set<string>();
  const listeners = new Set<(state: BoosterState) => void>();

  const snapshot = (): BoosterState => ({
    isOpen,
    phase: isOpen ? 'opened' : 'sealed',
    flippedCardIds: new Set(flipped),
  });

  const emit = (): BoosterState => {
    const next = snapshot();
    for (const listener of listeners) {
      listener(next);
    }
    return next;
  };

  return {
    open(): BoosterState {
      if (isOpen) {
        return snapshot();
      }
      isOpen = true;
      return emit();
    },

    reseal(): BoosterState {
      if (!isOpen && flipped.size === 0) {
        return snapshot();
      }
      isOpen = false;
      flipped.clear();
      return emit();
    },

    toggleFlip(cardId: string): BoosterState {
      if (!isOpen) {
        return snapshot();
      }
      if (flipped.has(cardId)) {
        flipped.delete(cardId);
      } else {
        flipped.add(cardId);
      }
      return emit();
    },

    isFlipped(cardId: string): boolean {
      return flipped.has(cardId);
    },

    getState(): BoosterState {
      return snapshot();
    },

    subscribe(listener: (state: BoosterState) => void): () => void {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}
