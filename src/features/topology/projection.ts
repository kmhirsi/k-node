export interface SpatialNode {
  readonly id: string;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly radius: number;
}

export interface ViewportSize {
  readonly width: number;
  readonly height: number;
}

export interface OrbitRotation {
  readonly yaw: number;
  readonly pitch: number;
}

export interface ProjectedNode<T extends SpatialNode = SpatialNode> {
  readonly node: T;
  readonly screenX: number;
  readonly screenY: number;
  readonly screenRadius: number;
  readonly depth: number;
}

export function projectTopology<T extends SpatialNode>(
  nodes: readonly T[],
  viewport: ViewportSize,
  rotation: OrbitRotation,
): Array<ProjectedNode<T>> {
  const cosY = Math.cos(rotation.yaw);
  const sinY = Math.sin(rotation.yaw);
  const cosX = Math.cos(rotation.pitch);
  const sinX = Math.sin(rotation.pitch);

  // Dynamically scale the 3D scene so the full labyrinth breathes from phones to 4K monitors.
  const fitRatio = Math.min(viewport.width / 500, viewport.height / 320);
  const spread = Math.max(0.68, Math.min(1.85, fitRatio));
  const fov = 560 * spread;
  const cameraZ = 220 * spread;

  const projected: Array<ProjectedNode<T>> = nodes.map((node) => {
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

export function hitTestNode<T extends SpatialNode>(
  projected: readonly ProjectedNode<T>[],
  x: number,
  y: number,
  pad: number | ((node: T) => number) = 14,
): T | null {
  for (let i = projected.length - 1; i >= 0; i -= 1) {
    const entry = projected[i];
    if (!entry) {
      continue;
    }
    const extraPad = typeof pad === 'function' ? pad(entry.node) : pad;
    const dist = Math.hypot(x - entry.screenX, y - entry.screenY);
    if (dist <= entry.screenRadius + extraPad) {
      return entry.node;
    }
  }
  return null;
}
