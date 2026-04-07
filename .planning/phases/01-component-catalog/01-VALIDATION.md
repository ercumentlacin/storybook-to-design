---
phase: 1
slug: component-catalog
status: draft
nyquist_compliant: false
wave_0_complete: false
created: 2026-04-07
---

# Phase 1 — Validation Strategy

> Per-phase validation contract for feedback sampling during execution.

---

## Test Infrastructure

| Property | Value |
|----------|-------|
| **Framework** | Vitest ^2.x |
| **Config file** | `vitest.config.ts` (Wave 0 — does not exist yet) |
| **Quick run command** | `npx vitest run src/catalog` |
| **Full suite command** | `npx vitest run` |
| **Estimated runtime** | ~10 seconds |

---

## Sampling Rate

- **After every task commit:** Run `npx vitest run src/catalog`
- **After every plan wave:** Run `npx vitest run`
- **Before `/gsd:verify-work`:** Full suite must be green
- **Max feedback latency:** 30 seconds

---

## Per-Task Verification Map

| Task ID | Plan | Wave | Requirement | Test Type | Automated Command | File Exists | Status |
|---------|------|------|-------------|-----------|-------------------|-------------|--------|
| 1-01-01 | 01 | 1 | CAT-01 | unit | `npx vitest run tests/catalog/SourceParser.test.ts` | ❌ W0 | ⬜ pending |
| 1-01-02 | 01 | 1 | CAT-01 | unit | `npx vitest run tests/catalog/CacheManager.test.ts` | ❌ W0 | ⬜ pending |
| 1-01-03 | 01 | 2 | CAT-02 | unit (mock fetch) | `npx vitest run tests/catalog/StorybookFetcher.test.ts` | ❌ W0 | ⬜ pending |
| 1-01-04 | 01 | 2 | CAT-02 | unit (mock fetch, abort) | `npx vitest run tests/catalog/StorybookFetcher.test.ts` | ❌ W0 | ⬜ pending |
| 1-01-05 | 01 | 2 | CAT-03 | unit | `npx vitest run tests/catalog/SourceParser.test.ts` | ❌ W0 | ⬜ pending |
| 1-01-06 | 01 | 2 | CAT-03 | unit | `npx vitest run tests/catalog/SourceParser.test.ts` | ❌ W0 | ⬜ pending |

*Status: ⬜ pending · ✅ green · ❌ red · ⚠️ flaky*

---

## Wave 0 Requirements

- [ ] `vitest.config.ts` — framework config (greenfield project, does not exist)
- [ ] `tests/catalog/SourceParser.test.ts` — stubs for CAT-01, CAT-03
- [ ] `tests/catalog/StorybookFetcher.test.ts` — stubs for CAT-02 fallback behavior
- [ ] `tests/catalog/CacheManager.test.ts` — stubs for CAT-01 cache invalidation
- [ ] `tests/fixtures/simple-component/` — minimal React component fixture for deterministic tests
- [ ] `npm install --save-dev vitest` — framework install

---

## Manual-Only Verifications

| Behavior | Requirement | Why Manual | Test Instructions |
|----------|-------------|------------|-------------------|
| Storybook URL reachability and JSON schema shape | CAT-02 | Requires live deployed Storybook instance | Fetch `/index.json` and `/stories.json` from deployed URL; inspect `v` field and `args` availability |
| Lit Element component detection (if present) | CAT-01 | Requires inspecting actual monorepo source structure | Run `find packages/ -name "*.ts" | xargs grep -l "@property()"` to count Lit components |

---

## Validation Sign-Off

- [ ] All tasks have `<automated>` verify or Wave 0 dependencies
- [ ] Sampling continuity: no 3 consecutive tasks without automated verify
- [ ] Wave 0 covers all MISSING references
- [ ] No watch-mode flags
- [ ] Feedback latency < 30s
- [ ] `nyquist_compliant: true` set in frontmatter

**Approval:** pending
