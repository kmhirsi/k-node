import type { ServiceIconId } from '../../components/logos';
import type { TopologyEdge, TopologyNode } from '../../data/site';
import type { SpatialNode } from './projection';

type MazeNodeKind = 'you' | 'cloud' | 'core' | 'app' | 'deck';

/** Id of the Project Deck leaf: the booster section of this page, served by the core like an app. */
const DECK_NODE_ID = 'deck';

export interface VisitorOrigin {
  readonly code: string;
  readonly label: string;
  readonly place: string;
  readonly baseRttMs: number;
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

export interface MazeNode extends SpatialNode {
  readonly kind: MazeNodeKind;
  readonly label: string;
  readonly badge: string;
  readonly title: string;
  readonly description: string;
  readonly statusNote: string;
  readonly icon?: ServiceIconId;
  readonly publicUrl?: string;
  readonly publicLabel?: string;
}

interface MazeEdge {
  readonly key: string;
  readonly a: string;
  readonly b: string;
  readonly weight: number;
  readonly isPublicLeaf: boolean;
}

export interface ExploredHop {
  readonly key: string;
  readonly from: string;
  readonly to: string;
}

export interface MazeGraph {
  readonly nodes: readonly MazeNode[];
  readonly edges: readonly MazeEdge[];
  readonly byId: ReadonlyMap<string, MazeNode>;
  readonly edgeByKey: ReadonlyMap<string, MazeEdge>;
  readonly origin: VisitorOrigin;
}

export interface MazeSolution {
  readonly path: readonly string[];
  readonly exploredEdges: readonly ExploredHop[];
  readonly clearedOutages: boolean;
}

export const VISITOR_ORIGINS: readonly VisitorOrigin[] = [
  {
    code: 'CH',
    label: 'you (CH)',
    place: 'Switzerland · Regional ISP Edge',
    baseRttMs: 11,
    x: -186,
    y: 22,
    z: 62,
  },
  {
    code: 'EU',
    label: 'you (EU)',
    place: 'Central Europe · Peering Edge',
    baseRttMs: 24,
    x: -170,
    y: -84,
    z: -74,
  },
  {
    code: 'US',
    label: 'you (US)',
    place: 'North America · Transatlantic Edge',
    baseRttMs: 92,
    x: -194,
    y: 72,
    z: -84,
  },
  {
    code: 'APAC',
    label: 'you (APAC)',
    place: 'Asia-Pacific · Pacific Edge',
    baseRttMs: 174,
    x: -162,
    y: -64,
    z: 108,
  },
];

const TRANSIT_PREFIXES: readonly string[] = [
  'ix-zrh',
  'de-cix',
  'ams-ix',
  'linx',
  'par-ix',
  'ix-gva',
  'ix-mil',
  'ix-vie',
  'as3303',
  'as6939',
  'as1299',
  'as2914',
  'as174',
  'as6453',
  'as3257',
  'as3356',
  'eu-core',
  'ch-edge',
  'fr-core',
  'nl-ring',
  'uk-gw',
  'us-east',
  'atl-hop',
  'pac-gw',
  'bgp-01',
  'bgp-04',
  'bgp-09',
  'bgp-12',
  'ix-fra',
  'ix-lon',
  'ix-nyc',
  'ix-tyo',
  'rt-02',
  'rt-07',
  'rt-11',
  'rt-19',
  'pe-03',
  'pe-08',
  'pe-14',
  'pe-22',
];

function edgeKey(a: string, b: string): string {
  return a < b ? `${a}|${b}` : `${b}|${a}`;
}

export function detectOriginIndexFromTimeZone(timeZone: string | undefined): number {
  if (!timeZone) {
    return 0;
  }
  const tz = timeZone.toLowerCase();
  if (tz.includes('zurich') || tz.includes('geneva')) {
    return 0;
  }
  if (tz.startsWith('europe/') || tz.startsWith('africa/')) {
    return 1;
  }
  if (tz.startsWith('america/') || tz.startsWith('atlantic/')) {
    return 2;
  }
  if (tz.startsWith('asia/') || tz.startsWith('australia/') || tz.startsWith('pacific/')) {
    return 3;
  }
  return 0;
}

function createPrng(initialSeed: number): () => number {
  let state = initialSeed;
  return () => {
    state = (state * 16807) % 2147483647;
    return (state - 1) / 2147483646;
  };
}

function toMazeNode(node: TopologyNode): MazeNode {
  const base: MazeNode = {
    id: node.id,
    kind: node.id === 'core' ? 'core' : 'app',
    label: node.label,
    x: node.x,
    y: node.y,
    z: node.z,
    radius: node.radius,
    badge: node.badge,
    title: node.title,
    description: node.description,
    statusNote: node.statusNote,
    icon: node.icon,
  };
  if (node.publicUrl !== undefined && node.publicLabel !== undefined) {
    return {
      ...base,
      publicUrl: node.publicUrl,
      publicLabel: node.publicLabel,
    };
  }
  return base;
}

export function buildInternetMaze(
  publicNodes: readonly TopologyNode[],
  publicEdges: readonly TopologyEdge[],
  originIndex = 0,
  cloudCount = 104,
): MazeGraph {
  const safeOriginIndex =
    ((originIndex % VISITOR_ORIGINS.length) + VISITOR_ORIGINS.length) % VISITOR_ORIGINS.length;
  const origin = VISITOR_ORIGINS[safeOriginIndex] ?? VISITOR_ORIGINS[0];
  if (!origin) {
    throw new Error('VISITOR_ORIGINS must not be empty');
  }

  const rand = createPrng(8317);
  const nodes: MazeNode[] = publicNodes.map(toMazeNode);

  nodes.push({
    id: 'you',
    kind: 'you',
    label: origin.label,
    x: origin.x,
    y: origin.y,
    z: origin.z,
    radius: 14,
    badge: 'VISITOR // ORIGIN',
    title: `Your Browser Node — ${origin.place}`,
    description:
      'Simulated internet entry point navigating the surrounding mesh to reach k-node.ch and its public apps.',
    statusNote: 'Click to re-navigate maze',
  });

  // The Project Deck is not a separate host: it is the booster section further down this page.
  // It hangs off the core like the public apps so the route can visibly end in the deck.
  nodes.push({
    id: DECK_NODE_ID,
    kind: 'deck',
    label: 'project deck',
    x: 138,
    y: 88,
    z: 44,
    radius: 15,
    badge: 'PROJECT DECK',
    title: 'Project Deck — sealed boosters, served from this page',
    description:
      'Sixteen project cards with live demos, dealt four to a pack. Rip one open in the next section and the pulls are logged here.',
    statusNote: 'Scroll to open a pack',
  });

  // Populate dense 3D internet labyrinth with organic routing corridors and pockets.
  for (let i = 0; i < cloudCount; i += 1) {
    let px = 0;
    let py = 0;
    let pz = 0;
    let placed = false;

    for (let attempt = 0; attempt < 60; attempt += 1) {
      const u = rand() * 2 - 1;
      const v = rand() * 2 - 1;
      const w = rand() * 2 - 1;
      if (u * u * 0.72 + v * v + w * w > 1.18) {
        continue;
      }

      px = u * 212;
      py = v * 110;
      pz = w * 144;

      // Carve two interior routing voids so paths weave organically in 3D like a maze.
      const voidA = Math.hypot(px + 28, py - 20, pz - 16);
      const voidB = Math.hypot(px - 36, py + 24, pz + 20);
      if (voidA < 34 || voidB < 32) {
        continue;
      }

      let ok = true;
      for (const existing of nodes) {
        const minGap = existing.kind === 'cloud' ? 30 : 40;
        if (Math.hypot(existing.x - px, existing.y - py, existing.z - pz) < minGap) {
          ok = false;
          break;
        }
      }
      if (ok) {
        placed = true;
        break;
      }
    }

    if (!placed) {
      continue;
    }

    const prefix = TRANSIT_PREFIXES[i % TRANSIT_PREFIXES.length] ?? 'as-hop';
    const label = i >= TRANSIT_PREFIXES.length ? `${prefix}-${i % 9}` : prefix;
    nodes.push({
      id: `net-${i}`,
      kind: 'cloud',
      label,
      x: px,
      y: py,
      z: pz,
      radius: 3.1 + rand() * 1.3,
      badge: 'INTERNET TRANSIT',
      title: `${label} — Autonomous Transit Node`,
      description:
        'Part of the surrounding internet mesh. Click any glowing hop on the active path to simulate a node outage and force a live reroute.',
      statusNote: 'Transit Router',
    });
  }

  const byId = new Map<string, MazeNode>();
  for (const node of nodes) {
    byId.set(node.id, node);
  }

  const edgeMap = new Map<string, MazeEdge>();
  const addEdge = (a: string, b: string, isPublicLeaf: boolean): void => {
    if (a === b) {
      return;
    }
    const key = edgeKey(a, b);
    if (edgeMap.has(key)) {
      return;
    }
    const na = byId.get(a);
    const nb = byId.get(b);
    if (!na || !nb) {
      return;
    }
    const dist = Math.hypot(na.x - nb.x, na.y - nb.y, na.z - nb.z);
    const hash = (a.charCodeAt(a.length - 1) * 17 + b.charCodeAt(b.length - 1) * 31) % 100;
    const jitter = 0.72 + hash / 105;
    edgeMap.set(key, { key, a, b, weight: dist * jitter, isPublicLeaf });
  };

  for (const [a, b] of publicEdges) {
    addEdge(a, b, true);
  }
  const coreNode = nodes.find((n) => n.kind === 'core');
  if (coreNode) {
    addEdge(coreNode.id, DECK_NODE_ID, true);
  }

  // Local spatial peering within the internet cloud (no long direct chords from `you` to `core`).
  const meshNodes = nodes.filter((n) => n.kind !== 'app' && n.kind !== 'deck');
  for (const n of meshNodes) {
    const candidates: Array<{ id: string; d: number }> = [];
    for (const m of meshNodes) {
      if (m.id === n.id) {
        continue;
      }
      if ((n.kind === 'you' && m.kind === 'core') || (n.kind === 'core' && m.kind === 'you')) {
        continue;
      }
      candidates.push({ id: m.id, d: Math.hypot(n.x - m.x, n.y - m.y, n.z - m.z) });
    }
    candidates.sort((p, q) => p.d - q.d);

    const maxDegree = n.kind === 'core' ? 4 : 3;
    let added = 0;
    for (const candidate of candidates) {
      if (added >= maxDegree) {
        break;
      }
      if (candidate.d <= 72 || added < 2) {
        addEdge(n.id, candidate.id, false);
        added += 1;
      }
    }
  }

  const edges = Array.from(edgeMap.values());
  return {
    nodes,
    edges,
    byId,
    edgeByKey: edgeMap,
    origin,
  };
}

export function solveMazeRoute(
  maze: MazeGraph,
  targetId: string,
  disabledHops: ReadonlySet<string> = new Set(),
): MazeSolution {
  const adj = new Map<string, Array<{ to: string; w: number; key: string }>>();
  for (const node of maze.nodes) {
    adj.set(node.id, []);
  }
  for (const edge of maze.edges) {
    if (edge.isPublicLeaf) {
      continue;
    }
    if (disabledHops.has(edge.a) || disabledHops.has(edge.b)) {
      continue;
    }
    adj.get(edge.a)?.push({ to: edge.b, w: edge.weight, key: edge.key });
    adj.get(edge.b)?.push({ to: edge.a, w: edge.weight, key: edge.key });
  }

  const dist = new Map<string, number>([['you', 0]]);
  const prev = new Map<string, string>();
  const visited = new Set<string>();
  const exploredEdges: ExploredHop[] = [];

  for (;;) {
    let cur: string | null = null;
    let best = Number.POSITIVE_INFINITY;
    for (const [id, d] of dist.entries()) {
      if (!visited.has(id) && d < best) {
        best = d;
        cur = id;
      }
    }
    if (!cur) {
      break;
    }
    visited.add(cur);
    if (cur === 'core') {
      break;
    }

    const neighbors = adj.get(cur);
    if (!neighbors) {
      continue;
    }
    for (const edge of neighbors) {
      if (visited.has(edge.to)) {
        continue;
      }
      exploredEdges.push({ key: edge.key, from: cur, to: edge.to });
      const alt = best + edge.w + 14;
      if (alt < (dist.get(edge.to) ?? Number.POSITIVE_INFINITY)) {
        dist.set(edge.to, alt);
        prev.set(edge.to, cur);
      }
    }
  }

  const targetNode = maze.byId.get(targetId);
  const appendApp =
    targetNode?.kind === 'app' || targetNode?.kind === 'deck' ? targetNode.id : null;

  if (!prev.has('core')) {
    if (disabledHops.size > 0) {
      const retry = solveMazeRoute(maze, targetId, new Set());
      return {
        path: retry.path,
        exploredEdges: retry.exploredEdges,
        clearedOutages: true,
      };
    }
    return {
      path: appendApp ? ['you', 'core', appendApp] : ['you', 'core'],
      exploredEdges,
      clearedOutages: false,
    };
  }

  const path: string[] = [];
  let cursor: string | undefined = 'core';
  while (cursor !== undefined) {
    path.unshift(cursor);
    cursor = prev.get(cursor);
  }
  if (appendApp) {
    path.push(appendApp);
  }

  return {
    path,
    exploredEdges,
    clearedOutages: false,
  };
}
