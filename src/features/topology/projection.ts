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

/**
 * Optional framing of the projected scene. Omitted fields keep the classic centred framing, so
 * callers that do not care (and the unit tests) get the same picture as before.
 */
export interface ProjectionView {
  /** Horizontal position of the scene centre, as a fraction of the viewport width. */
  readonly centerX?: number;
  /** Vertical position of the scene centre, as a fraction of the viewport height. */
  readonly centerY?: number;
  /** Magnification applied on top of the viewport fit. */
  readonly zoom?: number;
  /**
   * Turns the picture a quarter turn so the scene's long axis runs down the screen instead of
   * across it. Used on phones, where the canvas is taller than it is wide.
   */
  readonly portrait?: boolean;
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
  view: ProjectionView = {},
): Array<ProjectedNode<T>> {
  const cosY = Math.cos(rotation.yaw);
  const sinY = Math.sin(rotation.yaw);
  const cosX = Math.cos(rotation.pitch);
  const sinX = Math.sin(rotation.pitch);

  // Dynamically scale the 3D scene so the full labyrinth breathes from phones to 4K monitors.
  const fitRatio = Math.min(viewport.width / 500, viewport.height / 320);
  const spread = Math.max(0.68, Math.min(1.85, fitRatio)) * (view.zoom ?? 1);
  const originX = viewport.width * (view.centerX ?? 0.5);
  const originY = viewport.height * (view.centerY ?? 0.52);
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
      screenX: originX + (view.portrait ? -y2 : x1) * scale,
      screenY: originY + (view.portrait ? x1 : y2) * scale,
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
