import type { CvData } from '../../data/site';

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

/**
 * Render Segment 03 (CV Section) as calm, high-contrast NDA-safe HTML from typed CV data.
 */
export function renderCvSection(cv: CvData): string {
  const experienceItems = cv.experience
    .map((item) => {
      const highlights = item.highlights
        .map(
          (point) => `<li class="text-sm leading-relaxed text-slate-300">${escapeHtml(point)}</li>`,
        )
        .join('');

      return `
        <article class="obsidian-surface rounded-2xl p-5">
          <div class="flex flex-wrap items-baseline justify-between gap-2">
            <h3 class="text-base font-semibold text-white">${escapeHtml(item.role)}</h3>
            <span class="font-mono text-xs text-sky-300">${escapeHtml(item.period)}</span>
          </div>
          <p class="mt-1 text-sm text-slate-400">
            ${escapeHtml(item.organization)} &middot; ${escapeHtml(item.scope)}
          </p>
          <ul class="mt-3 list-disc space-y-1.5 pl-5">
            ${highlights}
          </ul>
        </article>
      `;
    })
    .join('');

  const educationItems = cv.education
    .map(
      (item) => `
        <article class="obsidian-surface rounded-2xl p-5">
          <div class="flex flex-wrap items-baseline justify-between gap-2">
            <h3 class="text-base font-semibold text-white">${escapeHtml(item.degree)}</h3>
            <span class="font-mono text-xs text-sky-300">${escapeHtml(item.period)}</span>
          </div>
          <p class="mt-1 text-sm text-slate-400">${escapeHtml(item.institution)}</p>
          <p class="mt-2 text-sm text-slate-300">${escapeHtml(item.focus)}</p>
        </article>
      `,
    )
    .join('');

  const skillGroups = cv.skills
    .map((group) => {
      const pills = group.items
        .map(
          (skill) =>
            `<span class="rounded-full border border-slate-800 bg-slate-950/80 px-2.5 py-1 font-mono text-xs text-slate-200">${escapeHtml(skill)}</span>`,
        )
        .join('');

      return `
        <div class="obsidian-surface rounded-2xl p-4">
          <h3 class="font-mono text-xs tracking-wider text-sky-300 uppercase">
            ${escapeHtml(group.category)}
          </h3>
          <div class="mt-3 flex flex-wrap gap-2">${pills}</div>
        </div>
      `;
    })
    .join('');

  const languageItems = cv.languages
    .map(
      (lang) => `
        <li class="flex items-center justify-between rounded-xl border border-slate-800/80 bg-slate-950/60 px-4 py-2.5 text-sm">
          <span class="font-medium text-slate-100">${escapeHtml(lang.name)}</span>
          <span class="text-slate-400">${escapeHtml(lang.level)}</span>
        </li>
      `,
    )
    .join('');

  const connectLinks = cv.connect
    .map((link) => {
      const externalAttrs = link.external ? ' target="_blank" rel="noopener noreferrer"' : '';
      return `
        <a
          href="${escapeHtml(link.href)}"${externalAttrs}
          class="rounded-full border border-slate-700/80 bg-slate-900/70 px-4 py-2 text-sm text-slate-100 transition hover:border-sky-400/40 hover:text-sky-200"
        >
          ${escapeHtml(link.label)}
        </a>
      `;
    })
    .join('');

  return `
    <div class="mt-6 space-y-8" data-stage="cv">
      <div class="obsidian-surface flex flex-col justify-between gap-4 rounded-2xl p-5 sm:flex-row sm:items-center sm:p-6">
        <div class="max-w-2xl">
          <p class="text-sm leading-relaxed text-slate-200">${escapeHtml(cv.summary)}</p>
          <p class="mt-2 text-xs text-slate-400">${escapeHtml(cv.notice)}</p>
        </div>
        <a
          href="${escapeHtml(cv.requestCvHref)}"
          class="inline-flex shrink-0 items-center justify-center rounded-full border border-sky-400/40 bg-sky-400/15 px-5 py-2.5 text-sm font-medium text-sky-100 transition hover:bg-sky-400/25"
        >
          ${escapeHtml(cv.requestCvLabel)}
        </a>
      </div>

      <div class="grid gap-6 lg:grid-cols-2">
        <div class="space-y-4">
          <h3 class="font-mono text-xs tracking-wider text-slate-400 uppercase">Experience</h3>
          ${experienceItems}
        </div>
        <div class="space-y-6">
          <div class="space-y-4">
            <h3 class="font-mono text-xs tracking-wider text-slate-400 uppercase">Education</h3>
            ${educationItems}
          </div>
          <div class="space-y-3">
            <h3 class="font-mono text-xs tracking-wider text-slate-400 uppercase">Languages</h3>
            <ul class="space-y-2">${languageItems}</ul>
          </div>
        </div>
      </div>

      <div class="space-y-4">
        <h3 class="font-mono text-xs tracking-wider text-slate-400 uppercase">Skills</h3>
        <div class="grid gap-4 sm:grid-cols-2">${skillGroups}</div>
      </div>

      <div class="obsidian-surface flex flex-col justify-between gap-4 rounded-2xl p-5 sm:flex-row sm:items-center">
        <div>
          <h3 class="font-mono text-xs tracking-wider text-slate-400 uppercase">Connect</h3>
          <p class="mt-1 text-sm text-slate-300">
            Explore public profiles or request the complete CV via email.
          </p>
        </div>
        <div class="flex flex-wrap items-center gap-3" aria-label="CV connect links">
          ${connectLinks}
          <a
            href="${escapeHtml(cv.requestCvHref)}"
            class="inline-flex shrink-0 items-center justify-center rounded-full border border-sky-400/40 bg-sky-400/15 px-4 py-2 text-sm font-medium text-sky-100 transition hover:bg-sky-400/25"
          >
            ${escapeHtml(cv.requestCvLabel)}
          </a>
        </div>
      </div>
    </div>
  `;
}
