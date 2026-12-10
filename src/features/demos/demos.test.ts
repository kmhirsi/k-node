import { describe, expect, it } from 'vitest';
import { createOgjTakoSurface, createPtcgLabSurface } from './commonFunDemos';
import {
  createLstmForecastSurface,
  createSpriteGenSurface,
  createUnetSegSurface,
} from './commonMlDemos';
import {
  createMicroBenchSurface,
  createRustCpuSimSurface,
  createXdpFilterSurface,
} from './commonSystemsDemos';
import { createDelamainPipelineSurface } from './delamainPipeline';
import { computeAttentionArcs, createGptAttentionSurface } from './gptAttention';
import { createKnodeHubSurface } from './knodeHubDemo';
import { createMakeRobotSurface, stepRobotArena } from './makeRobotArena';
import { createMemvizEbpfSurface } from './memvizEbpf';
import { createMinicpuSurface } from './minicpuDemo';
import { createPipelineCitySurface } from './pipelineCity';
import { computeCardTracking, createPtcgCvSurface } from './ptcgCvScanner';
import { createDemoRegistry } from './registry';
import type { DemoFactory } from './surface';

describe('interactive demos and registry', () => {
  it('computes causal attention arcs strictly up to the active token', () => {
    const arcs = computeAttentionArcs(3);
    expect(arcs).toHaveLength(4);
    expect(arcs.every((a) => a.toIndex <= 3)).toBe(true);
  });

  it('creates all 16 canvas surfaces and handles pointer + move triggers without throwing', () => {
    const factories: readonly DemoFactory[] = [
      createGptAttentionSurface,
      createSpriteGenSurface,
      createUnetSegSurface,
      createLstmForecastSurface,
      createRustCpuSimSurface,
      createMicroBenchSurface,
      createXdpFilterSurface,
      createPtcgLabSurface,
      createOgjTakoSurface,
      createKnodeHubSurface,
      createMinicpuSurface,
      createMemvizEbpfSurface,
      createPtcgCvSurface,
      createDelamainPipelineSurface,
      createPipelineCitySurface,
      createMakeRobotSurface,
    ];

    for (const factory of factories) {
      const surface = factory();
      surface.update(120);
      surface.pointer(200, 140, 'move');
      surface.triggerMove?.(0);
      surface.update(340);
      surface.triggerMove?.(1);
      surface.update(720);
      surface.pointer(200, 140, 'click');
      surface.pointer(0, 0, 'leave');
      surface.dispose();
    }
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
