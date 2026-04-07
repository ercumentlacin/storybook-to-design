# Deferred Items

## Out-of-scope issues discovered during plan execution

### [01-02] CacheManager.ts node: module type errors

**Discovered during:** 01-02 GREEN phase (npx tsc --noEmit verification)
**Files affected:** src/catalog/CacheManager.ts, tests/catalog/CacheManager.test.ts
**Issue:** TS2591 errors on `node:crypto`, `node:fs`, `node:fs/promises`, `node:path`, `node:os` imports. Suggests tsconfig `types` field does not include "node" explicitly, or the issue is with `moduleResolution` and `node:` protocol specifiers.
**Root cause:** Pre-existing from plan 01-03 (a9ef71c) which created CacheManager.ts and its tests — before 01-02 was even executed.
**Impact:** `npx tsc --noEmit` exits non-zero but vitest tests all pass. Deferred to be resolved in the plan where CacheManager.ts was/is introduced.
**Owner:** Plan 01-03 or 01-04
