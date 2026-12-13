import { renderMailIcon, renderOrgLogo, renderSkillIcon } from '../../components/logos';
import type { CvData, SiteProfile } from '../../data/site';

declare const APP_BUILD_DATE: string;

function esc(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

export function renderCvSection(
  cv: CvData,
  profile: SiteProfile,
  lastUpdated: string = APP_BUILD_DATE,
): string {
  return `
    <header class="flex flex-wrap items-end justify-between gap-x-10 gap-y-6">
      <div>
        <div class="label">03 · Background</div>
        <h2 class="section-title mt-3 text-[#f1f4f5]">Experience &amp; Education</h2>
      </div>
      <a href="${esc(profile.requestCvHref)}" class="inline-flex items-center gap-2.5 px-4 py-2.5 bg-[#2dd4bf] text-[#041214] font-mono text-xs font-semibold uppercase tracking-[0.08em] hover:bg-[#f1f4f5] transition-colors">
        ${renderMailIcon('w-4 h-4')}
        <span>Request Full CV</span>
      </a>
    </header>

    <div class="grid grid-cols-1 lg:grid-cols-12 gap-x-10 gap-y-14 xl:gap-x-16 border-t border-[#232c30] pt-10">
      <!-- Experience as a route: one ring per role, the current one is the live node. -->
      <div class="lg:col-span-8">
        ${cv.experience
          .map(
            (exp) => `
          <article class="cv-row">
            <span class="ring-node"${exp.highlight ? ' data-state="live"' : ''} aria-hidden="true"></span>
            <div class="cv-when font-mono text-xs tabular-nums leading-5">
              <div class="${exp.highlight ? 'text-[#2dd4bf]' : 'text-[#c5cfd4]'}">${esc(exp.period)}</div>
              <div class="text-[#85939a]">${esc(exp.location)}</div>
            </div>
            <div class="mt-2 sm:mt-0">
              <div class="flex flex-wrap items-center gap-x-3.5 gap-y-2">
                ${renderOrgLogo(exp.orgLogo)}
                <h3 class="text-lg xl:text-xl font-semibold tracking-tight leading-snug text-[#f1f4f5]">${esc(exp.role)}</h3>
              </div>
              ${exp.summary ? `<p class="mt-2.5 text-sm xl:text-base text-[#c5cfd4] leading-relaxed max-w-[44rem] text-pretty">${esc(exp.summary)}</p>` : ''}
            </div>
          </article>
        `,
          )
          .join('')}
      </div>

      <aside class="lg:col-span-4 lg:border-l lg:border-[#232c30] lg:pl-10 xl:pl-14 space-y-12">
        <div>
          <div class="label">Education</div>
          <div class="mt-5 divide-y divide-[#232c30]">
            ${cv.education
              .map(
                (ed) => `
              <div class="py-5 first:pt-0">
                <div class="flex items-center justify-between gap-3">
                  ${renderOrgLogo(ed.orgLogo)}
                  <span class="font-mono text-xs text-[#85939a] tabular-nums">${esc(ed.period)}</span>
                </div>
                <div class="mt-3 text-base font-semibold tracking-tight text-[#f1f4f5]">${esc(ed.degree)}</div>
                <div class="mt-1 font-mono text-xs text-[#85939a] tabular-nums">${esc(ed.institution)} · <span class="text-[#2dd4bf]">${esc(ed.gpa)}</span></div>
                ${ed.details ? `<p class="mt-2.5 text-[13px] text-[#c5cfd4] leading-relaxed">${esc(ed.details)}</p>` : ''}
              </div>
            `,
              )
              .join('')}
          </div>
        </div>

        <div>
          <div class="label">Technical stack</div>
          <div class="mt-5 space-y-5">
            ${cv.skills
              .map(
                (group) => `
                  <div class="grid grid-cols-[5.5rem_minmax(0,1fr)] gap-x-4">
                    <div class="font-mono text-xs leading-5 text-[#85939a]">${esc(group.label)}</div>
                    <div class="flex flex-wrap gap-x-4 gap-y-2">
                      ${group.items
                        .map(
                          (item) =>
                            `<span class="inline-flex items-center gap-1.5 font-mono text-xs leading-5 text-[#f1f4f5]">${renderSkillIcon(item)}<span>${esc(item)}</span></span>`,
                        )
                        .join('')}
                    </div>
                  </div>
                `,
              )
              .join('')}
            <div class="grid grid-cols-[5.5rem_minmax(0,1fr)] gap-x-4 font-mono text-xs leading-5">
              <div class="text-[#85939a]">Spoken</div>
              <div class="text-[#c5cfd4]">${esc(cv.spokenLanguages.join(' · '))}</div>
            </div>
          </div>
        </div>
      </aside>
    </div>

    <footer class="pt-8 border-t border-[#232c30] flex flex-wrap items-center justify-between gap-3 font-mono text-xs text-[#85939a]">
      <span class="inline-flex items-center gap-3"><span class="ring-node" data-state="live" aria-hidden="true"></span>${esc(profile.name)} · ${esc(profile.domain)}</span>
      <div class="flex flex-wrap items-center gap-x-3 gap-y-1">
        <span>${esc(profile.location)}</span>
        <span class="text-[#394850]">·</span>
        <span class="tabular-nums">Updated ${esc(lastUpdated)}</span>
      </div>
    </footer>
  `;
}
