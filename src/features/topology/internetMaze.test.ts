import { describe, expect, it } from 'vitest';
import { TOPOLOGY_EDGES, TOPOLOGY_NODES } from '../../data/site';
import {
  VISITOR_ORIGINS,
  buildInternetMaze,
  detectOriginIndexFromTimeZone,
  solveMazeRoute,
} from './internetMaze';

describe('internet maze model', () => {
  it('builds a dense deterministic labyrinth connecting visitor origin to k-node and its 3 public apps', () => {
    const mazeA = buildInternetMaze(TOPOLOGY_NODES, TOPOLOGY_EDGES, 0);
    const mazeB = buildInternetMaze(TOPOLOGY_NODES, TOPOLOGY_EDGES, 0);

    expect(mazeA.nodes.length).toBeGreaterThan(70);
    expect(mazeA.edges.length).toBeGreaterThan(100);
    expect(mazeA.nodes.map((n) => n.id)).toEqual(mazeB.nodes.map((n) => n.id));
    expect(mazeA.byId.get('you')?.kind).toBe('you');
    expect(mazeA.byId.get('core')?.kind).toBe('core');

    const apps = mazeA.nodes.filter((n) => n.kind === 'app').map((n) => n.id);
    expect(apps).toEqual(['ptcg', 'budget', 'pipelinecity']);
  });

  it('navigates a multi-hop route through the labyrinth and records dead-end exploration probes', () => {
    for (let i = 0; i < VISITOR_ORIGINS.length; i += 1) {
      const maze = buildInternetMaze(TOPOLOGY_NODES, TOPOLOGY_EDGES, i);
      const solution = solveMazeRoute(maze, 'core');

      expect(solution.path[0]).toBe('you');
      expect(solution.path[solution.path.length - 1]).toBe('core');
      // Multi-hop labyrinth path (never a trivial 1-hop direct shortcut).
      expect(solution.path.length).toBeGreaterThanOrEqual(4);
      expect(solution.exploredEdges.length).toBeGreaterThan(solution.path.length);
    }
  });

  it('extends the solved route cleanly into a public app leaf and reroutes around simulated hop outages', () => {
    const maze = buildInternetMaze(TOPOLOGY_NODES, TOPOLOGY_EDGES, 0);
    const initial = solveMazeRoute(maze, 'pipelinecity');

    expect(initial.path[0]).toBe('you');
    expect(initial.path[initial.path.length - 2]).toBe('core');
    expect(initial.path[initial.path.length - 1]).toBe('pipelinecity');

    const midHop = initial.path[2];
    expect(midHop).toBeDefined();
    if (midHop) {
      const rerouted = solveMazeRoute(maze, 'pipelinecity', new Set([midHop]));
      expect(rerouted.path[0]).toBe('you');
      expect(rerouted.path[rerouted.path.length - 1]).toBe('pipelinecity');
      expect(rerouted.path).not.toContain(midHop);
    }
  });

  it('maps browser time zones to coarse visitor origins without network lookups', () => {
    expect(detectOriginIndexFromTimeZone('Europe/Zurich')).toBe(0);
    expect(detectOriginIndexFromTimeZone('Europe/Berlin')).toBe(1);
    expect(detectOriginIndexFromTimeZone('America/New_York')).toBe(2);
    expect(detectOriginIndexFromTimeZone('Asia/Tokyo')).toBe(3);
    expect(detectOriginIndexFromTimeZone(undefined)).toBe(0);
  });
});
