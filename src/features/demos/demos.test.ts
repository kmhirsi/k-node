import { describe, expect, it } from 'vitest';
import { createDelamainPipelineSurface } from './delamainPipeline';
import { computeAttentionArcs, createGptAttentionSurface } from './gptAttention';
import { createMakeRobotSurface, stepRobotArena } from './makeRobotArena';
import { computeCardTracking, createPtcgCvSurface } from './ptcgCvScanner';
import { createDemoRegistry } from './registry';

describe('interactive demos and registry', () => {
  it('computes causal attention arcs strictly up to the active token', () => {
    const arcs = computeAttentionArcs(3);
    expect(arcs).toHaveLength(4);
    expect(arcs.every((a) => a.toIndex <= 3)).toBe(true);
  });

  it('creates canvas surfaces that accept pointer input and move triggers without throwing', () => {
    const attention = createGptAttentionSurface();
    attention.pointer(120, 290, 'move');
    attention.triggerMove?.(0);
    attention.update(180);
    attention.triggerMove?.(1);
    attention.update(950);
    attention.pointer(0, 0, 'leave');
    attention.dispose();

    const scanner = createPtcgCvSurface();
    scanner.pointer(200, 140, 'move');
    scanner.triggerMove?.(0);
    scanner.update(200);
    scanner.triggerMove?.(1);
    scanner.update(600);
    scanner.pointer(600, 300, 'click');
    scanner.dispose();

    const robot = createMakeRobotSurface();
    robot.update(120);
    robot.triggerMove?.(0);
    robot.update(260);
    robot.triggerMove?.(1);
    robot.update(480);
    robot.pointer(180, 150, 'click');
    robot.dispose();

    const delamain = createDelamainPipelineSurface();
    delamain.update(120);
    delamain.triggerMove?.(0);
    delamain.update(320);
    delamain.pointer(100, 120, 'click');
    delamain.triggerMove?.(1);
    delamain.update(640);
    delamain.pointer(80, 120, 'click');
    delamain.dispose();
  });

  it('clamps CV card tracking coordinates and steps the autonomous robot to collect a brick', () => {
    const tracked = computeCardTracking(999, -20);
    expect(tracked.x).toBe(400);
    expect(tracked.y).toBe(38);
    expect(tracked.confidence).toBeGreaterThan(90);

    const next = stepRobotArena(
      {
        botX: 100,
        botY: 50,
        angle: 0,
        bricks: [{ x: 103, y: 50, color: '#ef4444' }],
        collected: 0,
      },
      2,
    );
    expect(next.collected).toBe(1);
    expect(next.bricks).toHaveLength(0);
  });

  it('mounts a surface canvas for a registered demo and a placeholder for an unknown one', () => {
    const registry = createDemoRegistry();
    registry.register('gpt-attention', createGptAttentionSurface);

    const host = document.createElement('div');
    const cleanup = registry.mount('gpt-attention', host);
    expect(host.querySelector('canvas')).not.toBeNull();
    cleanup();

    const missing = document.createElement('div');
    const cleanupMissing = registry.mount('unknown-demo', missing);
    expect(missing.textContent).toContain('unknown-demo');
    cleanupMissing();
  });
});
