import { describe, expect, it, vi } from 'vitest';
import { INITIAL_PROJECT_DECK } from '../../data/site';
import { createDemoRegistry } from '../demos/registry';
import { mountBooster } from './mountBooster';

describe('mountBooster (no WebGL fallback)', () => {
  it('titles the section, opens into a plain card grid with live demos, and cleans up on reseal', () => {
    const host = document.createElement('div');
    const registry = createDemoRegistry();
    const demoDispose = vi.fn();
    registry.register('gpt-attention', () => ({
      canvas: document.createElement('canvas'),
      update: () => {},
      pointer: () => {},
      dispose: demoDispose,
    }));

    const cleanup = mountBooster(host, INITIAL_PROJECT_DECK, registry, { openDelayMs: 0 });

    expect(host.querySelector('h2')?.textContent).toBe('My Projects');
    expect(host.querySelector('[data-stage]')?.classList.contains('hidden')).toBe(false);
    expect(host.querySelector('[data-fallback-grid]')?.classList.contains('hidden')).toBe(true);

    host.querySelector<HTMLElement>('[data-tear-zone]')?.click();

    expect(host.querySelector('[data-stage]')?.classList.contains('hidden')).toBe(true);
    expect(host.querySelector('[data-fallback-grid]')?.classList.contains('hidden')).toBe(false);
    expect(host.querySelector('[data-fallback-grid] canvas')).not.toBeNull();

    host.querySelector<HTMLButtonElement>('[data-booster-reseal-btn]')?.click();
    expect(demoDispose).toHaveBeenCalled();
    expect(host.querySelector('[data-stage]')?.classList.contains('hidden')).toBe(false);

    cleanup();
  });
});
