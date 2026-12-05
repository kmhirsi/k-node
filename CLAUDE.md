# Project Guide

## Agent skills

### Issue tracker

GitHub Issues (via `gh`). See `docs/agents/issue-tracker.md`.

### Triage labels

Canonical triage label vocabulary. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context (`GLOSSARY.md` and `docs/adr/`). See `docs/agents/domain.md`.

### Project board

GitHub Projects board managed with `board.mjs` (`update-gh-board`); swarms run through `swarm.mjs` (`ticket-swarm`). Config: `docs/agents/board.json`.

### Code search

Use the `cocoindex-code` MCP search before Grep or Glob when `.mcp.json` is configured.

## Key docs

- `docs/MAP.md` — repository layout and feature map
- `GLOSSARY.md` — domain terminology
