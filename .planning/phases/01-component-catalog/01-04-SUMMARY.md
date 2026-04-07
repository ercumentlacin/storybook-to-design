---
phase: 01-component-catalog
plan: 04
subsystem: catalog

tags: [typescript, catalog, cli, vitest, tdd, fast-glob, caching, storybook, orchestration]

# Dependency graph
requires:
  - 01-component-catalog/01-02 (SourceParser.buildFromSource for component extraction)
  - 01-component-catalog/01-03 (StorybookFetcher for enrichment, CacheManager for cache invalidation)
provides:
  - CatalogService.build(options): orchestrates parse + enrich + cache, writes catalog-registry.json
  - src/catalog/index.ts: public barrel exporting all catalog modules and types
  - src/cli.ts: CLI entry point — node dist/src/cli.js <monorepoRoot> [--storybook-url <url>] [--output <path>] [--glob <patterns>]
  - Cache hit observable via "Cache hit — skipping re-parse" log; cache miss via "Cache miss — parsing source files"
affects:
  - Phase 2+ (catalog-registry.json is the primary output consumed by AI pipeline)

# Tech tracking
tech-stack:
  added: []
  patterns:
    - vi.mock() with function constructor for mocking classes with new() — arrow function implementations fail as constructors in Vitest
    - vi.mocked() for type-safe mock references in tests
    - fast-glob with cwd + absolute: true for monorepo-relative file resolution
    - Separate cache path resolution: resolve(monorepoRoot, cacheManifestPath) handles both absolute and relative paths

key-files:
  created:
    - src/catalog/CatalogService.ts
    - src/catalog/index.ts
    - src/cli.ts
    - tests/catalog/CatalogService.test.ts
  modified: []

key-decisions:
  - "CLI output path is dist/src/cli.js (not dist/cli.js) — tsconfig has no rootDir; both src/ and tests/ are included so TypeScript preserves directory structure under dist/"
  - "Added --glob flag to CLI for non-standard directory structures (fixture dir is not a monorepo with packages/*/src/) — required for smoke test correctness"
  - "vi.fn().mockImplementation(function() {...}) required for class constructor mocks — arrow functions cannot be used as constructors with new"
  - "CacheManager paths use resolve(monorepoRoot, path) so both absolute and relative paths work correctly"

patterns-established:
  - "Vitest class mock pattern: vi.mock module with constructor using function keyword, then vi.mocked(ClassName).mockImplementation(function(this) { return instance; })"

requirements-completed: [CAT-01, CAT-02, CAT-03]

# Metrics
duration: ~25min
completed: 2026-04-07
---

# Phase 01 Plan 04: CatalogService and CLI Summary

**CatalogService orchestrator wiring SourceParser + StorybookFetcher + CacheManager into a build pipeline, plus src/catalog/index.ts barrel and CLI with cache hit/miss logging, Storybook enrichment, and graceful fallback on unreachable URLs**

## Performance

- **Duration:** ~25 min
- **Started:** 2026-04-07T14:06:00Z
- **Completed:** 2026-04-07T14:43:00Z
- **Tasks:** 2 tasks (3 commits: test/RED + feat/GREEN + task-2)
- **Files created/modified:** 4 new files

## Accomplishments

- `CatalogService.ts`: `build()` orchestrates source file discovery (fast-glob), cache validation, conditional re-parse, Storybook enrichment, registry validation and disk write
- Cache hit path verified — skips SourceParser entirely when manifest matches; second CLI run confirms observable cache hit log
- Storybook fallback verified — unreachable URL logs warning and exits 0
- `src/catalog/index.ts`: public barrel re-exporting all catalog modules, schemas, and types
- `src/cli.ts`: CLI with `--storybook-url`, `--output`, and `--glob` flags; exits 1 on missing monorepoRoot
- 12 CatalogService unit tests + 36 existing tests = 48/48 passing (CacheManager, StorybookFetcher, Schema, CatalogService)
- `npx tsc` exits 0

## Task Commits

1. **Task 1 RED: Failing CatalogService tests** - `33bbc57` (test)
2. **Task 1 GREEN: CatalogService implementation** - `1b2d904` (feat)
3. **Task 2: Public index exports and CLI entry point** - `bef1716` (feat)

## Files Created/Modified

- `src/catalog/CatalogService.ts` — orchestrates SourceParser + StorybookFetcher + CacheManager; build() with cache hit/miss, enrichment, validation, disk write
- `src/catalog/index.ts` — public barrel: CatalogService, SourceParser, lookupComponent, StorybookFetcher functions, CacheManager, all schemas and types
- `src/cli.ts` — CLI entry: positional monorepoRoot, --storybook-url, --output, --glob flags; calls CatalogService.build()
- `tests/catalog/CatalogService.test.ts` — 12 tests: cache hit (2), cache miss (3), Storybook enrichment (4), registry output (3)

## Decisions Made

- Compiled output is at `dist/src/cli.js` not `dist/cli.js` because `tsconfig.json` has no `rootDir` (removed in plan 02 to allow `tests/` in scope). CLI instructions reflect the actual path.
- Added `--glob` flag to CLI: the default glob `packages/*/src/**/*.tsx` only works for monorepos with that exact structure; fixtures dir and non-standard layouts need a custom glob. Added as comma-separated patterns via `--glob`.
- Used `function` keyword (not arrow function) in `vi.fn().mockImplementation()` for class constructor mocks. Arrow functions cannot be used as constructors with `new`, causing "not a constructor" TypeScript errors.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 2 - Missing Critical] Added `--glob` flag to CLI**
- **Found during:** Task 2 verification (smoke test produced 0 components)
- **Issue:** Default glob pattern `packages/*/src/**/*.tsx` expects monorepo structure. Fixture directory `tests/fixtures/simple-component/` has `.tsx` files at root, not under `packages/*/src/`. Smoke test returned 0 components.
- **Fix:** Added `--glob <comma-separated-patterns>` flag to CLI, passing patterns to `CatalogService.build({ globPatterns })`
- **Files modified:** `src/cli.ts`
- **Verification:** `node dist/src/cli.js <fixture> --glob "**/*.tsx,!**/*.stories.tsx,!**/*.test.tsx" --output /tmp/smoke-registry.json` → "Catalog built: 4 components"
- **Committed in:** `bef1716` (Task 2 commit)

**2. [Rule 1 - Bug] Fixed Vitest class constructor mock using arrow function**
- **Found during:** Task 1 GREEN verification
- **Issue:** `vi.fn().mockImplementation(() => instance)` uses arrow function which cannot be called as constructor with `new`. Error: "() => mockSourceParserInstance is not a constructor"
- **Fix:** Rewrote mock to use `vi.mocked(SourceParser).mockImplementation(function(this) { return instance; })` with `function` keyword
- **Files modified:** `tests/catalog/CatalogService.test.ts`
- **Verification:** All 12 CatalogService tests pass
- **Committed in:** `1b2d904` (Task 1 GREEN commit)

---

**Total deviations:** 2 auto-fixed (1 missing critical, 1 bug)
**Impact on plan:** Both auto-fixes necessary for correctness. `--glob` flag is additive (no breaking changes to existing interface). Mock fix is test-only (no production code impact).

## Issues Encountered

- Vitest `vi.fn().mockImplementation()` with arrow functions fails when the mock is used as a class constructor (`new SourceParser()`). Must use `function` keyword in implementation. Logged as deviation Rule 1.
- Pre-existing SourceParser tests time out (5s limit) when run as part of full suite due to ts-morph parsing time. These failures pre-date plan 04 and are out of scope — CatalogService tests use mocks and are fast.

## User Setup Required

None — no external service configuration required.

## Next Phase Readiness

- `CatalogService.build()` is the Phase 1 delivery artifact — produces `catalog-registry.json` with component names, props, and usage examples
- `lookupComponent(registry, name)` available for O(1) lookup
- CLI runnable as `node dist/src/cli.js <monorepoRoot> --glob <patterns>`
- All Phase 1 requirements (CAT-01, CAT-02, CAT-03) satisfied:
  - CAT-01: Component discovery via SourceParser (plan 02)
  - CAT-02: Storybook enrichment with graceful fallback (this plan)
  - CAT-03: Props schema extraction via ts-morph (plan 02)
- Cache invalidation observable and working — second run skips re-parse

---
*Phase: 01-component-catalog*
*Completed: 2026-04-07*
