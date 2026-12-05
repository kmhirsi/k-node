# Repository Map

High-level map of where code, docs, and configuration live in `k-node`.

## Structure

- `index.html` — Vite HTML entrypoint
- `public/` — Static public assets (including hosted CV PDF)
- `src/main.ts` — Application shell and segment composition
- `src/styles/main.css` — Tailwind CSS v4 entrypoint and custom dark-mode styles
- `src/data/` — Strongly typed portfolio, topology, project, and CV data
- `src/features/topology/` — Segment 01: 3D Node Topology math/state + Canvas renderer
- `src/features/booster/` — Segment 02: 3D TCG Booster Pack state, particle burst, and Project Deck
- `src/features/demos/` — The 4 Interactive Demos (GPT Attention, Logitech Telemetry, PTCG CV Reticle, Autonomous Lego Robot)
- `src/features/cv/` — Segment 03: Experience, Education, Skills, and Connect renderer
- `Dockerfile` — Multi-stage Node build → `caddy:2-alpine` static file server (`:8085`)

## Agent Docs

- `docs/agents/issue-tracker.md` — GitHub issue tracker conventions
- `docs/agents/triage-labels.md` — Triage label mapping
- `docs/agents/domain.md` — Domain doc conventions
- `docs/agents/coding-standards.md` — Enforced formatting, lint, type, dead-code, hook, and CI gates
- `docs/agents/board.json` — GitHub Projects board (#6) & swarm config
- `docs/adr/` — Architecture decision records
