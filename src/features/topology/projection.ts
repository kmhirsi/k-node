import type { TopologyNode } from '../../data/site';

export interface ViewportSize {
  readonly width: number;
  readonly height: number;
}

export interface OrbitRotation {
  readonly yaw: number;
  readonly pitch: number;
}

export interface ProjectedNode {
  readonly node: TopologyNode;
  readonly screenX: number;
  readonly screenY: number;
  readonly screenRadius: number;
  readonly depth: number;
}

export function projectTopology(
  nodes: readonly TopologyNode[],
  viewport: ViewportSize,
  rotation: OrbitRotation,
): ProjectedNode[] {
  const cosY = Math.cos(rotation.yaw);
  const sinY = Math.sin(rotation.yaw);
  const cosX = Math.cos(rotation.pitch);
  const sinX = Math.sin(rotation.pitch);

  // Dynamically scale the 3D scene so it breathes across laptops, ultrawides, and 4K displays.
  const minDim = Math.min(viewport.width, viewport.height);
  const spread = Math.max(0.85, Math.min(1.9, minDim / 340));
  const fov = 520 * spread;
  const cameraZ = 220 * spread;

  const projected: ProjectedNode[] = nodes.map((node) => {
    const sx = node.x * spread;
    const sy = node.y * spread;
    const sz = node.z * spread;
    const x1 = sx * cosY - sz * sinY;
    const z1 = sx * sinY + sz * cosY;
    const y2 = sy * cosX - z1 * sinX;
    const z2 = sy * sinX + z1 * cosX;
    const scale = fov / (fov + z2 + cameraZ);
    return {
      node,
      screenX: viewport.width * 0.5 + x1 * scale,
      screenY: viewport.height * 0.52 + y2 * scale,
      screenRadius: node.radius * Math.sqrt(spread) * scale,
      depth: z2,
    };
  });

  // Back-to-front ordering so nearer nodes paint over deeper ones.
  projected.sort((a, b) => b.depth - a.depth);
  return projected;
}

export function hitTestNode(
  projected: readonly ProjectedNode[],
  x: number,
  y: number,
  pad = 16,
): TopologyNode | null {
  for (let i = projected.length - 1; i >= 0; i -= 1) {
    const entry = projected[i];
    if (!entry) {
      continue;
    }
    const dist = Math.hypot(x - entry.screenX, y - entry.screenY);
    if (dist <= entry.screenRadius + pad) {
      return entry.node;
    }
  }
  return null;
}
