import { describe, expect, it } from 'vitest';
import { seeded } from './artKit';
import { createDelamainScene } from './delamainScene';
import { createGptScene } from './gptScene';
import { createKnodeHubScene } from './knodeHubScene';
import { createLstmScene } from './lstmScene';
import { createMemVizScene } from './memVizScene';
import { createMicroBenchScene } from './microBenchScene';
import { createMiniCpuScene, createSortMachine, stepSortMachine } from './miniCpuScene';
import { createPipelineCityScene } from './pipelineCityScene';
import { createPtcgLabScene, dealOpeningHand, isMulligan } from './ptcgLabScene';
import { createPtcgVisionScene } from './ptcgVisionScene';
import { createDemoRegistry } from './registry';
import { createRobotScene } from './robotScene';
import {
  ROB_SIZE,
  type Schedule,
  WIDTH,
  createRustCpuScene,
  createSchedule,
  stepSchedule,
} from './rustCpuScene';
import { createSpriteGenScene } from './spriteGenScene';
import type { DemoFactory } from './surface';
import { createTakoScene } from './takoScene';
import { createUnetScene } from './unetScene';
import { createXdpScene } from './xdpScene';

/** Instruction 0 takes the long track; everything after it is quick. */
function slowHead(id: number): number {
  return id === 0 ? 2 : id % 2;
}

const SCENES: readonly DemoFactory[] = [
  createGptScene,
  createSpriteGenScene,
  createUnetScene,
  createLstmScene,
  createRustCpuScene,
  createMicroBenchScene,
  createXdpScene,
  createPtcgLabScene,
  createTakoScene,
  createKnodeHubScene,
  createMiniCpuScene,
  createMemVizScene,
  createPtcgVisionScene,
  createDelamainScene,
  createPipelineCityScene,
  createRobotScene,
];

describe('card art scenes and registry', () => {
  it('builds every scene and takes pointers, clicks and both moves without a 2D context', () => {
    for (const factory of SCENES) {
      const surface = factory();
      surface.update(120);
      surface.pointer(200, 140, 'move');
      surface.triggerMove?.(0);
      surface.update(340);
      surface.triggerMove?.(1);
      surface.update(720);
      surface.pointer(200, 140, 'click');
      // A long gap, as when the art is held still and woken again
      surface.update(9000);
      surface.pointer(0, 0, 'leave');
      surface.dispose();
    }
  });

  it('runs the MiniCPU sorting program until its memory is in order', () => {
    const machine = createSortMachine([5, 2, 7, 1, 6, 3, 4]);
    let steps = 0;
    while (!machine.done && steps < 2000) {
      stepSortMachine(machine);
      steps += 1;
    }
    expect(machine.done).toBe(true);
    expect(machine.memory).toEqual([1, 2, 3, 4, 5, 6, 7]);
  });

  it('deals seven cards of a sixty-card deck and mulligans about one hand in five', () => {
    const random = seeded(7);
    const hands = 4000;
    let mulligans = 0;
    for (let hand = 0; hand < hands; hand += 1) {
      const dealt = dealOpeningHand(random);
      expect(dealt).toHaveLength(7);
      if (isMulligan(dealt)) {
        mulligans += 1;
      }
    }
    // Twelve creatures in sixty cards: C(48,7) / C(60,7) = 19.06%
    expect(mulligans / hands).toBeGreaterThan(0.17);
    expect(mulligans / hands).toBeLessThan(0.21);
  });

  it('runs instructions out of order and still commits them in program order', () => {
    let state: Schedule = createSchedule();
    let waitedBehindHead = false;
    for (let cycle = 0; cycle < 40; cycle += 1) {
      const next = stepSchedule(state, slowHead);
      expect(next.cycle).toBe(state.cycle + 1);
      expect(next.rob.length).toBeLessThanOrEqual(ROB_SIZE);
      expect(next.retired - state.retired).toBeLessThanOrEqual(WIDTH);
      expect(next.next - state.next).toBeLessThanOrEqual(WIDTH);
      // The reorder buffer always holds exactly the ids retired..next-1, oldest first
      expect(next.rob.map((slot) => slot.id)).toEqual(
        Array.from({ length: next.next - next.retired }, (_, index) => next.retired + index),
      );
      if (next.rob[0]?.done === false && next.rob.some((slot) => slot.done)) {
        waitedBehindHead = true;
      }
      state = next;
    }
    expect(waitedBehindHead).toBe(true);
    expect(state.retired).toBeGreaterThan(20);
  });

  it('mounts a surface canvas for a registered demo and a placeholder for an unknown one', () => {
    const registry = createDemoRegistry();
    registry.register('gpt-attention', createGptScene);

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
