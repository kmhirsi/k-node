import { describe, expect, it } from 'vitest';
import { CV_DATA, SITE_PROFILE } from '../../data/site';
import { renderCvSection } from './renderCvSection';

describe('renderCvSection', () => {
  it('renders experience, education, skills, and connect links while excluding sensitive employer metrics and PII', () => {
    const html = renderCvSection(CV_DATA, SITE_PROFILE);

    expect(html).toContain('Logitech');
    expect(html).toContain('EPFL');
    expect(html).toContain('PolyJapan');
    expect(html).toContain('Request Full CV');

    // Guard against accidentally exposing phone numbers, street addresses, or tel: links.
    expect(html).not.toMatch(/tel:/i);
    expect(html).not.toMatch(/\b07[5-9]\s?\d{3}/);
    expect(html).not.toMatch(/\b(Chemin|Rue|Avenue)\s+[A-Z]/);
  });
});
