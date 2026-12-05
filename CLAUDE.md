# k-node

Personal welcome page, 3D live VPS topology hub, 3D TCG booster project deck with interactive engineering demos, and CV site for `k-node.ch`.

## Commands

- `npm run dev`: Start local Vite dev server
- `npm run check`: Run all coding-standards gates (`format`, `lint`, `types`, `dead`) before committing
- `npm run fix`: Auto-format with Prettier, then run `npm run check`
- `npm test`: Run Vitest unit & DOM tests
- `npm run build`: Build production static bundle into `dist/`
- `npm run health`: Run Delamain repo readiness checks
- `npm run webui`: Launch the Delamain Swarm Web UI

## Coding standards

Strict format, lint, type-check, and dead-code gates are enforced via `npm run check`, Lefthook pre-commit hooks, and GitHub Actions CI. See `docs/agents/coding-standards.md`.

## Agent skills

### Issue tracker

GitHub Issues (`kmhirsi/k-node`, via `gh`). See `docs/agents/issue-tracker.md`.

### Triage labels

Canonical triage label vocabulary (`needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`). See `docs/agents/triage-labels.md`.

### Domain docs

Single-context (`GLOSSARY.md` and `docs/adr/`). See `docs/agents/domain.md`.

### Project board

GitHub Projects board 6 (`kmhirsi/k-node`). Read and write it with `board.mjs` (`update-gh-board`); swarms run through `swarm.mjs` (`ticket-swarm`). Config: `docs/agents/board.json`.

### Code search

Use the `cocoindex-code` MCP search before Grep or Glob when `.mcp.json` is configured.

## Key docs

- `docs/MAP.md` — repository layout and feature map
- `docs/DESIGN.md` — Carbon & Electric Teal art direction, typography, K2.4 logo & anti-AI UI rules
- `GLOSSARY.md` — domain terminology
- `docs/agents/coding-standards.md` — enforced gates and tool configs
- `docs/adr/` — architecture decision records
