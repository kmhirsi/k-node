import { beforeAll, describe, expect, it } from 'vitest';
import { CV_DATA, SITE_PROFILE, type CvData } from '../../data/site';

type RenderCvSectionFn = (cv: CvData) => string;

function renderToElement(html: string): HTMLElement {
  const wrapper = document.createElement('div');
  wrapper.innerHTML = html;
  return wrapper;
}

function normalizeHref(href: string): string {
  try {
    return decodeURI(href);
  } catch {
    return href;
  }
}

function assertNoPiiOrRedactedDetails(text: string): void {
  expect(text).not.toMatch(/\btel:/i);
  expect(text).not.toMatch(/\+41[\s.-]?\d{2}[\s.-]?\d{3}/);
  expect(text).not.toMatch(/\b0\d{2}[\s.-]\d{3}[\s.-]\d{2}[\s.-]\d{2}\b/);
  expect(text).not.toMatch(/\b(?:rue|avenue|chemin|route|strasse)\s+[a-z\u00C0-\u024F\s'-]+\d+/i);
  expect(text).not.toMatch(/\.pdf\b/i);
  expect(text).not.toMatch(/\b(?:date of birth|nationality\s*:|\d{2}\s+years?\s+old)\b/i);
  expect(text).not.toMatch(/\b(?:nda-restricted|internal\s+only|confidential\s+metrics)\b/i);
}

describe('renderCvSection — Segment 03 sanitized CV seam', () => {
  let renderCvSection: RenderCvSectionFn;

  beforeAll(async () => {
    const modulePath: string = './renderCvSection';
    const mod = (await import(/* @vite-ignore */ modulePath)) as {
      renderCvSection?: RenderCvSectionFn;
    };
    expect(mod.renderCvSection).toBeTypeOf('function');
    renderCvSection = mod.renderCvSection as RenderCvSectionFn;
  });

  it('renders summary, NDA-safe notice, and Request Full CV mailto CTA from CV_DATA', () => {
    const html = renderCvSection(CV_DATA);
    const root = renderToElement(html);
    const text = root.textContent ?? '';

    expect(text).toContain(CV_DATA.summary);
    expect(text).toContain(CV_DATA.notice);
    expect(CV_DATA.requestCvLabel).toMatch(/request\s+full\s+cv/i);

    const requestLink = Array.from(root.querySelectorAll<HTMLAnchorElement>('a[href]')).find(
      (anchor) => anchor.getAttribute('href') === CV_DATA.requestCvHref,
    );

    expect(requestLink).toBeDefined();
    expect(requestLink?.textContent ?? '').toContain(CV_DATA.requestCvLabel);
    expect(requestLink?.textContent ?? '').toMatch(/request\s+full\s+cv/i);
    expect(requestLink?.getAttribute('href') ?? '').toMatch(/^mailto:khalil\.mhirsi@hotmail\.com/i);
  });

  it('renders ticket-required Experience entries (Logitech internship, EPFL ServiceNow, EPFL CS-200 TA, PolyJapan IT)', () => {
    const html = renderCvSection(CV_DATA);
    const root = renderToElement(html);
    const text = root.textContent ?? '';

    expect(text).toMatch(/experience/i);
    expect(CV_DATA.experience.length).toBeGreaterThanOrEqual(4);

    for (const item of CV_DATA.experience) {
      expect(text).toContain(item.role);
      expect(text).toContain(item.organization);
      expect(text).toContain(item.period);
      expect(text).toContain(item.scope);
      for (const highlight of item.highlights) {
        expect(text).toContain(highlight);
      }
    }

    const experienceBlob = CV_DATA.experience
      .map((item) => [item.role, item.organization, item.scope, ...item.highlights].join(' '))
      .join('\n');

    expect(experienceBlob).toMatch(/logitech/i);
    expect(experienceBlob).toMatch(/intern/i);
    expect(experienceBlob).toMatch(/servicenow/i);
    expect(experienceBlob).toMatch(/epfl/i);
    expect(experienceBlob).toMatch(/support/i);
    expect(experienceBlob).toMatch(/cs-?200/i);
    expect(experienceBlob).toMatch(/(?:teaching assistant|\bta\b)/i);
    expect(experienceBlob).toMatch(/polyjapan/i);
    expect(experienceBlob).toMatch(/\bit\b/i);
  });

  it('renders EPFL MSc & BSc Education, grouped Technical Skills, and Spoken Languages from CV_DATA', () => {
    const html = renderCvSection(CV_DATA);
    const root = renderToElement(html);
    const text = root.textContent ?? '';

    expect(text).toMatch(/education/i);
    expect(CV_DATA.education.length).toBeGreaterThanOrEqual(2);
    for (const item of CV_DATA.education) {
      expect(text).toContain(item.degree);
      expect(text).toContain(item.institution);
      expect(text).toContain(item.period);
      expect(text).toContain(item.focus);
    }

    const educationBlob = CV_DATA.education
      .map((item) => `${item.degree} ${item.institution} ${item.focus}`)
      .join('\n');
    expect(educationBlob).toMatch(/epfl/i);
    expect(educationBlob).toMatch(/\bm\.?sc\.?\b|\bmaster/i);
    expect(educationBlob).toMatch(/\bb\.?sc\.?\b|\bbachelor/i);

    expect(text).toMatch(/skills/i);
    expect(CV_DATA.skills.length).toBeGreaterThanOrEqual(2);
    for (const group of CV_DATA.skills) {
      expect(text).toContain(group.category);
      for (const skill of group.items) {
        expect(text).toContain(skill);
      }
    }

    expect(text).toMatch(/languages/i);
    expect(CV_DATA.languages.length).toBeGreaterThanOrEqual(2);
    for (const lang of CV_DATA.languages) {
      expect(text).toContain(lang.name);
      expect(text).toContain(lang.level);
    }
  });

  it('renders valid Connect profile links inside the CV section output', () => {
    const html = renderCvSection(CV_DATA);
    const root = renderToElement(html);
    const text = root.textContent ?? '';
    const anchors = Array.from(root.querySelectorAll<HTMLAnchorElement>('a[href]'));
    const hrefs = anchors.map((anchor) => normalizeHref(anchor.getAttribute('href') ?? ''));

    expect(text).toMatch(/connect/i);
    expect(hrefs).toContain(SITE_PROFILE.links.github);
    expect(hrefs).toContain(normalizeHref(SITE_PROFILE.links.linkedin));
    expect(hrefs.some((href) => href.startsWith(SITE_PROFILE.links.email))).toBe(true);

    for (const href of hrefs) {
      expect(href).not.toMatch(/^\s*javascript:/i);
      expect(href).not.toMatch(/\.pdf\b/i);
    }
  });

  it('escapes untrusted HTML while rendering custom CvData entries', () => {
    const sampleCv: CvData = {
      ...CV_DATA,
      summary: 'Systems & applied AI engineer.',
      notice: 'Public-safe summary <script>alert(1)</script>.',
      requestCvLabel: 'Request Full CV',
    };

    const html = renderCvSection(sampleCv);
    const root = renderToElement(html);

    expect(root.querySelector('script')).toBeNull();
    expect(root.textContent ?? '').toContain('<script>alert(1)</script>');
  });

  it('contains zero personal PII or confidential employer details in CV_DATA and rendered markup', () => {
    const html = renderCvSection(CV_DATA);
    const root = renderToElement(html);

    assertNoPiiOrRedactedDetails(JSON.stringify(CV_DATA));
    assertNoPiiOrRedactedDetails(html);
    assertNoPiiOrRedactedDetails(root.textContent ?? '');
  });
});
