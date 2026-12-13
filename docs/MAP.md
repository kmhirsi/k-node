# Repository Map

High-level map of where code, docs, and configuration live in `k-node`.

## Structure

- `index.html` — Vite HTML entrypoint
- `public/` — Static public assets
- `src/main.ts` — Application shell and segment composition
- `src/styles/main.css` — Tailwind CSS v4 entrypoint, design tokens, and the page components (`.shell`, ring nodes, route line map, scroll rail, CV timeline)
- `src/data/` — Strongly typed, NDA-safe portfolio, topology, project deck, and CV data
- `src/features/topology/` — Segment 01: 3D Node Topology math/state, Canvas renderer, and the route line map
- `src/features/booster/` — Segment 02: 3D TCG Booster Pack state, particle burst, data-driven Project Deck, and Collection Binder
- `src/features/demos/` — Pluggable Interactive Demo registry for Project Card front slots
- `src/features/cv/` — Segment 03: Sanitized Experience, Education, Skills, and Connect renderer
- `Dockerfile` — Multi-stage Node build → `caddy:2-alpine` static file server (`:8085`)

## Agent Docs

- `docs/agents/issue-tracker.md` — GitHub issue tracker conventions
- `docs/agents/triage-labels.md` — Triage label mapping
- `docs/agents/domain.md` — Domain doc conventions
- `docs/agents/coding-standards.md` — Enforced formatting, lint, type, dead-code, hook, and CI gates
- `docs/DESIGN.md` — Carbon & Electric Teal visual identity, typography, and structural UI rules
- `docs/agents/board.json` — GitHub Projects board (#6) & swarm config
- `docs/adr/` — Architecture decision records
