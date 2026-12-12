# Design System & Art Direction — `k-node.ch`

Canonical visual specification for `k-node`. All future UI work and Delamain tickets must follow these rules so the site remains cohesive and avoids generic AI-generated Tailwind aesthetics.

## 1. Color Palette — Carbon & Electric Teal

Near-neutral matte carbon hardware surfaces keep official third-party brand logos (EPFL red, Logitech G cyan, Pokéball, Life Budget, Pipeline City, etc.) crisp with zero color clash, while **Electric Teal** acts strictly as the live signal accent.

| Token             | Hex / Value                | Usage                                                                |
| ----------------- | -------------------------- | -------------------------------------------------------------------- |
| `--bg`            | `#0a0c0d`                  | Primary matte carbon page canvas                                     |
| `--surface`       | `#111517`                  | Structural containers (3D topology frame, project cards, demo wells) |
| `--surface-2`     | `#181e21`                  | Elevated hover surfaces and subtle tonal shifts                      |
| `--line`          | `#232c30`                  | 1px architectural hairline borders and section dividers              |
| `--ink`           | `#f1f4f5`                  | Primary headings and high-emphasis text                              |
| `--ink-body`      | `#c5cfd4`                  | Readable body copy                                                   |
| `--muted`         | `#85939a`                  | Metadata, dates, labels, secondary captions                          |
| `--accent`        | `#14b8a6`                  | Primary interactive fills, active borders                            |
| `--accent-bright` | `#2dd4bf`                  | Active nav states, live LED indicator, K2.4 logo node, hover accents |
| `--accent-soft`   | `rgba(45, 212, 191, 0.12)` | Subtle active highlight background                                   |

### Strict Palette Discipline

- **Single accent rule:** Never introduce multi-color neon rainbows (no fuchsia/purple/indigo/sky ambient gradients or mismatched per-card rainbow borders).
- **No radial glow blobs:** Keep the canvas matte `#0a0c0d` with a faint `40px` hairline architectural grid (`rgba(255, 255, 255, 0.024)`).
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
2. **Fluid 4K scaling:** Wide dynamic container (`max-w-[min(94vw,2200px)]`) with responsive viewport scaling for the 3D Node Topology and interactive demos so large/4K monitors feel intentional rather than cramped.
3. **Sharp restrained geometry:** Use `4px–6px` structural radii (`rounded`, `rounded-md`) instead of bubbly `rounded-2xl`/`rounded-3xl` cards and heavy drop shadows.
4. **Borderless editorial CV layout:** Partition Experience, Education, and Skills with crisp `1px` `--line` horizontal/vertical rules and clean typographic hierarchy rather than wrapping every item in identical rounded boxes.
5. **No redundant actions:** Each action has one clear home—social/contact links live in the sticky top bar; the 3D Booster Pack itself is the sole trigger to open (`Reseal Pack` appears only after opening); the 3D Topology relies on direct drag/hover/click with no redundant chip rows or pulse buttons.
6. **Three focused segments:** `01 Corner` (identity + 3D `k-node` topology), `02 Projects` (titled **"My Projects"**: a real Three.js booster pack that is torn open, then a flickable collector-card deck), and `03 Background` (NDA-safe, PII-sanitized CV).

## 5. Projects Section — Three.js Booster Pack & Card Deck

- **Pack:** procedural Three.js model (`src/features/booster/packGeometry.ts`, `packTextures.ts`, `packScene3d.ts`), no external assets. Pillow-shaped foil pouch with crimped top/bottom fins, `MeshPhysicalMaterial` (metalness/roughness/normal maps, clearcoat, iridescence), procedural studio environment map, K2.4 emblem on the front. It sits directly on the page canvas, never inside a boxed frame.
- **Tear:** drag across the top seal (or click "Rip open pack"). The tear front sweeps along the seam, the strip curls and peels per-vertex, sparks fly, the cards rise out of the pouch, then hand off to the DOM deck. A partial drag springs back.
- **Fallback:** if WebGL is unavailable the pack degrades to a static card and still opens.
- **Deck:** the cards are the same Three.js meshes that sit in the pouch, rise out of it, and grow into the deck (one 63:88 card format everywhere, `deckLayout.ts`). Faces are canvas textures (`cardTextures.ts`); front = title, summary, stack and a live-demo art window, back = build notes. The live demos are canvas surfaces (`src/features/demos/surface.ts`) drawn as a texture on a plane that is a child of each card mesh, so they tilt, flip and move with the card; pointer input is ray-cast onto that plane and forwarded to the demo. No DOM overlays on the cards. Stack mode: drag/flick the top card, click it to flip, click a card behind to bring it forward, arrow keys, Prev/Next. Spread mode lays all cards out in a row. A pointer-following light gives the clearcoat glint.
- **Single accent:** Electric Teal only; no per-card rainbow colours.

### Credits

- Stack depth offsets, ease-out-back card reveal and swipe-to-cycle deck idea: [selop/pokebox](https://github.com/selop/pokebox) (MIT).
- Pointer-driven foil shine/glare layering technique: [simeydotme/pokemon-cards-css](https://github.com/simeydotme/pokemon-cards-css) (GPL-3.0). No code copied; the effect is re-implemented from scratch in our palette. Keep it that way unless we are willing to GPL the site.
- Rendering: [three.js](https://threejs.org) (MIT).
