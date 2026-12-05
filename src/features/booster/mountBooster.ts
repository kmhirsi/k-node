import type { ProjectCardData } from '../../data/site';
import type { DemoRegistry } from '../demos/registry';
import {
  type BoosterState,
  createBoosterController,
  shouldOpenFromTearDrag,
  TEAR_DRAG_THRESHOLD_PX,
} from './boosterState';

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

function rarityBadgeClass(rarity: ProjectCardData['rarity']): string {
  switch (rarity) {
    case 'mythic':
      return 'border-violet-400/40 bg-violet-500/15 text-violet-200';
    case 'rare':
      return 'border-sky-400/40 bg-sky-400/15 text-sky-200';
    case 'core':
      return 'border-emerald-400/35 bg-emerald-400/10 text-emerald-200';
  }
}

function renderFallbackPreview(card: ProjectCardData): string {
  return `
    <div
      class="flex h-full min-h-[168px] flex-col items-center justify-center rounded-lg border border-dashed border-slate-800 bg-slate-950/50 p-4 text-center"
      data-demo-fallback="${escapeHtml(card.demoId)}"
    >
      <span class="rounded-full border border-slate-700/80 bg-slate-900/90 px-2.5 py-0.5 font-mono text-[10px] tracking-wider text-sky-300 uppercase">
        Demo Slot Ready
      </span>
      <p class="mt-2.5 text-sm font-medium text-slate-200">${escapeHtml(card.title)}</p>
      <p class="mt-1 max-w-xs text-xs leading-relaxed text-slate-400">
        Interactive widget not registered yet for
        <code class="font-mono text-sky-300">${escapeHtml(card.demoId)}</code>.
      </p>
    </div>
  `;
}

function renderCardMarkup(card: ProjectCardData, index: number): string {
  const badgeClass = rarityBadgeClass(card.rarity);
  const cardNumber = `#${String(index + 1).padStart(2, '0')}`;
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
        class="shrink-0 font-mono text-xs text-sky-300 transition hover:text-sky-200"
      >GitHub &rarr;</a>`
    : '';

  return `
    <article
      class="project-card-shell"
      data-card-id="${escapeHtml(card.id)}"
      data-demo-id="${escapeHtml(card.demoId)}"
      data-flipped="false"
      style="--deal-delay: ${String(index * 110)}ms"
    >
      <div class="project-card-inner">
        <div
          class="project-card-face project-card-front obsidian-surface flex flex-col justify-between rounded-2xl p-5"
          data-card-face="front"
          aria-hidden="false"
        >
          <div class="flex items-start justify-between gap-3">
            <div>
              <span class="inline-flex rounded-full border px-2.5 py-0.5 font-mono text-[10px] tracking-wider uppercase ${badgeClass}">
                ${escapeHtml(card.rarity)}
              </span>
              <h3 class="mt-2 text-lg font-semibold text-white">${escapeHtml(card.title)}</h3>
              <p class="mt-0.5 text-xs text-slate-400">${escapeHtml(card.subtitle)}</p>
            </div>
            <span class="font-mono text-[11px] text-slate-500">${cardNumber}</span>
          </div>

          <div
            class="project-card-demo-slot mt-4 flex-1 rounded-xl border border-slate-800/80 bg-slate-950/70 p-3"
            data-demo-slot="${escapeHtml(card.demoId)}"
          ></div>

          <div class="mt-4 flex items-center justify-between gap-3 border-t border-slate-800/70 pt-3">
            <span class="font-mono text-[11px] text-slate-400">${escapeHtml(card.demoId)}</span>
            <button
              type="button"
              class="card-flip-btn rounded-full border border-sky-400/35 bg-sky-400/10 px-3.5 py-1.5 font-mono text-xs text-sky-200 transition hover:bg-sky-400/20"
              data-card-flip="${escapeHtml(card.id)}"
              aria-pressed="false"
            >
              Specs &amp; Details
            </button>
          </div>
        </div>

        <div
          class="project-card-face project-card-back obsidian-surface flex flex-col justify-between rounded-2xl p-5"
          data-card-face="back"
          aria-hidden="true"
        >
          <div class="flex items-start justify-between gap-3">
            <div>
              <span class="inline-flex rounded-full border px-2.5 py-0.5 font-mono text-[10px] tracking-wider uppercase ${badgeClass}">
                ${escapeHtml(card.rarity)}
              </span>
              <h3 class="mt-2 text-lg font-semibold text-white">${escapeHtml(card.title)}</h3>
              <p class="mt-0.5 text-xs text-slate-400">${escapeHtml(card.subtitle)}</p>
            </div>
            ${repoLink}
          </div>

          <div class="mt-4 flex-1 space-y-4">
            <div>
              <p class="font-mono text-[11px] tracking-wider text-sky-300 uppercase">Overview</p>
              <p class="mt-1.5 text-sm leading-relaxed text-slate-300">${escapeHtml(card.summary)}</p>
            </div>
            <div>
              <p class="font-mono text-[11px] tracking-wider text-sky-300 uppercase">Stack &amp; Topics</p>
              <div class="mt-2 flex flex-wrap gap-1.5">${tags}</div>
            </div>
            <div class="rounded-xl border border-slate-800/80 bg-slate-950/60 p-3 font-mono text-xs text-slate-400">
              <div class="flex items-center justify-between gap-2">
                <span>Demo Slot</span>
                <span class="text-slate-200">${escapeHtml(card.demoId)}</span>
              </div>
            </div>
          </div>

          <div class="mt-4 flex items-center justify-between gap-3 border-t border-slate-800/70 pt-3">
            <span class="font-mono text-[11px] text-slate-500">Specification Face</span>
            <button
              type="button"
              class="card-flip-btn rounded-full border border-slate-700 bg-slate-900/80 px-3.5 py-1.5 font-mono text-xs text-slate-200 transition hover:border-sky-400/40 hover:text-sky-200"
              data-card-flip="${escapeHtml(card.id)}"
              aria-pressed="false"
            >
              Back to Demo
            </button>
          </div>
        </div>
      </div>
    </article>
  `;
}

const SPARK_COLORS = ['#7dd3fc', '#38bdf8', '#a5b4fc', '#e0f2fe', '#c084fc'] as const;

function emitSparkBurst(sparksRoot: HTMLElement): void {
  const count = 18;
  const parts: string[] = [];

  for (let i = 0; i < count; i += 1) {
    const angle = -Math.PI * 0.92 + (i / (count - 1)) * (Math.PI * 0.84);
    const distance = 68 + ((i * 29) % 74);
    const x = Math.round(Math.cos(angle) * distance);
    const y = Math.round(Math.sin(angle) * distance - 12);
    const delay = (i % 6) * 28;
    const color = SPARK_COLORS[i % SPARK_COLORS.length] ?? '#38bdf8';

    parts.push(
      `<span class="booster-spark" style="--spark-x:${String(x)}px;--spark-y:${String(y)}px;--spark-delay:${String(delay)}ms;--spark-color:${color}"></span>`,
    );
  }

  sparksRoot.innerHTML = parts.join('');
}

function renderBoosterShell(cardCount: number): string {
  const countLabel =
    cardCount === 1
      ? '1 Interactive Project Card'
      : `${String(cardCount)} Interactive Project Cards`;

  return `
    <div class="booster-stage relative" data-booster-state="sealed">
      <div class="booster-sparks pointer-events-none" data-booster-sparks aria-hidden="true"></div>

      <div class="booster-pack-wrap flex flex-col items-center py-4" data-booster-sealed>
        <div class="booster-pack-scene">
          <div class="booster-pack" data-booster-pack>
            <div class="booster-crimp booster-crimp-top" aria-hidden="true"></div>

            <button
              type="button"
              class="booster-tear-strip"
              data-booster-tear
              aria-label="Tear open booster pack"
            >
              <span class="booster-tear-notch" aria-hidden="true"></span>
              <span class="booster-tear-text">TEAR OPEN &middot; CLICK OR DRAG</span>
              <span class="booster-tear-arrow" aria-hidden="true">&rarr;</span>
            </button>

            <div class="booster-pack-body">
              <div class="booster-foil-sheen" aria-hidden="true"></div>
              <div class="booster-pack-content">
                <div class="flex items-center justify-between font-mono text-[10px] tracking-[0.2em] text-sky-300/90 uppercase">
                  <span>K-NODE.CH</span>
                  <span>SERIES 02</span>
                </div>

                <div class="my-6 flex flex-col items-center text-center">
                  <div class="booster-emblem" aria-hidden="true">
                    <svg viewBox="0 0 64 64" class="h-12 w-12" fill="none">
                      <polygon
                        points="32,6 56,20 56,44 32,58 8,44 8,20"
                        stroke="currentColor"
                        stroke-width="2"
                        class="text-sky-300"
                      />
                      <polygon
                        points="32,16 46,24 46,40 32,48 18,40 18,24"
                        stroke="currentColor"
                        stroke-width="1.5"
                        class="text-indigo-300/80"
                      />
                      <circle cx="32" cy="32" r="5" fill="currentColor" class="text-sky-200" />
                    </svg>
                  </div>

                  <p class="mt-4 font-mono text-[11px] tracking-[0.26em] text-sky-300 uppercase">
                    Booster Pack
                  </p>
                  <h3 class="mt-1.5 text-2xl font-bold tracking-tight text-white">
                    Project Deck
                  </h3>
                  <p class="mt-1 text-xs text-slate-300">${escapeHtml(countLabel)}</p>
                </div>

                <div class="flex items-center justify-between border-t border-slate-700/60 pt-3 font-mono text-[10px] tracking-wider text-slate-400 uppercase">
                  <span>Foil Edition</span>
                  <span class="text-sky-300">Live Demos</span>
                </div>
              </div>
            </div>

            <div class="booster-crimp booster-crimp-bottom" aria-hidden="true"></div>
          </div>
        </div>

        <p class="mt-4 font-mono text-xs text-slate-400">
          Hover to inspect foil &middot; Click or drag across top seal to rip open
        </p>
      </div>

      <div class="booster-deck-wrap" data-booster-deck hidden>
        <div class="obsidian-surface flex flex-wrap items-center justify-between gap-3 rounded-2xl px-4 py-3 sm:px-5">
          <div class="flex flex-wrap items-center gap-2.5">
            <span class="inline-flex h-2 w-2 rounded-full bg-sky-400" aria-hidden="true"></span>
            <span class="font-mono text-xs tracking-wider text-sky-300 uppercase">
              Pack Opened
            </span>
            <span class="text-xs text-slate-400">
              &middot; ${escapeHtml(countLabel)}
            </span>
          </div>
          <button
            type="button"
            class="rounded-full border border-sky-400/35 bg-sky-400/10 px-4 py-1.5 font-mono text-xs text-sky-100 transition hover:bg-sky-400/20"
            data-booster-reseal
          >
            Reseal Pack
          </button>
        </div>

        <div
          class="mt-6 grid grid-cols-1 gap-6 md:grid-cols-2"
          data-booster-grid
        ></div>
      </div>
    </div>
  `;
}

export function mountBooster(
  container: HTMLElement,
  cards: readonly ProjectCardData[],
  registry: DemoRegistry,
): () => void {
  const controller = createBoosterController();
  container.innerHTML = renderBoosterShell(cards.length);

  const stage = container.querySelector<HTMLElement>('[data-booster-state]');
  const sealedWrap = container.querySelector<HTMLElement>('[data-booster-sealed]');
  const packEl = container.querySelector<HTMLElement>('[data-booster-pack]');
  const tearStrip = container.querySelector<HTMLButtonElement>('[data-booster-tear]');
  const sparksRoot = container.querySelector<HTMLElement>('[data-booster-sparks]');
  const deckWrap = container.querySelector<HTMLElement>('[data-booster-deck]');
  const grid = container.querySelector<HTMLElement>('[data-booster-grid]');
  const resealBtn = container.querySelector<HTMLButtonElement>('[data-booster-reseal]');

  if (
    !stage ||
    !sealedWrap ||
    !packEl ||
    !tearStrip ||
    !sparksRoot ||
    !deckWrap ||
    !grid ||
    !resealBtn
  ) {
    return () => {
      container.innerHTML = '';
    };
  }

  let activeDemoCleanups: Array<() => void> = [];
  let deckMounted = false;
  let cleanedUp = false;

  const runDemoCleanups = (): void => {
    const cleanups = activeDemoCleanups;
    activeDemoCleanups = [];
    for (const cleanup of cleanups) {
      cleanup();
    }
  };

  const mountDeckCards = (): void => {
    grid.innerHTML = cards.map((card, index) => renderCardMarkup(card, index)).join('');

    const cardsById = new Map<string, HTMLElement>();
    for (const cardEl of grid.querySelectorAll<HTMLElement>('[data-card-id]')) {
      const id = cardEl.dataset['cardId'];
      if (id) {
        cardsById.set(id, cardEl);
      }
    }

    for (const card of cards) {
      const cardEl = cardsById.get(card.id);
      const slot = cardEl?.querySelector<HTMLElement>('[data-demo-slot]');
      if (!slot) {
        continue;
      }

      const mountDemo = registry.get(card.demoId);
      if (mountDemo) {
        const demoCleanup = mountDemo(slot);
        if (typeof demoCleanup === 'function') {
          activeDemoCleanups.push(demoCleanup);
        }
      } else {
        slot.innerHTML = renderFallbackPreview(card);
      }
    }

    deckMounted = true;
  };

  const unmountDeckCards = (): void => {
    runDemoCleanups();
    grid.innerHTML = '';
    deckMounted = false;
  };

  const syncFlipState = (flippedCardIds: ReadonlySet<string>): void => {
    const cardEls = grid.querySelectorAll<HTMLElement>('[data-card-id]');
    for (const cardEl of cardEls) {
      const cardId = cardEl.dataset['cardId'];
      if (!cardId) {
        continue;
      }

      const isFlipped = flippedCardIds.has(cardId);
      cardEl.dataset['flipped'] = isFlipped ? 'true' : 'false';

      const front = cardEl.querySelector<HTMLElement>('[data-card-face="front"]');
      const back = cardEl.querySelector<HTMLElement>('[data-card-face="back"]');
      front?.setAttribute('aria-hidden', isFlipped ? 'true' : 'false');
      back?.setAttribute('aria-hidden', isFlipped ? 'false' : 'true');

      for (const flipBtn of cardEl.querySelectorAll<HTMLButtonElement>('[data-card-flip]')) {
        flipBtn.setAttribute('aria-pressed', isFlipped ? 'true' : 'false');
      }
    }
  };

  const unsubscribe = controller.subscribe((state: BoosterState) => {
    stage.dataset['boosterState'] = state.phase;

    if (state.isOpen) {
      if (!deckMounted) {
        emitSparkBurst(sparksRoot);
        mountDeckCards();
      }
      sealedWrap.hidden = true;
      deckWrap.hidden = false;
      syncFlipState(state.flippedCardIds);
    } else {
      if (deckMounted) {
        unmountDeckCards();
      }
      sparksRoot.innerHTML = '';
      deckWrap.hidden = true;
      sealedWrap.hidden = false;
      packEl.style.setProperty('--tilt-x', '0deg');
      packEl.style.setProperty('--tilt-y', '0deg');
      packEl.style.setProperty('--tear-progress', '0');
    }
  });

  // 3D hover foil tilt
  const onPackPointerMove = (event: MouseEvent): void => {
    if (controller.getState().isOpen) {
      return;
    }
    const rect = packEl.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) {
      return;
    }
    const nx = Math.max(-1, Math.min(1, ((event.clientX - rect.left) / rect.width) * 2 - 1));
    const ny = Math.max(-1, Math.min(1, ((event.clientY - rect.top) / rect.height) * 2 - 1));
    const tiltY = nx * 13;
    const tiltX = -ny * 10;
    const foilX = Math.round(((nx + 1) / 2) * 100);
    const foilY = Math.round(((ny + 1) / 2) * 100);

    packEl.style.setProperty('--tilt-x', `${tiltX.toFixed(2)}deg`);
    packEl.style.setProperty('--tilt-y', `${tiltY.toFixed(2)}deg`);
    packEl.style.setProperty('--foil-x', `${String(foilX)}%`);
    packEl.style.setProperty('--foil-y', `${String(foilY)}%`);
  };

  const onPackPointerLeave = (): void => {
    packEl.style.setProperty('--tilt-x', '0deg');
    packEl.style.setProperty('--tilt-y', '0deg');
    packEl.style.setProperty('--foil-x', '50%');
    packEl.style.setProperty('--foil-y', '35%');
  };

  packEl.addEventListener('pointermove', onPackPointerMove);
  packEl.addEventListener('pointerleave', onPackPointerLeave);

  // Tear strip drag (>45px) and click
  let dragActive = false;
  let dragStartX = 0;
  let lastDragDeltaX = 0;

  const startDrag = (clientX: number): void => {
    if (controller.getState().isOpen) {
      return;
    }
    dragActive = true;
    dragStartX = clientX;
    lastDragDeltaX = 0;
    tearStrip.dataset['dragging'] = 'true';
  };

  const endDrag = (): void => {
    if (!dragActive) {
      return;
    }
    dragActive = false;
    delete tearStrip.dataset['dragging'];
    packEl.style.setProperty('--tear-progress', '0');
  };

  const moveDrag = (clientX: number): void => {
    if (!dragActive) {
      return;
    }
    lastDragDeltaX = clientX - dragStartX;
    const progress = Math.min(1, Math.abs(lastDragDeltaX) / TEAR_DRAG_THRESHOLD_PX);
    packEl.style.setProperty('--tear-progress', progress.toFixed(3));

    if (shouldOpenFromTearDrag(lastDragDeltaX)) {
      endDrag();
      controller.open();
    }
  };

  const onTearPointerDown = (event: MouseEvent): void => {
    startDrag(event.clientX);
  };

  const onTearMouseDown = (event: MouseEvent): void => {
    if (!dragActive) {
      startDrag(event.clientX);
    }
  };

  const onWindowPointerMove = (event: MouseEvent): void => {
    moveDrag(event.clientX);
  };

  const onWindowMouseMove = (event: MouseEvent): void => {
    moveDrag(event.clientX);
  };

  const onWindowPointerUp = (): void => {
    endDrag();
  };

  const onTearClick = (event: MouseEvent): void => {
    if (event.detail > 0 && Math.abs(lastDragDeltaX) > 5) {
      lastDragDeltaX = 0;
      return;
    }
    lastDragDeltaX = 0;
    controller.open();
  };

  tearStrip.addEventListener('pointerdown', onTearPointerDown);
  tearStrip.addEventListener('mousedown', onTearMouseDown);
  tearStrip.addEventListener('click', onTearClick);
  window.addEventListener('pointermove', onWindowPointerMove);
  window.addEventListener('mousemove', onWindowMouseMove);
  window.addEventListener('pointerup', onWindowPointerUp);
  window.addEventListener('pointercancel', onWindowPointerUp);
  window.addEventListener('mouseup', onWindowPointerUp);

  // Reseal pack button
  const onResealClick = (): void => {
    controller.reseal();
  };
  resealBtn.addEventListener('click', onResealClick);

  // Card flip delegation — only explicit flip buttons flip a card
  const onGridClick = (event: MouseEvent): void => {
    const target = event.target;
    if (!(target instanceof Element)) {
      return;
    }
    const flipButton = target.closest<HTMLButtonElement>('[data-card-flip]');
    if (!flipButton) {
      return;
    }
    const cardId = flipButton.dataset['cardFlip'];
    if (cardId) {
      controller.toggleFlip(cardId);
    }
  };
  grid.addEventListener('click', onGridClick);

  return () => {
    if (cleanedUp) {
      return;
    }
    cleanedUp = true;

    unsubscribe();
    unmountDeckCards();

    packEl.removeEventListener('pointermove', onPackPointerMove);
    packEl.removeEventListener('pointerleave', onPackPointerLeave);
    tearStrip.removeEventListener('pointerdown', onTearPointerDown);
    tearStrip.removeEventListener('mousedown', onTearMouseDown);
    tearStrip.removeEventListener('click', onTearClick);
    window.removeEventListener('pointermove', onWindowPointerMove);
    window.removeEventListener('mousemove', onWindowMouseMove);
    window.removeEventListener('pointerup', onWindowPointerUp);
    window.removeEventListener('pointercancel', onWindowPointerUp);
    window.removeEventListener('mouseup', onWindowPointerUp);
    resealBtn.removeEventListener('click', onResealClick);
    grid.removeEventListener('click', onGridClick);

    container.innerHTML = '';
  };
}
