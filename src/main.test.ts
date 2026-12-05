import { afterEach, describe, expect, it } from 'vitest';
import {
  CV_DATA,
  SITE_PROFILE,
  TOPOLOGY_EDGES,
  TOPOLOGY_NODES,
  type CvData,
  type ProjectCardData,
  type TopologyEdge,
  type TopologyNode,
} from './data/site';
import { mountApp } from './main';

function assertNoPiiOrConfidentialData(text: string): void {
  expect(text).not.toMatch(/\btel:/i);
  expect(text).not.toMatch(/\+41[\s.-]?\d{2}[\s.-]?\d{3}/);
  expect(text).not.toMatch(/\b0\d{2}[\s.-]\d{3}[\s.-]\d{2}[\s.-]\d{2}\b/);
  expect(text).not.toMatch(/\b(?:rue|avenue|chemin|route|strasse)\s+[a-z\u00C0-\u024F\s'-]+\d+/i);
  expect(text).not.toMatch(/\.pdf\b/i);
  expect(text).not.toMatch(/\b(?:date of birth|nationality\s*:|\d{2}\s+years?\s+old)\b/i);
  expect(text).not.toMatch(/\blogitech\b/i);
  expect(text).not.toMatch(/\b(?:nda-restricted|internal\s+only)\b/i);
}

function normalizeHref(href: string): string {
  try {
    return decodeURI(href);
  } catch {
    return href;
  }
}

describe('mountApp — 3-segment obsidian shell', () => {
  const cleanups: Array<() => void> = [];

  function mountShell(): { container: HTMLElement; cleanup: unknown } {
    const container = document.createElement('div');
    container.id = 'app';
    document.body.append(container);

    const cleanup: unknown = mountApp(container);
    cleanups.push(() => {
      if (typeof cleanup === 'function') {
        (cleanup as () => void)();
      }
      container.remove();
    });

    return { container, cleanup };
  }

  afterEach(() => {
    while (cleanups.length > 0) {
      const dispose = cleanups.pop();
      dispose?.();
    }
  });

  it('mounts the identity header and three labeled sections (#corner, #projects, #cv)', () => {
    const { container } = mountShell();

    expect(container.textContent).toContain("Khalil M'Hirsi");
    expect(container.textContent).toContain('k-node.ch');

    const corner = container.querySelector('#corner');
    const projects = container.querySelector('#projects');
    const cv = container.querySelector('#cv');

    expect(corner).not.toBeNull();
    expect(projects).not.toBeNull();
    expect(cv).not.toBeNull();

    const fullText = container.textContent ?? '';
    expect(fullText).toMatch(/01/);
    expect(fullText).toMatch(/my corner/i);
    expect(fullText).toMatch(/02/);
    expect(fullText).toMatch(/projects/i);
    expect(fullText).toMatch(/03/);
    expect(fullText).toMatch(/\bcv\b/i);
  });

  it('renders top navigation linking to #corner, #projects, and #cv', () => {
    const { container } = mountShell();
    const nav = container.querySelector('nav');

    expect(nav).not.toBeNull();

    const cornerLinks = Array.from(
      nav?.querySelectorAll<HTMLAnchorElement>('a[href="#corner"]') ?? [],
    );
    const projectsLinks = Array.from(
      nav?.querySelectorAll<HTMLAnchorElement>('a[href="#projects"]') ?? [],
    );
    const cvLinks = Array.from(nav?.querySelectorAll<HTMLAnchorElement>('a[href="#cv"]') ?? []);

    expect(cornerLinks.some((link) => /my corner/i.test(link.textContent ?? ''))).toBe(true);
    expect(projectsLinks.some((link) => /projects/i.test(link.textContent ?? ''))).toBe(true);
    expect(cvLinks.some((link) => /\bcv\b/i.test(link.textContent ?? ''))).toBe(true);
  });

  it('returns a working cleanup function and handles scroll events cleanly', () => {
    const { cleanup } = mountShell();

    expect(typeof cleanup).toBe('function');

    expect(() => {
      window.dispatchEvent(new Event('scroll'));
    }).not.toThrow();

    expect(() => {
      (cleanup as () => void)();
    }).not.toThrow();

    expect(() => {
      window.dispatchEvent(new Event('scroll'));
    }).not.toThrow();
  });

  it('renders required external profile links and a Request CV mailto action', () => {
    const { container } = mountShell();
    const anchors = Array.from(container.querySelectorAll<HTMLAnchorElement>('a[href]'));
    const hrefs = anchors.map((a) => normalizeHref(a.getAttribute('href') ?? ''));

    expect(hrefs).toContain('https://github.com/kmhirsi');
    expect(hrefs).toContain("https://linkedin.com/in/m'hirsi-khalil");
    expect(hrefs.some((href) => href.startsWith('mailto:khalil.mhirsi@hotmail.com'))).toBe(true);

    const requestCvAction = anchors.find((a) =>
      /request(?:\s+full)?\s+cv/i.test(a.textContent ?? ''),
    );
    expect(requestCvAction).toBeDefined();
    expect(requestCvAction?.getAttribute('href') ?? '').toMatch(
      /^mailto:khalil\.mhirsi@hotmail\.com/i,
    );
  });

  it('contains zero personal PII, raw CV PDFs, or confidential employer details in rendered markup', () => {
    const { container } = mountShell();

    assertNoPiiOrConfidentialData(container.innerHTML);
    assertNoPiiOrConfidentialData(container.textContent ?? '');
  });
});

describe('src/data/site.ts — NDA-safe portfolio data layer', () => {
  it('exports SITE_PROFILE, TOPOLOGY_NODES, TOPOLOGY_EDGES, and CV_DATA with expected types', () => {
    const nodes: readonly TopologyNode[] = TOPOLOGY_NODES;
    const edges: readonly TopologyEdge[] = TOPOLOGY_EDGES;
    const cv: CvData = CV_DATA;
    const sampleCardShape: Pick<ProjectCardData, 'id' | 'title'> = {
      id: 'sample',
      title: 'Sample',
    };

    expect(SITE_PROFILE).toBeTypeOf('object');
    expect(SITE_PROFILE).not.toBeNull();

    expect(Array.isArray(nodes)).toBe(true);
    expect(nodes.length).toBeGreaterThan(0);

    expect(Array.isArray(edges)).toBe(true);
    expect(edges.length).toBeGreaterThan(0);

    expect(cv).toBeTypeOf('object');
    expect(cv).not.toBeNull();
    expect(sampleCardShape.id).toBe('sample');
  });

  it('keeps exported data free of PII, raw CV PDFs, and confidential employer details', () => {
    const serialized = JSON.stringify({
      SITE_PROFILE,
      TOPOLOGY_NODES,
      TOPOLOGY_EDGES,
      CV_DATA,
    });

    assertNoPiiOrConfidentialData(serialized);
    expect(serialized).toContain('https://github.com/kmhirsi');
    expect(serialized).toContain('khalil.mhirsi@hotmail.com');
    expect(normalizeHref(serialized)).toContain("https://linkedin.com/in/m'hirsi-khalil");
  });
});
