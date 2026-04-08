# Roadmap: Storybook to Design

## Overview

The pipeline builds in strict dependency order: first the component catalog (the schema everything downstream depends on), then the two-step AI analysis pipeline, then the code generator that turns AI output into renderable HTML, then the Playwright rendering engine that takes screenshots, and finally the complete application with upload UI, progress feedback, and deployment. Each phase produces independently verifiable output before the next phase begins.

## Phases

**Phase Numbering:**
- Integer phases (1, 2, 3): Planned milestone work
- Decimal phases (2.1, 2.2): Urgent insertions (marked with INSERTED)

Decimal phases appear between their surrounding integers in numeric order.

- [x] **Phase 1: Component Catalog** - Parse the monorepo to build the component registry that all downstream pipeline steps depend on (completed 2026-04-07)
- [x] **Phase 2: AI Vision Pipeline** - Two-step Claude pipeline: visual analysis then component mapping with Zod-validated structured output (completed 2026-04-08)
- [ ] **Phase 3: Code Generator** - Consume AI mapping output and emit self-contained HTML pages that render the matched components
- [ ] **Phase 4: Rendering Engine** - Playwright headless rendering with Web Component upgrade waits, CSS parity, and screenshot capture
- [ ] **Phase 5: Application and Deployment** - API orchestration, upload UI, progress feedback, result view, and containerized deployment

## Phase Details

### Phase 1: Component Catalog
**Goal**: The app can parse the monorepo source and produce a complete, cached component registry that the AI pipeline can query by name, props, and semantic tags
**Depends on**: Nothing (first phase)
**Requirements**: CAT-01, CAT-02, CAT-03
**Success Criteria** (what must be TRUE):
  1. Running the catalog service against the monorepo produces a JSON registry listing every component by name with its props and usage examples
  2. The catalog service re-reads the monorepo only when source files have changed (content-hash cache invalidation is observable — unchanged runs complete without re-parsing)
  3. When the deployed Storybook URL is reachable, the catalog includes usage examples from stories.json; when it is not reachable, the catalog falls back to source-only data without crashing
  4. A component name from the catalog can be looked up and returns its props schema and at least one usage example
**Plans**: 5 plans

Plans:
- [ ] 01-01-PLAN.md — Project scaffold, dependencies, Zod schemas, test fixtures
- [ ] 01-02-PLAN.md — ts-morph SourceParser with TDD (CAT-01, CAT-03)
- [ ] 01-03-PLAN.md — StorybookFetcher and CacheManager with TDD (CAT-02)
- [ ] 01-04-PLAN.md — CatalogService orchestrator and CLI entry point
- [ ] 01-05-PLAN.md — Gap closure: fix fast-glob runtime dependency and catalog script path

### Phase 2: AI Vision Pipeline
**Goal**: The app can analyze an uploaded screenshot through a two-step Claude pipeline — first extracting layout regions and text, then mapping those regions to catalog components — and return Zod-validated structured JSON
**Depends on**: Phase 1
**Requirements**: ANLZ-01, ANLZ-02, MAP-01, MAP-02
**Success Criteria** (what must be TRUE):
  1. Given a screenshot, Step A returns a structured JSON list of detected UI regions (type, position, visible text) that a human reviewer can verify against the image
  2. Given Step A output, Step B returns a list of matched catalog components with confidence scores; every region maps to either a catalog component or an explicit unmatched entry
  3. Elements with no catalog match appear as a formal unmatched entry (never silently dropped and never hallucinated as a wrong component)
  4. Every AI call is logged with the image hash, prompt version, and raw response (visible in server logs)
**Plans**: 3 plans

Plans:
- [ ] 02-01-PLAN.md — SDK install, Zod vision schemas, failing test scaffold (Wave 1)
- [ ] 02-02-PLAN.md — StepA vision analysis + catalogFilter TDD (Wave 2)
- [ ] 02-03-PLAN.md — StepB component mapping + pipeline orchestrator TDD (Wave 3)

### Phase 3: Code Generator
**Goal**: The app can consume the component mapping from Phase 2 and produce a self-contained HTML page that imports the component library and renders the matched layout with the original text content
**Depends on**: Phase 2
**Requirements**: GEN-01
**Success Criteria** (what must be TRUE):
  1. Opening the generated HTML file in a browser renders recognizable UI components with the text content extracted from the original screenshot
  2. Every component name in the generated output exists in the component catalog (no invented or hallucinated component names reach the renderer)
  3. Unmatched elements appear as labeled placeholder boxes in the generated HTML rather than being omitted
**Plans**: TBD

### Phase 4: Rendering Engine
**Goal**: The app can serve the generated HTML page through an ephemeral local HTTP server, render it in Playwright headless Chromium with full Web Component upgrade completion, and capture a PNG screenshot
**Depends on**: Phase 3
**Requirements**: RNDR-01, RNDR-02
**Success Criteria** (what must be TRUE):
  1. A screenshot of a known component renders with correct styling (not blank or unstyled), confirming CSS tokens and fonts are present in the render environment
  2. Lit Element Web Components in the rendered page are fully upgraded before the screenshot is taken (shadow DOM content is visible in the output)
  3. The renderer produces a PNG file on disk from Code Generator HTML input without manual intervention
  4. The rendering pipeline runs inside Docker (Playwright base image) and produces the same screenshot output as local development
**Plans**: TBD

### Phase 5: Application and Deployment
**Goal**: An analyst can open the web app, upload a screenshot, watch labeled progress stages, and receive a side-by-side before/after comparison with download capability — running from a containerized deployment
**Depends on**: Phase 4
**Requirements**: UPLD-01, PROC-01, PROC-02, RSLT-01, RSLT-02, RSLT-03, RSLT-04
**Success Criteria** (what must be TRUE):
  1. An analyst can drag-and-drop or click-to-select a PNG/JPG and submit it without touching any code
  2. During processing, the UI shows labeled progress stages (Analyzing, Mapping, Rendering, Screenshot) so the analyst knows the pipeline has not stalled
  3. When processing fails for any reason, the analyst sees a clear, plain-language error message that tells them what went wrong and what they can do next
  4. The analyst sees the original screenshot and recreated screenshot side by side, can download the recreated screenshot as a PNG, and can see the list of library components used along with any unmatched element warnings
  5. The application runs on a containerized deployment (Fly.io or Railway with the Playwright Docker base image) and handles an upload from outside localhost
**Plans**: TBD

## Progress

**Execution Order:**
Phases execute in numeric order: 1 → 2 → 3 → 4 → 5

| Phase | Plans Complete | Status | Completed |
|-------|----------------|--------|-----------|
| 1. Component Catalog | 5/5 | Complete   | 2026-04-07 |
| 2. AI Vision Pipeline | 3/3 | Complete   | 2026-04-08 |
| 3. Code Generator | 0/TBD | Not started | - |
| 4. Rendering Engine | 0/TBD | Not started | - |
| 5. Application and Deployment | 0/TBD | Not started | - |
