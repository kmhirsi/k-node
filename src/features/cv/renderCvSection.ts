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
    <div class="flex flex-wrap items-end justify-between gap-4">
      <div class="space-y-2">
        <div class="font-mono text-xs text-[#85939a] uppercase tracking-[0.16em]">03 · Background</div>
        <h2 class="text-3xl sm:text-4xl 2xl:text-5xl font-bold text-[#f1f4f5] tracking-tight">Experience &amp; Education</h2>
      </div>
      <a href="${esc(profile.requestCvHref)}" class="inline-flex items-center gap-2 px-4 py-2 rounded border border-[#2dd4bf] text-[#2dd4bf] hover:bg-[#2dd4bf] hover:text-[#0a0c0d] font-mono text-xs sm:text-sm font-semibold transition">
        ${renderMailIcon('w-4 h-4')}
        <span>Request Full CV</span>
      </a>
    </div>

    <div class="grid grid-cols-1 lg:grid-cols-12 gap-10 xl:gap-14 border-t border-[#232c30] pt-8">
      <!-- Borderless Editorial Experience Rows (Zero Bento Box Slop) -->
      <div class="lg:col-span-8 divide-y divide-[#232c30]">
        ${cv.experience
          .map(
            (exp) => `
          <article class="py-6 first:pt-0 grid grid-cols-1 sm:grid-cols-12 gap-3 sm:gap-6 items-start">
            <div class="sm:col-span-3 space-y-1 font-mono text-xs tabular-nums">
              <div class="${exp.highlight ? 'text-[#2dd4bf] font-semibold' : 'text-[#85939a]'}">${esc(exp.period)}</div>
              <div class="text-[#85939a]">${esc(exp.location)}</div>
            </div>
            <div class="sm:col-span-9 space-y-2.5">
              <div class="flex flex-wrap items-center gap-3.5">
                ${renderOrgLogo(exp.orgLogo)}
                <h3 class="text-base xl:text-lg font-semibold text-[#f1f4f5]">${esc(exp.role)}</h3>
              </div>
              ${exp.summary ? `<p class="text-sm xl:text-base text-[#c5cfd4] leading-relaxed max-w-3xl">${esc(exp.summary)}</p>` : ''}
            </div>
          </article>
        `,
          )
          .join('')}
      </div>

      <!-- Right Column: Education & Technical Stack separated by 1px architectural divider -->
      <aside class="lg:col-span-4 lg:border-l lg:border-[#232c30] lg:pl-10 space-y-10">
        <div class="space-y-5">
          <div class="font-mono text-xs text-[#85939a] uppercase tracking-[0.16em]">Education</div>
          <div class="divide-y divide-[#232c30]">
            ${cv.education
              .map(
                (ed) => `
              <div class="py-4 first:pt-0 space-y-2">
                <div class="flex items-center justify-between gap-2">
                  ${renderOrgLogo(ed.orgLogo)}
                  <span class="font-mono text-xs text-[#2dd4bf] tabular-nums font-medium">${esc(ed.gpa)}</span>
                </div>
                <div class="text-sm xl:text-base font-semibold text-[#f1f4f5]">${esc(ed.degree)}</div>
                <div class="font-mono text-xs text-[#85939a] tabular-nums">${esc(ed.institution)} · ${esc(ed.period)}</div>
                ${ed.details ? `<p class="text-xs text-[#c5cfd4] leading-relaxed">${esc(ed.details)}</p>` : ''}
              </div>
            `,
              )
              .join('')}
          </div>
        </div>

        <div class="space-y-5 pt-6 border-t border-[#232c30]">
          <div class="font-mono text-xs text-[#85939a] uppercase tracking-[0.16em]">Technical Stack</div>
          <div class="space-y-4">
            ${cv.skills
              .map(
                (group) => `
                  <div class="space-y-1.5">
                    <div class="font-mono text-xs text-[#85939a]">${esc(group.label)}</div>
                    <div class="flex flex-wrap gap-x-4 gap-y-2">
                      ${group.items
                        .map(
                          (item) =>
                            `<span class="inline-flex items-center gap-1.5 font-mono text-xs text-[#f1f4f5]">${renderSkillIcon(item)}<span>${esc(item)}</span></span>`,
                        )
                        .join('')}
                    </div>
                  </div>
                `,
              )
              .join('')}
          </div>
          <div class="pt-4 border-t border-[#232c30] font-mono text-xs text-[#85939a]">
            <span class="text-[#c5cfd4]">Languages:</span> ${esc(cv.spokenLanguages.join(' · '))}
          </div>
        </div>
      </aside>
    </div>

    <footer class="pt-8 border-t border-[#232c30] flex flex-wrap items-center justify-between gap-3 font-mono text-xs text-[#85939a]">
      <span>${esc(profile.name)} · ${esc(profile.domain)}</span>
      <div class="flex flex-wrap items-center gap-x-3 gap-y-1">
        <span>${esc(profile.location)}</span>
        <span class="text-[#232c30]">·</span>
        <span class="tabular-nums">Updated ${esc(lastUpdated)}</span>
      </div>
    </footer>
  `;
}
