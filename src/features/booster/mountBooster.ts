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

interface RarityMeta {
  readonly label: string;
  readonly pip: string;
  readonly color: string;
  /** Hairline colour of a discovered binder slot. */
  readonly edge: string;
}

/** Card types are named in plain text. The page has one accent, so no colour per type. */
const CARD_TYPE_LABEL: Record<CardTypeId, string> = {
  neural: 'Machine learning',
  vision: 'Vision & graphics',
  robotics: 'Hardware & sims',
  systems: 'Systems & tooling',
};

const RARITY_META: Record<CardRarity, RarityMeta> = {
  common: { label: 'Common', pip: '●', color: '#94a3b8', edge: '#2c383e' },
  rare: { label: 'Rare', pip: '◆', color: '#2dd4bf', edge: 'rgba(45, 212, 191, 0.55)' },
  'ultra-rare': {
    label: 'Ultra Rare',
    pip: '★',
    color: '#f5c84c',
    edge: 'rgba(245, 200, 76, 0.7)',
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
  /** Reports collection progress whenever it changes (and once at mount). */
  readonly onCollectionChange?: (progress: {
    readonly discovered: number;
    readonly total: number;
  }) => void;
}

/** Controls are mono text on a hairline underline; the one filled control is the primary action. */
const TEXT_BTN = 'text-btn text-xs';
const PRIMARY_BTN =
  'inline-flex items-center px-4 py-2.5 bg-[#2dd4bf] text-[#041214] font-mono text-xs font-semibold uppercase tracking-[0.08em] hover:bg-[#f1f4f5] cursor-pointer transition-colors';
const VIEW_BTN_ON =
  'text-[#2dd4bf] underline decoration-[#2dd4bf] underline-offset-[5px] cursor-pointer';
const VIEW_BTN_OFF = 'text-[#85939a] hover:text-[#f1f4f5] cursor-pointer transition-colors';

/** A new pull is marked the way the logo marks its live node: one solid teal dot. */
const NEW_DOT =
  '<span class="absolute -top-[3px] -right-[3px] h-[7px] w-[7px] rounded-full bg-[#2dd4bf] ring-2 ring-[#0a0c0d]" title="New pull"></span>';

function pad2(value: number): string {
  return String(value).padStart(2, '0');
}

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
  const packPullOutcomes = new Map<string, { readonly isNew: boolean; readonly count: number }>();

  const controller = createBoosterController(currentCards.length);
  const catalogTotal = catalog.length;

  const tierTotal = (rarity: CardRarity): number =>
    catalog.filter((card) => card.rarity === rarity).length;

  container.innerHTML = `
    <header class="relative z-10 grid gap-x-12 gap-y-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,27rem)] lg:items-start">
      <div>
        <div class="label">02 · Projects</div>
        <h2 class="section-title mt-3 text-[#f1f4f5]">My Projects</h2>
      </div>
      <div class="space-y-4 lg:pt-1">
        <p class="text-[15px] sm:text-base text-[#c5cfd4] leading-relaxed text-pretty">
          ${catalogTotal} things I've built, dealt ${currentCards.length} to a pack: ${tierTotal('common')} common, ${tierTotal('rare')} <span class="text-[#2dd4bf]">rare</span>, ${tierTotal('ultra-rare')} <span class="text-[#f5c84c]">ultra rare</span>. Each card runs a live demo on its face and carries the write-up on its back.
        </p>
        <div data-deck-controls class="hidden flex-wrap items-center gap-x-6 gap-y-2 font-mono text-xs">
          <div data-layout-toggle class="inline-flex items-center gap-3" role="group" aria-label="Deck layout">
            <button type="button" data-view-mode="stack" class="${VIEW_BTN_ON}">Stack</button>
            <span class="text-[#394850]" aria-hidden="true">/</span>
            <button type="button" data-view-mode="spread" class="${VIEW_BTN_OFF}">Spread</button>
          </div>
          <button type="button" data-booster-reseal-btn class="${TEXT_BTN}">New booster +</button>
        </div>
      </div>
    </header>

    <div class="relative">
      <aside
        data-collection-panel
        data-spread="false"
        aria-label="Project card collection"
        class="relative z-10 mb-8 select-none xl:mb-0 xl:absolute xl:right-0 xl:top-[320px] 2xl:top-[370px] xl:-translate-y-1/2 xl:w-[min(17rem,calc(50%-20.5rem))] 2xl:w-[min(19rem,calc(50%-23.5rem))] xl:data-[spread=true]:hidden"
      ></aside>

      <div data-stage class="relative w-full h-[460px] sm:h-[560px] lg:h-[640px] 2xl:h-[740px] select-none">
        <canvas data-pack-canvas class="absolute z-0 inset-0 w-full h-full max-w-full lg:inset-auto lg:-top-36 lg:h-[calc(100%+18rem)] lg:left-1/2 lg:-translate-x-1/2 lg:w-[100vw] lg:max-w-none block touch-pan-y"></canvas>

        <div data-pack-hint class="absolute z-10 inset-x-0 bottom-1 sm:-bottom-4 flex flex-col items-center gap-3 pointer-events-none">
          <div class="w-48 sm:w-56 h-[2px] bg-[#232c30]" aria-hidden="true">
            <div data-tear-meter class="h-full w-0 bg-[#2dd4bf] transition-[width] duration-75"></div>
          </div>
          <div class="flex flex-wrap items-baseline justify-center gap-x-3 gap-y-1 font-mono text-xs text-[#85939a] text-center px-2">
            <span data-pack-number class="text-[#f1f4f5]">Pack #1</span>
            <span class="hidden sm:inline">Drag across the top seal to tear it, drag the pack to turn it,</span>
            <span class="sm:hidden">Swipe the top seal,</span>
            <button type="button" data-tear-zone class="pointer-events-auto text-btn !text-[#2dd4bf]">or rip it open</button>
          </div>
        </div>

        <div
          data-pack-complete
          class="hidden absolute inset-0 z-20 flex items-center justify-center pointer-events-none"
        ></div>
      </div>

      <div data-deck-nav class="relative z-10 hidden flex-col items-center gap-5 pt-5 sm:pt-7">
        <div class="flex flex-wrap items-baseline justify-center gap-x-6 gap-y-3 font-mono text-xs">
          <button type="button" data-deck-prev class="${TEXT_BTN}">← Prev</button>
          <span data-deck-counter class="text-[#85939a] tabular-nums">01 / 04</span>
          <button type="button" data-deck-next class="${TEXT_BTN} !text-[#2dd4bf]">Next →</button>
          <button type="button" data-deck-flip class="${TEXT_BTN}">Flip ↻</button>
        </div>
        <div data-deck-tabs class="trace w-full max-w-[44rem] font-mono text-[11px]"></div>
        <p data-deck-hint class="font-mono text-[11px] text-[#85939a] text-center max-w-[44rem]"></p>
      </div>

      <aside
        data-card-detail
        aria-live="polite"
        class="hidden relative z-10 mx-auto mt-10 max-w-[40rem] select-text xl:mx-0 xl:mt-0 xl:max-w-none xl:absolute xl:left-0 xl:top-[320px] 2xl:top-[370px] xl:-translate-y-1/2 xl:w-[min(24rem,calc(50%-15.5rem))] 2xl:w-[min(26rem,calc(50%-17.5rem))]"
      ></aside>
    </div>

    <div data-fallback-grid class="hidden grid-cols-1 md:grid-cols-2 gap-x-10 gap-y-12"></div>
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
  const deckCounter = container.querySelector<HTMLElement>('[data-deck-counter]');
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

    const url = renderCardThumbnailDataUrl(card, artCanvas, catalogTotal, 208);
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
        <article class="border-t border-[#232c30] pt-4 space-y-3">
          <div class="flex items-baseline justify-between gap-3 font-mono text-[11px] uppercase tracking-[0.08em]">
            <span class="text-[#85939a]">${esc(card.number)} · ${esc(card.category)} · ${esc(card.period)}</span>
            <span style="color:${rarity.color}">${rarity.pip} ${rarity.label}</span>
          </div>
          <h3 class="text-xl font-bold tracking-tight text-[#f1f4f5]">${esc(card.title)}</h3>
          <p class="text-sm text-[#c5cfd4] leading-relaxed">${esc(card.summary)}</p>
          <div data-fallback-demo="${esc(card.id)}" data-demo-id="${esc(card.demoId)}"></div>
          <div class="font-mono text-xs text-[#85939a]">${esc(card.stack.join(' · '))}</div>
        </article>`;
      })
      .join('');
  }

  let reportedDiscovered = -1;

  function renderCollectionPanel(): void {
    const snap = collection.getSnapshot();
    if (snap.discoveredCount !== reportedDiscovered) {
      reportedDiscovered = snap.discoveredCount;
      options.onCollectionChange?.({ discovered: snap.discoveredCount, total: snap.totalCount });
    }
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
    if (!collectionPanel) {
      return;
    }

    // Beside the stage (wide screens) the binder would sit under a spread deck, so it steps aside.
    collectionPanel.dataset['spread'] = String(
      state.isOpen && state.viewMode === 'spread' && !usingFallback,
    );

    const tally = (rarity: CardRarity): string => {
      const progress = snap.rarityProgress[rarity];
      const rm = RARITY_META[rarity];
      return `<span title="${rm.label}"><span style="color:${rm.color}">${rm.pip}</span> ${progress.found}/${progress.total}</span>`;
    };

    collectionPanel.innerHTML = `
      <div class="h-px bg-[#232c30]" aria-hidden="true">
        <div class="h-full bg-[#2dd4bf] transition-[width] duration-300" style="width:${pct}%"></div>
      </div>
      <div class="mt-3 flex items-end justify-between gap-4">
        <div>
          <div class="label">Collection</div>
          <div data-collection-progress class="mt-1.5 text-3xl xl:text-5xl font-bold leading-none tracking-[-0.04em] text-[#5d6b73] tabular-nums"><span class="text-[#f1f4f5]">${pad2(snap.discoveredCount)}</span> / ${pad2(snap.totalCount)}</div>
        </div>
        <div class="font-mono text-[10px] uppercase tracking-[0.08em] text-[#85939a] text-right tabular-nums">
          ${snap.packsOpened} ${snap.packsOpened === 1 ? 'pack' : 'packs'} opened
        </div>
      </div>

      <div class="mt-4 grid grid-cols-8 lg:grid-cols-16 xl:grid-cols-4 gap-1.5" role="list" aria-label="Series 01 cards">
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
                  title="Undiscovered ${rm.label} (${card.number})"
                  class="flex flex-col items-center justify-center gap-1.5 aspect-[63/88] rounded-[3px] border border-[#1e272b] font-mono text-[#47565d] hover:border-[#394850] hover:text-[#85939a] cursor-pointer transition-colors"
                >
                  <span class="text-[9px] leading-none tabular-nums">${esc(numLabel)}</span>
                  <span class="text-[7px] leading-none" style="color:${rm.color};opacity:0.6" aria-hidden="true">${rm.pip}</span>
                </button>`;
            }

            const thumbUrl = getCardThumbnail(card);
            const marker =
              count > 1
                ? `<span class="absolute -bottom-px -right-px px-[3px] py-px bg-[#0a0c0d] font-mono text-[8px] leading-none text-[#f1f4f5] tabular-nums">×${count}</span>`
                : isNew
                  ? NEW_DOT
                  : '';
            const activeCls = isActive
              ? 'outline outline-1 outline-offset-2 outline-[#2dd4bf]'
              : '';

            if (thumbUrl) {
              return `
                <button
                  type="button"
                  data-collection-slot="${esc(card.id)}"
                  data-discovered="true"
                  title="${esc(card.cardName)} (${rm.label}) · Owned ×${count}"
                  style="border-color:${isActive ? '#2dd4bf' : rm.edge}"
                  class="relative aspect-[63/88] rounded-[3px] border bg-[#0a0c0d] cursor-pointer transition-transform duration-150 hover:-translate-y-0.5 ${activeCls}"
                >
                  <img
                    src="${thumbUrl}"
                    alt="${esc(card.cardName)} (${rm.label})"
                    class="w-full h-full object-cover block rounded-[2px]"
                    draggable="false"
                  />
                  ${marker}
                </button>`;
            }

            return `
              <button
                type="button"
                data-collection-slot="${esc(card.id)}"
                data-discovered="true"
                title="${esc(card.cardName)} (${rm.label}) · Owned ×${count}"
                style="border-color:${isActive ? '#2dd4bf' : rm.edge}"
                class="relative flex flex-col items-center justify-center gap-1 aspect-[63/88] rounded-[3px] border px-0.5 font-mono cursor-pointer ${activeCls}"
              >
                <span class="text-[9px] leading-none tabular-nums" style="color:${rm.color}">${esc(numLabel)}</span>
                <span class="w-full truncate text-center text-[8px] text-[#f1f4f5] leading-tight">${esc(compactCardLabel(card))}</span>
                ${marker}
              </button>`;
          })
          .join('')}
      </div>

      <div class="mt-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 font-mono text-[10px] text-[#85939a] tabular-nums">
        <div class="flex items-center gap-3">${tally('common')}${tally('rare')}${tally('ultra-rare')}</div>
        <div class="flex min-w-0 items-center gap-3">
          <span data-collection-note class="truncate">${esc(lastPullNote)}</span>
          ${
            snap.packsOpened > 0 || snap.discoveredCount > 0
              ? `<button type="button" data-collection-reset class="text-btn shrink-0">Reset</button>`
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
        ? `All ${snap.totalCount} found`
        : dupeCount > 0 && newCount > 0
          ? `${newCount} new, ${dupeCount} ${dupeCount === 1 ? 'duplicate' : 'duplicates'}`
          : dupeCount > 0
            ? `${dupeCount} duplicates this time`
            : `${newCount} new cards`;

    packCompleteOverlay.innerHTML = `
      <div class="pointer-events-auto w-full max-w-[34rem] px-4 text-center">
        <div class="label text-[#2dd4bf]">Pack #${snap.packsOpened} collected</div>
        <h3 class="section-title mt-3 text-[#f1f4f5]">${esc(summaryText)}</h3>

        <div class="mt-8 grid grid-cols-4 gap-3 sm:gap-4">
          ${currentCards
            .map((card) => {
              const rm = RARITY_META[card.rarity];
              const outcome = packPullOutcomes.get(card.id);
              const thumb = getCardThumbnail(card);
              const marker = outcome?.isNew
                ? NEW_DOT
                : `<span class="absolute -bottom-px -right-px px-1 py-px bg-[#0a0c0d] font-mono text-[9px] leading-none text-[#f1f4f5] tabular-nums">×${outcome?.count ?? snap.ownedCounts[card.id] ?? 1}</span>`;
              return `
                <button
                  type="button"
                  data-collection-slot="${esc(card.id)}"
                  title="Inspect ${esc(card.cardName)}"
                  style="border-color:${rm.edge}"
                  class="relative aspect-[63/88] rounded-[4px] border bg-[#0a0c0d] cursor-pointer transition-transform duration-150 hover:-translate-y-1"
                >
                  ${
                    thumb
                      ? `<img src="${thumb}" alt="${esc(card.cardName)}" class="w-full h-full object-cover block rounded-[3px]" draggable="false" />`
                      : `<span class="flex h-full items-center justify-center font-mono text-[9px] text-[#f1f4f5] px-1">${esc(compactCardLabel(card))}</span>`
                  }
                  ${marker}
                </button>`;
            })
            .join('')}
        </div>

        <p class="mt-6 font-mono text-[11px] text-[#85939a] tabular-nums">
          Collection ${pad2(snap.discoveredCount)} / ${pad2(snap.totalCount)}
        </p>
        <div class="mt-6 flex flex-wrap items-center justify-center gap-x-6 gap-y-3">
          <button type="button" data-open-next-pack class="${PRIMARY_BTN}">Open pack #${snap.packsOpened + 1} →</button>
          <button type="button" data-browse-collection class="${TEXT_BTN}">Browse the collection</button>
        </div>
      </div>
    `;
  }

  /**
   * The pack in hand, drawn like the route in the hero: one ring per card, the card you are
   * holding as the solid live node. Browsing the binder needs no list, the binder is the list.
   */
  function renderDeckTabs(): void {
    if (!deckTabs) {
      return;
    }
    deckTabs.classList.toggle('hidden', inspectingBinder);
    if (inspectingBinder) {
      deckTabs.innerHTML = '';
      return;
    }
    const state = controller.getState();
    deckTabs.innerHTML = currentCards
      .map((card, idx) => {
        const collected = state.dismissedIndices.has(idx);
        const inHand = !state.isPackComplete && idx === state.activeIndex;
        const outcome = packPullOutcomes.get(card.id);
        const hopState = collected ? 'done' : inHand ? 'last' : 'pending';
        const label = collected || inHand ? esc(card.cardName) : 'sealed';
        const note = collected
          ? outcome?.isNew
            ? 'new'
            : `×${outcome?.count ?? 2}`
          : inHand
            ? 'in hand'
            : '';
        return `<div class="trace-hop" data-state="${hopState}" data-link="${collected ? 'lit' : 'dim'}"><span class="ring-node"></span><span class="trace-idx">${pad2(idx + 1)}</span><span class="trace-label">${label}</span><span class="trace-ms">${note}</span></div>`;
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
      deckCounter.textContent = `${pad2(state.activeIndex + 1)} / ${pad2(total)}`;
    }
    if (deckHint) {
      deckHint.textContent = isPackOpening
        ? 'Flick the card away to collect it, or press →. Click a move on the card to run its demo.'
        : isStack
          ? 'Flick sideways to browse, or pick any card in the collection. Click a move to run its demo.'
          : 'Hover a card to tilt the foil. Click it to flip.';
    }

    prevBtn?.classList.toggle('hidden', !isStack || isPackOpening);
    nextBtn?.classList.toggle('hidden', !isStack);
    flipBtn?.classList.toggle('hidden', !isStack);
    if (nextBtn) {
      if (isPackOpening) {
        const remaining = total - state.dismissedIndices.size;
        nextBtn.textContent = remaining <= 1 ? 'Collect & finish ✓' : 'Collect & next →';
      } else {
        nextBtn.textContent = 'Next →';
      }
    }

    for (const btn of viewModeBtns) {
      btn.className = btn.dataset['viewMode'] === state.viewMode ? VIEW_BTN_ON : VIEW_BTN_OFF;
    }
    renderDeckTabs();
    renderCollectionPanel();
    renderPackCompleteOverlay();

    const active = packDone ? undefined : currentCards[state.activeIndex];
    if (cardDetail) {
      if (state.isOpen && isStack && !usingFallback && active) {
        const rarity = RARITY_META[active.rarity];
        const ownedCount = snap.ownedCounts[active.id] ?? 0;
        const pullNote = isPackOpening
          ? ownedCount === 0
            ? `<span class="text-[#2dd4bf]">New pull</span>`
            : `Duplicate ×${ownedCount + 1}`
          : ownedCount > 1
            ? `Owned ×${ownedCount}`
            : 'In the binder';

        cardDetail.innerHTML = `
          <div class="flex items-baseline justify-between gap-3 border-t border-[#232c30] pt-3 font-mono text-[11px] uppercase tracking-[0.08em]">
            <span><span style="color:${rarity.color}">${rarity.pip} ${esc(rarity.label)}</span><span class="text-[#85939a]"> · ${esc(CARD_TYPE_LABEL[active.cardType])}</span></span>
            <span class="text-[#85939a] tabular-nums shrink-0">${esc(active.number)} / ${pad2(catalogTotal)}</span>
          </div>
          <h3 class="mt-4 text-2xl 2xl:text-[1.75rem] font-bold tracking-tight leading-[1.1] text-[#f1f4f5] text-balance">${esc(active.title)}</h3>
          <div class="mt-2 font-mono text-[11px] text-[#85939a]">${esc(active.period)} · ${esc(active.badge)} · ${pullNote}</div>
          <p class="mt-4 text-sm text-[#c5cfd4] leading-relaxed">${esc(active.backDescription)}</p>
          <ul class="mt-4 space-y-2 text-[13px] leading-snug text-[#c5cfd4]">
            ${active.backBullets
              .map(
                (bullet) =>
                  `<li class="flex items-start gap-3"><span class="ring-node mt-[5px]" data-state="dim"></span><span>${esc(bullet)}</span></li>`,
              )
              .join('')}
          </ul>
          <div class="mt-5 pt-3 border-t border-[#232c30] flex flex-wrap items-baseline justify-between gap-x-4 gap-y-2 font-mono text-[11px]">
            <span class="text-[#85939a]">${esc(active.stack.join(' · '))}</span>
            ${
              active.primaryLink
                ? `<a href="${esc(active.primaryLink.href)}" target="_blank" rel="noreferrer" class="text-btn !text-[#2dd4bf]">${esc(active.primaryLink.label)}</a>`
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
    lastPullNote = 'Flick each card to collect it';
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
          : `Pack #${snap.packsOpened}: +${outcome.newlyDiscoveredIds.size} new`;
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
      pack3d.setCards(currentCards, surfaces, {
        startOpened: false,
        packNumber: collection.getSnapshot().packsOpened + 1,
      });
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
      lastPullNote = `Rip more packs to unlock ${card.number} (${RARITY_META[card.rarity].label})`;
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
        ? `Collected ${card.cardName}, new`
        : `Collected ${card.cardName}, ×${outcome.count}`;
    }
    if (complete) {
      collection.completePack();
      const snap = collection.getSnapshot();
      lastPullNote =
        snap.discoveredCount >= snap.totalCount
          ? `Complete! ${snap.totalCount}/${snap.totalCount} discovered`
          : `Pack #${snap.packsOpened} done, open another`;
    }
    pushSync(null, dismissDir);
  }

  function step(direction: 'next' | 'prev', throwDir?: 1 | -1): void {
    if (!controller.getState().isOpen || usingFallback) {
      return;
    }
    if (!inspectingBinder) {
      // A flick throws the card the way the hand went; the button and the arrow key send it right.
      collectActivePackCard(throwDir ?? (direction === 'next' ? -1 : 1));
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
    const firstCards = currentCards;
    pack3d = mountPackScene3d(packCanvas, {
      cards: firstCards,
      makeScene: (demoId, resolution) => registry.create(demoId, resolution),
      packNumber: collection.getSnapshot().packsOpened + 1,
      // The scene builds itself over the first frames and asks for the demos when it reaches the
      // cards. If another pack was dealt before that, these cards are never shown.
      surfaces: () => {
        if (currentCards !== firstCards) {
          return [];
        }
        surfaces = createSurfacesFor(firstCards);
        return surfaces;
      },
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
      lastPullNote = 'Collection reset';
      loadFreshSealedPack();
    }
  };

  const onKeyDown = (e: KeyboardEvent): void => {
    const state = controller.getState();
    if (!state.isOpen || state.viewMode !== 'stack' || state.isPackComplete) {
      return;
    }
    if (e.key === 'ArrowRight') {
      step('next', 1);
    } else if (e.key === 'ArrowLeft' && inspectingBinder) {
      step('prev');
    }
  };

  const onPrev = (): void => {
    step('prev');
  };
  const onNext = (): void => {
    step('next', 1);
  };
  const onFlip = (): void => {
    flipIndex(controller.getState().activeIndex);
  };

  tearTriggerBtn?.addEventListener('click', startOpen);
  resealBtn?.addEventListener('click', loadFreshSealedPack);
  prevBtn?.addEventListener('click', onPrev);
  nextBtn?.addEventListener('click', onNext);
  flipBtn?.addEventListener('click', onFlip);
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
    container.removeEventListener('click', onContainerClick);
    window.removeEventListener('keydown', onKeyDown);
  };
}
