---
phase: 02-ai-vision-pipeline
plan: 03
subsystem: api
tags: [anthropic-ai, zod, vitest, vision, tdd, typescript, pipeline]

# Dependency graph
requires:
  - phase: 02-ai-vision-pipeline
    plan: 01
    provides: src/vision/schema.ts (StepBOutputSchema, ComponentMatchSchema types) and RED-state test files
  - phase: 02-ai-vision-pipeline
    plan: 02
    provides: src/vision/StepA.ts (runStepA), src/vision/catalogFilter.ts (filterCatalog)
  - phase: 01-component-catalog
    provides: ComponentEntry and CatalogRegistry types from src/types/catalog.ts
provides:
  - "src/vision/StepB.ts exporting runStepB(regions, catalogSubset, imageHash) -> Promise<StepBOutput>"
  - "src/vision/pipeline.ts exporting runPipeline(imagePath, registry) -> Promise<StepBOutput>"
  - "src/types/vision.ts re-exporting all vision types for downstream consumers"
  - "All 5 vision test files GREEN (17/17 tests pass)"
affects:
  - 03-xx (code generator phase will call runPipeline and import types from src/types/vision.ts)

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "StepB text-only prompt pattern: regions + catalog serialized as text; no image sent to Step B (anti-pattern avoided)"
    - "Region ID integrity check: Set diff between StepA IDs and StepB match regionIds — throws descriptive error on mismatch"
    - "vitest mock: const mockFn = vi.fn() declared before vi.mock() factory; factory uses function keyword constructor"
    - "Compact catalog serialization: name + tags + first usageExample per component, newline-separated"

key-files:
  created:
    - src/vision/StepB.ts
    - src/vision/pipeline.ts
    - src/types/vision.ts
  modified:
    - tests/vision/StepB.test.ts

key-decisions:
  - "StepB sends text-only to Claude (regions + catalog) — no image buffer forwarded; this is by design per research anti-pattern notes"
  - "Inline stepBJsonSchema with oneOf for matched/unmatched discriminated union — same approach as StepA (z.toJSONSchema incompatibility with SDK)"
  - "Pipeline integrity check uses Set diff on regionId — throws if any StepA region is missing from StepB output"
  - "src/types/vision.ts as public re-export barrel — downstream phases import types from here, not from vision/schema.ts directly"

requirements-completed: [MAP-01, MAP-02, ANLZ-01, ANLZ-02]

# Metrics
duration: ~2min
completed: 2026-04-08
---

# Phase 2 Plan 03: StepB and Pipeline Orchestrator Implementation Summary

**runStepB sends compact text-only prompt (regions + catalog) to Claude via discriminated-union JSON Schema output; runPipeline orchestrates StepA->filterCatalog->StepB with region ID integrity enforcement**

## Performance

- **Duration:** ~2 min
- **Started:** 2026-04-08T08:43:24Z
- **Completed:** 2026-04-08T08:45:43Z
- **Tasks:** 2
- **Files modified:** 4

## Accomplishments
- Implemented `src/vision/StepB.ts` with `runStepB()`: serializes catalog as compact name/tags/example text, sends text-only prompt to Claude with stepBJsonSchema (oneOf discriminated union), logs imageHash/step-b-v1/tokens/rawResponse before parsing
- Implemented `src/vision/pipeline.ts` with `runPipeline()`: reads image file, computes sha256, detects media type from extension, calls StepA->filterCatalog->StepB in sequence, enforces region ID integrity via Set diff
- Created `src/types/vision.ts` as public type re-export barrel for downstream consumers
- All 17 vision tests GREEN across 5 test files; TypeScript clean; full 78-test suite regression GREEN

## Task Commits

Each task was committed atomically:

1. **Task 1: Implement StepB — component mapping with discriminated-union output** - `46d34a4` (feat)
2. **Task 2: Implement pipeline orchestrator and vision type re-exports** - `b6fb3b8` (feat)

**Plan metadata:** committed with docs commit after state updates

## Files Created/Modified
- `src/vision/StepB.ts` - runStepB with compact catalog serialization, text-only prompt, stepBJsonSchema oneOf, structured logging
- `src/vision/pipeline.ts` - runPipeline orchestrating StepA->filterCatalog->StepB with sha256 hash, media type detection, region ID integrity check
- `src/types/vision.ts` - Public re-export barrel: UIRegion, StepAOutput, ComponentMatch, StepBOutput, CatalogRegistry, ComponentEntry
- `tests/vision/StepB.test.ts` - Fixed mock pattern (hoisted mockCreate before vi.mock factory)

## Decisions Made
- Used text-only prompt in StepB (no image buffer) — per research design: sending raw image to Step B is an anti-pattern; regions from Step A already encode the visual information
- Inline `stepBJsonSchema` with `oneOf` instead of `z.toJSONSchema(StepBOutputSchema)` — Zod v4/SDK incompatibility; same approach validated in Plan 02
- Region integrity check uses Set diff: `[...stepAIds].filter(id => !stepBIds.has(id))` — throws error matching `/region.*integrity/i` regex

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] StepB.test.ts used `__mockCreate` pattern which resolves to undefined**
- **Found during:** Task 1 (first test run after StepB.ts created)
- **Issue:** `const mockCreate = (Anthropic as any).__mockCreate` — accessing a property on the default export binding (a vi.fn()) not the module object, so `__mockCreate` is undefined. Same bug class as StepA.test.ts in Plan 02.
- **Fix:** Hoisted `const mockCreate = vi.fn()` to module scope before `vi.mock()` factory; factory uses `function` keyword constructor and closes over the hoisted reference; removed `__mockCreate` export
- **Files modified:** tests/vision/StepB.test.ts
- **Verification:** All 3 StepB tests GREEN
- **Committed in:** `46d34a4` (Task 1 commit)

## Issues Encountered
- None beyond the expected mock pattern bug (same class as Plan 02, fixed with same solution)

## User Setup Required
None - no external service configuration required at this stage. ANTHROPIC_API_KEY is needed for runtime use but all tests mock the Anthropic SDK.

## Next Phase Readiness
- Full vision pipeline implemented end-to-end: runPipeline is the public entry point for Phase 3 code generator
- src/types/vision.ts provides all necessary types for downstream consumers
- All 78 tests GREEN; TypeScript clean; pipeline ready for integration

---
*Phase: 02-ai-vision-pipeline*
*Completed: 2026-04-08*

## Self-Check: PASSED

All created files exist and all task commits are present in git history.
