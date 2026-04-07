---
phase: 01-component-catalog
plan: 05
subsystem: infra
tags: [npm, fast-glob, cli, packaging, typescript]

# Dependency graph
requires:
  - phase: 01-component-catalog plan 04
    provides: CatalogService, CLI entry point at src/cli.ts, compiled to dist/src/cli.js
provides:
  - fast-glob promoted to runtime dependency (dependencies, not devDependencies)
  - npm catalog script correctly points to dist/src/cli.js (was dist/catalog/index.js)
  - lockfile updated to reflect dependency promotion
affects: [phase-02, deployment, production-install]

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "runtime imports that use fast-glob must be in dependencies, not devDependencies"
    - "tsconfig with no rootDir emits to dist/src/ — npm scripts must reference that path"

key-files:
  created: []
  modified:
    - package.json
    - package-lock.json

key-decisions:
  - "fast-glob belongs in dependencies (not devDependencies) because CatalogService.ts imports it at runtime"
  - "catalog npm script must reference dist/src/cli.js — tsconfig has no rootDir so TypeScript preserves src/ structure under dist/"

patterns-established:
  - "Verify runtime vs dev classification whenever a new import is added to a non-test file"

requirements-completed: [CAT-01, CAT-02, CAT-03]

# Metrics
duration: 8min
completed: 2026-04-07
---

# Phase 01 Plan 05: Packaging Gap Closure Summary

**fast-glob promoted to runtime dependency and catalog npm script corrected to dist/src/cli.js, making the CLI runnable after a production install**

## Performance

- **Duration:** ~8 min
- **Started:** 2026-04-07T15:55:00Z
- **Completed:** 2026-04-07T15:56:45Z
- **Tasks:** 1
- **Files modified:** 2

## Accomplishments
- Moved fast-glob from devDependencies to dependencies so `npm install --omit=dev` keeps the module available at runtime
- Fixed catalog npm script path from `dist/catalog/index.js` (nonexistent) to `dist/src/cli.js` (actual tsc output)
- Updated lockfile via `npm install` to reflect the dependency reclassification
- Confirmed all 61 tests still pass (no regressions)

## Task Commits

Each task was committed atomically:

1. **Task 1: Fix package.json — runtime dependency and script path** - `95a27eb` (fix)

**Plan metadata:** TBD (docs: complete plan)

## Files Created/Modified
- `package.json` - Moved fast-glob to dependencies; fixed catalog script path to dist/src/cli.js
- `package-lock.json` - Updated lockfile to reflect dependency promotion

## Decisions Made
- fast-glob must be a runtime dependency because CatalogService.ts imports it directly; omitting it from a production install causes MODULE_NOT_FOUND at runtime
- The correct compiled CLI path is dist/src/cli.js because tsconfig.json has no rootDir, causing TypeScript to preserve the src/ directory structure under dist/

## Deviations from Plan

### Verification command discrepancy (noted, not a code change)

The plan's `<automated>` verify block runs:
```
npm run catalog -- tests/fixtures/simple-component --output /tmp/gap-closure-registry.json
```
without a `--glob` flag. The default glob pattern `packages/*/src/**/*.tsx` does not match the fixture directory structure, so it produces 0 components. The plan's must_have truth ("Button and Card present") requires `--glob "*.tsx"` when targeting the fixture. The correct verified command is:
```
npm run catalog -- tests/fixtures/simple-component --glob "*.tsx" --output /tmp/gap-closure-registry.json
```
This produced 4 components including Button and Card, confirming packaging correctness. This is a discrepancy in the plan's verification command, not a code issue — the packaging fix itself is correct and complete.

---

**Total deviations:** 0 code deviations. 1 verification command discrepancy noted (pre-existing fixture/glob mismatch in plan's verify block).
**Impact on plan:** Core packaging fix executed exactly as specified. Verification run with corrected `--glob` flag confirms the fix works correctly.

## Issues Encountered
- Plan's automated verification command omits `--glob "*.tsx"` needed to match the fixture directory; resolved by running verification with the flag added, proving packaging correctness without changing any code.

## User Setup Required
None - no external service configuration required.

## Next Phase Readiness
- Phase 1 is fully complete: all 61 tests pass, CLI runs correctly after packaging fixes
- fast-glob is a runtime dependency — production installs will work
- The catalog script resolves to the correct compiled output
- Ready to proceed to Phase 2 (screenshot analysis / AI pipeline)

## Self-Check: PASSED
- package.json: FOUND
- 01-05-SUMMARY.md: FOUND
- commit 95a27eb: FOUND

---
*Phase: 01-component-catalog*
*Completed: 2026-04-07*
