import { describe, expect, it, vi } from 'vitest';
import { INITIAL_PROJECT_DECK } from '../../data/site';
import { createDemoRegistry } from '../demos/registry';
import { mountBooster } from './mountBooster';

function makeSeededRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0x100000000;
  };
}

describe('mountBooster (collection & no-WebGL fallback)', () => {
  it('renders the mystery collection tab, discovers pulled cards, deals new boosters, and cleans up demos', () => {
    const host = document.createElement('div');
    const registry = createDemoRegistry();
    const demoDispose = vi.fn();
    for (const card of INITIAL_PROJECT_DECK) {
      registry.register(card.demoId, () => ({
        canvas: document.createElement('canvas'),
        update: () => {},
        pointer: () => {},
        dispose: demoDispose,
      }));
    }

    const cleanup = mountBooster(host, INITIAL_PROJECT_DECK, registry, {
      openDelayMs: 0,
      rng: makeSeededRng(99),
    });

    expect(host.querySelector('h2')?.textContent).toBe('My Projects');
    expect(host.querySelector('[data-stage]')?.classList.contains('hidden')).toBe(false);
    expect(host.querySelector('[data-fallback-grid]')?.classList.contains('hidden')).toBe(true);
    expect(host.querySelectorAll('[data-collection-slot]')).toHaveLength(16);
    expect(host.querySelectorAll('[data-collection-slot][data-discovered="false"]')).toHaveLength(
      16,
    );

    // Rip Pack #1
    host.querySelector<HTMLElement>('[data-tear-zone]')?.click();

    expect(host.querySelector('[data-stage]')?.classList.contains('hidden')).toBe(true);
    expect(host.querySelector('[data-fallback-grid]')?.classList.contains('hidden')).toBe(false);
    expect(host.querySelectorAll('[data-fallback-grid] canvas')).toHaveLength(4);
    expect(host.querySelectorAll('[data-collection-slot][data-discovered="true"]')).toHaveLength(4);
    expect(host.querySelector('[data-collection-progress]')?.textContent?.trim()).toBe('04 / 16');

    // Clicking an undiscovered mystery tile displays an unlock hint
    const hiddenSlot = host.querySelector<HTMLButtonElement>(
      '[data-collection-slot][data-discovered="false"]',
    );
    hiddenSlot?.click();
    expect(host.querySelector('[data-collection-note]')?.textContent).toContain('unlock');

    // Open New Booster deals a fresh sealed pack and cleans up mounted demos
    host.querySelector<HTMLButtonElement>('[data-booster-reseal-btn]')?.click();
    expect(demoDispose).toHaveBeenCalled();
    expect(host.querySelector('[data-stage]')?.classList.contains('hidden')).toBe(false);
    expect(host.querySelector('[data-pack-number]')?.textContent).toBe('Pack #2');

    // Reset wipes the collection back to 00 / 16
    host.querySelector<HTMLButtonElement>('[data-collection-reset]')?.click();
    expect(host.querySelector('[data-collection-progress]')?.textContent?.trim()).toBe('00 / 16');

    cleanup();
  });
});
