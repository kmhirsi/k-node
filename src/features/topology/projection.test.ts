import { describe, expect, it } from 'vitest';
import { TOPOLOGY_NODES } from '../../data/site';
import { hitTestNode, projectTopology } from './projection';

describe('topology projection', () => {
  it('projects all nodes within the viewport and sorts back-to-front by depth', () => {
    const projected = projectTopology(
      TOPOLOGY_NODES,
      { width: 640, height: 380 },
      { yaw: 0.4, pitch: 0.2 },
    );

    expect(projected).toHaveLength(TOPOLOGY_NODES.length);
    for (let i = 1; i < projected.length; i += 1) {
      const prev = projected[i - 1];
      const curr = projected[i];
      expect(prev && curr && prev.depth >= curr.depth).toBe(true);
    }
  });

  it('hits the nearest projected node under pointer coordinates and returns null in empty space', () => {
    const projected = projectTopology(
      TOPOLOGY_NODES,
      { width: 640, height: 380 },
      { yaw: 0, pitch: 0 },
    );
    const core = projected.find((p) => p.node.id === 'core');
    expect(core).toBeDefined();

    if (core) {
      expect(hitTestNode(projected, core.screenX, core.screenY)?.id).toBe('core');
    }
    expect(hitTestNode(projected, 5, 5)).toBeNull();
  });
});
