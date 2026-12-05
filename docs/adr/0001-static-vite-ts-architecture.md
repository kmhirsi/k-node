# ADR 0001: Static Vite + TypeScript Architecture for k-node.ch

- **Status:** Accepted
- **Date:** 2026-12-05

## Context

`k-node.ch` serves as Khalil M'Hirsi's personal welcome hub, interactive 3D VPS node topology showcase, 3D TCG booster-pack project showcase (with 4 live interactive canvas/SVG demos), and CV section. It runs on a 2 GB RAM Ubuntu VPS behind Caddy auto-TLS alongside several other Docker services.

## Decision

Build `k-node.ch` as a zero-runtime-overhead static web application using **Vite + strict TypeScript + Tailwind CSS v4**, tested with **Vitest + jsdom**, and deployed as a lightweight static container (`caddy:2-alpine` file-server on `127.0.0.1:8085`) proxied by the host Caddy server.

Each interactive widget (3D Node Topology, 3D Booster Pack, GPT Causal Attention Explorer, Logitech Telemetry Sensor Pad, Pokémon TCG CV Reticle, and Autonomous Lego Robot Pathfinder) will separate **pure deterministic state/math/model modules** (unit-tested in Vitest) from thin DOM/Canvas renderers.

## Consequences

- Near-zero RAM footprint (~10 MB) on the 2 GB VPS and instant page loads.
- Strict TypeScript, oxlint, knip, and Vitest enforce high code quality across every PR and swarm ticket without heavy framework bloat.
- Hosting the real CV PDF in `public/` ensures `CV.pdf` downloads directly with zero backend dependencies.
