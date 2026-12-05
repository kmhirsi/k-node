# ADR 0001: Static Vite + TypeScript Architecture for k-node.ch

- **Status:** Accepted
- **Date:** 2026-12-05

## Context

`k-node.ch` serves as Khalil M'Hirsi's personal welcome hub, interactive 3D VPS node topology showcase, 3D TCG booster-pack project deck (with pluggable live interactive widgets), and sanitized CV section. It runs on a 2 GB RAM Ubuntu VPS behind Caddy auto-TLS alongside several other Docker services.

## Decision

Build `k-node.ch` as a zero-runtime-overhead static web application using **Vite + strict TypeScript + Tailwind CSS v4**, tested with **Vitest + jsdom**, and deployed as a lightweight static container (`caddy:2-alpine` file-server on `127.0.0.1:8085`) proxied by the host Caddy server.

Each interactive feature (3D Node Topology, 3D Booster Pack, and pluggable Project Card Interactive Demos) separates **pure deterministic state/math/model modules** (unit-tested in Vitest) from thin DOM/Canvas renderers.

All published content is strictly **NDA-safe and PII-sanitized**: no internal employer metrics or confidential R&D specifics, no phone number or street address, and no raw CV PDF committed to the public repository.

## Consequences

- Near-zero RAM footprint (~10 MB) on the 2 GB VPS and instant page loads.
- Strict TypeScript, oxlint, knip, and Vitest enforce high code quality across every PR and swarm ticket without heavy framework bloat.
- Project Cards load from a typed registry (`demoId`), allowing Khalil's curated project roster and interactive widgets to evolve independently of the Booster Pack UI.
