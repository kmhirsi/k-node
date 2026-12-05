import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ProjectCardData } from '../../data/site';
// @ts-ignore -- Round 1 test written before coder's module merges
import { createDemoRegistry, registerDemo, type DemoMountFn } from '../demos/registry';
// @ts-ignore -- Round 1 test written before coder's module merges
import { mountBooster } from './mountBooster';

const SAMPLE_CARDS: readonly ProjectCardData[] = [
  {
    id: 'causal-self-attention',
    demoId: 'causal-attention',
    title: 'Causal Self-Attention',
    subtitle: 'Interactive Token Masking Lab',
    rarity: 'mythic',
    summary: 'Visualizes autoregressive attention weights and causal masking in the browser.',
    tags: ['TypeScript', 'Transformers', 'Canvas'],
    repoUrl: 'https://github.com/kmhirsi',
  },
  {
    id: 'cv-reticle',
    demoId: 'cv-reticle',
    title: 'CV Reticle',
    subtitle: 'Real-Time Vision Tracking Demo',
    rarity: 'rare',
    summary: 'Interactive target-lock and confidence-smoothing reticle.',
    tags: ['Computer Vision', 'Signal Filtering'],
    repoUrl: 'https://github.com/kmhirsi',
  },
  {
    id: 'autonomous-pathfinder',
    demoId: 'unregistered-demo',
    title: 'Autonomous Pathfinder',
    subtitle: 'Grid Search & Obstacle Avoidance',
    rarity: 'core',
    summary: 'Step-by-step A* pathfinding playground with editable obstacles.',
    tags: ['Algorithms', 'Pathfinding'],
  },
];

function isElementVisible(element: Element | null, boundary: HTMLElement): boolean {
  if (!element) {
    return false;
  }

  let current: Element | null = element;
  while (current) {
    if (current.hasAttribute('hidden') || current.getAttribute('aria-hidden') === 'true') {
      return false;
    }
    if (current instanceof HTMLElement && current.style.display === 'none') {
      return false;
    }
    if (current === boundary) {
      break;
    }
    current = current.parentElement;
  }

  return true;
}

function createPointerEvent(
  type: string,
  init: { clientX: number; clientY: number; pointerId?: number; button?: number },
): Event {
  const EventCtor = typeof PointerEvent === 'function' ? PointerEvent : MouseEvent;
  const event = new EventCtor(type, {
    bubbles: true,
    cancelable: true,
    clientX: init.clientX,
    clientY: init.clientY,
    button: init.button ?? 0,
  });

  if (Number((event as MouseEvent).clientX) !== init.clientX) {
    Object.defineProperty(event, 'clientX', { value: init.clientX });
  }
  if (Number((event as MouseEvent).clientY) !== init.clientY) {
    Object.defineProperty(event, 'clientY', { value: init.clientY });
  }
  if (!('pointerId' in event)) {
    Object.defineProperty(event, 'pointerId', { value: init.pointerId ?? 1 });
  }

  return event;
}

function dragHorizontally(target: HTMLElement, startX: number, endX: number): void {
  const midX = Math.round((startX + endX) / 2);
  target.dispatchEvent(createPointerEvent('pointerdown', { clientX: startX, clientY: 20 }));
  target.dispatchEvent(createPointerEvent('pointermove', { clientX: midX, clientY: 20 }));
  target.dispatchEvent(createPointerEvent('pointermove', { clientX: endX, clientY: 20 }));
  target.dispatchEvent(createPointerEvent('pointerup', { clientX: endX, clientY: 20 }));
}

function findTearStrip(container: HTMLElement): HTMLElement {
  const explicit = container.querySelector<HTMLElement>(
    '[data-tear-strip], [data-booster-tear], [data-action="tear"], [data-testid="tear-strip"]',
  );
  if (explicit) {
    return explicit;
  }

  const interactive = Array.from(
    container.querySelectorAll<HTMLElement>('button, [role="button"]'),
  ).find((el) => {
    const label = `${el.textContent ?? ''} ${el.getAttribute('aria-label') ?? ''}`;
    return /tear|rip|pull|open/i.test(label) && !/reseal/i.test(label);
  });
  if (interactive) {
    return interactive;
  }

  const fallback = container.querySelector<HTMLElement>('[class*="tear"], [id*="tear"]');
  if (fallback) {
    return fallback;
  }

  throw new Error('Could not locate booster pack tear strip element');
}

function findResealButton(container: HTMLElement): HTMLButtonElement | null {
  const buttons = Array.from(container.querySelectorAll<HTMLButtonElement>('button'));
  return (
    buttons.find((button) => {
      const label = `${button.textContent ?? ''} ${button.getAttribute('aria-label') ?? ''}`;
      return /reseal/i.test(label) && isElementVisible(button, container);
    }) ?? null
  );
}

function findCardElement(container: HTMLElement, card: ProjectCardData): HTMLElement | null {
  const byDataAttr = container.querySelector<HTMLElement>(
    `[data-card-id="${card.id}"], [data-demo-id="${card.demoId}"]`,
  );
  if (byDataAttr) {
    return byDataAttr;
  }

  const articles = Array.from(container.querySelectorAll<HTMLElement>('article, [role="article"]'));
  return articles.find((el) => (el.textContent ?? '').includes(card.title)) ?? null;
}

function findSpecsButton(cardEl: HTMLElement): HTMLButtonElement {
  const buttons = Array.from(cardEl.querySelectorAll<HTMLButtonElement>('button')).filter(
    (btn) => !btn.closest('[data-demo-widget]'),
  );
  const specsButton = buttons.find((btn) =>
    /specs\s*(?:&|and)\s*details/i.test(
      `${btn.textContent ?? ''} ${btn.getAttribute('aria-label') ?? ''}`,
    ),
  );
  if (!specsButton) {
    throw new Error('Could not locate "Specs & Details" button inside project card');
  }
  return specsButton;
}

function findReturnButton(cardEl: HTMLElement): HTMLButtonElement {
  const buttons = Array.from(cardEl.querySelectorAll<HTMLButtonElement>('button')).filter(
    (btn) => !btn.closest('[data-demo-widget]'),
  );
  const returnButton = buttons.find((btn) => {
    const label = `${btn.textContent ?? ''} ${btn.getAttribute('aria-label') ?? ''}`;
    return /back|return|front|demo|close/i.test(label);
  });
  if (returnButton) {
    return returnButton;
  }
  return findSpecsButton(cardEl);
}

function isCardFlipped(cardEl: HTMLElement): boolean {
  if (
    cardEl.getAttribute('data-flipped') === 'true' ||
    cardEl.querySelector('[data-flipped="true"]') !== null
  ) {
    return true;
  }
  if (
    cardEl.getAttribute('data-face') === 'back' ||
    cardEl.querySelector('[data-face="back"][aria-hidden="false"]') !== null
  ) {
    return true;
  }
  if (/\b(?:is-)?flipped\b/i.test(cardEl.className)) {
    return true;
  }
  const innerFlipped = Array.from(cardEl.querySelectorAll<HTMLElement>('*')).some((el) =>
    /\b(?:is-)?flipped\b/i.test(el.className),
  );
  if (innerFlipped) {
    return true;
  }

  const flipButtons = Array.from(cardEl.querySelectorAll<HTMLButtonElement>('button')).filter(
    (btn) => !btn.closest('[data-demo-widget]'),
  );
  return flipButtons.some(
    (btn) =>
      btn.getAttribute('aria-pressed') === 'true' || btn.getAttribute('aria-expanded') === 'true',
  );
}

function flushTransitions(): void {
  vi.advanceTimersByTime(1000);
}

describe('mountBooster — 3D TCG booster pack & pluggable project deck', () => {
  const cleanups: Array<() => void> = [];

  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    while (cleanups.length > 0) {
      const dispose = cleanups.pop();
      dispose?.();
    }
    vi.useRealTimers();
  });

  function setupBooster() {
    const container = document.createElement('div');
    document.body.append(container);

    const registry = createDemoRegistry();
    const alphaCleanup = vi.fn();
    const betaCleanup = vi.fn();
    const alphaDemoAction = vi.fn();

    const alphaMount = vi.fn((slot: HTMLElement) => {
      const wrapper = document.createElement('div');
      wrapper.setAttribute('data-demo-widget', 'alpha');
      const actionButton = document.createElement('button');
      actionButton.type = 'button';
      actionButton.textContent = 'Run Attention Step';
      actionButton.addEventListener('click', alphaDemoAction);
      wrapper.append(actionButton);
      slot.append(wrapper);
      return alphaCleanup;
    });

    const betaMount = vi.fn((slot: HTMLElement) => {
      const wrapper = document.createElement('div');
      wrapper.setAttribute('data-demo-widget', 'beta');
      wrapper.textContent = 'Reticle Live Widget';
      slot.append(wrapper);
      return betaCleanup;
    });

    const alphaMountFn: DemoMountFn = alphaMount;
    const betaMountFn: DemoMountFn = betaMount;
    registerDemo(registry, 'causal-attention', alphaMountFn);
    registerDemo(registry, 'cv-reticle', betaMountFn);

    const unmount = mountBooster(container, SAMPLE_CARDS, registry);
    cleanups.push(() => {
      unmount();
      container.remove();
    });

    return {
      container,
      unmount,
      alphaMount,
      betaMount,
      alphaCleanup,
      betaCleanup,
      alphaDemoAction,
    };
  }

  it('starts sealed with the tear strip present and the project deck hidden', () => {
    const { container, alphaMount, betaMount } = setupBooster();

    const tearStrip = findTearStrip(container);
    expect(isElementVisible(tearStrip, container)).toBe(true);

    for (const card of SAMPLE_CARDS) {
      const cardEl = findCardElement(container, card);
      expect(isElementVisible(cardEl, container)).toBe(false);
    }

    expect(alphaMount).not.toHaveBeenCalled();
    expect(betaMount).not.toHaveBeenCalled();
  });

  it('opens on tear strip click, reveals all project cards, and shows Reseal Pack', () => {
    const { container } = setupBooster();

    const tearStrip = findTearStrip(container);
    tearStrip.click();
    flushTransitions();

    for (const card of SAMPLE_CARDS) {
      const cardEl = findCardElement(container, card);
      expect(isElementVisible(cardEl, container)).toBe(true);
    }

    expect(findResealButton(container)).not.toBeNull();
  });

  it('stays sealed on short horizontal drag (<=45px) and opens on horizontal drag (>45px)', () => {
    const { container, alphaMount } = setupBooster();
    const tearStrip = findTearStrip(container);

    dragHorizontally(tearStrip, 100, 135);
    flushTransitions();

    expect(isElementVisible(findCardElement(container, SAMPLE_CARDS[0]!), container)).toBe(false);
    expect(alphaMount).not.toHaveBeenCalled();

    dragHorizontally(tearStrip, 100, 170);
    flushTransitions();

    for (const card of SAMPLE_CARDS) {
      expect(isElementVisible(findCardElement(container, card), container)).toBe(true);
    }
    expect(alphaMount).toHaveBeenCalledTimes(1);
  });

  it('mounts registered DemoRegistry widgets into front slots and renders a fallback for unregistered demos', () => {
    const { container, alphaMount, betaMount } = setupBooster();

    findTearStrip(container).click();
    flushTransitions();

    const alphaCard = findCardElement(container, SAMPLE_CARDS[0]!);
    const betaCard = findCardElement(container, SAMPLE_CARDS[1]!);
    const fallbackCard = findCardElement(container, SAMPLE_CARDS[2]!);

    expect(alphaCard).not.toBeNull();
    expect(betaCard).not.toBeNull();
    expect(fallbackCard).not.toBeNull();

    expect(alphaMount).toHaveBeenCalledTimes(1);
    expect(betaMount).toHaveBeenCalledTimes(1);

    expect(alphaCard?.querySelector('[data-demo-widget="alpha"]')).not.toBeNull();
    expect(betaCard?.querySelector('[data-demo-widget="beta"]')).not.toBeNull();
    expect((fallbackCard?.textContent ?? '').trim().length).toBeGreaterThan(0);
    expect(fallbackCard?.textContent).toContain(SAMPLE_CARDS[2]!.title);
  });

  it('keeps front-face demo interactions isolated from flipping and flips cards independently via Specs & Details', () => {
    const { container, alphaDemoAction } = setupBooster();

    findTearStrip(container).click();
    flushTransitions();

    const alphaCard = findCardElement(container, SAMPLE_CARDS[0]!)!;
    const betaCard = findCardElement(container, SAMPLE_CARDS[1]!)!;
    const fallbackCard = findCardElement(container, SAMPLE_CARDS[2]!)!;

    const demoButton = alphaCard.querySelector<HTMLButtonElement>(
      '[data-demo-widget="alpha"] button',
    );
    expect(demoButton).not.toBeNull();

    demoButton?.click();
    expect(alphaDemoAction).toHaveBeenCalledTimes(1);
    expect(isCardFlipped(alphaCard)).toBe(false);

    findSpecsButton(alphaCard).click();
    expect(isCardFlipped(alphaCard)).toBe(true);
    expect(isCardFlipped(betaCard)).toBe(false);
    expect(isCardFlipped(fallbackCard)).toBe(false);
    expect(alphaCard.textContent).toContain(SAMPLE_CARDS[0]!.summary);

    findReturnButton(alphaCard).click();
    expect(isCardFlipped(alphaCard)).toBe(false);
  });

  it('resealing returns to sealed state, resets all flipped cards, and runs demo cleanup callbacks', () => {
    const { container, alphaMount, betaMount, alphaCleanup, betaCleanup } = setupBooster();

    findTearStrip(container).click();
    flushTransitions();

    const alphaCard = findCardElement(container, SAMPLE_CARDS[0]!)!;
    const betaCard = findCardElement(container, SAMPLE_CARDS[1]!)!;

    findSpecsButton(alphaCard).click();
    findSpecsButton(betaCard).click();
    expect(isCardFlipped(alphaCard)).toBe(true);
    expect(isCardFlipped(betaCard)).toBe(true);

    const resealButton = findResealButton(container);
    expect(resealButton).not.toBeNull();
    resealButton?.click();
    flushTransitions();

    expect(alphaCleanup).toHaveBeenCalledTimes(1);
    expect(betaCleanup).toHaveBeenCalledTimes(1);
    expect(isElementVisible(findTearStrip(container), container)).toBe(true);
    for (const card of SAMPLE_CARDS) {
      expect(isElementVisible(findCardElement(container, card), container)).toBe(false);
    }

    findTearStrip(container).click();
    flushTransitions();

    const reopenedAlpha = findCardElement(container, SAMPLE_CARDS[0]!)!;
    const reopenedBeta = findCardElement(container, SAMPLE_CARDS[1]!)!;
    expect(isCardFlipped(reopenedAlpha)).toBe(false);
    expect(isCardFlipped(reopenedBeta)).toBe(false);
    expect(alphaMount).toHaveBeenCalledTimes(2);
    expect(betaMount).toHaveBeenCalledTimes(2);
  });

  it('runs demo cleanup callbacks when mountBooster cleanup is called', () => {
    const { container, unmount, alphaCleanup, betaCleanup } = setupBooster();

    findTearStrip(container).click();
    flushTransitions();

    unmount();

    expect(alphaCleanup).toHaveBeenCalledTimes(1);
    expect(betaCleanup).toHaveBeenCalledTimes(1);
  });
});
