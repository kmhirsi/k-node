import type { TopologyNode } from '../../data/site';

export interface ProjectedNode {
  readonly node: TopologyNode;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly scale: number;
  readonly radius: number;
}

const CAMERA_DISTANCE = 5.5;
const MIN_CAMERA_DENOM = 0.5;
const SPREAD_RATIO = 0.22;
const EDGE_NODE_BASE_RADIUS = 14;
const DEFAULT_NODE_BASE_RADIUS = 11;
const MIN_NODE_RADIUS = 6;
const DEFAULT_HIT_PAD = 8;

export function projectTopology(
  nodes: readonly TopologyNode[],
  viewport: { width: number; height: number },
  rotation: { yaw: number; pitch: number },
): ProjectedNode[] {
  const cosY = Math.cos(rotation.yaw);
  const sinY = Math.sin(rotation.yaw);
  const cosP = Math.cos(rotation.pitch);
  const sinP = Math.sin(rotation.pitch);

  const centerX = viewport.width * 0.5;
  const centerY = viewport.height * 0.5;
  const baseSpread = Math.min(viewport.width, viewport.height) * SPREAD_RATIO;

  const projected: ProjectedNode[] = nodes.map((node) => {
    const [px, py, pz] = node.position;

    // Rotate around Y axis (yaw)
    const x1 = px * cosY - pz * sinY;
    const z1 = px * sinY + pz * cosY;

    // Rotate around X axis (pitch)
    const y2 = py * cosP - z1 * sinP;
    const z2 = py * sinP + z1 * cosP;

    const denom = Math.max(MIN_CAMERA_DENOM, CAMERA_DISTANCE - z2);
    const scale = CAMERA_DISTANCE / denom;

    const x = centerX + x1 * baseSpread * scale;
    const y = centerY - y2 * baseSpread * scale;
    const baseRadius = node.kind === 'edge' ? EDGE_NODE_BASE_RADIUS : DEFAULT_NODE_BASE_RADIUS;
    const radius = Math.max(MIN_NODE_RADIUS, baseRadius * scale);

    return {
      node,
      x,
      y,
      z: z2,
      scale,
      radius,
    };
  });

  // Painter's algorithm: farthest (smallest z) first, closest (largest z) last
  projected.sort((a, b) => a.z - b.z || a.node.id.localeCompare(b.node.id));
  return projected;
}

export function hitTestNode(
  projected: readonly ProjectedNode[],
  x: number,
  y: number,
  pad = DEFAULT_HIT_PAD,
): TopologyNode | null {
  const effectivePad = Math.max(0, pad);
  let best: { item: ProjectedNode; distSq: number } | null = null;

  for (const item of projected) {
    const dx = x - item.x;
    const dy = y - item.y;
    const distSq = dx * dx + dy * dy;
    const hitRadius = item.radius + effectivePad;

    if (distSq > hitRadius * hitRadius) {
      continue;
    }

    if (best === null || item.z > best.item.z || (item.z === best.item.z && distSq < best.distSq)) {
      best = { item, distSq };
    }
  }

  return best ? best.item.node : null;
}
