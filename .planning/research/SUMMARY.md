# Project Research Summary

**Project:** Storybook-to-Design (screenshot-to-component web app)
**Domain:** AI-powered screenshot-to-UI-component recreation tool for non-technical analysts
**Researched:** 2026-04-07
**Confidence:** MEDIUM — architecture and pitfall patterns are HIGH confidence; specific library versions need verification at install time.

## Executive Summary

This product is a screenshot ingestion pipeline that uses Claude vision AI to identify UI elements, maps them to an internal 100+ component library, and renders a reconstructed page via headless Playwright before returning a side-by-side comparison screenshot to a business analyst user. The technology category is well-understood: the recommended stack is Next.js (App Router, persistent Node.js server), the Anthropic SDK calling claude-sonnet-4-6, ts-morph for catalog parsing, and Playwright for server-side rendering. The non-negotiable architectural constraint is that Playwright cannot run in a serverless function — the app must deploy as a containerized persistent Node.js process (Docker on Fly.io or Railway), which eliminates Vercel as a naive deployment target.

The recommended approach is a two-step AI pipeline: Step A does pure visual observation (screenshot → structured JSON of detected UI regions), Step B maps those observations to catalog components using a filtered subset of the catalog (20–30 top candidates, not all 100+). This decomposition produces measurably better output than a single monolithic prompt and makes each step debuggable in isolation. The component catalog is built from TypeScript source files and Storybook CSF stories at server startup, cached with content-hash invalidation, and never rebuilt per-request.

The dominant risk is prompt engineering drift: the vision prompt looks done on the first 10 screenshots but silently degrades on dark themes, dense tables, low-resolution scans, and legacy patterns. This must be addressed from day one by treating the prompt as a versioned artifact, logging every API call with the image hash and prompt version, and building a golden-set regression suite before analyst testing begins. A secondary but serious risk is the Playwright rendering environment — Lit Element Web Components require explicit `customElements.define` waits, CSS global tokens and fonts must be replicated in the render page, and assets must be served from a local HTTP server rather than `file://` paths.

---

## Key Findings

### Recommended Stack

The app runs as a single Next.js (v16.x, App Router) container that handles file upload via Route Handlers, AI calls via the raw Anthropic SDK, catalog parsing at startup via ts-morph and @storybook/csf-tools, and Playwright rendering — all in one Node.js process. The Anthropic SDK is used directly (not via Vercel AI SDK) to preserve tight control over `tool_use` and structured JSON output schemas. Zod validates every AI response before it is passed downstream. The app UI uses Tailwind v4 and shadcn/ui primitives; no global state manager is needed for the linear single-page workflow.

**Core technologies:**
- **Next.js ^15–16 (App Router):** Full-stack framework with streaming and Server Actions — eliminates a separate backend
- **@anthropic-ai/sdk + claude-sonnet-4-6:** Direct SDK for full tool_use and JSON schema control; model is project-specified, do not substitute
- **Playwright ^1.4x:** Server-side headless Chromium for rendering and screenshot; cannot run in serverless — requires persistent Node.js
- **ts-morph + @storybook/csf-tools:** Parse component source and CSF stories to build the AI catalog without requiring a live Storybook server
- **Zod ^3.x:** Parse and validate every AI response; critical safety layer preventing malformed component names from reaching the renderer
- **Docker (mcr.microsoft.com/playwright base image):** Only reliable way to bundle Playwright's Chromium binary for deployment
- **Tailwind v4 + shadcn/ui:** App UI only (not the component library under analysis)

See `.planning/research/STACK.md` for full alternatives considered and install commands.

### Expected Features

**Must have (table stakes):**
- Drag-and-drop file upload with format and size validation — analysts expect this from every file-based tool
- Two-phase progress indicator (upload bar + labeled AI processing stages) — 20–60 second pipeline requires continuous feedback or users close the tab
- Read-only component match result display — shows which components were selected; builds trust
- Before/after comparison view — this is the primary deliverable analysts share with stakeholders
- Downloadable output screenshot — right-click save is not sufficient UX
- Contextual error states — "file too large", "no UI elements detected", "service error" — non-technical users need clear guidance, not error codes

**Should have (differentiators):**
- Confidence score per matched component (LOW/MEDIUM/HIGH) — lets analysts flag uncertain outputs for review
- Unrecognized element flagging with visual overlay — elements with no catalog match must be visible in the output, not silently dropped
- Re-run button (persists original upload, re-triggers pipeline) — essential for iterative analyst workflows

**Defer to v2+:**
- Conversion history and saved jobs — useful for retention, not required for adoption
- Shareable result link — requires persistence layer; validate the core workflow first
- Component match override UI — high complexity, low value for non-technical primary users
- Batch upload — significant queuing complexity; validate single-screen first
- Annotated output overlay with component boundaries — useful for technical review, not analyst primary workflow

**Anti-features (do not build):**
- Code export (explicitly out of scope; adds no value for non-technical users)
- Editable component props UI, Figma import, mobile/responsive preview, AI prompt customization

See `.planning/research/FEATURES.md` for full dependency graph and MVP recommendation.

### Architecture Approach

The architecture is a server-side pipeline with six distinct components, each with a clear boundary. The pipeline is linear and dependency-ordered: Catalog Service (parse source) → AI Layer Step A (vision analysis) → AI Layer Step B (component mapping with filtered catalog) → Code Generator (HTML/JSX string) → Renderer (Playwright + ephemeral local static server) → API Server returns both screenshots to client. The browser client only handles upload UI, progress display, and before/after comparison. All secrets, heavy processing, and asset resolution stay on the server.

**Major components:**
1. **Catalog Service** — Parses TypeScript source + CSF stories, builds component registry with semantic tags, caches to disk with content-hash invalidation; built and tested first as it has no dependencies
2. **AI Layer (two-step)** — Step A extracts layout regions (no catalog), Step B maps to filtered catalog subset (20–30 components); both steps emit Zod-validated structured JSON
3. **Code Generator** — Consumes Step B output, emits a self-contained HTML page that imports the component library
4. **Renderer** — Spins up ephemeral Express static server, launches Playwright Chromium, waits for Web Component upgrade completion, takes screenshot, tears down; most complex and fragile component
5. **API Server / Orchestrator** — Thin glue layer; wires 1–4 into a single `/upload` endpoint with progress events
6. **Upload UI** — react-dropzone, progress indicators, before/after comparison; built last against a mocked API contract

See `.planning/research/ARCHITECTURE.md` for data flow diagram, anti-patterns, and scalability notes.

### Critical Pitfalls

1. **Prompt engineering drift** — Vision prompt degrades silently on edge-case screenshots (dark themes, dense tables, low-res). Prevention: version the prompt in source control, log every API call (image hash + prompt version + raw response), build a 10–20 screenshot golden-set regression suite before analyst testing.

2. **Component catalog staleness** — Library ships new or renamed components; AI maps to old names causing crashes or wrong renders. Prevention: tie catalog rebuild to library version; validate all AI-returned component names against the current catalog before rendering; fail loudly on unknown names.

3. **Lit Element / Web Component rendering in Playwright** — Components appear unstyled or blank because `customElements.define` hasn't fired at screenshot time. Prevention: wait for `customElements.get('component-name') !== undefined` per component type; serve from localhost HTTP server (not `file://`); build a standalone Lit Element render proof-of-concept before integrating the AI pipeline.

4. **CSS environment mismatch** — Rendered components look "slightly off" because global CSS tokens, reset, or brand fonts weren't loaded. Prevention: replicate the full CSS environment (tokens, reset, fonts) in the render page; add a snapshot test comparing a known component output vs. Storybook reference screenshot.

5. **Missing unmatched-element fallback** — AI hallucinates or picks wrong components when no catalog match exists, causing crashes or misleading output. Prevention: define a formal `{ type: 'unmatched', description: '...' }` response in the prompt before building; render unmatched elements as a labeled placeholder (gray box + "unrecognized element" border); never guess.

Additional moderate pitfalls: Storybook CSF2/CSF3 parsing fragility (parse `stories.json` not raw TSX), high-resolution image API cost explosion (resize to 1280px before sending to Claude), Playwright asset bundling failures in Docker/CI (local HTTP server + smoke test required), non-technical user expectation mismatch ("recreated" ≠ "identical" — requires explicit UI language and onboarding copy), and slow pipeline without feedback triggering duplicate submissions (job IDs, step indicators, result caching by image hash).

See `.planning/research/PITFALLS.md` for full list with phase assignments.

---

## Implications for Roadmap

Based on the architecture's dependency chain and pitfall phase assignments, a 6-phase structure is recommended. The ordering is strict: each phase produces artifacts the next phase depends on.

### Phase 1: Foundation and Component Catalog

**Rationale:** The catalog is the root dependency of the entire pipeline. Nothing else can be built without knowing what components exist and in what schema. It also has zero external dependencies — it can be built, tested, and validated in isolation with console output before any AI or rendering work begins.

**Delivers:** A running catalog service that parses the target component library source and Storybook stories, produces a JSON catalog with name, props, semantic tags, and usage examples, and caches with content-hash invalidation.

**Addresses:** Table stakes precondition — the AI and renderer both depend on stable catalog schema.

**Avoids:** Pitfall 2 (catalog staleness — automation and version-locking built here, not retrofitted), Pitfall 6 (CSF parsing fragility — parse `stories.json` not raw TSX), Pitfall 13 (React vs. Lit Element disambiguation — decide and document the framework choice in the catalog schema now).

### Phase 2: AI Vision Pipeline (Two-Step)

**Rationale:** With a stable catalog schema, the AI layer can be built and tested with real screenshots. Step A (vision analysis, no catalog) should be built and validated independently before Step B (component mapping) is attempted. This phase also establishes the logging infrastructure that must exist before any analyst testing.

**Delivers:** A working two-step Claude AI pipeline: Step A returns structured JSON of detected UI regions; Step B maps to filtered catalog components with confidence scores and explicit unmatched-element handling. Both steps Zod-validated. Every call logged with image hash, prompt version, and raw response.

**Uses:** `@anthropic-ai/sdk`, `zod`, catalog output from Phase 1.

**Implements:** AI Layer (Steps A and B), Catalog Service integration, prompt versioning.

**Avoids:** Pitfall 1 (prompt engineering drift — logging infra and golden-set tests built here), Pitfall 5 (unmatched element fallback — in the first production prompt), Pitfall 11 (prop extraction — catalog includes required props and text-bearing props metadata).

### Phase 3: Code Generator

**Rationale:** The Code Generator takes AI Step B output (stable schema from Phase 2) and emits renderable HTML. It has no Playwright dependency and can be validated by hand-opening generated files in a browser. Isolating it here prevents the complexity of the renderer from obscuring Code Generator bugs.

**Delivers:** A Code Generator that consumes the component usage list from AI Step B and produces a self-contained HTML page that imports the component library and renders the layout.

**Uses:** AI Layer Step B output schema from Phase 2.

**Implements:** Code Generator component.

**Avoids:** Mixing Code Generator and Renderer concerns (which makes both harder to debug).

### Phase 4: Rendering Engine (Playwright)

**Rationale:** The Renderer is the most fragile component (ARCHITECTURE.md is explicit: "budget extra time here"). It must be built and validated against known inputs before being wired to the AI pipeline. The Lit Element rendering proof-of-concept and CSS environment parity tests must happen in this phase.

**Delivers:** A working Renderer: ephemeral Express static server, Playwright Chromium, explicit Web Component upgrade waits, CSS/font environment parity, PNG screenshot output. Validated with both hardcoded HTML and Code Generator output. Smoke tests confirming asset loading in Docker/CI.

**Uses:** Code Generator output from Phase 3, Docker (Playwright base image).

**Implements:** Renderer component.

**Avoids:** Pitfall 3 (Lit Element rendering — `customElements.define` waits, localhost not `file://`), Pitfall 4 (CSS environment mismatch), Pitfall 8 (asset bundling failures in Docker/CI).

### Phase 5: API Server, Pipeline Orchestration, and Upload UI

**Rationale:** With all backend components proven independently, the API Server is thin glue. The Upload UI is built last against the finalized API contract. This phase also wires progress events and implements job ID idempotency to prevent duplicate pipeline submissions.

**Delivers:** A working end-to-end application: drag-and-drop upload, two-phase progress indicator with labeled AI processing stages, read-only component match display, before/after comparison view, downloadable output screenshot, clear error states (upload failure, AI failure, unrecognized elements), confidence scores per matched component, and unrecognized element visual flagging in the output.

**Uses:** All stack elements; `react-dropzone`, Tailwind v4, shadcn/ui.

**Implements:** API Server / Orchestrator, Upload UI, full pipeline wiring.

**Avoids:** Pitfall 10 (slow pipeline without feedback), Pitfall 9 (user expectation mismatch — explicit UI language and onboarding copy), Pitfall 14 (upload validation — file type, dimensions, pre-flight image preview).

### Phase 6: Deployment and Hardening

**Rationale:** The deployment model is non-standard (Playwright in Docker, not serverless). It must be explicitly validated before any analyst testing begins. Image resizing and cost controls must be in place before production use.

**Delivers:** Containerized deployment on Fly.io or Railway with the Playwright base image. Server-side image resizing (1280px max before Claude API call). File size limits. Result caching by image hash. Basic operational monitoring (pipeline latency, error rate, catalog version tracking).

**Uses:** Docker (mcr.microsoft.com/playwright base image), Node.js ^20 LTS.

**Avoids:** Pitfall 7 (large image API cost explosion), the Vercel serverless deployment trap.

### Phase Ordering Rationale

- Phase 1 before all others because the catalog schema is the contract everything downstream depends on.
- Phase 2 before Phase 3 because the Code Generator's input schema comes from AI Step B output.
- Phase 3 before Phase 4 because the Renderer's primary input is Code Generator output — validating them separately isolates failure modes.
- Phase 4 before Phase 5 because the API Server should wire proven components, not build and debug them simultaneously.
- Phase 5 after all backend phases because the UI is built against a stable, tested API contract — mocking is used during earlier phases.
- Phase 6 is a hardening phase that must complete before analyst testing begins, not an afterthought.

### Research Flags

**Phases likely needing deeper research during planning:**

- **Phase 2 (AI Vision Pipeline):** Claude vision API current context window limits, token costs per image size, and `tool_use` structured output schema syntax should be verified against current Anthropic docs before designing the prompt schemas. The two-step pipeline pattern is well-understood but exact API parameters may have changed since August 2025.
- **Phase 4 (Playwright Rendering):** The Lit Element Web Component upgrade wait strategy should be validated with a proof-of-concept against the actual target component library before the phase begins. Shadow DOM content verification approaches vary by component framework version.
- **Phase 6 (Deployment):** Specific Playwright Docker base image tag for the version in use should be confirmed at deploy time (`mcr.microsoft.com/playwright:vX.Y.Z-jammy`).

**Phases with well-documented, standard patterns (skip research-phase):**

- **Phase 1 (Catalog):** ts-morph AST parsing and `@storybook/csf-tools` are stable, well-documented libraries with established patterns.
- **Phase 3 (Code Generator):** Generating HTML strings from a component list is deterministic string templating — no novel patterns required.
- **Phase 5 (Upload UI):** react-dropzone, Tailwind, shadcn/ui, and Next.js Route Handlers are thoroughly documented. The UI flow is a standard linear form-to-result pattern.

---

## Confidence Assessment

| Area | Confidence | Notes |
|------|------------|-------|
| Stack | MEDIUM | Next.js version confirmed from nextjs.org/docs; all library versions from training data (August 2025 cutoff). Run `npm view <package> version` before install for: `@anthropic-ai/sdk`, `playwright`, `ts-morph`, `@storybook/csf-tools`, `react-dropzone`, `tailwindcss`. |
| Features | MEDIUM | Table stakes patterns derived from comparable tools (v0.dev, Locofy, screenshot-to-code OSS). Web search unavailable during research. Feature classification is reliable; priority ordering may need adjustment after first analyst user research. |
| Architecture | HIGH | Architecture is derived from hard system constraints (Playwright binary size, serverless limits, Claude API structure). Two-step AI pipeline pattern is well-established. Rendering isolation approach is standard. |
| Pitfalls | HIGH | Pitfalls derived from fundamental behaviors (Lit Element custom element upgrade timing, CSS environment isolation, catalog drift, prompt engineering degradation) — all are documented, predictable failure modes, not speculative. |

**Overall confidence:** MEDIUM-HIGH — architecture and pitfall research are solid; specific library versions need verification at install time.

### Gaps to Address

- **Claude API context window and cost:** Verify current token limits and per-image pricing before finalizing the catalog filtering strategy (Phase 2). The 20–30 component cap for Step B is a reasonable heuristic but should be validated against actual cost/quality data.
- **Target component library framework split:** The catalog must decide whether to expose React components, Lit Element Web Components, or both for rendering. This decision affects the entire render pipeline architecture and must be resolved at the start of Phase 1, ideally by inspecting the actual library source.
- **Catalog source availability:** PROJECT.md notes that Storybook URL access is uncertain. Before Phase 1 begins, confirm whether `stories.json` (from `storybook build --docs`) is available in the repo, or whether pure TypeScript source parsing is the only option. This affects catalog richness (usage examples vs. prop types only).
- **Authentication/session requirements:** FEATURES.md defers auth entirely. If the organization requires SSO or IP restrictions before analyst testing, this needs to be scoped and may add a phase.

---

## Sources

### Primary (HIGH confidence)
- `nextjs.org/docs/llms.txt` — Next.js current version (v16.2.2), App Router features, Route Handler multipart upload
- `.planning/PROJECT.md` — Project constraints: non-technical users, screenshot output only, no code export, desktop only, 100+ component library, Storybook source available
- Playwright documentation (training data) — headless Chromium binary size constraint, serverless incompatibility, Web Components shadow DOM behavior
- Storybook CSF2/CSF3 format documentation (training data) — story file parsing strategies

### Secondary (MEDIUM confidence)
- Training data: v0.dev, Locofy.ai, Anima, Builder.io Visual Copilot, screenshot-to-code OSS — feature pattern benchmarking
- Training data: ts-morph, @storybook/csf-tools, react-dropzone, Tailwind v4, shadcn/ui — library capabilities and versions
- Training data: Docker Playwright base image (`mcr.microsoft.com/playwright`) — deployment pattern

### Tertiary (LOW confidence)
- Training data: React + Lit Element framework interoperability in the same render document — verify during Phase 4 implementation
- Training data: Current Claude Vision API token pricing per image resolution — verify against Anthropic pricing page before Phase 2

---

*Research completed: 2026-04-07*
*Ready for roadmap: yes*
