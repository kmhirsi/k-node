import '@fontsource/jetbrains-mono/400.css';
import '@fontsource/jetbrains-mono/500.css';
import '@fontsource/jetbrains-mono/600.css';
import '@fontsource/space-grotesk/400.css';
import '@fontsource/space-grotesk/500.css';
import '@fontsource/space-grotesk/600.css';
import '@fontsource/space-grotesk/700.css';
import './styles/main.css';
import {
  renderEpflLogo,
  renderGithubIcon,
  renderLinkedinIcon,
  renderLogitechLogo,
  renderMailIcon,
  renderServiceLogo,
} from './components/logos';
import {
  CV_DATA,
  INITIAL_PROJECT_DECK,
  SITE_PROFILE,
  TOPOLOGY_EDGES,
  TOPOLOGY_NODES,
} from './data/site';
import { mountBooster } from './features/booster/mountBooster';
import { renderCvSection } from './features/cv/renderCvSection';
import { createDelamainPipelineSurface } from './features/demos/delamainPipeline';
import { createGptAttentionSurface } from './features/demos/gptAttention';
import { createMakeRobotSurface } from './features/demos/makeRobotArena';
import { createPtcgCvSurface } from './features/demos/ptcgCvScanner';
import { createDemoRegistry } from './features/demos/registry';
import { mountTopology } from './features/topology/mountTopology';

function esc(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

export function mountApp(container: HTMLElement): () => void {
  container.innerHTML = `
    <header class="sticky top-0 z-40 w-full border-b border-[#232c30] bg-[#0a0c0d]/95 backdrop-blur-md">
      <div class="w-full sm:max-w-[min(94vw,2200px)] mx-auto px-4 sm:px-8 lg:px-12 2xl:px-16 h-14 flex items-center justify-between gap-4">
        <a href="#corner" class="flex items-center gap-2.5 font-mono text-sm shrink-0">
          ${renderServiceLogo('knode', 'w-5 h-5')}
          <span class="font-semibold text-[#f1f4f5] tracking-tight">${esc(SITE_PROFILE.domain)}</span>
        </a>

        <nav aria-label="Primary sections" class="hidden sm:flex items-center h-full gap-6 lg:gap-8 font-mono text-xs sm:text-sm whitespace-nowrap">
          <a href="#corner" data-nav-sec="corner" class="nav-link active h-full inline-flex items-center transition">01 · Corner</a>
          <a href="#projects" data-nav-sec="projects" class="nav-link h-full inline-flex items-center transition">02 · Projects</a>
          <a href="#cv" data-nav-sec="cv" class="nav-link h-full inline-flex items-center transition">03 · Background</a>
        </nav>

        <div class="hidden sm:flex items-center gap-4 font-mono text-xs shrink-0 text-[#85939a]">
          <a href="${esc(SITE_PROFILE.githubUrl)}" target="_blank" rel="noreferrer" aria-label="GitHub" class="inline-flex items-center gap-1.5 hover:text-[#f1f4f5] transition">
            ${renderGithubIcon('w-4 h-4')}<span class="hidden md:inline">GitHub</span>
          </a>
          <a href="${esc(SITE_PROFILE.linkedinUrl)}" target="_blank" rel="noreferrer" aria-label="LinkedIn" class="inline-flex items-center gap-1.5 hover:text-[#f1f4f5] transition">
            ${renderLinkedinIcon('w-4 h-4')}<span class="hidden md:inline">LinkedIn</span>
          </a>
          <a href="mailto:${esc(SITE_PROFILE.email)}" aria-label="Email" class="inline-flex items-center gap-1.5 hover:text-[#2dd4bf] transition">
            ${renderMailIcon('w-4 h-4')}<span class="hidden lg:inline">Email</span>
          </a>
        </div>

        <button
          type="button"
          data-mobile-menu-toggle
          aria-label="Open navigation menu"
          aria-expanded="false"
          aria-controls="mobile-nav-sheet"
          class="sm:hidden inline-flex items-center justify-center w-11 h-11 -mr-2 rounded-md text-[#f1f4f5] hover:text-[#2dd4bf] active:bg-[#181e21] transition cursor-pointer"
        >
          <svg class="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">
            <line x1="4" y1="7" x2="20" y2="7" />
            <line x1="4" y1="12" x2="20" y2="12" />
            <line x1="4" y1="17" x2="20" y2="17" />
          </svg>
        </button>
      </div>
    </header>

    <button
      type="button"
      data-mobile-menu-toggle
      aria-label="Open navigation menu"
      aria-expanded="false"
      aria-controls="mobile-nav-sheet"
      class="sm:hidden fixed bottom-5 right-4 z-40 inline-flex items-center justify-center w-12 h-12 rounded-full border border-[#232c30] bg-[#111517]/95 text-[#2dd4bf] shadow-xl backdrop-blur-md active:scale-95 transition cursor-pointer"
    >
      <svg class="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">
        <line x1="4" y1="7" x2="20" y2="7" />
        <line x1="4" y1="12" x2="20" y2="12" />
        <line x1="4" y1="17" x2="20" y2="17" />
      </svg>
    </button>

    <div
      id="mobile-nav-sheet"
      data-mobile-menu
      role="dialog"
      aria-modal="true"
      aria-label="Mobile navigation"
      class="hidden fixed inset-0 z-50 sm:hidden flex-col justify-end"
    >
      <div data-mobile-menu-backdrop class="absolute inset-0 bg-[#0a0c0d]/75 backdrop-blur-sm"></div>
      <div class="relative z-10 w-full rounded-t-2xl border-t border-[#232c30] bg-[#111517] px-5 pt-3 pb-[max(1.5rem,env(safe-area-inset-bottom))] space-y-4 shadow-2xl">
        <div class="mx-auto w-10 h-1 rounded-full bg-[#232c30]" aria-hidden="true"></div>

        <nav aria-label="Mobile sections" class="flex flex-col gap-2 font-mono">
          <a href="#corner" data-nav-sec="corner" data-mobile-nav-link class="flex items-center justify-between px-4 py-3.5 rounded-lg border border-[#232c30] bg-[#0d1113] text-sm text-[#f1f4f5] active:border-[#2dd4bf] transition">
            <span>01 · Corner</span>
            <span class="text-[11px] text-[#85939a]">Topology</span>
          </a>
          <a href="#projects" data-nav-sec="projects" data-mobile-nav-link class="flex items-center justify-between px-4 py-3.5 rounded-lg border border-[#232c30] bg-[#0d1113] text-sm text-[#f1f4f5] active:border-[#2dd4bf] transition">
            <span>02 · Projects</span>
            <span class="text-[11px] text-[#85939a]">3D Deck</span>
          </a>
          <a href="#cv" data-nav-sec="cv" data-mobile-nav-link class="flex items-center justify-between px-4 py-3.5 rounded-lg border border-[#232c30] bg-[#0d1113] text-sm text-[#f1f4f5] active:border-[#2dd4bf] transition">
            <span>03 · Background</span>
            <span class="text-[11px] text-[#85939a]">CV &amp; Stack</span>
          </a>
        </nav>

        <div class="grid grid-cols-3 gap-2.5 pt-1 font-mono text-xs">
          <a href="${esc(SITE_PROFILE.githubUrl)}" target="_blank" rel="noreferrer" class="flex items-center justify-center gap-2 py-3 rounded-lg border border-[#232c30] bg-[#0d1113] text-[#c5cfd4] active:border-[#2dd4bf] transition">
            ${renderGithubIcon('w-4 h-4')}<span>GitHub</span>
          </a>
          <a href="${esc(SITE_PROFILE.linkedinUrl)}" target="_blank" rel="noreferrer" class="flex items-center justify-center gap-2 py-3 rounded-lg border border-[#232c30] bg-[#0d1113] text-[#c5cfd4] active:border-[#2dd4bf] transition">
            ${renderLinkedinIcon('w-4 h-4')}<span>LinkedIn</span>
          </a>
          <a href="mailto:${esc(SITE_PROFILE.email)}" class="flex items-center justify-center gap-2 py-3 rounded-lg border border-[#232c30] bg-[#0d1113] text-[#2dd4bf] active:border-[#2dd4bf] transition">
            ${renderMailIcon('w-4 h-4')}<span>Email</span>
          </a>
        </div>

        <button
          type="button"
          data-mobile-menu-close
          class="w-full py-3 rounded-lg border border-[#232c30] bg-[#0a0c0d] font-mono text-xs text-[#85939a] active:text-[#f1f4f5] transition cursor-pointer"
        >
          Close
        </button>
      </div>
    </div>

    <main class="w-full sm:max-w-[min(94vw,2200px)] mx-auto px-4 sm:px-8 lg:px-12 2xl:px-16 divide-y divide-[#232c30] overflow-x-clip">
      <section id="corner" class="relative z-10 scroll-mt-14 py-10 sm:py-20 xl:py-24">
        <div class="grid grid-cols-1 lg:grid-cols-12 gap-8 sm:gap-10 xl:gap-14 items-center">
          <div class="lg:col-span-5 2xl:col-span-4 space-y-5 sm:space-y-6">
            <div class="font-mono text-xs text-[#85939a] uppercase tracking-[0.16em]">
              01 · Lausanne, Switzerland
            </div>

            <div class="flex items-center gap-4 sm:gap-5">
              <img
                src="${esc(SITE_PROFILE.avatarUrl)}"
                alt="${esc(SITE_PROFILE.name)}"
                class="w-16 h-16 sm:w-24 sm:h-24 2xl:w-28 2xl:h-28 rounded-full object-cover border border-[#232c30] shrink-0 select-none"
              />
              <div class="space-y-2 sm:space-y-2.5 min-w-0">
                <h1 class="text-3xl sm:text-5xl 2xl:text-6xl font-bold tracking-tight text-[#f1f4f5] leading-[1.03]">
                  ${esc(SITE_PROFILE.name)}
                </h1>
                <div class="flex flex-wrap items-center gap-x-3 gap-y-1.5 sm:gap-3.5 font-mono text-xs sm:text-sm text-[#c5cfd4]">
                  <span class="inline-flex items-center gap-2">
                    ${renderLogitechLogo('h-4 w-auto')}
                    <span>Software Engineer</span>
                  </span>
                  <span class="text-[#232c30]">|</span>
                  <span class="inline-flex items-center gap-2">
                    ${renderEpflLogo('h-4 w-auto')}
                    <span>MSc CS</span>
                  </span>
                </div>
              </div>
            </div>

            <p class="text-sm sm:text-base xl:text-lg text-[#c5cfd4] leading-relaxed max-w-xl">
              ${esc(SITE_PROFILE.bio)}
            </p>
          </div>

          <div class="lg:col-span-7 2xl:col-span-8" data-topology-root></div>
        </div>
      </section>

      <section id="projects" class="reveal scroll-mt-14 py-16 sm:py-24 xl:py-28 space-y-8" data-booster-root></section>

      <section id="cv" class="relative z-10 reveal scroll-mt-14 py-16 sm:py-24 xl:py-28 space-y-10" data-cv-root></section>
    </main>
  `;

  const cleanups: Array<() => void> = [];

  const topologyRoot = container.querySelector<HTMLElement>('[data-topology-root]');
  if (topologyRoot) {
    cleanups.push(mountTopology(topologyRoot, TOPOLOGY_NODES, TOPOLOGY_EDGES));
  }

  const registry = createDemoRegistry();
  registry.register('gpt-attention', createGptAttentionSurface);
  registry.register('ptcg-cv', createPtcgCvSurface);
  registry.register('make-robot', createMakeRobotSurface);
  registry.register('delamain-pipeline', createDelamainPipelineSurface);

  const boosterRoot = container.querySelector<HTMLElement>('[data-booster-root]');
  if (boosterRoot) {
    cleanups.push(mountBooster(boosterRoot, INITIAL_PROJECT_DECK, registry));
  }

  const cvRoot = container.querySelector<HTMLElement>('[data-cv-root]');
  if (cvRoot) {
    cvRoot.innerHTML = renderCvSection(CV_DATA, SITE_PROFILE);
  }

  const sectionIds = ['corner', 'projects', 'cv'] as const;
  const onScroll = (): void => {
    let active: (typeof sectionIds)[number] = 'corner';
    for (const id of sectionIds) {
      const sec = container.querySelector<HTMLElement>(`#${id}`);
      if (sec && sec.getBoundingClientRect().top <= window.innerHeight * 0.42) {
        active = id;
      }
    }
    for (const id of sectionIds) {
      const links = container.querySelectorAll<HTMLElement>(`[data-nav-sec="${id}"]`);
      for (const link of links) {
        if (link.hasAttribute('data-mobile-nav-link')) {
          link.classList.toggle('border-[#2dd4bf]', id === active);
          link.classList.toggle('text-[#2dd4bf]', id === active);
          link.classList.toggle('border-[#232c30]', id !== active);
          link.classList.toggle('text-[#f1f4f5]', id !== active);
        } else {
          link.classList.toggle('active', id === active);
        }
      }
    }
  };
  window.addEventListener('scroll', onScroll, { passive: true });
  cleanups.push(() => {
    window.removeEventListener('scroll', onScroll);
  });

  const mobileSheet = container.querySelector<HTMLElement>('[data-mobile-menu]');
  const mobileToggles = Array.from(
    container.querySelectorAll<HTMLButtonElement>('[data-mobile-menu-toggle]'),
  );
  const mobileBackdrop = container.querySelector<HTMLElement>('[data-mobile-menu-backdrop]');
  const mobileCloseBtn = container.querySelector<HTMLButtonElement>('[data-mobile-menu-close]');
  const mobileNavLinks = Array.from(
    container.querySelectorAll<HTMLElement>('[data-mobile-nav-link]'),
  );
  let mobileMenuOpen = false;

  const setMobileMenu = (open: boolean): void => {
    mobileMenuOpen = open;
    if (mobileSheet) {
      mobileSheet.classList.toggle('hidden', !open);
      mobileSheet.classList.toggle('flex', open);
    }
    for (const btn of mobileToggles) {
      btn.setAttribute('aria-expanded', String(open));
    }
  };

  const onMobileToggle = (): void => {
    setMobileMenu(!mobileMenuOpen);
  };
  const onMobileClose = (): void => {
    setMobileMenu(false);
  };
  const onMobileKeyDown = (e: KeyboardEvent): void => {
    if (e.key === 'Escape' && mobileMenuOpen) {
      setMobileMenu(false);
    }
  };

  for (const btn of mobileToggles) {
    btn.addEventListener('click', onMobileToggle);
  }
  mobileBackdrop?.addEventListener('click', onMobileClose);
  mobileCloseBtn?.addEventListener('click', onMobileClose);
  for (const link of mobileNavLinks) {
    link.addEventListener('click', onMobileClose);
  }
  window.addEventListener('keydown', onMobileKeyDown);
  cleanups.push(() => {
    for (const btn of mobileToggles) {
      btn.removeEventListener('click', onMobileToggle);
    }
    mobileBackdrop?.removeEventListener('click', onMobileClose);
    mobileCloseBtn?.removeEventListener('click', onMobileClose);
    for (const link of mobileNavLinks) {
      link.removeEventListener('click', onMobileClose);
    }
    window.removeEventListener('keydown', onMobileKeyDown);
  });

  const revealTargets = Array.from(container.querySelectorAll<HTMLElement>('.reveal'));
  if (typeof IntersectionObserver !== 'undefined') {
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            entry.target.classList.add('visible');
          }
        }
      },
      { threshold: 0.06 },
    );
    for (const el of revealTargets) {
      observer.observe(el);
    }
    cleanups.push(() => {
      observer.disconnect();
    });
  } else {
    for (const el of revealTargets) {
      el.classList.add('visible');
    }
  }

  return () => {
    for (const fn of cleanups) {
      fn();
    }
  };
}

const root = document.querySelector<HTMLElement>('#app');
if (root) {
  mountApp(root);
}
