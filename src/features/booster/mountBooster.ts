/**
 * "My Projects": a Three.js booster pack that is torn open, and a flickable deck of real 3D cards.
 * The pack, the cards inside it, and the deck are the same meshes in one transparent WebGL scene;
 * the live demos are canvases drawn onto a plane on each card's art window, with pointer input
 * ray-cast into them.
 *
 * Credits / open-source inspirations:
 * - Stack depth offsets, ease-out-back reveal and swipe-to-cycle deck: `selop/pokebox`
 *   (MIT, https://github.com/selop/pokebox).
 * - Pointer-driven foil/glare feel: `simeydotme/pokemon-cards-css`
 *   (GPL-3.0, https://github.com/simeydotme/pokemon-cards-css). No code copied; re-done as a
 *   Three.js clearcoat + pointer light.
 */
import type { CardTypeId, ProjectCardData } from '../../data/site';
import type { DemoCleanup, DemoRegistry } from '../demos/registry';
import type { DemoSurface } from '../demos/surface';
import { type DeckViewMode, createBoosterController } from './boosterState';
import { type PackScene3dHandle, mountPackScene3d } from './packScene3d';

interface CardTypeMeta {
  readonly label: string;
  readonly tagline: string;
  readonly accent: string;
  readonly pillBg: string;
  readonly pillBorder: string;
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
    tagline: 'Computer Vision & Live Sim',
    accent: '#5eead4',
    pillBg: 'rgba(20, 184, 166, 0.16)',
    pillBorder: 'rgba(94, 234, 212, 0.42)',
  },
  robotics: {
    label: 'ROBOTICS',
    tagline: 'Autonomous Hardware & Nav',
    accent: '#fdba74',
    pillBg: 'rgba(249, 115, 22, 0.16)',
    pillBorder: 'rgba(253, 186, 116, 0.42)',
  },
  systems: {
    label: 'SYSTEMS',
    tagline: 'Developer Tooling & OSS',
    accent: '#6ee7b7',
    pillBg: 'rgba(16, 185, 129, 0.16)',
    pillBorder: 'rgba(110, 231, 183, 0.42)',
  },
};

function esc(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

export interface BoosterOptions {
  readonly openDelayMs?: number;
}

const BTN =
  'px-3.5 py-2 rounded border border-[#232c30] bg-[#111517] text-[#f1f4f5] hover:border-[#2dd4bf] hover:text-[#2dd4bf] cursor-pointer transition';

export function mountBooster(
  container: HTMLElement,
  cards: readonly ProjectCardData[],
  registry: DemoRegistry,
  options: BoosterOptions = {},
): () => void {
  const openDelayMs = options.openDelayMs ?? 0;
  const controller = createBoosterController(cards.length);
  const total = cards.length;

  container.innerHTML = `
    <div class="relative z-10 flex flex-wrap items-end justify-between gap-4">
      <div class="space-y-2">
        <div class="font-mono text-xs text-[#85939a] uppercase tracking-[0.16em]">02 · Projects</div>
        <h2 class="text-3xl sm:text-4xl 2xl:text-5xl font-bold text-[#f1f4f5] tracking-tight">My Projects</h2>
        <p class="text-sm sm:text-base text-[#85939a] max-w-2xl">
          Rip open the pack and flick through what I&apos;ve built. Each card carries a live interactive preview with project notes alongside.
        </p>
      </div>

      <div data-deck-controls class="hidden flex-wrap items-center gap-2 font-mono text-xs">
        <div class="inline-flex rounded border border-[#232c30] bg-[#111517] p-0.5" role="group" aria-label="Deck layout">
          <button type="button" data-view-mode="stack" class="px-3 py-1.5 rounded-sm bg-[#14b8a6]/20 text-[#2dd4bf] font-semibold cursor-pointer transition">Stack</button>
          <button type="button" data-view-mode="spread" class="px-3 py-1.5 rounded-sm text-[#85939a] hover:text-[#f1f4f5] cursor-pointer transition">Spread All</button>
        </div>
        <button type="button" data-booster-reseal-btn class="px-3 py-2 rounded border border-[#232c30] bg-[#111517] text-[#c5cfd4] hover:border-[#2dd4bf] hover:text-[#2dd4bf] cursor-pointer transition">↺ Reseal Pack</button>
      </div>
    </div>

    <div class="relative">
      <div data-stage class="relative w-full h-[460px] sm:h-[560px] lg:h-[640px] 2xl:h-[740px] select-none">
        <canvas data-pack-canvas class="absolute z-0 inset-0 w-full h-full max-w-full lg:inset-auto lg:-top-36 lg:h-[calc(100%+18rem)] lg:left-1/2 lg:-translate-x-1/2 lg:w-[100vw] lg:max-w-none block touch-pan-y"></canvas>

        <div data-pack-hint class="absolute z-10 inset-x-0 bottom-1 sm:-bottom-4 flex flex-col items-center gap-2.5 pointer-events-none">
          <div class="w-48 sm:w-52 h-[2px] bg-[#232c30] overflow-hidden rounded-full" aria-hidden="true">
            <div data-tear-meter class="h-full w-0 bg-[#2dd4bf] transition-[width] duration-75"></div>
          </div>
          <div class="flex flex-wrap items-center justify-center gap-x-2.5 gap-y-1 font-mono text-xs text-[#85939a] text-center px-2">
            <span class="hidden sm:inline">Drag across the top seal to tear · Move to tilt</span>
            <span class="sm:hidden">Swipe seal or tap to open</span>
            <span class="text-[#232c30]">·</span>
            <button type="button" data-tear-zone class="pointer-events-auto text-[#2dd4bf] hover:text-[#f1f4f5] underline underline-offset-4 decoration-[#2dd4bf]/45 cursor-pointer transition">Rip open pack</button>
          </div>
        </div>
      </div>

      <div data-deck-nav class="relative z-10 hidden flex-col items-center gap-3.5 pt-4 sm:pt-6">
        <div class="flex flex-wrap items-center justify-center gap-2.5 sm:gap-3 font-mono text-xs">
          <button type="button" data-deck-prev class="${BTN}">← Prev</button>
          <span data-deck-counter class="text-[#c5cfd4] tabular-nums min-w-[74px] text-center">01 / ${String(total).padStart(2, '0')}</span>
          <button type="button" data-deck-next class="${BTN}">Next →</button>
          <button type="button" data-deck-flip class="${BTN}">Flip ↻</button>
          <a data-deck-link href="#" target="_blank" rel="noreferrer" class="hidden text-[#2dd4bf] hover:text-[#f1f4f5] hover:underline"></a>
        </div>
        <div class="flex flex-wrap items-center justify-center gap-2 font-mono text-[11px]" data-deck-tabs>
          ${cards
            .map(
              (card, idx) =>
                `<button type="button" data-deck-jump="${idx}" class="px-2.5 py-1 rounded border border-[#232c30] bg-[#111517] text-[#85939a] cursor-pointer transition">${String(idx + 1).padStart(2, '0')} · ${esc(card.category)}</button>`,
            )
            .join('')}
        </div>
        <p class="font-mono text-[11px] text-[#85939a] text-center">Flick the top card sideways, tap to flip, or use ← →.</p>
      </div>

      <aside
        data-card-detail
        aria-live="polite"
        class="hidden mt-5 lg:mt-0 lg:absolute lg:right-2 xl:right-8 2xl:right-14 lg:top-[320px] 2xl:top-[370px] lg:-translate-y-1/2 lg:w-[304px] xl:w-[336px] z-10 rounded-lg border border-[#232c30] bg-[#0e1316]/90 backdrop-blur-md p-5 space-y-3.5 shadow-2xl select-text"
      ></aside>
    </div>

    <div data-fallback-grid class="hidden grid-cols-1 md:grid-cols-2 gap-6">
      ${cards
        .map(
          (card) => `
        <article class="rounded-md border border-[#232c30] bg-[#111517] p-5 space-y-3">
          <div class="font-mono text-xs text-[#2dd4bf]">${esc(card.category)} · ${esc(card.period)}</div>
          <h3 class="text-lg font-bold text-[#f1f4f5]">${esc(card.title)}</h3>
          <p class="text-sm text-[#c5cfd4]">${esc(card.summary)}</p>
          <div data-fallback-demo="${esc(card.id)}" data-demo-id="${esc(card.demoId)}"></div>
          <div class="font-mono text-xs text-[#85939a]">${esc(card.stack.join(' · '))}</div>
        </article>`,
        )
        .join('')}
    </div>
  `;

  const stage = container.querySelector<HTMLElement>('[data-stage]');
  const packCanvas = container.querySelector<HTMLCanvasElement>('[data-pack-canvas]');
  const packHint = container.querySelector<HTMLElement>('[data-pack-hint]');
  const tearMeter = container.querySelector<HTMLElement>('[data-tear-meter]');
  const tearTriggerBtn = container.querySelector<HTMLButtonElement>('[data-tear-zone]');
  const deckControls = container.querySelector<HTMLElement>('[data-deck-controls]');
  const resealBtn = container.querySelector<HTMLButtonElement>('[data-booster-reseal-btn]');
  const viewModeBtns = Array.from(
    container.querySelectorAll<HTMLButtonElement>('[data-view-mode]'),
  );
  const deckNav = container.querySelector<HTMLElement>('[data-deck-nav]');
  const cardDetail = container.querySelector<HTMLElement>('[data-card-detail]');
  const deckCounter = container.querySelector<HTMLElement>('[data-deck-counter]');
  const deckLink = container.querySelector<HTMLAnchorElement>('[data-deck-link]');
  const prevBtn = container.querySelector<HTMLButtonElement>('[data-deck-prev]');
  const nextBtn = container.querySelector<HTMLButtonElement>('[data-deck-next]');
  const flipBtn = container.querySelector<HTMLButtonElement>('[data-deck-flip]');
  const jumpBtns = Array.from(container.querySelectorAll<HTMLButtonElement>('[data-deck-jump]'));
  const fallbackGrid = container.querySelector<HTMLElement>('[data-fallback-grid]');

  let openTimer: number | null = null;
  let demoCleanups: DemoCleanup[] = [];
  let pack3d: PackScene3dHandle | null = null;
  let usingFallback = false;

  function unmountDemos(): void {
    for (const cleanup of demoCleanups) {
      cleanup();
    }
    demoCleanups = [];
  }

  function flippedIndices(): Set<number> {
    const ids = controller.getState().flippedIds;
    const out = new Set<number>();
    cards.forEach((card, i) => {
      if (ids.has(card.id)) {
        out.add(i);
      }
    });
    return out;
  }

  function refreshControls(): void {
    const state = controller.getState();
    if (deckCounter) {
      deckCounter.textContent = `${String(state.activeIndex + 1).padStart(2, '0')} / ${String(total).padStart(2, '0')}`;
    }
    const isStack = state.viewMode === 'stack';
    for (const btn of [prevBtn, nextBtn, flipBtn]) {
      btn?.classList.toggle('hidden', !isStack);
    }
    for (const btn of viewModeBtns) {
      const active = btn.dataset['viewMode'] === state.viewMode;
      btn.className = active
        ? 'px-3 py-1.5 rounded-sm bg-[#14b8a6]/20 text-[#2dd4bf] font-semibold cursor-pointer transition'
        : 'px-3 py-1.5 rounded-sm text-[#85939a] hover:text-[#f1f4f5] cursor-pointer transition';
    }
    for (const btn of jumpBtns) {
      const idx = Number(btn.dataset['deckJump'] ?? 0);
      const isActive = isStack && idx === state.activeIndex;
      const seen = state.viewedIndices.has(idx);
      btn.className = isActive
        ? 'px-2.5 py-1 rounded border border-[#2dd4bf] bg-[#14b8a6]/16 text-[#f1f4f5] font-semibold cursor-pointer transition'
        : seen
          ? 'px-2.5 py-1 rounded border border-[#232c30] bg-[#111517] text-[#c5cfd4] hover:border-[#2dd4bf]/60 cursor-pointer transition'
          : 'px-2.5 py-1 rounded border border-[#232c30] bg-[#0c1012] text-[#85939a] hover:border-[#2dd4bf]/60 hover:text-[#f1f4f5] cursor-pointer transition';
    }
    const active = cards[state.activeIndex];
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
        const serial = `${String(state.activeIndex + 1).padStart(2, '0')}/${String(total).padStart(2, '0')}`;
        cardDetail.innerHTML = `
          <div class="flex items-center justify-between gap-2 font-mono text-[11px]">
            <span class="inline-flex items-center gap-1.5 px-2 py-0.5 rounded font-semibold tracking-wide" style="color:${meta.accent};background:${meta.pillBg};border:1px solid ${meta.pillBorder}">
              <span class="w-1.5 h-1.5 rounded-full" style="background:${meta.accent}"></span>
              ${esc(meta.label)}
            </span>
            <span class="text-[#85939a]">${esc(serial)} · ${esc(active.period)}</span>
          </div>
          <div class="space-y-1">
            <div class="font-mono text-[11px] text-[#85939a]">${esc(meta.tagline)} · ${esc(active.badge)}</div>
            <h3 class="text-base font-bold text-[#f1f4f5] leading-snug">${esc(active.title)}</h3>
          </div>
          <p class="text-xs sm:text-[13px] text-[#c5cfd4] leading-relaxed">${esc(active.backDescription)}</p>
          <ul class="space-y-1.5 text-xs text-[#c5cfd4]">
            ${active.backBullets
              .map(
                (bullet) =>
                  `<li class="flex items-start gap-2"><span class="mt-0.5 font-mono" style="color:${meta.accent}">▸</span><span>${esc(bullet)}</span></li>`,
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

  function pushSync(direction: 'next' | 'prev' | null = null): void {
    const state = controller.getState();
    pack3d?.syncDeck({
      active: state.activeIndex,
      layout: state.viewMode,
      flipped: flippedIndices(),
      direction,
    });
    refreshControls();
  }

  function onDeckOpened(): void {
    controller.open();
    packHint?.classList.add('hidden');
    deckControls?.classList.remove('hidden');
    deckControls?.classList.add('flex');
    deckNav?.classList.remove('hidden');
    deckNav?.classList.add('flex');
    pushSync(null);
  }

  function revealFallback(): void {
    controller.open();
    stage?.classList.add('hidden');
    fallbackGrid?.classList.remove('hidden');
    fallbackGrid?.classList.add('grid');
    deckControls?.classList.remove('hidden');
    deckControls?.classList.add('flex');
    for (const btn of viewModeBtns) {
      btn.classList.add('hidden');
    }
    unmountDemos();
    for (const slot of container.querySelectorAll<HTMLElement>('[data-fallback-demo]')) {
      const demoId = slot.dataset['demoId'];
      if (demoId) {
        demoCleanups.push(registry.mount(demoId, slot));
      }
    }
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

  function reseal(): void {
    if (openTimer !== null) {
      window.clearTimeout(openTimer);
      openTimer = null;
    }
    controller.reseal();
    unmountDemos();
    pack3d?.reset();
    if (tearMeter) {
      tearMeter.style.width = '0%';
    }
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

  function step(direction: 'next' | 'prev'): void {
    if (!controller.getState().isOpen || usingFallback) {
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
    const card = cards[index];
    if (!card) {
      return;
    }
    controller.toggleFlip(card.id);
    pushSync(null);
  }

  let surfaces: (DemoSurface | null)[] = [];
  if (packCanvas) {
    surfaces = cards.map((card) => registry.create(card.demoId));
    pack3d = mountPackScene3d(packCanvas, {
      cards,
      surfaces,
      onTearProgress: (progress) => {
        if (tearMeter) {
          tearMeter.style.width = `${Math.round(progress * 100)}%`;
        }
      },
      onOpened: onDeckOpened,
      onFlick: step,
      onCardClick: flipIndex,
      onSelect: (index) => {
        controller.selectCard(index);
        pushSync(null);
      },
    });
    if (!pack3d) {
      packCanvas.classList.add('hidden');
      for (const surface of surfaces) {
        surface?.dispose();
      }
      surfaces = [];
    }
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
    }
  };

  const onKeyDown = (e: KeyboardEvent): void => {
    if (controller.getState().viewMode !== 'stack') {
      return;
    }
    if (e.key === 'ArrowRight') {
      step('next');
    } else if (e.key === 'ArrowLeft') {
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
  resealBtn?.addEventListener('click', reseal);
  prevBtn?.addEventListener('click', onPrev);
  nextBtn?.addEventListener('click', onNext);
  flipBtn?.addEventListener('click', onFlip);
  container.addEventListener('click', onContainerClick);
  window.addEventListener('keydown', onKeyDown);

  return () => {
    if (openTimer !== null) {
      window.clearTimeout(openTimer);
    }
    pack3d?.dispose();
    for (const surface of surfaces) {
      surface?.dispose();
    }
    unmountDemos();
    tearTriggerBtn?.removeEventListener('click', startOpen);
    resealBtn?.removeEventListener('click', reseal);
    prevBtn?.removeEventListener('click', onPrev);
    nextBtn?.removeEventListener('click', onNext);
    flipBtn?.removeEventListener('click', onFlip);
    container.removeEventListener('click', onContainerClick);
    window.removeEventListener('keydown', onKeyDown);
  };
}
