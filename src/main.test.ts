import { describe, expect, it } from 'vitest';
import { mountApp } from './main';

describe('mountApp', () => {
  it('mounts the 3-segment k-node.ch hub with NDA-safe links and interactive topology/booster/CV sections', () => {
    const container = document.createElement('div');
    const cleanup = mountApp(container);

    expect(container.querySelector('h1')?.textContent?.trim()).toBe("Khalil M'Hirsi");
    expect(container.querySelector<HTMLImageElement>('img[src="/avatar.png"]')).not.toBeNull();
    expect(container.querySelector('#corner')).not.toBeNull();
    expect(container.querySelector('#projects')).not.toBeNull();
    expect(container.querySelector('#cv')).not.toBeNull();

    const links = Array.from(container.querySelectorAll<HTMLAnchorElement>('a')).map((a) => a.href);
    expect(links.some((href) => href.includes('github.com/kmhirsi'))).toBe(true);
    expect(links.some((href) => href.includes('linkedin.com/in/'))).toBe(true);
    expect(links.some((href) => href.startsWith('mailto:khalil.mhirsi@hotmail.com'))).toBe(true);

    expect(container.textContent).not.toMatch(/\b07[5-9]\s?\d{3}/);
    expect(container.textContent).not.toMatch(/\b(Chemin|Rue|Avenue)\s+[A-Z]/);

    const sheet = container.querySelector<HTMLElement>('[data-mobile-menu]');
    const toggle = container.querySelector<HTMLButtonElement>('[data-mobile-menu-toggle]');
    expect(sheet?.classList.contains('hidden')).toBe(true);
    toggle?.click();
    expect(sheet?.classList.contains('hidden')).toBe(false);
    container.querySelector<HTMLButtonElement>('[data-mobile-menu-close]')?.click();
    expect(sheet?.classList.contains('hidden')).toBe(true);

    cleanup();
  });
});
