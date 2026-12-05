import { beforeAll, describe, expect, it } from 'vitest';
import { TOPOLOGY_NODES, type TopologyNode } from '../../data/site';

interface ProjectedNodeLike {
  readonly node: TopologyNode;
  readonly x: number;
  readonly y: number;
}

interface ProjectionSeam {
  readonly projectTopology: (
    nodes: readonly TopologyNode[],
    viewport: { width: number; height: number },
    rotation: { yaw: number; pitch: number },
  ) => ProjectedNodeLike[];
  readonly hitTestNode: (
    projected: readonly ProjectedNodeLike[],
    x: number,
    y: number,
    pad?: number,
  ) => TopologyNode | null;
}

const DEFAULT_VIEWPORT = { width: 800, height: 480 } as const;

function makeNode(
  id: string,
  position: readonly [number, number, number],
  overrides: Partial<TopologyNode> = {},
): TopologyNode {
  return {
    id,
    label: overrides.label ?? id,
    role: overrides.role ?? 'Test Service',
    kind: overrides.kind ?? 'service',
    status: overrides.status ?? 'online',
    position,
    description: overrides.description ?? `Description for ${id}`,
  };
}

describe('projectTopology & hitTestNode', () => {
  let projectTopology: ProjectionSeam['projectTopology'];
  let hitTestNode: ProjectionSeam['hitTestNode'];

  beforeAll(async () => {
    const modulePath: string = './projection';
    const mod = (await import(/* @vite-ignore */ modulePath)) as Partial<ProjectionSeam>;
    expect(mod.projectTopology).toBeTypeOf('function');
    expect(mod.hitTestNode).toBeTypeOf('function');
    projectTopology = mod.projectTopology as ProjectionSeam['projectTopology'];
    hitTestNode = mod.hitTestNode as ProjectionSeam['hitTestNode'];
  });

  it('projects all topology nodes with finite 2D coordinates', () => {
    const projected = projectTopology(TOPOLOGY_NODES, DEFAULT_VIEWPORT, {
      yaw: 0.35,
      pitch: 0.2,
    });

    expect(projected).toHaveLength(TOPOLOGY_NODES.length);

    const projectedIds = new Set(projected.map((item) => item.node.id));
    for (const node of TOPOLOGY_NODES) {
      expect(projectedIds.has(node.id)).toBe(true);
    }

    for (const item of projected) {
      expect(Number.isFinite(item.x)).toBe(true);
      expect(Number.isFinite(item.y)).toBe(true);
    }
  });

  it('projects the 3D origin [0, 0, 0] to the viewport center regardless of rotation', () => {
    const originNode = makeNode('origin', [0, 0, 0]);
    const rotations = [
      { yaw: 0, pitch: 0 },
      { yaw: 0.9, pitch: -0.4 },
      { yaw: Math.PI, pitch: 0.5 },
    ];

    for (const rotation of rotations) {
      const projected = projectTopology([originNode], { width: 640, height: 360 }, rotation);
      expect(projected).toHaveLength(1);
      const first = projected[0];
      expect(first).toBeDefined();
      expect(first?.x).toBeCloseTo(320, 4);
      expect(first?.y).toBeCloseTo(180, 4);
    }
  });

  it('updates projected coordinates when yaw or pitch changes', () => {
    const xAxisNode = makeNode('x-node', [1.5, 0, 0]);
    const yAxisNode = makeNode('y-node', [0, 1.5, 0]);

    const base = projectTopology([xAxisNode, yAxisNode], DEFAULT_VIEWPORT, {
      yaw: 0,
      pitch: 0,
    });
    const yawed = projectTopology([xAxisNode, yAxisNode], DEFAULT_VIEWPORT, {
      yaw: Math.PI / 3,
      pitch: 0,
    });
    const pitched = projectTopology([xAxisNode, yAxisNode], DEFAULT_VIEWPORT, {
      yaw: 0,
      pitch: Math.PI / 3,
    });

    const baseX = base.find((p) => p.node.id === 'x-node');
    const yawedX = yawed.find((p) => p.node.id === 'x-node');
    const baseY = base.find((p) => p.node.id === 'y-node');
    const pitchedY = pitched.find((p) => p.node.id === 'y-node');

    expect(baseX).toBeDefined();
    expect(yawedX).toBeDefined();
    expect(baseY).toBeDefined();
    expect(pitchedY).toBeDefined();

    expect(Math.abs((baseX?.x ?? 0) - (yawedX?.x ?? 0))).toBeGreaterThan(10);
    expect(Math.abs((baseY?.y ?? 0) - (pitchedY?.y ?? 0))).toBeGreaterThan(10);
  });

  it('depth-sorts overlapping z-axis nodes and hit-tests the frontmost node deterministically', () => {
    const nodePosZ = makeNode('pos-z', [0, 0, 1.5]);
    const nodeNegZ = makeNode('neg-z', [0, 0, -1.5]);

    const frontView = projectTopology([nodePosZ, nodeNegZ], DEFAULT_VIEWPORT, {
      yaw: 0,
      pitch: 0,
    });
    const backView = projectTopology([nodePosZ, nodeNegZ], DEFAULT_VIEWPORT, {
      yaw: Math.PI,
      pitch: 0,
    });

    expect(frontView).toHaveLength(2);
    expect(backView).toHaveLength(2);

    // Depth sort order must invert when rotated 180 degrees around the Y axis
    expect(frontView.map((p) => p.node.id)).toEqual(backView.map((p) => p.node.id).toReversed());

    // Both nodes project to viewport center, so hitTestNode must pick the nearer one in each view
    const centerX = DEFAULT_VIEWPORT.width / 2;
    const centerY = DEFAULT_VIEWPORT.height / 2;

    const frontHit = hitTestNode(frontView, centerX, centerY);
    const backHit = hitTestNode(backView, centerX, centerY);

    expect(frontHit).not.toBeNull();
    expect(backHit).not.toBeNull();
    expect(frontHit?.id).not.toBe(backHit?.id);

    // Repeated hit-test calls with identical inputs are deterministic
    expect(hitTestNode(frontView, centerX, centerY)?.id).toBe(frontHit?.id);
    expect(hitTestNode(backView, centerX, centerY)?.id).toBe(backHit?.id);
  });

  it('hits distinct projected nodes at their coordinates and returns null in empty space', () => {
    const leftNode = makeNode('left', [-1.8, 0, 0]);
    const rightNode = makeNode('right', [1.8, 0, 0]);
    const projected = projectTopology([leftNode, rightNode], DEFAULT_VIEWPORT, {
      yaw: 0,
      pitch: 0,
    });

    const leftProjected = projected.find((p) => p.node.id === 'left');
    const rightProjected = projected.find((p) => p.node.id === 'right');

    expect(leftProjected).toBeDefined();
    expect(rightProjected).toBeDefined();
    expect(leftProjected?.x).not.toBeCloseTo(rightProjected?.x ?? 0, 0);

    expect(hitTestNode(projected, leftProjected?.x ?? 0, leftProjected?.y ?? 0)?.id).toBe('left');
    expect(hitTestNode(projected, rightProjected?.x ?? 0, rightProjected?.y ?? 0)?.id).toBe(
      'right',
    );
    expect(hitTestNode(projected, -9999, -9999)).toBeNull();
  });

  it('expands the hit area when optional pad is increased', () => {
    const centerNode = makeNode('center', [0, 0, 0]);
    const projected = projectTopology([centerNode], DEFAULT_VIEWPORT, {
      yaw: 0,
      pitch: 0,
    });
    const center = projected[0];
    expect(center).toBeDefined();

    const offsetX = (center?.x ?? 0) + 60;
    const y = center?.y ?? 0;

    expect(hitTestNode(projected, offsetX, y, 0)).toBeNull();
    expect(hitTestNode(projected, offsetX, y, 80)?.id).toBe('center');
  });

  it('handles empty node lists cleanly and produces deterministic projections', () => {
    expect(projectTopology([], DEFAULT_VIEWPORT, { yaw: 0, pitch: 0 })).toEqual([]);
    expect(hitTestNode([], 100, 100)).toBeNull();

    const first = projectTopology(TOPOLOGY_NODES, DEFAULT_VIEWPORT, { yaw: 0.25, pitch: -0.15 });
    const second = projectTopology(TOPOLOGY_NODES, DEFAULT_VIEWPORT, { yaw: 0.25, pitch: -0.15 });
    expect(first).toEqual(second);
  });
});
