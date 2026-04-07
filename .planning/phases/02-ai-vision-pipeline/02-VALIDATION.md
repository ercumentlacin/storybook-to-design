---
phase: 2
slug: ai-vision-pipeline
status: draft
nyquist_compliant: false
wave_0_complete: false
created: 2026-04-07
---

# Phase 2 — Validation Strategy

> Per-phase validation contract for feedback sampling during execution.

---

## Test Infrastructure

| Property | Value |
|----------|-------|
| **Framework** | Vitest ^4.1.3 |
| **Config file** | `vitest.config.ts` |
| **Quick run command** | `npx vitest run tests/vision/` |
| **Full suite command** | `npx vitest run` |
| **Estimated runtime** | ~10 seconds |

---

## Sampling Rate

- **After every task commit:** Run `npx vitest run tests/vision/`
- **After every plan wave:** Run `npx vitest run`
- **Before `/gsd:verify-work`:** Full suite must be green
- **Max feedback latency:** 10 seconds

---

## Per-Task Verification Map

| Task ID | Plan | Wave | Requirement | Test Type | Automated Command | File Exists | Status |
|---------|------|------|-------------|-----------|-------------------|-------------|--------|
| 2-W0-01 | 01 | 0 | ANLZ-01, ANLZ-02 | unit | `npx vitest run tests/vision/schema.test.ts` | ❌ W0 | ⬜ pending |
| 2-W0-02 | 01 | 0 | ANLZ-01, ANLZ-02 | unit | `npx vitest run tests/vision/StepA.test.ts` | ❌ W0 | ⬜ pending |
| 2-W0-03 | 01 | 0 | MAP-01, MAP-02 | unit | `npx vitest run tests/vision/StepB.test.ts` | ❌ W0 | ⬜ pending |
| 2-W0-04 | 01 | 0 | MAP-01 | unit | `npx vitest run tests/vision/catalogFilter.test.ts` | ❌ W0 | ⬜ pending |
| 2-W0-05 | 01 | 0 | ALL | unit | `npx vitest run tests/vision/pipeline.test.ts` | ❌ W0 | ⬜ pending |

*Status: ⬜ pending · ✅ green · ❌ red · ⚠️ flaky*

---

## Wave 0 Requirements

- [ ] `tests/vision/schema.test.ts` — Zod schema parse/reject for StepAOutputSchema and StepBOutputSchema
- [ ] `tests/vision/StepA.test.ts` — covers ANLZ-01, ANLZ-02 with mocked Anthropic client
- [ ] `tests/vision/StepB.test.ts` — covers MAP-01, MAP-02 with mocked Anthropic client
- [ ] `tests/vision/catalogFilter.test.ts` — covers catalog candidate selection logic
- [ ] `tests/vision/pipeline.test.ts` — covers orchestration and post-parse region ID integrity check
- [ ] `npm install @anthropic-ai/sdk` — add SDK to package.json

*All Claude API calls must be mocked via Vitest `vi.mock` — no real API calls in unit tests.*

---

## Manual-Only Verifications

| Behavior | Requirement | Why Manual | Test Instructions |
|----------|-------------|------------|-------------------|
| Claude API log output (imageHash, promptVersion, rawResponse) visible in server logs | ALL | Log output requires running server; captured in StepA/StepB unit tests via mock side-effects | Run dev server, upload a test screenshot, inspect server stdout for structured log lines |

---

## Validation Sign-Off

- [ ] All tasks have `<automated>` verify or Wave 0 dependencies
- [ ] Sampling continuity: no 3 consecutive tasks without automated verify
- [ ] Wave 0 covers all MISSING references
- [ ] No watch-mode flags
- [ ] Feedback latency < 10s
- [ ] `nyquist_compliant: true` set in frontmatter

**Approval:** pending
