import './styles/main.css';
import {
  CV_DATA,
  PROJECT_CARDS,
  SITE_PROFILE,
  TOPOLOGY_EDGES,
  TOPOLOGY_NODES,
  type CvData,
  type ProjectCardData,
  type TopologyEdge,
  type TopologyNode,
} from './data/site';

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

function renderTopologyPreview(
  nodes: readonly TopologyNode[],
  edges: readonly TopologyEdge[],
): string {
  const nodeItems = nodes
    .map(
      (node) => `
        <li class="rounded-xl border border-slate-800/80 bg-slate-950/60 p-3.5">
          <div class="flex items-center justify-between gap-2">
            <span class="font-medium text-slate-100">${escapeHtml(node.label)}</span>
            <span class="rounded-full border border-sky-400/25 bg-sky-400/10 px-2 py-0.5 font-mono text-[11px] text-sky-300">
              ${escapeHtml(node.status)}
            </span>
          </div>
          <p class="mt-1 font-mono text-xs text-slate-400">${escapeHtml(node.role)}</p>
          <p class="mt-2 text-xs leading-relaxed text-slate-400">${escapeHtml(node.description)}</p>
        </li>
      `,
    )
    .join('');

  return `
    <div class="obsidian-surface rounded-2xl p-5 sm:p-6" data-stage="topology">
      <div class="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800/80 pb-4">
        <div>
          <p class="font-mono text-xs tracking-wider text-sky-300 uppercase">Node Topology</p>
          <p class="mt-1 text-sm text-slate-300">
            Self-hosted services running on ${escapeHtml(SITE_PROFILE.domain)}
          </p>
        </div>
        <div class="flex items-center gap-2 font-mono text-xs text-slate-400">
          <span class="rounded-full border border-slate-800 bg-slate-950/70 px-3 py-1">
            ${String(nodes.length)} nodes
          </span>
          <span class="rounded-full border border-slate-800 bg-slate-950/70 px-3 py-1">
            ${String(edges.length)} links
          </span>
        </div>
      </div>
      <ul class="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        ${nodeItems}
      </ul>
    </div>
  `;
}

function renderProjectDeck(cards: readonly ProjectCardData[]): string {
  const cardItems = cards
    .map((card) => {
      const tags = card.tags
        .map(
          (tag) =>
            `<span class="rounded-full border border-slate-800 bg-slate-950/80 px-2.5 py-0.5 font-mono text-[11px] text-slate-300">${escapeHtml(tag)}</span>`,
        )
        .join('');

      const repoLink = card.repoUrl
        ? `<a
            href="${escapeHtml(card.repoUrl)}"
            target="_blank"
            rel="noopener noreferrer"
            class="font-mono text-xs text-sky-300 transition hover:text-sky-200"
          >GitHub &rarr;</a>`
        : '';

      return `
        <article
          class="obsidian-surface flex flex-col justify-between rounded-2xl p-5"
          data-demo-id="${escapeHtml(card.demoId)}"
        >
          <div>
            <div class="flex items-center justify-between gap-2">
              <span class="font-mono text-[11px] tracking-wider text-sky-300 uppercase">
                ${escapeHtml(card.rarity)}
              </span>
              ${repoLink}
            </div>
            <h3 class="mt-2 text-lg font-semibold text-white">${escapeHtml(card.title)}</h3>
            <p class="mt-0.5 text-xs text-slate-400">${escapeHtml(card.subtitle)}</p>
            <p class="mt-3 text-sm leading-relaxed text-slate-300">${escapeHtml(card.summary)}</p>
          </div>
          <div class="mt-4 flex flex-wrap gap-1.5">
            ${tags}
          </div>
        </article>
      `;
    })
    .join('');

  return `
    <div class="mt-6 grid gap-4 md:grid-cols-3" data-stage="projects">
      ${cardItems}
    </div>
  `;
}

function renderCvSection(cv: CvData): string {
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
    </div>
  `;
}

function renderShell(): string {
  const navLinks = SITE_PROFILE.sections
    .map(
      (section) => `
        <a
          href="#${section.id}"
          data-nav-target="${section.id}"
          class="nav-pill-link rounded-full border border-transparent px-3 py-1.5 font-mono text-xs text-slate-300 hover:text-white sm:px-3.5"
        >
          <span class="text-sky-300/90">${section.index}</span>
          <span class="ml-1">${escapeHtml(section.navLabel)}</span>
        </a>
      `,
    )
    .join('');

  return `
    <div class="min-h-screen text-slate-100">
      <header class="sticky top-0 z-50 px-4 pt-4">
        <nav
          aria-label="Primary"
          class="obsidian-pill-nav mx-auto flex max-w-4xl flex-wrap items-center justify-between gap-2 rounded-full px-3 py-2 sm:px-4"
        >
          <a
            href="#corner"
            class="px-2 font-mono text-xs font-semibold tracking-wide text-sky-300 transition hover:text-sky-200"
          >
            ${escapeHtml(SITE_PROFILE.domain)}
          </a>
          <div class="flex flex-wrap items-center gap-1">
            ${navLinks}
          </div>
          <a
            href="${escapeHtml(SITE_PROFILE.links.requestCv)}"
            class="hidden rounded-full border border-sky-400/35 bg-sky-400/10 px-3 py-1.5 font-mono text-xs text-sky-200 transition hover:bg-sky-400/20 sm:inline-flex"
          >
            ${escapeHtml(CV_DATA.requestCvLabel)}
          </a>
        </nav>
      </header>

      <main class="mx-auto max-w-5xl space-y-24 px-5 pt-14 pb-24 sm:px-6 sm:pt-20">
        <section id="corner" aria-labelledby="corner-heading" class="scroll-mt-28 space-y-8">
          <div class="space-y-4">
            <p class="font-mono text-xs tracking-widest text-sky-300 uppercase">01 My Corner</p>
            <h1 id="corner-heading" class="text-4xl font-bold tracking-tight text-white sm:text-5xl">${escapeHtml(SITE_PROFILE.name)}</h1>
            <p class="text-lg font-medium text-slate-200">${escapeHtml(SITE_PROFILE.role)}</p>
            <p class="max-w-2xl text-base leading-relaxed text-slate-300">
              ${escapeHtml(SITE_PROFILE.intro)}
            </p>
            <p class="font-mono text-xs text-slate-400">${escapeHtml(SITE_PROFILE.region)}</p>
          </div>

          <div class="flex flex-wrap items-center gap-3" aria-label="External profiles">
            <a
              href="${escapeHtml(SITE_PROFILE.links.github)}"
              target="_blank"
              rel="noopener noreferrer"
              class="rounded-full border border-slate-700/80 bg-slate-900/70 px-4 py-2 text-sm text-slate-100 transition hover:border-sky-400/40 hover:text-sky-200"
            >
              GitHub
            </a>
            <a
              href="${escapeHtml(SITE_PROFILE.links.linkedin)}"
              target="_blank"
              rel="noopener noreferrer"
              class="rounded-full border border-slate-700/80 bg-slate-900/70 px-4 py-2 text-sm text-slate-100 transition hover:border-sky-400/40 hover:text-sky-200"
            >
              LinkedIn
            </a>
            <a
              href="${escapeHtml(SITE_PROFILE.links.email)}"
              class="rounded-full border border-slate-700/80 bg-slate-900/70 px-4 py-2 text-sm text-slate-100 transition hover:border-sky-400/40 hover:text-sky-200"
            >
              Email
            </a>
            <a
              href="${escapeHtml(SITE_PROFILE.links.requestCv)}"
              class="rounded-full border border-sky-400/40 bg-sky-400/15 px-4 py-2 text-sm font-medium text-sky-100 transition hover:bg-sky-400/25"
            >
              ${escapeHtml(CV_DATA.requestCvLabel)}
            </a>
          </div>

          ${renderTopologyPreview(TOPOLOGY_NODES, TOPOLOGY_EDGES)}
        </section>

        <section id="projects" aria-labelledby="projects-heading" class="scroll-mt-28">
          <p class="font-mono text-xs tracking-widest text-sky-300 uppercase">02 Projects</p>
          <h2 id="projects-heading" class="mt-2 text-3xl font-bold tracking-tight text-white">
            Project Deck
          </h2>
          <p class="mt-2 max-w-2xl text-sm leading-relaxed text-slate-300">
            Curated public engineering experiments and interactive browser demos.
          </p>
          ${renderProjectDeck(PROJECT_CARDS)}
        </section>

        <section id="cv" aria-labelledby="cv-heading" class="scroll-mt-28">
          <p class="font-mono text-xs tracking-widest text-sky-300 uppercase">03 CV</p>
          <h2 id="cv-heading" class="mt-2 text-3xl font-bold tracking-tight text-white">
            CV &amp; Background
          </h2>
          ${renderCvSection(CV_DATA)}
        </section>
      </main>

      <footer class="border-t border-slate-900/90 px-5 py-8 text-center font-mono text-xs text-slate-500">
        <p>${escapeHtml(SITE_PROFILE.name)} &middot; ${escapeHtml(SITE_PROFILE.domain)}</p>
      </footer>
    </div>
  `;
}

export function mountApp(container: HTMLElement): () => void {
  container.innerHTML = renderShell();

  const navLinks = Array.from(container.querySelectorAll<HTMLAnchorElement>('[data-nav-target]'));
  const sections = SITE_PROFILE.sections
    .map((section) => container.querySelector<HTMLElement>(`#${section.id}`))
    .filter((section): section is HTMLElement => section !== null);

  let activeId: string = SITE_PROFILE.sections[0]?.id ?? 'corner';

  const setActiveNav = (targetId: string): void => {
    activeId = targetId;
    for (const link of navLinks) {
      if (link.dataset['navTarget'] === targetId) {
        link.setAttribute('aria-current', 'location');
      } else {
        link.removeAttribute('aria-current');
      }
    }
  };

  setActiveNav(activeId);

  const onNavClick = (event: Event): void => {
    const target = event.currentTarget;
    if (target instanceof HTMLAnchorElement && target.dataset['navTarget']) {
      setActiveNav(target.dataset['navTarget']);
    }
  };

  for (const link of navLinks) {
    link.addEventListener('click', onNavClick);
  }

  let observer: IntersectionObserver | null = null;
  if (typeof IntersectionObserver !== 'undefined' && sections.length > 0) {
    observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .toSorted((a, b) => b.intersectionRatio - a.intersectionRatio);
        const topEntry = visible[0];
        if (topEntry && topEntry.target.id) {
          setActiveNav(topEntry.target.id);
        }
      },
      {
        rootMargin: '-20% 0px -55% 0px',
        threshold: [0.1, 0.25, 0.5],
      },
    );

    for (const section of sections) {
      observer.observe(section);
    }
  }

  const onScroll = (): void => {
    if (sections.length === 0) {
      return;
    }

    const scrollThreshold = 140;
    let current = sections[0]?.id ?? activeId;
    for (const section of sections) {
      if (section.getBoundingClientRect().top <= scrollThreshold) {
        current = section.id;
      }
    }

    if (current !== activeId) {
      setActiveNav(current);
    }
  };

  window.addEventListener('scroll', onScroll, { passive: true });

  let cleanedUp = false;
  return () => {
    if (cleanedUp) {
      return;
    }
    cleanedUp = true;
    observer?.disconnect();
    window.removeEventListener('scroll', onScroll);
    for (const link of navLinks) {
      link.removeEventListener('click', onNavClick);
    }
    container.innerHTML = '';
  };
}

const root = document.querySelector<HTMLElement>('#app');
if (root) {
  mountApp(root);
}
