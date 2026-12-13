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
  type ProjectCardData,
  SITE_PROFILE,
  TOPOLOGY_EDGES,
  TOPOLOGY_NODES,
} from './data/site';
import { mountBooster } from './features/booster/mountBooster';
import { renderCvSection } from './features/cv/renderCvSection';
import { createDelamainScene } from './features/demos/delamainScene';
import { createGptScene } from './features/demos/gptScene';
import { createKnodeHubScene } from './features/demos/knodeHubScene';
import { createLstmScene } from './features/demos/lstmScene';
import { createMemVizScene } from './features/demos/memVizScene';
import { createMicroBenchScene } from './features/demos/microBenchScene';
import { createMiniCpuScene } from './features/demos/miniCpuScene';
import { createPipelineCityScene } from './features/demos/pipelineCityScene';
import { createPtcgLabScene } from './features/demos/ptcgLabScene';
import { createPtcgVisionScene } from './features/demos/ptcgVisionScene';
import { createDemoRegistry } from './features/demos/registry';
import { createRobotScene } from './features/demos/robotScene';
import { createRustCpuScene } from './features/demos/rustCpuScene';
import { createSpriteGenScene } from './features/demos/spriteGenScene';
import { createTakoScene } from './features/demos/takoScene';
import { createUnetScene } from './features/demos/unetScene';
import { createXdpScene } from './features/demos/xdpScene';
import { type DeckProgress, mountTopology } from './features/topology/mountTopology';

/** Height of the sticky header; sections stop this far below the top of the viewport. */
const NAV_OFFSET_PX = 56;

/**
 * The deck the booster deals from. On the dev server, `?cards=id,id` narrows it to those cards,
 * so a pack holds exactly the ones whose art is being worked on.
 */
function dealtDeck(deck: readonly ProjectCardData[]): readonly ProjectCardData[] {
  if (!import.meta.env.DEV) {
    return deck;
  }
  const wanted = new URLSearchParams(window.location.search).get('cards')?.split(',') ?? [];
  const chosen = deck.filter((card) => wanted.includes(card.id));
  return chosen.length > 0 ? chosen : deck;
}

function esc(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

export function mountApp(container: HTMLElement): () => void {
  const nameBreak = SITE_PROFILE.name.indexOf(' ');
  const firstName = nameBreak > 0 ? SITE_PROFILE.name.slice(0, nameBreak) : SITE_PROFILE.name;
  const lastName = nameBreak > 0 ? SITE_PROFILE.name.slice(nameBreak + 1) : '';

  container.innerHTML = `
    <header class="hidden sm:block sticky top-0 z-40 w-full border-b border-[#232c30] bg-[#0a0c0d]/95 backdrop-blur-md">
      <div class="shell h-14 flex items-center justify-between gap-4">
        <a href="#corner" class="flex items-center gap-2.5 font-mono text-sm shrink-0">
          ${renderServiceLogo('knode', 'w-5 h-5')}
          <span class="font-semibold text-[#f1f4f5] tracking-tight">${esc(SITE_PROFILE.domain)}</span>
        </a>

        <nav aria-label="Primary sections" class="flex items-center h-full gap-6 lg:gap-8 font-mono text-xs sm:text-sm whitespace-nowrap">
          <a href="#corner" data-nav-sec="corner" class="nav-link active h-full inline-flex items-center transition">01 · Corner</a>
          <a href="#projects" data-nav-sec="projects" class="nav-link h-full inline-flex items-center transition">02 · Projects</a>
          <a href="#cv" data-nav-sec="cv" class="nav-link h-full inline-flex items-center transition">03 · Background</a>
        </nav>

        <div class="flex items-center gap-4 font-mono text-xs shrink-0 text-[#85939a]">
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
      </div>
    </header>

    <div class="rail hidden lg:block" data-rail aria-hidden="true">
      <div class="rail-track">
        <div class="rail-fill"></div>
        <span class="rail-stop" data-rail-stop="corner"><span class="ring-node"></span>01</span>
        <span class="rail-stop" data-rail-stop="projects"><span class="ring-node"></span>02</span>
        <span class="rail-stop" data-rail-stop="cv"><span class="ring-node"></span>03</span>
        <span class="rail-live"></span>
      </div>
    </div>

    <div data-mobile-menu data-open="false" class="sm:hidden">
      <div
        data-mobile-menu-backdrop
        class="hidden fixed inset-0 z-40 bg-[#0a0c0d]/45 backdrop-blur-[2px]"
      ></div>

      <div
        id="mobile-thumb-nav"
        class="fixed bottom-[max(1.25rem,env(safe-area-inset-bottom))] right-4 z-50"
      >
        <nav
          aria-label="Mobile sections"
          class="absolute bottom-16 right-0 flex flex-col items-end gap-2.5 font-mono"
        >
          <a
            href="#corner"
            data-nav-sec="corner"
            data-mobile-nav-link
            style="--cell-x: 10px; --cell-y: 168px; --cell-delay: 80ms"
            class="thumb-cell inline-flex items-center gap-2 whitespace-nowrap px-4 py-2.5 rounded-full border border-[#2dd4bf] bg-[#111517]/95 text-xs font-medium text-[#2dd4bf] shadow-lg backdrop-blur-md active:scale-95"
          >
            <span>01 · Corner</span>
          </a>
          <a
            href="#projects"
            data-nav-sec="projects"
            data-mobile-nav-link
            style="--cell-x: 8px; --cell-y: 116px; --cell-delay: 40ms"
            class="thumb-cell inline-flex items-center gap-2 whitespace-nowrap px-4 py-2.5 rounded-full border border-[#232c30] bg-[#111517]/95 text-xs font-medium text-[#f1f4f5] shadow-lg backdrop-blur-md active:scale-95"
          >
            <span>02 · Projects</span>
          </a>
          <a
            href="#cv"
            data-nav-sec="cv"
            data-mobile-nav-link
            style="--cell-x: 6px; --cell-y: 64px; --cell-delay: 0ms"
            class="thumb-cell inline-flex items-center gap-2 whitespace-nowrap px-4 py-2.5 rounded-full border border-[#232c30] bg-[#111517]/95 text-xs font-medium text-[#f1f4f5] shadow-lg backdrop-blur-md active:scale-95"
          >
            <span>03 · Background</span>
          </a>
        </nav>

        <div class="absolute bottom-1 right-16 flex items-center gap-2.5">
          <a
            href="${esc(SITE_PROFILE.githubUrl)}"
            target="_blank"
            rel="noreferrer"
            aria-label="GitHub"
            style="--cell-x: 160px; --cell-y: 6px; --cell-delay: 80ms"
            class="thumb-cell inline-flex items-center justify-center w-11 h-11 rounded-full border border-[#232c30] bg-[#111517]/95 text-[#c5cfd4] shadow-lg backdrop-blur-md active:scale-95"
          >
            ${renderGithubIcon('w-4 h-4')}
          </a>
          <a
            href="${esc(SITE_PROFILE.linkedinUrl)}"
            target="_blank"
            rel="noreferrer"
            aria-label="LinkedIn"
            style="--cell-x: 108px; --cell-y: 6px; --cell-delay: 40ms"
            class="thumb-cell inline-flex items-center justify-center w-11 h-11 rounded-full border border-[#232c30] bg-[#111517]/95 text-[#c5cfd4] shadow-lg backdrop-blur-md active:scale-95"
          >
            ${renderLinkedinIcon('w-4 h-4')}
          </a>
          <a
            href="mailto:${esc(SITE_PROFILE.email)}"
            aria-label="Email"
            style="--cell-x: 56px; --cell-y: 6px; --cell-delay: 0ms"
            class="thumb-cell inline-flex items-center justify-center w-11 h-11 rounded-full border border-[#232c30] bg-[#111517]/95 text-[#2dd4bf] shadow-lg backdrop-blur-md active:scale-95"
          >
            ${renderMailIcon('w-4 h-4')}
          </a>
        </div>

        <button
          type="button"
          data-mobile-menu-toggle
          aria-label="Toggle navigation menu"
          aria-expanded="false"
          aria-controls="mobile-thumb-nav"
          class="relative z-10 inline-flex items-center justify-center w-[52px] h-[52px] rounded-full border border-[#2dd4bf]/55 bg-[#111517]/95 text-[#2dd4bf] shadow-[0_8px_28px_rgba(0,0,0,0.55)] backdrop-blur-md active:scale-90 transition cursor-pointer"
        >
          <span class="flex flex-col items-center justify-center gap-[4px]" aria-hidden="true">
            <span class="thumb-burger-top block w-4 h-[1.8px] rounded-full bg-current origin-center transition duration-200"></span>
            <span class="thumb-burger-mid block w-4 h-[1.8px] rounded-full bg-current origin-center transition duration-200"></span>
            <span class="thumb-burger-bot block w-4 h-[1.8px] rounded-full bg-current origin-center transition duration-200"></span>
          </span>
        </button>
      </div>
    </div>

    <main class="w-full">
      <section id="corner" class="relative scroll-mt-14 lg:flex lg:min-h-[max(calc(100svh-3.5rem),42rem)]">
        <div class="shell relative z-10 pointer-events-none flex flex-col lg:justify-between gap-8 pt-8 sm:pt-12 lg:py-10">
          <div class="label">01 · ${esc(SITE_PROFILE.location)}</div>

          <div class="pointer-events-auto w-full lg:max-w-[min(30rem,34vw)]">
            <div class="flex items-center gap-4">
              <img
                src="${esc(SITE_PROFILE.avatarUrl)}"
                alt="${esc(SITE_PROFILE.name)}"
                class="w-14 h-14 sm:w-16 sm:h-16 rounded-full object-cover border border-[#232c30] shrink-0 select-none"
              />
              <div class="space-y-1.5 font-mono text-xs sm:text-[13px] text-[#c5cfd4]">
                <div class="flex items-center gap-2.5">
                  ${renderLogitechLogo('h-4 w-auto')}
                  <span>Software Engineer</span>
                </div>
                <div class="flex items-center gap-2.5">
                  ${renderEpflLogo('h-4 w-auto')}
                  <span>MSc Computer Science</span>
                </div>
              </div>
            </div>

            <h1 class="display-name mt-6 sm:mt-7 text-[#f1f4f5]"><span class="block">${esc(firstName)}</span> <span class="block">${esc(lastName)}</span></h1>

            <p class="mt-6 sm:mt-7 text-[15px] sm:text-base xl:text-[17px] text-[#c5cfd4] leading-relaxed text-pretty">
              ${esc(SITE_PROFILE.bio)}
            </p>
          </div>
        </div>

        <div class="lg:absolute lg:inset-0" data-topology-root></div>
      </section>

      <section id="projects" class="relative scroll-mt-14 border-t border-[#232c30]">
        <div class="shell py-16 sm:py-24 xl:py-28 space-y-8" data-booster-root></div>
      </section>

      <section id="cv" class="relative z-10 scroll-mt-14 border-t border-[#232c30]">
        <div class="shell py-16 sm:py-24 xl:py-28 space-y-10" data-cv-root></div>
      </section>
    </main>
  `;

  const cleanups: Array<() => void> = [];

  // The Project Deck is a node of the topology: the booster reports its collection progress here
  // and the topology draws it on the deck node.
  let deckProgress: DeckProgress = { discovered: 0, total: INITIAL_PROJECT_DECK.length };

  const topologyRoot = container.querySelector<HTMLElement>('[data-topology-root]');
  if (topologyRoot) {
    cleanups.push(
      mountTopology(topologyRoot, TOPOLOGY_NODES, TOPOLOGY_EDGES, {
        getDeckProgress: () => deckProgress,
        onOpenDeck: () => {
          container.querySelector('#projects')?.scrollIntoView({ behavior: 'smooth' });
        },
      }),
    );
  }

  const registry = createDemoRegistry();
  // Common cards
  registry.register('gpt-attention', createGptScene);
  registry.register('sprite-gen', createSpriteGenScene);
  registry.register('unet-seg', createUnetScene);
  registry.register('lstm-forecast', createLstmScene);
  registry.register('rust-cpu-sim', createRustCpuScene);
  registry.register('micro-bench', createMicroBenchScene);
  registry.register('xdp-filter', createXdpScene);
  registry.register('ptcg-lab', createPtcgLabScene);
  registry.register('ogj-tako', createTakoScene);
  // Rare cards
  registry.register('knode-hub', createKnodeHubScene);
  registry.register('minicpu', createMiniCpuScene);
  registry.register('memviz-ebpf', createMemVizScene);
  registry.register('ptcg-cv', createPtcgVisionScene);
  // Ultra Rare cards
  registry.register('delamain-pipeline', createDelamainScene);
  registry.register('pipeline-city', createPipelineCityScene);
  registry.register('make-robot', createRobotScene);

  const boosterRoot = container.querySelector<HTMLElement>('[data-booster-root]');
  if (boosterRoot) {
    cleanups.push(
      mountBooster(boosterRoot, dealtDeck(INITIAL_PROJECT_DECK), registry, {
        onCollectionChange: (progress) => {
          deckProgress = progress;
        },
      }),
    );
  }

  const cvRoot = container.querySelector<HTMLElement>('[data-cv-root]');
  if (cvRoot) {
    cvRoot.innerHTML = renderCvSection(CV_DATA, SITE_PROFILE);
  }

  const sectionIds = ['corner', 'projects', 'cv'] as const;
  const rail = container.querySelector<HTMLElement>('[data-rail]');

  const syncNav = (): void => {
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

  // The rail in the left gutter is the last leg of the route: each section is a node on it and the
  // live node is the visitor's scroll position.
  const syncRail = (): void => {
    if (!rail) {
      return;
    }
    const maxScroll = document.documentElement.scrollHeight - window.innerHeight;
    if (maxScroll <= 0) {
      return;
    }
    const progress = Math.max(0, Math.min(1, window.scrollY / maxScroll));
    rail.style.setProperty('--rail-progress', progress.toFixed(4));
    for (const id of sectionIds) {
      const sec = container.querySelector<HTMLElement>(`#${id}`);
      const stop = rail.querySelector<HTMLElement>(`[data-rail-stop="${id}"]`);
      if (!sec || !stop) {
        continue;
      }
      // Same offset as the sections' scroll margin, so the live node lands on the stop exactly
      // when a nav jump brings that section under the header.
      const top = sec.getBoundingClientRect().top + window.scrollY - NAV_OFFSET_PX;
      const at = Math.max(0, Math.min(1, top / maxScroll));
      stop.style.top = `${(at * 100).toFixed(2)}%`;
      stop.dataset['passed'] = String(progress >= at - 0.004);
    }
  };

  const onScroll = (): void => {
    syncNav();
    syncRail();
  };
  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', syncRail);
  cleanups.push(() => {
    window.removeEventListener('scroll', onScroll);
    window.removeEventListener('resize', syncRail);
  });
  // Section heights settle after the 3D scenes and fonts lay out, so re-place the rail stops then.
  if (typeof ResizeObserver !== 'undefined') {
    const railObserver = new ResizeObserver(syncRail);
    railObserver.observe(container);
    cleanups.push(() => {
      railObserver.disconnect();
    });
  }
  syncRail();

  const mobileMenu = container.querySelector<HTMLElement>('[data-mobile-menu]');
  const mobileToggle = container.querySelector<HTMLButtonElement>('[data-mobile-menu-toggle]');
  const mobileBackdrop = container.querySelector<HTMLElement>('[data-mobile-menu-backdrop]');
  const mobileNavLinks = Array.from(
    container.querySelectorAll<HTMLElement>('[data-mobile-nav-link]'),
  );
  let mobileMenuOpen = false;

  const setMobileMenu = (open: boolean): void => {
    mobileMenuOpen = open;
    if (mobileMenu) {
      mobileMenu.dataset['open'] = String(open);
    }
    mobileBackdrop?.classList.toggle('hidden', !open);
    mobileToggle?.setAttribute('aria-expanded', String(open));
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

  mobileToggle?.addEventListener('click', onMobileToggle);
  mobileBackdrop?.addEventListener('click', onMobileClose);
  for (const link of mobileNavLinks) {
    link.addEventListener('click', onMobileClose);
  }
  window.addEventListener('keydown', onMobileKeyDown);
  cleanups.push(() => {
    mobileToggle?.removeEventListener('click', onMobileToggle);
    mobileBackdrop?.removeEventListener('click', onMobileClose);
    for (const link of mobileNavLinks) {
      link.removeEventListener('click', onMobileClose);
    }
    window.removeEventListener('keydown', onMobileKeyDown);
  });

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
