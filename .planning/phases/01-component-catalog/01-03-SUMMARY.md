---
phase: 01-component-catalog
plan: 03
subsystem: catalog

tags: [typescript, storybook, cache, sha256, fetch, abortcontroller, vitest, tdd, node-crypto]

# Dependency graph
requires:
  - 01-component-catalog/01-01 (src/catalog/schema.ts for UsageExample type)
provides:
  - fetchStorybookIndex(url, timeoutMs?): StorybookIndex | null — graceful fallback /index.json -> /stories.json
  - extractUsageExamples(index, componentName): UsageExample[] — v3/v4 Storybook-aware
  - CacheManager.buildHashManifest(filePaths): Record<string,string> — SHA-256 per file
  - CacheManager.isCacheValid(filePaths, manifest): boolean — detects content changes and new files
  - CacheManager.readManifest(path): Promise<Record<string,string>|null>
  - CacheManager.writeManifest(path, manifest): Promise<void> — auto-creates parent dirs
affects:
  - 01-component-catalog/01-04 (CacheManager for catalog build invalidation)
  - any plan that integrates Storybook enrichment into ComponentEntry.usageExamples

# Tech tracking
tech-stack:
  added: []
  patterns:
    - AbortController timeout guard for global fetch (no axios or node-fetch)
    - vi.stubGlobal('fetch', vi.fn()) for deterministic fetch mocking in Vitest
    - createHash('sha256') from node:crypto for content-addressable cache keys
    - CacheManager as static-method class (no instantiation needed)
    - writeManifest uses mkdir({ recursive: true }) to auto-create .cache/ dir

key-files:
  created:
    - src/catalog/StorybookFetcher.ts
    - src/catalog/CacheManager.ts
    - tests/catalog/StorybookFetcher.test.ts
    - tests/catalog/CacheManager.test.ts
  modified:
    - tsconfig.json (added "types": ["node"] for node: protocol imports)

key-decisions:
  - "AbortController timeout for fetch: create controller, setTimeout -> controller.abort(), pass signal: controller.signal, clearTimeout in finally"
  - "extractUsageExamples matches by last title segment (title.split('/').at(-1) === componentName) to support nested Storybook groups"
  - "CacheManager uses static methods (no instantiation) — simpler call-site with no state to manage"
  - "tsconfig needs types: [node] explicitly when using node: protocol imports — moduleResolution Node16 alone is insufficient"

# Metrics
duration: ~2.5 min
completed: 2026-04-07
---

# Phase 01 Plan 03: StorybookFetcher and CacheManager Summary

**StorybookFetcher with /index.json->stories.json fallback and AbortController timeout guard; CacheManager with SHA-256 content hashing, cache validation, and auto-mkdir manifest I/O — 22 tests passing**

## Performance

- **Duration:** ~2.5 min
- **Started:** 2026-04-07T10:46:41Z
- **Completed:** 2026-04-07T10:49:08Z
- **Tasks:** 2 TDD tasks (3 commits: test/RED + feat/GREEN + auto-fix tsconfig)
- **Files created/modified:** 5 (2 source, 2 tests, 1 tsconfig)

## Accomplishments

- `StorybookFetcher.ts`: `fetchStorybookIndex` returns null on all error paths (timeout, network error, non-200) — never throws. Falls back gracefully from /index.json to /stories.json.
- `extractUsageExamples` handles both v3 (stories key + args) and v4 (entries key, no args) Storybook formats; returns [] for docs entries and entries with no args
- `CacheManager.ts`: SHA-256 content hashing with deterministic output, cache validity detection including new-file detection, async manifest I/O with auto-created parent directories
- 22 new tests passing; full suite remains green at 49/49 tests
- `npx tsc --noEmit` exits 0

## Task Commits

1. **Task 1 RED: Failing tests for StorybookFetcher and CacheManager** - `a9ef71c` (test)
2. **Task 2 GREEN: Implementation + tsconfig fix** - `3c5227c` (feat)

## Files Created/Modified

- `src/catalog/StorybookFetcher.ts` — `fetchStorybookIndex`, `extractUsageExamples`, `StorybookIndex`, `StorybookEntry` interfaces
- `src/catalog/CacheManager.ts` — `CacheManager` class with 4 static methods using node:crypto and node:fs
- `tests/catalog/StorybookFetcher.test.ts` — 11 tests: success path, fallback, both fail, network error, timeout, extractUsageExamples (all 5 behaviors)
- `tests/catalog/CacheManager.test.ts` — 11 tests: hash determinism, content change, new file detection, manifest round-trip, null on missing
- `tsconfig.json` — Added `"types": ["node"]` to resolve node: protocol import type resolution

## Decisions Made

- Used `AbortController` with `setTimeout` + `clearTimeout` in finally block (per plan spec) — no third-party HTTP library
- `extractUsageExamples` splits title on `/` and compares last segment to componentName — supports nested groups like "UI/Forms/Button" matching "Button"
- CacheManager is static-method class — callers never instantiate, no instance state needed
- Added `"types": ["node"]` to tsconfig: `moduleResolution: "Node16"` alone doesn't make tsc resolve `node:crypto` etc. without explicit node types

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] tsconfig missing "types": ["node"] for node: protocol imports**
- **Found during:** Task 2 verification (npx tsc --noEmit)
- **Issue:** CacheManager.ts uses `import { createHash } from 'node:crypto'` and similar node: prefix imports. TypeScript TS2591 errors on all four node: imports and three in tests. `moduleResolution: Node16` doesn't automatically include @types/node in the types scope.
- **Fix:** Added `"types": ["node"]` to tsconfig.json compilerOptions
- **Files modified:** tsconfig.json
- **Verification:** npx tsc --noEmit exits 0; all 49 tests still pass
- **Committed in:** 3c5227c (Task 2 GREEN commit)

---

**Total deviations:** 1 auto-fixed (tsconfig types field)
**Impact on plan:** Minimal — single-line tsconfig change. No logic changes required.

## Issues Encountered

- TypeScript TS2591 on `node:` protocol imports when tsconfig lacks `"types": ["node"]`. Node16 moduleResolution resolves modules at runtime but tsc still needs the explicit types entry to find @types/node declarations.

## User Setup Required

None — no external services, no environment variables.

## Next Phase Readiness

- `StorybookFetcher.ts` exportable as enrichment step in catalog build pipeline
- `CacheManager.ts` ready for use in Plan 04 cache invalidation logic
- `.cache/catalog-cache.json` write path will auto-create on first run
- All 49 tests green, TypeScript strict mode passing
