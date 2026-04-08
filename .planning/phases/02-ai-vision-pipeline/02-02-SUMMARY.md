---
phase: 02-ai-vision-pipeline
plan: 02
subsystem: api
tags: [anthropic-ai, zod, vitest, vision, tdd, typescript]

# Dependency graph
requires:
  - phase: 02-ai-vision-pipeline
    plan: 01
    provides: src/vision/schema.ts (StepAOutputSchema, StepAOutput types) and RED-state test files
  - phase: 01-component-catalog
    provides: ComponentEntry and CatalogRegistry types from src/types/catalog.ts
provides:
  - "src/vision/StepA.ts exporting runStepA(imageBuffer, imageHash, mediaType) -> Promise<StepAOutput>"
  - "src/vision/catalogFilter.ts exporting filterCatalog(registry, stepAOutput) -> ComponentEntry[]"
  - "tests/vision/StepA.test.ts and tests/vision/catalogFilter.test.ts GREEN (6/6 tests pass)"
affects:
  - 02-03 (pipeline orchestration uses runStepA and filterCatalog as building blocks)

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "Anthropic SDK client.messages.create with output_config.format: { type: 'json_schema', schema: {...} } for structured output"
    - "vitest mock: const mockFn = vi.fn() declared before vi.mock() factory; factory closes over the shared reference; function keyword (not arrow) for constructor mocks"
    - "TYPE_HINTS map for region-type->keyword expansion with substring matching on entry.name and entry.tags"

key-files:
  created:
    - src/vision/StepA.ts
    - src/vision/catalogFilter.ts
  modified:
    - tests/vision/StepA.test.ts

key-decisions:
  - "output_config.format requires { type: 'json_schema', schema: {...} } wrapping — inline JSON Schema used instead of z.toJSONSchema() to avoid Zod v4/SDK incompatibility"
  - "vitest mock for class constructor: const mockFn = vi.fn() declared outside vi.mock() factory so test suite can call mockFn.mockResolvedValue() directly; factory uses function keyword"

patterns-established:
  - "Shared mock function pattern: declare vi.fn() before vi.mock() factory; factory closes over it; test cases configure behavior via mockFn.mockResolvedValue()"
  - "Anthropic structured output: wrap JSON Schema in { type: 'json_schema', schema: inlineSchema } for output_config.format field"

requirements-completed: [ANLZ-01, ANLZ-02, MAP-01]

# Metrics
duration: 10min
completed: 2026-04-08
---

# Phase 2 Plan 02: StepA and catalogFilter Implementation Summary

**runStepA sends base64 image to Claude via output_config.format JSON Schema and returns validated StepAOutput; filterCatalog scores catalog entries against TYPE_HINTS keywords and caps results at 30**

## Performance

- **Duration:** ~10 min
- **Started:** 2026-04-08T11:37:00Z
- **Completed:** 2026-04-08T11:40:44Z
- **Tasks:** 2
- **Files modified:** 3

## Accomplishments
- Implemented `src/vision/StepA.ts` with `runStepA()`: base64-encodes image, calls Claude claude-sonnet-4-6 with structured JSON Schema output, logs imageHash/promptVersion/tokens/rawResponse before parsing with StepAOutputSchema.parse
- Implemented `src/vision/catalogFilter.ts` with `filterCatalog()`: TYPE_HINTS map expands region types to keywords, scores entries by substring match on name/tags, sorts descending, caps at COMPONENT_CAP=30
- All 6 vision tests GREEN (3 StepA, 3 catalogFilter); TypeScript clean for in-scope files

## Task Commits

Each task was committed atomically:

1. **Task 1: Implement StepA — vision analysis with Claude** - `0a704d7` (feat)
2. **Task 2: Implement catalogFilter — score and cap catalog candidates** - `8396a19` (feat)

**Plan metadata:** committed with docs commit after state updates

## Files Created/Modified
- `src/vision/StepA.ts` - runStepA(imageBuffer, imageHash, mediaType) calling Anthropic SDK with output_config.format JSON Schema, structured logging, StepAOutputSchema.parse
- `src/vision/catalogFilter.ts` - filterCatalog(registry, stepAOutput) with TYPE_HINTS scoring, sort, 30-component cap
- `tests/vision/StepA.test.ts` - Fixed mock pattern: mockCreate declared outside vi.mock() factory, function keyword constructor

## Decisions Made
- Used inline `stepAJsonSchema` object instead of `z.toJSONSchema(StepAOutputSchema)` — the plan anticipated this fallback; SDK's `JSONOutputFormat` type requires `{ type: 'json_schema', schema: {...} }` wrapper
- vitest mock for `new Anthropic()`: declare `const mockCreate = vi.fn()` before `vi.mock()` factory so test methods can call `mockCreate.mockResolvedValue()` — the factory closes over the outer variable

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] Test mock pattern: mockCreate was undefined in test cases**
- **Found during:** Task 1 (StepA implementation) — first test run
- **Issue:** Original test used `__mockCreate` as a property on the module object exported by `vi.mock()`, but `import Anthropic from '...'` only yields the `default` export — `(Anthropic as any).__mockCreate` was `undefined`
- **Fix:** Moved `const mockCreate = vi.fn()` declaration outside the `vi.mock()` factory. Factory closes over the outer variable. Removed `__mockCreate` from the mock module object. vitest hoisting still works correctly.
- **Files modified:** tests/vision/StepA.test.ts
- **Verification:** All 3 StepA tests GREEN
- **Committed in:** `0a704d7` (Task 1 commit)

**2. [Rule 1 - Bug] output_config.format needs { type: 'json_schema', schema: ... } wrapper**
- **Found during:** Task 2 — tsc --noEmit check
- **Issue:** Initial implementation passed `stepAJsonSchema` directly to `output_config.format` but SDK's `JSONOutputFormat` type requires `{ type: 'json_schema', schema: {...} }`
- **Fix:** Wrapped schema: `format: { type: 'json_schema' as const, schema: stepAJsonSchema as { [key: string]: unknown } }`
- **Files modified:** src/vision/StepA.ts
- **Verification:** tsc --noEmit passes for in-scope files; all tests still GREEN
- **Committed in:** `8396a19` (Task 2 commit)

---

**Total deviations:** 2 auto-fixed (both Rule 1 - bug)
**Impact on plan:** Both fixes were necessary for correct operation. The mock pattern fix is required for tests to function; the output_config fix aligns with the SDK's type contract. No scope creep.

## Issues Encountered
- The `__mockCreate` export pattern doesn't work with ESM default import — `(Anthropic as any).__mockCreate` is `undefined` because properties on the module object are not accessible through the default export binding. The standard vitest pattern is to hoist the mock function to module scope before the `vi.mock()` call.

## User Setup Required
None - no external service configuration required at this stage. ANTHROPIC_API_KEY is needed for runtime use of runStepA but all tests mock the Anthropic SDK.

## Next Phase Readiness
- runStepA and filterCatalog are implemented and tested; Plan 02-03 can implement StepB and the pipeline orchestration (runPipeline)
- tests/vision/StepB.test.ts and tests/vision/pipeline.test.ts remain RED (expected — Plan 02-03 scope)
- TypeScript errors for StepB/pipeline modules are expected RED state; no new tsc errors in scope

---
*Phase: 02-ai-vision-pipeline*
*Completed: 2026-04-08*

## Self-Check: PASSED

All created files exist and all task commits are present in git history.
