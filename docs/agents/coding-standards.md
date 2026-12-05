# Coding Standards

Enforced quality gates for `k-node` (Vite + TypeScript + Tailwind CSS + Vitest).

## Entry points

- `npm run check`: runs every `check:*` gate in parallel (`delamain check`) and exits non-zero on any failure.
- `npm run fix`: runs formatters sequentially, then runs `npm run check`.
- `npm test`: runs the Vitest suite (`vitest run`).
- `npm run build`: verifies the production Vite bundle builds cleanly.

## Gates & configs

| Concern   | Script         | Tool & Preset                                                                     | Config                     |
| --------- | -------------- | --------------------------------------------------------------------------------- | -------------------------- |
| Format    | `check:format` | Prettier (TS, HTML, CSS, JSON, MD, YAML)                                          | `.prettierrc.json`         |
| Lint      | `check:lint`   | `oxlint --deny-warnings` (`correctness`, `suspicious`, `perf`, `import/no-cycle`) | `.oxlintrc.json`           |
| Types     | `check:types`  | `tsc --noEmit` with all strict flags enabled                                      | `tsconfig.json`            |
| Dead code | `check:dead`   | `knip` (unused files, exports, types, dependencies)                               | `knip.json`                |
| Git hooks | pre-commit     | `lefthook` formats staged files and runs lint + types                             | `lefthook.yml`             |
| CI        | GitHub Actions | Runs `npm run check`, `npm test`, and `npm run build`                             | `.github/workflows/ci.yml` |

## Rule exceptions

- `import/no-unassigned-import` allows `**/*.css` because Vite loads stylesheets via side-effect imports.

## Suppressions

Inline suppressions are prohibited unless paired with a concrete reason comment explaining why the rule cannot be satisfied cleanly. No baseline exceptions exist on `main`.
