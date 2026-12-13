# Design System & Art Direction — `k-node.ch`

Canonical visual specification for `k-node`. All future UI work and Delamain tickets must follow these rules so the site remains cohesive and avoids generic AI-generated Tailwind aesthetics.

## 1. Color Palette — Carbon & Electric Teal

Near-neutral matte carbon hardware surfaces keep official third-party brand logos (EPFL red, Logitech G cyan, Pokéball, Life Budget, Pipeline City, etc.) crisp with zero color clash, while **Electric Teal** acts strictly as the live signal accent.

| Token             | Hex / Value                | Usage                                                                |
| ----------------- | -------------------------- | -------------------------------------------------------------------- |
| `--bg`            | `#0a0c0d`                  | Primary matte carbon page canvas                                     |
| `--surface`       | `#111517`                  | Inset wells only (demo wells, fallback tiles); never a section frame |
| `--surface-2`     | `#181e21`                  | Elevated hover surfaces and subtle tonal shifts                      |
| `--line`          | `#232c30`                  | 1px architectural hairline borders and section dividers              |
| `--ink`           | `#f1f4f5`                  | Primary headings and high-emphasis text                              |
| `--ink-body`      | `#c5cfd4`                  | Readable body copy                                                   |
| `--muted`         | `#85939a`                  | Metadata, dates, labels, secondary captions                          |
| `--accent`        | `#14b8a6`                  | Primary interactive fills, active borders                            |
| `--accent-bright` | `#2dd4bf`                  | Active nav states, live LED indicator, K2.4 logo node, hover accents |
| `--accent-soft`   | `rgba(45, 212, 191, 0.12)` | Subtle active highlight background                                   |

### Strict Palette Discipline

- **Single accent rule:** Never introduce multi-color neon rainbows (no fuchsia/purple/indigo/sky ambient gradients or mismatched per-card rainbow borders). The page chrome uses Electric Teal only; gold (`#f5c84c`) is allowed solely to mark the Ultra Rare tier. Card faces keep their own type colour, the chrome around them does not repeat it.
- **No radial glow blobs, no uniform grid:** The canvas is matte `#0a0c0d` with sparse registration crosses on a `120px` tile (`.carbon-canvas`) and a fixed film-grain layer at 5% opacity. A wall-to-wall line grid reads as a template; the crosses read as a drawing sheet.
- **Official brand assets:** Always fetch and use real official SVG/PNG logos in `public/logos/` rendered directly on the dark surface (no boxy pill badges wrapping organization logos).

## 2. Brand Mark — K2.4 (Single Live LED)

`public/logos/k-node.svg` (`64×64` geometric grid):

- Left vertical spine: two hollow white ring nodes (`#f1f4f5`, `r=5.4`) connected cleanly rim-to-rim.
- Right detached chevron: exact 45° mitered `<` apex (`(32,32)`) fanning to a **single solid Electric Teal live node (`#2dd4bf`)** at top-right and a matching third hollow white ring node at bottom-right.
- Equal optical weight left-to-right; legible down to `16px` favicon scale and pure 1-color monochrome.

## 3. Typography

Bundled locally via `@fontsource` (zero external font CDN dependency):

- **Display & UI:** `Space Grotesk` (weights 400, 500, 600, 700) — tight tracking on headings.
- **Technical Metadata & Code:** `JetBrains Mono` (weights 400, 500, 600) with `font-variant-numeric: tabular-nums` on all dates, grades, metrics, and node labels.

## 4. Layout & Anti-AI Structural Rules

1. **Flush hairline navigation:** Full-width sticky `1px` bottom-bordered top bar (`bg-[#0a0c0d]/92`)—never a floating `rounded-full` glass pill navbar.
2. **One page measure:** The header, every section and the hero overlays align to `.shell` (`max-width: min(94%, 2200px)` plus the `--gutter` padding), so large/4K monitors feel intentional rather than cramped. The 3D scenes bleed past it; text never does.
3. **Nothing in a box:** No widget frames, glass panels (`backdrop-blur`), drop shadows or pill badges. Content sits on the page canvas and is partitioned by `1px` `--line` rules. The only radii are `3px–4px` on card-shaped things (binder slots, thumbnails).
4. **Text controls, one filled action:** Controls are mono text on a hairline underline (`.text-btn`). At most one filled control per view, a square-cornered solid teal button for the primary action ("Open pack #2", "Request Full CV").
5. **Borderless editorial CV layout:** Partition Experience, Education, and Skills with crisp `1px` `--line` horizontal/vertical rules and clean typographic hierarchy rather than wrapping every item in identical rounded boxes.
6. **No redundant actions:** Each action has one clear home—social/contact links live in the sticky top bar; the 3D Booster Pack itself is the trigger to open (`New booster` appears only after opening); the Node Topology relies on direct drag/hover/click plus two text controls (`Retrace`, `origin`), with no chip rows or pulse buttons.
7. **Three focused segments:** `01 Corner` (identity + 3D `k-node` topology), `02 Projects` (titled **"My Projects"**: a real Three.js booster pack that is torn open, then a flickable collector-card deck), and `03 Background` (NDA-safe, PII-sanitized CV).

## 5. Node Vocabulary — One Motif Across the Page

The K2.4 mark (hollow white ring nodes joined by straight links, exactly one solid teal live node) is the page's drawing language. Reuse it instead of inventing new decoration:

- **`.ring-node`:** 9px hollow ring; `data-state="live"` is solid teal, `data-state="dim"` is a grey ring. One live node per group.
- **Route line map (`.trace`):** the hero's route readout. A horizontal line of hops across the top of the hero at `≥1024px`, a traceroute-style list on phones. The same component shows the pack in hand under the deck (collected cards lit, the card in hand as the live node).
- **Scroll rail (`.rail`):** fixed hairline in the left gutter at `≥1024px`; one ring per section, a live dot at the scroll position.
- **CV timeline (`.cv-row`):** one ring per role on a single hairline, dates on the far side; the current role is the live node.
- **New pull:** a solid teal dot on the binder slot, never a "NEW" pill.

## 6. Hero — Identity Over the Node Topology

- The topology canvas is full-bleed behind the hero at `≥1024px` (no frame, toolbar or pills) and a `460px` band below the intro on smaller screens. Identity block bottom-left, route line map across the top, node caption bottom-right.
- Canvas style: depth-banded hairline mesh, teal route, hops as numbered hollow rings, `k-node.ch` as a teal ring with a sweeping arc, the visitor as a white ring, the Project Deck as two stacked card outlines. No glow blobs.
- The scene sways gently instead of spinning. Phones use a portrait framing (the scene turned a quarter turn) so the route runs from the visitor at the top down to `k-node.ch` and the deck.
- Honest labels: transit hops are simulated, only the edge round trip is measured, and the readout says so.

## 7. Projects Section — Three.js Booster Pack & Card Deck

- **Pack:** procedural Three.js model (`src/features/booster/packGeometry.ts`, `packTextures.ts`, `packScene3d.ts`), no external assets. Pillow-shaped foil pouch with crimped top/bottom fins, `MeshPhysicalMaterial` (metalness/roughness/normal maps, clearcoat, iridescence), procedural studio environment map, K2.4 emblem on the front. It sits directly on the page canvas, never inside a boxed frame.
- **Tear:** drag across the top seal (or click "or rip it open"). Only the seal tears: the tear strip plus a short reach below the seam. The tear front sweeps along the seam, the strip curls and peels per-vertex, sparks fly, the cards rise out of the pouch, then hand off to the DOM deck. A partial drag springs back.
- **Turn:** a drag anywhere else on the wrapper turns the pack in the hand, front to back. Let go and it settles facing the viewer again; a fast release flings it round a full turn. A plain press on the wrapper opens nothing and flares the tear line to show where to pull.
- **No stall at the tear:** shaders compile off the main thread and nothing is drawn until they are ready; each dealt pack's cards are uploaded and drawn once behind the sealed wrapper, so the frame that first reveals them costs the same as any other.
- **No stall at load:** only the WebGL context is created with the page. The scene builds in slices over the following frames, after first paint, and finishes at once if the pack is used sooner. Its first GPU warm-up runs even while the pack is off screen, so it is ready when scrolled to.
- **Sharpness:** the scene is antialiased and renders at up to 2× device pixels on every screen, phones included, with full-resolution card faces. `renderScale.ts` gives resolution up only where an A/B/A test (slow, faster at the lower ratio, slow again) shows it buys frame rate, and keeps full sharpness when the frame rate is held down by something else (Low Power Mode, a busy main thread). Phones still get the lighter build: `MeshStandardMaterial` instead of clearcoat and iridescence, and smaller wrapper and PBR maps.
- **Fallback:** if WebGL is unavailable the pack degrades to a static card and still opens.
- **Deck:** the cards are the same Three.js meshes that sit in the pouch, rise out of it, and grow into the deck (one 63:88 card format everywhere, `deckLayout.ts`). Faces are canvas textures (`cardTextures.ts`); front = title, summary, stack and a live-demo art window, back = build notes. The live demos are canvas surfaces (`src/features/demos/surface.ts`) drawn as a texture on a plane that is a child of each card mesh, so they tilt, flip and move with the card; pointer input is ray-cast onto that plane and forwarded to the demo. No DOM overlays on the cards. Stack mode: drag/flick the top card, click it to flip, click a card behind to bring it forward, arrow keys, Prev/Next. Spread mode lays all cards out in a row. A pointer-following light gives the clearcoat glint.
- **Chrome:** a three-part spread at `≥1280px`: card write-up on the left, pack/deck in the middle, Collection Binder on the right, all unboxed. Below `1280px` the binder is a strip above the stage (16 across, 8×2 on phones) and the write-up follows the deck. The binder steps aside in Spread mode on wide screens.
- **Collection Binder:** hairline slots numbered `01–16` with a rarity pip; discovered slots show the card thumbnail, a teal dot for a new pull, `×N` for duplicates. The count is set large (`04 / 16`); the top rule doubles as the progress line.
- **Rarity and type:** rarity is a pip plus text (Common grey, Rare teal, Ultra Rare gold). Card type is plain muted text, never a coloured pill.

### Credits

- Stack depth offsets, ease-out-back card reveal and swipe-to-cycle deck idea: [selop/pokebox](https://github.com/selop/pokebox) (MIT).
- Pointer-driven foil shine/glare layering technique: [simeydotme/pokemon-cards-css](https://github.com/simeydotme/pokemon-cards-css) (GPL-3.0). No code copied; the effect is re-implemented from scratch in our palette. Keep it that way unless we are willing to GPL the site.
- Rendering: [three.js](https://threejs.org) (MIT).
