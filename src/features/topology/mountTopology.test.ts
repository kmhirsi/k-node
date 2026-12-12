import { describe, expect, it, vi } from 'vitest';
import { TOPOLOGY_EDGES, TOPOLOGY_NODES } from '../../data/site';
import { buildInternetMaze } from './internetMaze';
import { mountTopology } from './mountTopology';
import { projectTopology } from './projection';

describe('mountTopology', () => {
  it('renders the internet labyrinth, cycles visitor origins, navigates routes, and opens public apps on click', () => {
    const host = document.createElement('div');
    const onOpenUrl = vi.fn();
    const cleanup = mountTopology(host, TOPOLOGY_NODES, TOPOLOGY_EDGES, { onOpenUrl });

    expect(host.querySelector('[data-topo-badge]')?.textContent).toBe('K-NODE // EDGE');
    expect(host.querySelector('[data-topo-route]')?.textContent).toContain('k-node.ch');
    expect(host.textContent?.toLowerCase()).not.toContain('caddy');

    const originBtn = host.querySelector<HTMLButtonElement>('[data-topo-origin]');
    const navigateBtn = host.querySelector<HTMLButtonElement>('[data-topo-navigate]');
    expect(originBtn).not.toBeNull();
    expect(navigateBtn).not.toBeNull();

    const initialOriginText = originBtn?.textContent?.trim();
    originBtn?.click();
    expect(originBtn?.textContent?.trim()).not.toBe(initialOriginText);
    expect(host.querySelector('[data-topo-badge]')?.textContent).toBe('VISITOR // ORIGIN');

    navigateBtn?.click();

    const canvas = host.querySelector<HTMLCanvasElement>('[data-topo-canvas]');
    expect(canvas).not.toBeNull();

    const maze = buildInternetMaze(TOPOLOGY_NODES, TOPOLOGY_EDGES, 1);
    const projected = projectTopology(
      maze.nodes,
      { width: 760, height: 520 },
      { yaw: 0.28, pitch: 0.18 },
    );
    const pipelineNode = projected.find((p) => p.node.id === 'pipelinecity');
    expect(pipelineNode).toBeDefined();

    if (canvas && pipelineNode) {
      canvas.dispatchEvent(
        new MouseEvent('mousemove', {
          clientX: pipelineNode.screenX,
          clientY: pipelineNode.screenY,
        }),
      );
      expect(host.querySelector('[data-topo-badge]')?.textContent).toBe('PUBLIC APP');
      expect(host.querySelector('[data-topo-route]')?.textContent).toContain('Pipeline City');

      canvas.dispatchEvent(
        new MouseEvent('click', {
          clientX: pipelineNode.screenX,
          clientY: pipelineNode.screenY,
        }),
      );
      expect(onOpenUrl).toHaveBeenCalledWith('https://pipelinecity.k-node.ch');
    }

    cleanup();
  });

  it('strictly exposes only k-node core and the three public projects', () => {
    expect(TOPOLOGY_NODES.map((n) => n.id)).toEqual(['core', 'ptcg', 'budget', 'pipelinecity']);
    const publicUrls = TOPOLOGY_NODES.map((n) => n.publicUrl).filter(
      (url): url is string => typeof url === 'string',
    );
    expect(publicUrls).toEqual([
      'https://ptcg.k-node.ch',
      'https://budget.k-node.ch',
      'https://pipelinecity.k-node.ch',
    ]);
  });
});
