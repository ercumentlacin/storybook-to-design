---
phase: 01-component-catalog
plan: 02
subsystem: catalog
tags: [typescript, ts-morph, ast, react, forwardRef, memo, vitest]

# Dependency graph
requires:
  - phase: 01-component-catalog/01-01
    provides: Zod schemas (PropSchema, ComponentEntrySchema, CatalogRegistrySchema), TypeScript types, fixture components (Button, Card)
provides:
  - SourceParser class with buildFromSource(globPatterns): CatalogRegistry
  - lookupComponent(registry, name) convenience function
  - ts-morph AST extraction for function declarations, arrow functions, React.forwardRef, React.memo
  - Fixture components FancyInput (forwardRef) and MemoCard (memo) for edge case coverage
affects:
  - 01-component-catalog/01-03 (SourceParser used to build registry before Storybook enrichment)
  - 01-component-catalog/01-04 (catalog CLI uses SourceParser)

# Tech tracking
tech-stack:
  added: []
  patterns:
    - ts-morph Project({ skipAddingFilesFromTsConfig: true, skipFileDependencyResolution: true }) for fast large-monorepo scanning
    - Four-pattern component detection: function decl, arrow fn, React.forwardRef, React.memo
    - Zod-validated entry construction: ComponentEntrySchema.parse() per component, CatalogRegistrySchema.parse() for registry

key-files:
  created:
    - src/catalog/SourceParser.ts
    - tests/catalog/SourceParser.test.ts
    - tests/fixtures/simple-component/FancyInput.tsx
    - tests/fixtures/simple-component/MemoCard.tsx
    - .planning/phases/01-component-catalog/deferred-items.md
  modified: []

key-decisions:
  - "Fixture files FancyInput.tsx and MemoCard.tsx use runtime React import (not import type) because forwardRef/memo are runtime values, not types"
  - "Props extracted via interface/type alias lookup in source file rather than ts-morph symbol walking — more reliable for simple prop interfaces"
  - "CacheManager.ts tsc errors are pre-existing (from plan 01-03 commit) and deferred — they do not affect vitest tests"

patterns-established:
  - "Props extraction: getInterface(typeName) first, fallback to getTypeAlias(typeName) then symbol walking"
  - "forwardRef prop detection: prefer type arguments (React.forwardRef<Ref, Props>), fallback to first render-fn parameter"
  - "memo prop detection: if inner arg is identifier, look up named function in file; if inline function, extract parameter type directly"

requirements-completed: [CAT-01, CAT-03]

# Metrics
duration: 4min
completed: 2026-04-07
---

# Phase 01 Plan 02: SourceParser Summary

**ts-morph SourceParser that extracts React component names and typed props from TypeScript source via AST walking, supporting function declarations, arrow functions, React.forwardRef, and React.memo wrappers**

## Performance

- **Duration:** ~4 min
- **Started:** 2026-04-07T10:46:32Z
- **Completed:** 2026-04-07T10:51:00Z
- **Tasks:** 2 TDD tasks (3 commits: test/RED + feat/GREEN + docs)
- **Files modified:** 4 created

## Accomplishments
- SourceParser class with buildFromSource() that scans glob patterns and returns a validated CatalogRegistry
- All four component detection patterns implemented: named function exports, arrow function exports, React.forwardRef, React.memo
- Props extracted from TypeScript interface/type alias definitions via ts-morph AST (no regex parsing)
- lookupComponent() exported for O(1) registry lookup by name
- 13 SourceParser tests + 36 pre-existing tests = 49/49 green; full suite remains green
- forwardRef (FancyInput) and memo (MemoCard) detection tested and passing

## Task Commits

Each task was committed atomically:

1. **Task 1 RED: Failing SourceParser tests** - `180f0a8` (test)
2. **Task 1 GREEN: SourceParser implementation** - `e686140` (feat)

**Plan metadata:** (committed after summary creation)

_Note: TDD tasks have multiple commits (test RED -> feat GREEN)_

## Files Created/Modified
- `src/catalog/SourceParser.ts` - SourceParser class and lookupComponent function; ts-morph AST extraction with four component patterns
- `tests/catalog/SourceParser.test.ts` - 13 tests covering CAT-01 discovery, CAT-03 props, lookupComponent, forwardRef/memo edge cases
- `tests/fixtures/simple-component/FancyInput.tsx` - React.forwardRef fixture with value (required) and placeholder (optional) props
- `tests/fixtures/simple-component/MemoCard.tsx` - React.memo fixture with title (required) and subtitle (optional) props

## Decisions Made
- Fixture files use `import React from 'react'` (runtime import) rather than `import type React`: forwardRef and memo are runtime values, not types. Using `import type` causes TS1361 error. @types/react provides the type definitions.
- Props are extracted by looking up the parameter type name in the source file interfaces/type aliases — more robust than symbol.getTypeAtLocation() walking for simple prop interface patterns.
- Pre-existing CacheManager.ts tsc errors (from a concurrent plan 01-03 commit) are deferred to plan 01-03's scope — they don't affect vitest test results and were present before this plan started.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] Fixture files needed runtime React import for forwardRef/memo**
- **Found during:** GREEN implementation (npx tsc --noEmit verification)
- **Issue:** FancyInput.tsx and MemoCard.tsx created with `import type React from 'react'` but use React.forwardRef and React.memo as runtime values. TypeScript TS1361: 'React' cannot be used as a value because it was imported using 'import type'.
- **Fix:** Changed `import type React from 'react'` to `import React from 'react'` in both fixture files. @types/react already installed so runtime-value import still has full type coverage.
- **Files modified:** tests/fixtures/simple-component/FancyInput.tsx, tests/fixtures/simple-component/MemoCard.tsx
- **Verification:** npx tsc --noEmit shows no errors in fixture files; all 49 tests green
- **Committed in:** e686140 (Task GREEN commit)

---

**Total deviations:** 1 auto-fixed (1 bug in self-created fixture files)
**Impact on plan:** Necessary fix for tsc --noEmit correctness. No scope creep.

## Issues Encountered
- CacheManager.ts has pre-existing TS2591 type errors from a concurrent plan (01-03). These cause `npx tsc --noEmit` to exit non-zero but are outside this plan's scope. Logged to deferred-items.md.

## User Setup Required
None - no external service configuration required.

## Next Phase Readiness
- SourceParser class exported and importable from src/catalog/SourceParser.ts
- CatalogRegistry returned with validated structure (version, builtAt, components map)
- lookupComponent() available for O(1) component lookup
- Fixture coverage includes all four detection patterns
- Ready for Plan 03: Storybook enrichment (StorybookFetcher integration with SourceParser output)

---
*Phase: 01-component-catalog*
*Completed: 2026-04-07*
