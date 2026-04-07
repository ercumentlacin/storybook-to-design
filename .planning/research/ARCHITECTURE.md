# Architecture Patterns

**Domain:** Screenshot-to-component AI recreation system
**Researched:** 2026-04-07
**Confidence:** HIGH (based on system constraints; rendering pipeline and AI orchestration patterns are well-established)

---

## Recommended Architecture

**Backend + Frontend split is mandatory.** Playwright/headless browser cannot run in a browser environment. The rendering step alone forces a server. Given that, the AI calls, component catalog parsing, and code generation should also live on the server — they involve secrets (API keys), heavy processing, and large payloads that should not transit through a client.

```
┌─────────────────────────────────────────────────┐
│                  BROWSER CLIENT                 │
│  Upload UI → Progress display → Before/After    │
└───────────────────┬─────────────────────────────┘
                    │ HTTP (multipart upload)
                    ▼
┌─────────────────────────────────────────────────┐
│               API SERVER (Node.js)              │
│                                                 │
│  /upload  ──►  Pipeline Orchestrator            │
│                    │                            │
│          ┌─────────┼──────────┐                 │
│          ▼         ▼          ▼                 │
│    Catalog     AI Layer    Renderer             │
│    Service     (Claude)    (Playwright)         │
└─────────────────────────────────────────────────┘
```

### Component Boundaries

| Component | Responsibility | Communicates With |
|-----------|---------------|-------------------|
| **Upload UI** | File selection, progress display, before/after result view | API Server (HTTP POST) |
| **API Server** | Request routing, pipeline orchestration, error surfacing | All backend components |
| **Catalog Service** | Parses Storybook source + component source, builds component registry, caches result on disk | Filesystem (source code), API Server |
| **AI Layer** | Sends screenshot + catalog to Claude vision API in structured multi-step calls, parses structured responses | Claude API, API Server |
| **Code Generator** | Takes AI-mapped component list and produces renderable HTML/JSX string | AI Layer output, Renderer |
| **Renderer** | Launches Playwright, injects generated code into a blank page that loads the component library, takes screenshot | Code Generator, Filesystem (screenshot output) |

---

## Data Flow

```
1. Analyst uploads PNG/JPG via browser
        │
        ▼
2. API Server saves file to temp storage, starts pipeline
        │
        ▼
3. Catalog Service returns cached component catalog
   (or builds it: parse Storybook stories + source → extract
    component name, props interface, usage examples)
        │
        ▼
4. AI Layer — Step A: Layout Analysis
   Input:  screenshot image (base64) + system prompt
   Output: structured JSON — list of detected UI regions,
           element types (button, table, form, nav, etc.),
           text labels, rough layout grid
        │
        ▼
5. AI Layer — Step B: Component Mapping
   Input:  Step A JSON + component catalog (names, props, descriptions)
   Output: ordered list of component usages with props values
           populated from extracted text/context
        │
        ▼
6. Code Generator
   Input:  component usage list
   Output: self-contained HTML page (React rendered to a
           static bundle, or Web Component HTML) that imports
           the component library and renders the layout
        │
        ▼
7. Renderer (Playwright)
   - Launches headless Chromium
   - Serves generated HTML via local static server
   - Navigates, waits for fonts/components to mount
   - Takes full-page screenshot
   - Tears down browser
        │
        ▼
8. API Server returns both screenshots to client:
   { original: "...", recreated: "..." }
        │
        ▼
9. Browser displays side-by-side comparison
```

---

## AI Interaction: Multi-Step, Not Single Prompt

**Use two sequential Claude calls, not one.** Rationale:

A single prompt that says "analyze this screenshot AND map to these 100+ components AND generate code" produces lower-quality output because the model must hold too many competing concerns simultaneously. Splitting into two steps improves reliability significantly.

**Step A — Vision Analysis (screenshot as input)**
- Role: extract what is visible, not what to build
- Output: structured JSON of detected elements (layout regions, widget types, text, approximate hierarchy)
- No component catalog in this prompt — keeps the model focused on observation, not mapping

**Step B — Component Mapping + Code Generation (text-only)**
- Input: Step A JSON + curated component catalog subset
- Role: map observations to real components, emit renderable code
- Catalog should be trimmed at this step — send the top 20-30 most relevant components (filtered from Step A's detected element types) rather than all 100+, to stay within context limits and reduce noise

**Structured output:** Use `response_format: json` or prompt-enforced JSON schemas for both steps. Unstructured prose responses cannot be reliably parsed.

---

## Component Catalog: Build Once, Cache Aggressively

### What "catalog" means

Each catalog entry needs:
```
{
  name: "DataTable",
  package: "@ui/data-display",
  elementType: "react" | "web-component",
  tagOrImport: "import { DataTable } from '@ui/data-display'",
  props: [{ name: "columns", type: "ColumnDef[]", required: true }, ...],
  usageExample: "<DataTable columns={...} rows={...} />",
  semanticTags: ["table", "grid", "data", "rows", "columns"]
}
```

`semanticTags` is the key field for AI filtering — the AI uses them to narrow the catalog before Step B.

### Build strategy

Parse source code (TypeScript `interface Props` / `type Props` definitions), not runtime Storybook. Reasons:
1. Storybook URL availability is uncertain (per PROJECT.md)
2. Source code is always present
3. Source code gives exact prop types, not inferred story args

Use `ts-morph` or the TypeScript compiler API to extract prop interfaces programmatically. Storybook `.stories.tsx` files can supplement with usage examples.

### Caching

Build the catalog once at server startup (or on first request). Write to `.catalog-cache.json` with a hash of the source directory mtime. On subsequent starts, compare hash — only rebuild if source changed. Rebuild takes seconds for 100 components; this is acceptable.

---

## Rendering Isolation

### Architecture: Local static server + Playwright, not iframe

| Option | Verdict | Reason |
|--------|---------|--------|
| iframe (browser-side) | Reject | Can't run Playwright server-side from an iframe; CORS issues with component library assets |
| Playwright with inline HTML string | Use with caution | Works for simple HTML; breaks when component library has relative asset paths or uses dynamic imports |
| Playwright + local Express static server | **Recommended** | Renderer serves generated HTML + re-exports component library from node_modules; Playwright navigates to localhost; no CORS or path issues |
| Docker sandbox per request | Overkill for v1 | Adds complexity; use if multi-tenant or security isolation is needed |

### Rendering pipeline detail

```
Renderer component:
  1. Spin up ephemeral Express server on random port
     → serves: generated HTML page + node_modules/[component-library]/dist/*
  2. Launch Playwright (Chromium, headless)
  3. page.goto(`http://localhost:{port}/render`)
  4. page.waitForSelector('[data-render-complete]') — generated page
     must emit this attribute when all Web Components / React roots mount
  5. page.screenshot({ fullPage: true })
  6. Shut down Playwright + static server
  7. Return PNG buffer
```

This is the most fragile component in the system. Budget extra time here.

---

## Suggested Build Order (Dependency Chain)

Build components in this order — each unblocks the next:

```
1. Catalog Service (standalone, no dependencies)
   → Can be built and tested with console output
   → Produces known schema that AI Layer depends on

2. AI Layer — Step A only (depends on: Claude API key only)
   → Test with real screenshots before catalog is ready
   → Validates vision analysis quality independently

3. AI Layer — Step B (depends on: Catalog Service output)
   → Once catalog format is stable, wire Step B
   → Can be tested with hardcoded catalog before full catalog works

4. Code Generator (depends on: Step B output schema)
   → Produces HTML strings
   → Can be validated by hand-opening files in a browser

5. Renderer (depends on: component library installed + Code Generator)
   → Most isolated, most complex; test with hardcoded HTML first
   → Wire to Code Generator last

6. API Server / Pipeline Orchestrator (depends on: all above)
   → Thin glue layer; wires 1-5 into a single endpoint

7. Upload UI (depends on: API Server endpoint contract)
   → Build last; mock the API first with static responses
   → Before/after comparison is the only real UI complexity
```

---

## Anti-Patterns to Avoid

### Anti-Pattern 1: Single Monolithic AI Prompt
**What:** One giant prompt with screenshot + full catalog + code generation instructions
**Why bad:** Context overload degrades output quality; hard to debug which step failed; catalog of 100+ components consumes most of the context window
**Instead:** Two-step pipeline (observation → mapping/generation)

### Anti-Pattern 2: Sending Full Component Catalog to AI
**What:** Passing all 100+ component catalog entries to Step B
**Why bad:** At ~300 tokens per component entry, 100 components = 30,000 tokens of catalog context — expensive and noisy
**Instead:** Filter catalog in Step B to top 20-30 candidates using semantic tag matching from Step A output

### Anti-Pattern 3: Rendering in the Browser (Client-Side)
**What:** Trying to render the generated component code client-side in an iframe
**Why bad:** Component library needs `node_modules` resolution; CSP restrictions; no consistent screenshot capability
**Instead:** Server-side Playwright with local static server (see Rendering Isolation above)

### Anti-Pattern 4: Rebuilding Catalog on Every Request
**What:** Re-parsing all source files on each upload
**Why bad:** Slow (seconds per request), wasteful, defeats purpose of having a library
**Instead:** Build once at startup, cache to disk with content hash invalidation

### Anti-Pattern 5: Unstructured AI Responses
**What:** Asking Claude to "describe the components to use" in prose
**Why bad:** Parsing free-form text is fragile; any output format drift breaks the pipeline
**Instead:** Define JSON schemas for both AI steps; enforce them in the system prompt; validate with Zod before passing downstream

---

## Scalability Considerations

| Concern | At 10 users | At 100 users | At 1000 users |
|---------|-------------|--------------|---------------|
| Playwright concurrency | Single instance fine | Pool of 3-5 browser instances | Dedicated render workers / queue |
| AI API rate limits | Not a concern | May hit Claude rate limits; add retry/backoff | Queue requests; surface wait time to users |
| Catalog size | Single JSON file, fast | Same | Same — catalog is read-only, scales trivially |
| Temp file storage | Local disk fine | Add cleanup job | S3 or equivalent for output screenshots |
| Pipeline latency | 10-30s per request is acceptable | Same | Same — async job model with polling if > 30s |

---

## Sources

- Project requirements and constraints: `.planning/PROJECT.md` (HIGH confidence — primary source)
- Playwright architecture for server-side rendering: well-established pattern (HIGH confidence)
- Multi-step AI pipeline pattern: standard RAG/agentic decomposition practice (HIGH confidence)
- TypeScript compiler API for prop extraction: documented capability, used in tools like ts-morph (HIGH confidence)
- Claude vision API capabilities: training knowledge through August 2025; verify current context window limits before finalizing catalog trimming strategy (MEDIUM confidence — validate against current docs)
