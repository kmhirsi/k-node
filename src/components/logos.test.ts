import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { SERVICE_LOGO_PATHS } from './logos';

describe('service logos', () => {
  // These are drawn onto canvases (the Node Topology, the card faces). An SVG that only has a
  // viewBox has no size of its own, and Firefox then draws it into a canvas at half its width.
  it('declare their own width and height', () => {
    for (const path of Object.values(SERVICE_LOGO_PATHS)) {
      const root = /<svg\b[^>]*>/.exec(readFileSync(`public${path}`, 'utf8'))?.[0] ?? '';
      expect(root, path).toMatch(/\swidth="[\d.]+(px)?"/);
      expect(root, path).toMatch(/\sheight="[\d.]+(px)?"/);
    }
  });
});
