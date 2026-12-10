/**
 * "My Projects": a Three.js booster pack that is torn open, a flickable deck of real 3D cards
 * across Common / Rare / Ultra Rare tiers, and a left-side Collection Binder to track discovery
 * and duplicates across multiple booster packs.
 *
 * Credits / open-source inspirations:
 * - Stack depth offsets, ease-out-back reveal and swipe-to-cycle deck: `selop/pokebox`
 *   (MIT, https://github.com/selop/pokebox).
 * - Pointer-driven foil/glare feel: `simeydotme/pokemon-cards-css`
 *   (GPL-3.0, https://github.com/simeydotme/pokemon-cards-css). No code copied; re-done as a
 *   Three.js clearcoat + etched PBR + pointer light.
 */
import type { CardRarity, CardTypeId, ProjectCardData } from '../../data/site';
import type { DemoCleanup, DemoRegistry } from '../demos/registry';
import type { DemoSurface } from '../demos/surface';
import { type DeckViewMode, createBoosterController } from './boosterState';
import { renderCardThumbnailDataUrl } from './cardTextures';
import { createCollectionStore } from './collectionState';
import { type PackScene3dHandle, mountPackScene3d } from './packScene3d';

interface CardTypeMeta {
  readonly label: string;
  readonly tagline: string;
  readonly accent: string;
  readonly pillBg: string;
  readonly pillBorder: string;
}

interface RarityMeta {
  readonly label: string;
  readonly shortLabel: string;
  readonly pip: string;
  readonly color: string;
  readonly pillBg: string;
  readonly pillBorder: string;
  readonly tileBg: string;
  readonly tileBorder: string;
}

const CARD_TYPE_META: Record<CardTypeId, CardTypeMeta> = {
  neural: {
    label: 'NEURAL',
    tagline: 'Machine Learning & LLMs',
    accent: '#c4b5fd',
    pillBg: 'rgba(139, 92, 246, 0.16)',
    pillBorder: 'rgba(196, 181, 253, 0.42)',
  },
  vision: {
    label: 'VISION',
    tagline: 'Computer Vision & Graphics',
    accent: '#5eead4',
    pillBg: 'rgba(20, 184, 166, 0.16)',
    pillBorder: 'rgba(94, 234, 212, 0.42)',
  },
  robotics: {
    label: 'HARDWARE',
    tagline: 'Robotics, Silicon & Sims',
    accent: '#fdba74',
    pillBg: 'rgba(249, 115, 22, 0.16)',
    pillBorder: 'rgba(253, 186, 116, 0.42)',
  },
  systems: {
    label: 'SYSTEMS',
    tagline: 'Kernel, Infra & DevTools',
    accent: '#6ee7b7',
    pillBg: 'rgba(16, 185, 129, 0.16)',
    pillBorder: 'rgba(110, 231, 183, 0.42)',
  },
};

const RARITY_META: Record<CardRarity, RarityMeta> = {
  common: {
    label: 'COMMON',
    shortLabel: 'Common',
    pip: '●',
    color: '#94a3b8',
    pillBg: 'rgba(148, 163, 184, 0.12)',
    pillBorder: 'rgba(148, 163, 184, 0.34)',
    tileBg: 'rgba(21, 28, 32, 0.92)',
    tileBorder: 'rgba(100, 116, 139, 0.5)',
  },
  rare: {
    label: 'RARE',
    shortLabel: 'Rare',
    pip: '◆',
    color: '#2dd4bf',
    pillBg: 'rgba(45, 212, 191, 0.14)',
    pillBorder: 'rgba(45, 212, 191, 0.48)',
    tileBg: 'rgba(12, 34, 38, 0.92)',
    tileBorder: 'rgba(45, 212, 191, 0.62)',
  },
  'ultra-rare': {
    label: 'ULTRA RARE',
    shortLabel: 'Ultra Rare',
    pip: '★',
    color: '#f5c84c',
    pillBg: 'rgba(245, 200, 76, 0.16)',
    pillBorder: 'rgba(245, 200, 76, 0.6)',
    tileBg: 'rgba(38, 28, 10, 0.94)',
    tileBorder: 'rgba(245, 200, 76, 0.78)',
  },
};

function esc(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

const BINDER_SHORT_LABELS: Readonly<Record<string, string>> = {
  'gpt-scratch': 'GPT-200M',
  'sprite-gen': 'Sprite',
  'unet-seg': 'U-Net',
  'lstm-forecast': 'LSTM',
  'rust-cpu-sim': 'RustCPU',
  'micro-bench': 'Bench',
  'xdp-filter': 'XDP',
  'ptcg-lab': 'TCG Lab',
  'ogj-tako': 'Tako',
  'knode-hub': 'k-node',
  minicpu: 'MiniCPU',
  'memviz-ebpf': 'MemViz',
  'ptcg-cv': 'PTCG CV',
  delamain: 'Delamain',
  'pipeline-city': 'PipeCity',
  'make-robot': 'EVA-01',
};

function compactCardLabel(card: ProjectCardData): string {
  const mapped = BINDER_SHORT_LABELS[card.id];
  if (mapped) {
    return mapped;
  }
  const firstWord = card.cardName.split(' ')[0] ?? card.cardName;
  return firstWord.length <= 8 ? firstWord : `${firstWord.slice(0, 7)}…`;
}

export interface BoosterOptions {
  readonly openDelayMs?: number;
  readonly rng?: () => number;
}

const BTN =
  'px-3.5 py-2 rounded border border-[#232c30] bg-[#111517] text-[#f1f4f5] hover:border-[#2dd4bf] hover:text-[#2dd4bf] cursor-pointer transition';

export function mountBooster(
  container: HTMLElement,
  catalog: readonly ProjectCardData[],
  registry: DemoRegistry,
  options: BoosterOptions = {},
): () => void {
  const openDelayMs = options.openDelayMs ?? 0;
  const collectionOpts: { rng?: () => number } = {};
  if (options.rng !== undefined) {
    collectionOpts.rng = options.rng;
  }
  const collection = createCollectionStore(catalog, collectionOpts);
  let currentCards: readonly ProjectCardData[] = collection.dealPack();
  let inspectingBinder = false;
  let lastPullNote = 'Rip packs to fill the binder';
  let mobileBinderOpen = false;
  const packPullOutcomes = new Map<string, { readonly isNew: boolean; readonly count: number }>();

  const controller = createBoosterController(currentCards.length);
  const catalogTotal = catalog.length;

  container.innerHTML = `
    <div class="relative z-10 flex flex-wrap items-end justify-between gap-4">
      <div class="space-y-2">
        <div class="font-mono text-xs text-[#85939a] uppercase tracking-[0.16em]">02 · Projects</div>
        <h2 class="text-3xl sm:text-4xl 2xl:text-5xl font-bold text-[#f1f4f5] tracking-tight">My Projects</h2>
        <p class="text-sm sm:text-base text-[#85939a] max-w-2xl">
          Rip open booster packs to collect all ${catalogTotal} public projects across <span class="text-[#c5cfd4]">Common</span>, <span class="text-[#2dd4bf]">Rare</span>, and <span class="text-[#f5c84c]">Ultra Rare</span> tiers. Each card runs a live interactive preview.
        </p>
      </div>

      <div data-deck-controls class="hidden flex-wrap items-center gap-2 font-mono text-xs">
        <div data-layout-toggle class="inline-flex rounded border border-[#232c30] bg-[#111517] p-0.5" role="group" aria-label="Deck layout">
          <button type="button" data-view-mode="stack" class="px-3 py-1.5 rounded-sm bg-[#14b8a6]/20 text-[#2dd4bf] font-semibold cursor-pointer transition">Stack</button>
          <button type="button" data-view-mode="spread" class="px-3 py-1.5 rounded-sm text-[#85939a] hover:text-[#f1f4f5] cursor-pointer transition">Spread All</button>
        </div>
        <button type="button" data-booster-reseal-btn class="px-3 py-2 rounded border border-[#2dd4bf]/60 bg-[#14b8a6]/14 text-[#2dd4bf] font-semibold hover:bg-[#14b8a6]/24 hover:text-[#f1f4f5] cursor-pointer transition">+ New Booster</button>
      </div>
    </div>

    <div class="relative">
      <div class="lg:hidden mb-4">
        <button
          type="button"
          data-mobile-binder-toggle
          class="w-full flex items-center justify-between px-3.5 py-2.5 rounded-md border border-[#232c30] bg-[#111517] font-mono text-xs text-[#c5cfd4] cursor-pointer transition hover:border-[#2dd4bf]/60"
        >
          <span class="flex items-center gap-2">
            <span class="w-1.5 h-1.5 rounded-full bg-[#2dd4bf]"></span>
            <span>COLLECTION</span>
          </span>
          <span data-mobile-binder-count class="text-[#2dd4bf] tabular-nums">00 / ${String(catalogTotal).padStart(2, '0')} ▾</span>
        </button>
      </div>

      <aside
        data-collection-panel
        aria-label="Project card collection"
        class="hidden lg:block mb-5 lg:mb-0 lg:absolute lg:left-2 xl:left-8 2xl:left-14 lg:top-[320px] 2xl:top-[370px] lg:-translate-y-1/2 lg:w-[258px] xl:w-[282px] z-10 rounded-lg border border-[#232c30] bg-[#0e1316]/92 backdrop-blur-md p-4 space-y-3 shadow-2xl select-none"
      ></aside>

      <div data-stage class="relative w-full h-[460px] sm:h-[560px] lg:h-[640px] 2xl:h-[740px] select-none">
        <canvas data-pack-canvas class="absolute z-0 inset-0 w-full h-full max-w-full lg:inset-auto lg:-top-36 lg:h-[calc(100%+18rem)] lg:left-1/2 lg:-translate-x-1/2 lg:w-[100vw] lg:max-w-none block touch-pan-y"></canvas>

        <div data-pack-hint class="absolute z-10 inset-x-0 bottom-1 sm:-bottom-4 flex flex-col items-center gap-2.5 pointer-events-none">
          <div class="w-48 sm:w-52 h-[2px] bg-[#232c30] overflow-hidden rounded-full" aria-hidden="true">
            <div data-tear-meter class="h-full w-0 bg-[#2dd4bf] transition-[width] duration-75"></div>
          </div>
          <div class="flex flex-wrap items-center justify-center gap-x-2.5 gap-y-1 font-mono text-xs text-[#85939a] text-center px-2">
            <span data-pack-number class="text-[#c5cfd4]">Pack #1</span>
            <span class="text-[#232c30]">·</span>
            <span class="hidden sm:inline">Drag across top seal to tear</span>
            <span class="sm:hidden">Swipe seal or tap</span>
            <span class="text-[#232c30]">·</span>
            <button type="button" data-tear-zone class="pointer-events-auto text-[#2dd4bf] hover:text-[#f1f4f5] underline underline-offset-4 decoration-[#2dd4bf]/45 cursor-pointer transition">Rip open pack</button>
          </div>
        </div>

        <div
          data-pack-complete
          class="hidden absolute inset-0 z-20 flex items-center justify-center p-4 pointer-events-none"
        ></div>
      </div>

      <div data-deck-nav class="relative z-10 hidden flex-col items-center gap-3.5 pt-4 sm:pt-6">
        <div class="flex flex-wrap items-center justify-center gap-2.5 sm:gap-3 font-mono text-xs">
          <button type="button" data-deck-prev class="${BTN}">← Prev</button>
          <span data-deck-counter class="text-[#c5cfd4] tabular-nums min-w-[74px] text-center">01 / 04</span>
          <button type="button" data-deck-next class="${BTN}">Next →</button>
          <button type="button" data-deck-flip class="${BTN}">Flip ↻</button>
          <a data-deck-link href="#" target="_blank" rel="noreferrer" class="hidden text-[#2dd4bf] hover:text-[#f1f4f5] hover:underline"></a>
        </div>
        <div class="flex flex-wrap items-center justify-center gap-2 font-mono text-[11px]" data-deck-tabs></div>
        <p data-deck-hint class="font-mono text-[11px] text-[#85939a] text-center">Flick the top card sideways, click moves to trigger demos, or pick any discovered card on the left.</p>
      </div>

      <aside
        data-card-detail
        aria-live="polite"
        class="hidden mt-5 lg:mt-0 lg:absolute lg:right-2 xl:right-8 2xl:right-14 lg:top-[320px] 2xl:top-[370px] lg:-translate-y-1/2 lg:w-[292px] xl:w-[324px] z-10 rounded-lg border border-[#232c30] bg-[#0e1316]/92 backdrop-blur-md p-5 space-y-3.5 shadow-2xl select-text"
      ></aside>
    </div>

    <div data-fallback-grid class="hidden grid-cols-1 md:grid-cols-2 gap-6"></div>
  `;

  const stage = container.querySelector<HTMLElement>('[data-stage]');
  const packCanvas = container.querySelector<HTMLCanvasElement>('[data-pack-canvas]');
  const packHint = container.querySelector<HTMLElement>('[data-pack-hint]');
  const packNumberLabel = container.querySelector<HTMLElement>('[data-pack-number]');
  const tearMeter = container.querySelector<HTMLElement>('[data-tear-meter]');
  const tearTriggerBtn = container.querySelector<HTMLButtonElement>('[data-tear-zone]');
  const deckControls = container.querySelector<HTMLElement>('[data-deck-controls]');
  const layoutToggle = container.querySelector<HTMLElement>('[data-layout-toggle]');
  const packCompleteOverlay = container.querySelector<HTMLElement>('[data-pack-complete]');
  const resealBtn = container.querySelector<HTMLButtonElement>('[data-booster-reseal-btn]');
  const viewModeBtns = Array.from(
    container.querySelectorAll<HTMLButtonElement>('[data-view-mode]'),
  );
  const deckNav = container.querySelector<HTMLElement>('[data-deck-nav]');
  const deckTabs = container.querySelector<HTMLElement>('[data-deck-tabs]');
  const deckHint = container.querySelector<HTMLElement>('[data-deck-hint]');
  const cardDetail = container.querySelector<HTMLElement>('[data-card-detail]');
  const collectionPanel = container.querySelector<HTMLElement>('[data-collection-panel]');
  const mobileBinderToggle = container.querySelector<HTMLButtonElement>(
    '[data-mobile-binder-toggle]',
  );
  const mobileBinderCount = container.querySelector<HTMLElement>('[data-mobile-binder-count]');
  const deckCounter = container.querySelector<HTMLElement>('[data-deck-counter]');
  const deckLink = container.querySelector<HTMLAnchorElement>('[data-deck-link]');
  const prevBtn = container.querySelector<HTMLButtonElement>('[data-deck-prev]');
  const nextBtn = container.querySelector<HTMLButtonElement>('[data-deck-next]');
  const flipBtn = container.querySelector<HTMLButtonElement>('[data-deck-flip]');
  const fallbackGrid = container.querySelector<HTMLElement>('[data-fallback-grid]');

  let openTimer: number | null = null;
  let demoCleanups: DemoCleanup[] = [];
  let pack3d: PackScene3dHandle | null = null;
  let usingFallback = false;
  let surfaces: (DemoSurface | null)[] = [];
  const thumbnailCache = new Map<string, string>();
  let disposed = false;

  function getCardThumbnail(card: ProjectCardData): string | null {
    const cached = thumbnailCache.get(card.id);
    if (cached) {
      return cached;
    }
    const existingIdx = currentCards.findIndex((c) => c.id === card.id);
    const liveSurface = existingIdx >= 0 ? (surfaces[existingIdx] ?? null) : null;
    let tempSurface: DemoSurface | null = null;
    let artCanvas: HTMLCanvasElement | null = null;

    if (liveSurface) {
      liveSurface.update(1800);
      artCanvas = liveSurface.canvas;
    } else {
      tempSurface = registry.create(card.demoId);
      if (tempSurface) {
        for (let t = 0; t <= 1600; t += 200) {
          tempSurface.update(t);
        }
        artCanvas = tempSurface.canvas;
      }
    }

    const url = renderCardThumbnailDataUrl(card, artCanvas, catalogTotal, 152);
    tempSurface?.dispose();
    if (url) {
      thumbnailCache.set(card.id, url);
    }
    return url;
  }

  function disposeSurfaces(): void {
    for (const surface of surfaces) {
      surface?.dispose();
    }
    surfaces = [];
  }

  function createSurfacesFor(cards: readonly ProjectCardData[]): (DemoSurface | null)[] {
    return cards.map((card) => registry.create(card.demoId));
  }

  function unmountDemos(): void {
    for (const cleanup of demoCleanups) {
      cleanup();
    }
    demoCleanups = [];
  }

  function flippedIndices(): Set<number> {
    const ids = controller.getState().flippedIds;
    const out = new Set<number>();
    currentCards.forEach((card, i) => {
      if (ids.has(card.id)) {
        out.add(i);
      }
    });
    return out;
  }

  function renderFallbackCards(): void {
    if (!fallbackGrid) {
      return;
    }
    fallbackGrid.innerHTML = currentCards
      .map((card) => {
        const rarity = RARITY_META[card.rarity];
        return `
        <article class="rounded-md border border-[#232c30] bg-[#111517] p-5 space-y-3">
          <div class="flex items-center justify-between gap-2 font-mono text-xs">
            <span class="text-[#2dd4bf]">${esc(card.number)} · ${esc(card.category)} · ${esc(card.period)}</span>
            <span style="color:${rarity.color}">${rarity.pip} ${rarity.label}</span>
          </div>
          <h3 class="text-lg font-bold text-[#f1f4f5]">${esc(card.title)}</h3>
          <p class="text-sm text-[#c5cfd4]">${esc(card.summary)}</p>
          <div data-fallback-demo="${esc(card.id)}" data-demo-id="${esc(card.demoId)}"></div>
          <div class="font-mono text-xs text-[#85939a]">${esc(card.stack.join(' · '))}</div>
        </article>`;
      })
      .join('');
  }

  function renderCollectionPanel(): void {
    const snap = collection.getSnapshot();
    const state = controller.getState();
    const activeId =
      state.isOpen && (inspectingBinder || !state.isPackComplete)
        ? currentCards[state.activeIndex]?.id
        : undefined;
    const pct =
      snap.totalCount > 0 ? Math.round((snap.discoveredCount / snap.totalCount) * 100) : 0;

    if (packNumberLabel) {
      packNumberLabel.textContent = `Pack #${snap.packsOpened + 1}`;
    }
    if (mobileBinderCount) {
      mobileBinderCount.textContent = `${String(snap.discoveredCount).padStart(2, '0')} / ${String(snap.totalCount).padStart(2, '0')} ${mobileBinderOpen ? '▴' : '▾'}`;
    }

    if (!collectionPanel) {
      return;
    }

    const hideForSpread = state.isOpen && state.viewMode === 'spread' && !usingFallback;
    if (hideForSpread) {
      collectionPanel.classList.add('hidden');
      collectionPanel.classList.remove('lg:block');
    } else {
      collectionPanel.classList.toggle('hidden', !mobileBinderOpen);
      collectionPanel.classList.add('lg:block');
    }

    const commonProg = snap.rarityProgress.common;
    const rareProg = snap.rarityProgress.rare;
    const ultraProg = snap.rarityProgress['ultra-rare'];

    collectionPanel.innerHTML = `
      <div class="space-y-2">
        <div class="flex items-center justify-between gap-2 font-mono text-[11px]">
          <span class="text-[#f1f4f5] font-semibold tracking-wider uppercase">Collection</span>
          <span data-collection-progress class="text-[#2dd4bf] font-semibold tabular-nums">
            ${String(snap.discoveredCount).padStart(2, '0')} / ${String(snap.totalCount).padStart(2, '0')}
          </span>
        </div>
        <div class="w-full h-1.5 rounded-full bg-[#181e21] overflow-hidden">
          <div class="h-full bg-[#2dd4bf] transition-[width] duration-300" style="width:${pct}%"></div>
        </div>
        <div class="flex items-center justify-between font-mono text-[10px] text-[#85939a] tabular-nums">
          <span>PACKS OPENED: <strong class="text-[#c5cfd4]">${snap.packsOpened}</strong></span>
          <span>${pct}%</span>
        </div>
      </div>

      <div class="grid grid-cols-4 gap-1.5" role="list" aria-label="Series 01 cards">
        ${catalog
          .map((card) => {
            const count = snap.ownedCounts[card.id] ?? 0;
            const discovered = count > 0;
            const isNew = snap.lastNewIds.has(card.id);
            const isActive = card.id === activeId;
            const rm = RARITY_META[card.rarity];
            const numLabel = card.number.replace('#', '');

            if (!discovered) {
              return `
                <button
                  type="button"
                  data-collection-slot="${esc(card.id)}"
                  data-discovered="false"
                  title="Undiscovered ${rm.shortLabel} (${card.number})"
                  class="relative flex flex-col items-center justify-between aspect-[63/88] rounded-[4px] border border-dashed border-[#232c30] bg-[#0a0d0f] px-1 py-1 font-mono text-[#5d6b73] hover:border-[#394850] cursor-pointer transition"
                >
                  <div class="w-full flex items-center justify-between text-[8px] leading-none tabular-nums">
                    <span>${esc(numLabel)}</span>
                    <span style="color:${rm.color};opacity:0.65">${rm.pip}</span>
                  </div>
                  <span class="text-sm font-bold text-[#324047] leading-none" aria-hidden="true">?</span>
                  <span class="text-[7px] tracking-tight text-[#435159] uppercase">???</span>
                </button>`;
            }

            const thumbUrl = getCardThumbnail(card);
            const cornerBadge =
              count > 1
                ? `<span class="absolute -top-1 -right-1 px-1 py-[1px] rounded bg-[#0a0c0d]/95 border border-[#2dd4bf]/70 text-[8px] font-bold text-[#f1f4f5] leading-none tabular-nums shadow">×${count}</span>`
                : isNew
                  ? `<span class="absolute -top-1 -right-1 px-1 py-[1px] rounded bg-[#14b8a6] text-[7px] font-bold text-[#041214] leading-none shadow">NEW</span>`
                  : '';

            if (thumbUrl) {
              return `
                <button
                  type="button"
                  data-collection-slot="${esc(card.id)}"
                  data-discovered="true"
                  title="${esc(card.cardName)} (${rm.shortLabel}) · Owned ×${count}"
                  style="border-color:${isActive ? '#2dd4bf' : rm.tileBorder}"
                  class="relative aspect-[63/88] rounded-[4px] border overflow-visible bg-[#0a0c0d] cursor-pointer transition-transform duration-150 hover:scale-[1.07] hover:z-10 ${isActive ? 'ring-2 ring-[#2dd4bf] z-10' : ''}"
                >
                  <img
                    src="${thumbUrl}"
                    alt="${esc(card.cardName)} (${rm.shortLabel})"
                    class="w-full h-full object-cover block rounded-[3px]"
                    draggable="false"
                  />
                  ${cornerBadge}
                </button>`;
            }

            return `
              <button
                type="button"
                data-collection-slot="${esc(card.id)}"
                data-discovered="true"
                title="${esc(card.cardName)} (${rm.shortLabel}) · Owned ×${count}"
                style="background:${rm.tileBg};border-color:${isActive ? '#2dd4bf' : rm.tileBorder}"
                class="relative flex flex-col items-center justify-between aspect-[63/88] rounded-[4px] border px-1 py-1 font-mono cursor-pointer transition hover:brightness-125 ${isActive ? 'ring-1 ring-[#2dd4bf]' : ''}"
              >
                <div class="w-full flex items-center justify-between text-[8px] leading-none tabular-nums">
                  <span class="text-[#c5cfd4]">${esc(numLabel)}</span>
                  ${
                    count > 1
                      ? `<span class="text-[#f1f4f5] font-bold">×${count}</span>`
                      : isNew
                        ? `<span class="w-1.5 h-1.5 rounded-full bg-[#2dd4bf]" title="New pull"></span>`
                        : `<span style="color:${rm.color}">${rm.pip}</span>`
                  }
                </div>
                <span class="text-xs leading-none" style="color:${rm.color}" aria-hidden="true">${rm.pip}</span>
                <span class="w-full truncate text-center text-[8px] font-semibold text-[#f1f4f5] leading-tight">${esc(compactCardLabel(card))}</span>
              </button>`;
          })
          .join('')}
      </div>

      <div class="pt-2 border-t border-[#232c30] space-y-1.5 font-mono text-[10px]">
        <div class="flex items-center justify-between tabular-nums">
          <span style="color:${RARITY_META.common.color}">● ${commonProg.found}/${commonProg.total}</span>
          <span style="color:${RARITY_META.rare.color}">◆ ${rareProg.found}/${rareProg.total}</span>
          <span style="color:${RARITY_META['ultra-rare'].color}">★ ${ultraProg.found}/${ultraProg.total}</span>
        </div>
        <div class="flex items-center justify-between gap-2 text-[10px] text-[#85939a]">
          <span data-collection-note class="truncate">${esc(lastPullNote)}</span>
          ${
            snap.packsOpened > 0 || snap.discoveredCount > 0
              ? `<button type="button" data-collection-reset class="shrink-0 text-[#85939a] hover:text-[#f1f4f5] underline underline-offset-2 cursor-pointer">Reset</button>`
              : ''
          }
        </div>
      </div>
    `;
  }

  function renderPackCompleteOverlay(): void {
    if (!packCompleteOverlay) {
      return;
    }
    const state = controller.getState();
    const show = state.isOpen && !inspectingBinder && state.isPackComplete && !usingFallback;
    packCompleteOverlay.classList.toggle('hidden', !show);
    if (!show) {
      return;
    }

    const snap = collection.getSnapshot();
    let newCount = 0;
    let dupeCount = 0;
    for (const outcome of packPullOutcomes.values()) {
      if (outcome.isNew) {
        newCount += 1;
      } else {
        dupeCount += 1;
      }
    }
    const summaryText =
      snap.discoveredCount >= snap.totalCount
        ? `ALL ${snap.totalCount} / ${snap.totalCount} CARDS DISCOVERED!`
        : dupeCount > 0 && newCount > 0
          ? `+${newCount} NEW · ${dupeCount} DUPE`
          : dupeCount > 0
            ? `${dupeCount} DUPLICATES — KEEP HUNTING!`
            : `+${newCount} NEW CARDS ADDED TO BINDER`;

    packCompleteOverlay.innerHTML = `
      <div class="pointer-events-auto w-full max-w-[440px] rounded-lg border border-[#232c30] bg-[#0e1316]/95 backdrop-blur-md p-5 sm:p-6 space-y-4 shadow-2xl text-center">
        <div class="space-y-1">
          <div class="font-mono text-[11px] text-[#2dd4bf] uppercase tracking-[0.16em]">Pack #${snap.packsOpened} Collected</div>
          <h3 class="text-xl font-bold text-[#f1f4f5] tracking-tight">${esc(summaryText)}</h3>
          <p class="font-mono text-[11px] text-[#85939a] tabular-nums">
            Collection progress: ${String(snap.discoveredCount).padStart(2, '0')} / ${String(snap.totalCount).padStart(2, '0')}
          </p>
        </div>

        <div class="grid grid-cols-4 gap-2.5 pt-1">
          ${currentCards
            .map((card) => {
              const rm = RARITY_META[card.rarity];
              const outcome = packPullOutcomes.get(card.id);
              const thumb = getCardThumbnail(card);
              const pill = outcome?.isNew
                ? `<span class="absolute -top-1.5 -right-1 px-1.5 py-[1px] rounded bg-[#14b8a6] text-[8px] font-mono font-bold text-[#041214] shadow">NEW</span>`
                : `<span class="absolute -top-1.5 -right-1 px-1.5 py-[1px] rounded bg-[#0a0c0d]/95 border border-[#2dd4bf]/60 text-[8px] font-mono font-bold text-[#f1f4f5] tabular-nums shadow">×${outcome?.count ?? snap.ownedCounts[card.id] ?? 1}</span>`;
              return `
                <button
                  type="button"
                  data-collection-slot="${esc(card.id)}"
                  title="Inspect ${esc(card.cardName)}"
                  style="border-color:${rm.tileBorder}"
                  class="relative aspect-[63/88] rounded-[5px] border bg-[#0a0c0d] cursor-pointer transition-transform hover:scale-105"
                >
                  ${
                    thumb
                      ? `<img src="${thumb}" alt="${esc(card.cardName)}" class="w-full h-full object-cover block rounded-[4px]" draggable="false" />`
                      : `<span class="flex h-full items-center justify-center font-mono text-[9px] text-[#f1f4f5] px-1">${esc(compactCardLabel(card))}</span>`
                  }
                  ${pill}
                </button>`;
            })
            .join('')}
        </div>

        <div class="flex flex-wrap items-center justify-center gap-2.5 pt-2 font-mono text-xs">
          <button
            type="button"
            data-open-next-pack
            class="px-4 py-2.5 rounded border border-[#2dd4bf] bg-[#14b8a6]/20 text-[#f1f4f5] font-semibold hover:bg-[#14b8a6]/32 cursor-pointer transition"
          >Open Pack #${snap.packsOpened + 1} →</button>
          <button
            type="button"
            data-browse-collection
            class="${BTN}"
          >Browse Collection</button>
        </div>
      </div>
    `;
  }

  function renderDeckTabs(): void {
    if (!deckTabs) {
      return;
    }
    const state = controller.getState();
    const snap = collection.getSnapshot();
    const isStack = state.viewMode === 'stack';

    if (!inspectingBinder) {
      deckTabs.innerHTML = currentCards
        .map((card, idx) => {
          const collected = state.dismissedIndices.has(idx);
          const isCurrent = !state.isPackComplete && idx === state.activeIndex;
          const rm = RARITY_META[card.rarity];
          const outcome = packPullOutcomes.get(card.id);
          if (collected) {
            const tag = outcome?.isNew ? 'NEW' : `×${outcome?.count ?? 2}`;
            return `<span class="px-2.5 py-1 rounded border border-[#232c30] bg-[#0c1012] text-[#85939a]"><span class="text-[#2dd4bf]">✓</span> ${esc(card.cardName)} <span class="text-[9px] text-[#c5cfd4]">${tag}</span></span>`;
          }
          if (isCurrent) {
            return `<span class="px-2.5 py-1 rounded border border-[#2dd4bf] bg-[#14b8a6]/16 text-[#f1f4f5] font-semibold"><span style="color:${rm.color}">${rm.pip}</span> ${esc(card.cardName)}</span>`;
          }
          return `<span class="px-2.5 py-1 rounded border border-dashed border-[#232c30] bg-[#0a0c0d] text-[#5d6b73]">? Card ${idx + 1}</span>`;
        })
        .join('');
      return;
    }

    deckTabs.innerHTML = currentCards
      .map((card, idx) => {
        const isActive = isStack && idx === state.activeIndex;
        const seen = state.viewedIndices.has(idx);
        const rm = RARITY_META[card.rarity];
        const count = snap.ownedCounts[card.id] ?? 0;
        const badgeHtml =
          count > 1 ? `<span class="ml-1 text-[9px] text-[#85939a]">×${count}</span>` : '';
        const cls = isActive
          ? 'px-2.5 py-1 rounded border border-[#2dd4bf] bg-[#14b8a6]/16 text-[#f1f4f5] font-semibold cursor-pointer transition'
          : seen
            ? 'px-2.5 py-1 rounded border border-[#232c30] bg-[#111517] text-[#c5cfd4] hover:border-[#2dd4bf]/60 cursor-pointer transition'
            : 'px-2.5 py-1 rounded border border-[#232c30] bg-[#0c1012] text-[#85939a] hover:border-[#2dd4bf]/60 hover:text-[#f1f4f5] cursor-pointer transition';
        return `<button type="button" data-deck-jump="${idx}" class="${cls}"><span style="color:${rm.color}">${rm.pip}</span> ${esc(card.cardName)}${badgeHtml}</button>`;
      })
      .join('');
  }

  function refreshControls(): void {
    const state = controller.getState();
    const snap = collection.getSnapshot();
    const total = currentCards.length;
    const isPackOpening = state.isOpen && !inspectingBinder;
    const packDone = isPackOpening && state.isPackComplete;
    const isStack = state.viewMode === 'stack';

    if (layoutToggle) {
      layoutToggle.classList.toggle('hidden', isPackOpening || usingFallback);
    }
    if (deckNav) {
      deckNav.classList.toggle('hidden', !state.isOpen || packDone || usingFallback);
      deckNav.classList.toggle('flex', state.isOpen && !packDone && !usingFallback);
    }
    if (deckCounter) {
      deckCounter.textContent = `${String(state.activeIndex + 1).padStart(2, '0')} / ${String(total).padStart(2, '0')}`;
    }
    if (deckHint) {
      deckHint.textContent = isPackOpening
        ? 'Flick the card away to add it to your Collection, click moves to trigger demos, or press →.'
        : isStack
          ? 'Flick sideways to browse your Collection, click moves to trigger demos, or pick any thumbnail on the left.'
          : 'Hover to tilt foil, click moves to trigger demos, or click a card to flip.';
    }

    prevBtn?.classList.toggle('hidden', !isStack || isPackOpening);
    nextBtn?.classList.toggle('hidden', !isStack);
    flipBtn?.classList.toggle('hidden', !isStack);
    if (nextBtn) {
      if (isPackOpening) {
        const remaining = total - state.dismissedIndices.size;
        nextBtn.textContent = remaining <= 1 ? 'Collect & Finish ✓' : 'Collect & Next →';
      } else {
        nextBtn.textContent = 'Next →';
      }
    }

    for (const btn of viewModeBtns) {
      const active = btn.dataset['viewMode'] === state.viewMode;
      btn.className = active
        ? 'px-3 py-1.5 rounded-sm bg-[#14b8a6]/20 text-[#2dd4bf] font-semibold cursor-pointer transition'
        : 'px-3 py-1.5 rounded-sm text-[#85939a] hover:text-[#f1f4f5] cursor-pointer transition';
    }
    renderDeckTabs();
    renderCollectionPanel();
    renderPackCompleteOverlay();

    const active = packDone ? undefined : currentCards[state.activeIndex];
    if (deckLink) {
      if (isStack && active?.primaryLink) {
        deckLink.textContent = active.primaryLink.label;
        deckLink.href = active.primaryLink.href;
        deckLink.classList.remove('hidden');
      } else {
        deckLink.classList.add('hidden');
      }
    }
    if (cardDetail) {
      if (state.isOpen && isStack && !usingFallback && active) {
        const meta = CARD_TYPE_META[active.cardType];
        const rarity = RARITY_META[active.rarity];
        const ownedCount = snap.ownedCounts[active.id] ?? 0;
        const pullPill = isPackOpening
          ? ownedCount === 0
            ? `<span class="text-[#2dd4bf] font-semibold shrink-0">NEW PULL</span>`
            : `<span class="text-[#c5cfd4] shrink-0">DUPE ×${ownedCount + 1}</span>`
          : ownedCount > 1
            ? `<span class="text-[#c5cfd4] shrink-0">OWNED ×${ownedCount}</span>`
            : `<span class="text-[#85939a] shrink-0">IN BINDER</span>`;

        cardDetail.innerHTML = `
          <div class="flex items-center justify-between gap-2 font-mono text-[10.5px]">
            <div class="flex items-center gap-1.5 flex-wrap">
              <span class="inline-flex items-center gap-1 px-2 py-0.5 rounded font-semibold tracking-wide" style="color:${rarity.color};background:${rarity.pillBg};border:1px solid ${rarity.pillBorder}">
                ${rarity.pip} ${esc(rarity.label)}
              </span>
              <span class="inline-flex items-center gap-1 px-1.5 py-0.5 rounded font-semibold" style="color:${meta.accent};background:${meta.pillBg};border:1px solid ${meta.pillBorder}">
                ${esc(meta.label)}
              </span>
            </div>
            <span class="text-[#85939a] tabular-nums shrink-0">${esc(active.number)}/${String(catalogTotal).padStart(2, '0')}</span>
          </div>
          <div class="space-y-1">
            <div class="flex items-center justify-between gap-2 font-mono text-[10.5px] text-[#85939a]">
              <span>${esc(active.period)} · ${esc(active.badge)}</span>
              ${pullPill}
            </div>
            <h3 class="text-base font-bold text-[#f1f4f5] leading-snug">${esc(active.title)}</h3>
          </div>
          <p class="text-xs sm:text-[13px] text-[#c5cfd4] leading-relaxed">${esc(active.backDescription)}</p>
          <ul class="space-y-1.5 text-xs text-[#c5cfd4]">
            ${active.backBullets
              .map(
                (bullet) =>
                  `<li class="flex items-start gap-2"><span class="mt-0.5 font-mono" style="color:${rarity.color}">▸</span><span>${esc(bullet)}</span></li>`,
              )
              .join('')}
          </ul>
          <div class="pt-2.5 border-t border-[#232c30] flex flex-wrap items-center justify-between gap-2 font-mono text-[11px]">
            <span class="text-[#85939a]">${esc(active.stack.join(' · '))}</span>
            ${
              active.primaryLink
                ? `<a href="${esc(active.primaryLink.href)}" target="_blank" rel="noreferrer" class="font-semibold hover:underline" style="color:${meta.accent}">${esc(active.primaryLink.label)}</a>`
                : ''
            }
          </div>
        `;
        cardDetail.classList.remove('hidden');
      } else {
        cardDetail.classList.add('hidden');
      }
    }
  }

  function pushSync(direction: 'next' | 'prev' | null = null, dismissDir: 1 | -1 = -1): void {
    const state = controller.getState();
    pack3d?.syncDeck({
      active: state.activeIndex,
      layout: state.viewMode,
      flipped: flippedIndices(),
      dismissed: inspectingBinder ? new Set() : state.dismissedIndices,
      direction,
      dismissDir,
    });
    refreshControls();
  }

  function onDeckOpened(): void {
    collection.startPack();
    packPullOutcomes.clear();
    controller.open();
    lastPullNote = 'Flick each card to collect it!';
    packHint?.classList.add('hidden');
    deckControls?.classList.remove('hidden');
    deckControls?.classList.add('flex');
    pushSync(null);
  }

  function mountFallbackDemos(): void {
    unmountDemos();
    renderFallbackCards();
    for (const slot of container.querySelectorAll<HTMLElement>('[data-fallback-demo]')) {
      const demoId = slot.dataset['demoId'];
      if (demoId) {
        demoCleanups.push(registry.mount(demoId, slot));
      }
    }
  }

  function revealFallback(): void {
    const outcome = collection.recordPackPull(currentCards);
    const snap = collection.getSnapshot();
    lastPullNote =
      snap.discoveredCount >= snap.totalCount
        ? `Complete! ${snap.totalCount}/${snap.totalCount} discovered`
        : outcome.duplicateIds.size > 0
          ? `Pack #${snap.packsOpened}: +${outcome.newlyDiscoveredIds.size} new · ${outcome.duplicateIds.size} dupe`
          : `Pack #${snap.packsOpened}: +${outcome.newlyDiscoveredIds.size} new pulls!`;
    controller.open();
    stage?.classList.add('hidden');
    fallbackGrid?.classList.remove('hidden');
    fallbackGrid?.classList.add('grid');
    deckControls?.classList.remove('hidden');
    deckControls?.classList.add('flex');
    for (const btn of viewModeBtns) {
      btn.classList.add('hidden');
    }
    mountFallbackDemos();
    refreshControls();
  }

  function startOpen(): void {
    if (controller.getState().isOpen) {
      return;
    }
    if (pack3d) {
      pack3d.triggerRip();
      return;
    }
    usingFallback = true;
    if (openDelayMs <= 0) {
      revealFallback();
    } else {
      openTimer = window.setTimeout(revealFallback, openDelayMs);
    }
  }

  function loadFreshSealedPack(): void {
    if (openTimer !== null) {
      window.clearTimeout(openTimer);
      openTimer = null;
    }
    inspectingBinder = false;
    packPullOutcomes.clear();
    currentCards = collection.dealPack();
    controller.reseal();
    controller.setCardCount(currentCards.length, 0);
    unmountDemos();
    disposeSurfaces();
    if (pack3d) {
      surfaces = createSurfacesFor(currentCards);
      pack3d.setCards(currentCards, surfaces, { startOpened: false });
    }
    if (tearMeter) {
      tearMeter.style.width = '0%';
    }
    packCompleteOverlay?.classList.add('hidden');
    stage?.classList.remove('hidden');
    packHint?.classList.remove('hidden');
    fallbackGrid?.classList.add('hidden');
    fallbackGrid?.classList.remove('grid');
    deckControls?.classList.add('hidden');
    deckControls?.classList.remove('flex');
    deckNav?.classList.add('hidden');
    deckNav?.classList.remove('flex');
    for (const btn of viewModeBtns) {
      btn.classList.remove('hidden');
    }
    refreshControls();
  }

  function inspectDiscoveredCard(cardId: string): void {
    const snap = collection.getSnapshot();
    const card = catalog.find((c) => c.id === cardId);
    if (!card) {
      return;
    }
    if ((snap.ownedCounts[cardId] ?? 0) === 0) {
      lastPullNote = `Rip more packs to unlock ${card.number} (${RARITY_META[card.rarity].shortLabel})`;
      renderCollectionPanel();
      return;
    }

    if (inspectingBinder && controller.getState().isOpen) {
      const existingIdx = currentCards.findIndex((c) => c.id === cardId);
      if (existingIdx >= 0) {
        controller.setViewMode('stack');
        controller.selectCard(existingIdx);
        pushSync(null);
        return;
      }
    }

    const discoveredCards = catalog.filter((c) => (snap.ownedCounts[c.id] ?? 0) > 0);
    const targetIdx = Math.max(
      0,
      discoveredCards.findIndex((c) => c.id === cardId),
    );
    inspectingBinder = true;
    currentCards = discoveredCards;
    controller.open();
    controller.setCardCount(currentCards.length, targetIdx);

    if (pack3d) {
      disposeSurfaces();
      surfaces = createSurfacesFor(currentCards);
      pack3d.setCards(currentCards, surfaces, { startOpened: true, activeIndex: targetIdx });
      stage?.classList.remove('hidden');
      packHint?.classList.add('hidden');
      packCompleteOverlay?.classList.add('hidden');
      deckControls?.classList.remove('hidden');
      deckControls?.classList.add('flex');
      pushSync(null);
    } else {
      usingFallback = true;
      stage?.classList.add('hidden');
      fallbackGrid?.classList.remove('hidden');
      fallbackGrid?.classList.add('grid');
      deckControls?.classList.remove('hidden');
      deckControls?.classList.add('flex');
      mountFallbackDemos();
      refreshControls();
    }
  }

  function collectActivePackCard(dismissDir: 1 | -1): void {
    const state = controller.getState();
    if (!state.isOpen || state.isPackComplete) {
      return;
    }
    const { dismissedIndex, complete } = controller.dismissActiveCard();
    const card = currentCards[dismissedIndex];
    if (card) {
      const outcome = collection.recordCardPull(card);
      packPullOutcomes.set(card.id, outcome);
      lastPullNote = outcome.isNew
        ? `Collected ${card.cardName} (NEW!)`
        : `Collected ${card.cardName} (×${outcome.count})`;
    }
    if (complete) {
      collection.completePack();
      const snap = collection.getSnapshot();
      lastPullNote =
        snap.discoveredCount >= snap.totalCount
          ? `Complete! ${snap.totalCount}/${snap.totalCount} discovered`
          : `Pack #${snap.packsOpened} done · open another!`;
    }
    pushSync(null, dismissDir);
  }

  function step(direction: 'next' | 'prev'): void {
    if (!controller.getState().isOpen || usingFallback) {
      return;
    }
    if (!inspectingBinder) {
      collectActivePackCard(direction === 'next' ? -1 : 1);
      return;
    }
    if (direction === 'next') {
      controller.nextCard();
    } else {
      controller.prevCard();
    }
    pushSync(direction);
  }

  function flipIndex(index: number): void {
    const card = currentCards[index];
    if (!card) {
      return;
    }
    controller.toggleFlip(card.id);
    pushSync(null);
  }

  if (packCanvas) {
    surfaces = createSurfacesFor(currentCards);
    pack3d = mountPackScene3d(packCanvas, {
      cards: currentCards,
      surfaces,
      collectionTotal: catalogTotal,
      onTearProgress: (progress) => {
        if (tearMeter) {
          tearMeter.style.width = `${Math.round(progress * 100)}%`;
        }
      },
      onOpened: onDeckOpened,
      onFlick: step,
      onCardClick: flipIndex,
      onSelect: (index) => {
        if (!inspectingBinder) {
          return;
        }
        controller.selectCard(index);
        pushSync(null);
      },
    });
    if (!pack3d) {
      packCanvas.classList.add('hidden');
      disposeSurfaces();
    }
  }

  renderCollectionPanel();

  if (typeof document !== 'undefined' && document.fonts?.ready) {
    void document.fonts.ready.then(() => {
      if (!disposed && thumbnailCache.size > 0) {
        thumbnailCache.clear();
        renderCollectionPanel();
      }
    });
  }

  const onContainerClick = (e: MouseEvent): void => {
    const target = e.target;
    if (!(target instanceof HTMLElement)) {
      return;
    }
    const viewBtn = target.closest<HTMLButtonElement>('[data-view-mode]');
    if (viewBtn) {
      const mode = viewBtn.dataset['viewMode'];
      if (mode === 'stack' || mode === 'spread') {
        controller.setViewMode(mode as DeckViewMode);
        pushSync(null);
      }
      return;
    }
    const jumpBtn = target.closest<HTMLButtonElement>('[data-deck-jump]');
    if (jumpBtn) {
      controller.setViewMode('stack');
      controller.selectCard(Number(jumpBtn.dataset['deckJump'] ?? 0));
      pushSync(null);
      return;
    }
    const slotBtn = target.closest<HTMLButtonElement>('[data-collection-slot]');
    if (slotBtn) {
      const id = slotBtn.dataset['collectionSlot'];
      if (id) {
        inspectDiscoveredCard(id);
      }
      return;
    }
    if (target.closest('[data-open-next-pack]')) {
      loadFreshSealedPack();
      return;
    }
    if (target.closest('[data-browse-collection]')) {
      const snap = collection.getSnapshot();
      const firstDiscovered = catalog.find((c) => (snap.ownedCounts[c.id] ?? 0) > 0);
      if (firstDiscovered) {
        inspectDiscoveredCard(firstDiscovered.id);
      }
      return;
    }
    if (target.closest('[data-collection-reset]')) {
      collection.resetCollection();
      lastPullNote = 'Collection reset · rip a fresh booster!';
      loadFreshSealedPack();
    }
  };

  const onMobileBinderToggle = (): void => {
    mobileBinderOpen = !mobileBinderOpen;
    renderCollectionPanel();
  };

  const onKeyDown = (e: KeyboardEvent): void => {
    const state = controller.getState();
    if (!state.isOpen || state.viewMode !== 'stack' || state.isPackComplete) {
      return;
    }
    if (e.key === 'ArrowRight') {
      step('next');
    } else if (e.key === 'ArrowLeft' && inspectingBinder) {
      step('prev');
    }
  };

  const onPrev = (): void => {
    step('prev');
  };
  const onNext = (): void => {
    step('next');
  };
  const onFlip = (): void => {
    flipIndex(controller.getState().activeIndex);
  };

  tearTriggerBtn?.addEventListener('click', startOpen);
  resealBtn?.addEventListener('click', loadFreshSealedPack);
  prevBtn?.addEventListener('click', onPrev);
  nextBtn?.addEventListener('click', onNext);
  flipBtn?.addEventListener('click', onFlip);
  mobileBinderToggle?.addEventListener('click', onMobileBinderToggle);
  container.addEventListener('click', onContainerClick);
  window.addEventListener('keydown', onKeyDown);

  return () => {
    disposed = true;
    thumbnailCache.clear();
    if (openTimer !== null) {
      window.clearTimeout(openTimer);
    }
    pack3d?.dispose();
    disposeSurfaces();
    unmountDemos();
    tearTriggerBtn?.removeEventListener('click', startOpen);
    resealBtn?.removeEventListener('click', loadFreshSealedPack);
    prevBtn?.removeEventListener('click', onPrev);
    nextBtn?.removeEventListener('click', onNext);
    flipBtn?.removeEventListener('click', onFlip);
    mobileBinderToggle?.removeEventListener('click', onMobileBinderToggle);
    container.removeEventListener('click', onContainerClick);
    window.removeEventListener('keydown', onKeyDown);
  };
}
