import { describe, expect, it, vi } from 'vitest';
import { TOPOLOGY_EDGES, TOPOLOGY_NODES } from '../../data/site';
import { mountTopology } from './mountTopology';
import { projectTopology } from './projection';

describe('mountTopology', () => {
  it('omits Caddy/ports and redundant controls, inspects on hover, and opens node links on click', () => {
    const host = document.createElement('div');
    const onOpenUrl = vi.fn();
    const cleanup = mountTopology(host, TOPOLOGY_NODES, TOPOLOGY_EDGES, { onOpenUrl });

    expect(host.querySelector('[data-topo-badge]')?.textContent).toBe('K-NODE // HUB');
    expect(host.textContent?.toLowerCase()).not.toContain('caddy');
    expect(host.querySelector('[data-topo-pulse]')).toBeNull();
    expect(host.querySelector('[data-topo-chips]')).toBeNull();

    const canvas = host.querySelector<HTMLCanvasElement>('[data-topo-canvas]');
    expect(canvas).not.toBeNull();

    const projected = projectTopology(
      TOPOLOGY_NODES,
      { width: 760, height: 520 },
      { yaw: 0.42, pitch: 0.22 },
    );
    const ptcg = projected.find((p) => p.node.id === 'ptcg');
    expect(ptcg).toBeDefined();

    if (canvas && ptcg) {
      canvas.dispatchEvent(
        new MouseEvent('mousemove', { clientX: ptcg.screenX, clientY: ptcg.screenY }),
      );
      expect(host.querySelector('[data-topo-badge]')?.textContent).toBe('PUBLIC APP');

      canvas.dispatchEvent(
        new MouseEvent('click', { clientX: ptcg.screenX, clientY: ptcg.screenY }),
      );
      expect(onOpenUrl).toHaveBeenCalledWith('https://ptcg.k-node.ch');
    }

    cleanup();
  });

  it('never exposes private admin or internal VPS subdomains in topology links', () => {
    const publicUrls = TOPOLOGY_NODES.map((n) => n.publicUrl).filter(
      (url): url is string => typeof url === 'string',
    );
    expect(publicUrls).toEqual(['https://ptcg.k-node.ch', 'https://budget.k-node.ch']);
    for (const url of publicUrls) {
      expect(url).not.toMatch(/\/(dash|vault|stats|vpn)\.k-node\.ch/i);
    }
  });
});
