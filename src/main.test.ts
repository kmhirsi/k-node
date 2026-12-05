import { describe, expect, it } from 'vitest';
import { mountApp } from './main';

describe('mountApp', () => {
  it('renders the k-node.ch welcome heading into the root container', () => {
    const container = document.createElement('div');
    mountApp(container);

    expect(container.querySelector('h1')?.textContent).toBe("Khalil M'Hirsi");
    expect(container.textContent).toContain('k-node.ch');
  });
});
