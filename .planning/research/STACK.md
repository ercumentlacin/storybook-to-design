# Technology Stack

**Project:** Storybook-to-Design (screenshot-to-component web app)
**Researched:** 2026-04-07
**Confidence:** MEDIUM — Next.js version confirmed via official docs; library versions from training data (August 2025 cutoff). Validate specific versions before install.

---

## Recommended Stack

### Core Framework

| Technology | Version | Purpose | Why |
|------------|---------|---------|-----|
| Next.js | ^15.x (App Router) | Full-stack web framework | Server Actions + Route Handlers handle file upload, AI calls, and Playwright all in one process. Avoids a separate Express/Fastify backend. App Router gives streaming for long AI calls. NOTE: Official docs show Next.js is at v16.2.2 as of April 2026 — use latest stable. |
| React | ^19.x | UI rendering | Peer dep of Next.js; required since component library is React-based |
| TypeScript | ^5.x | Type safety | Non-negotiable for a 100+ component catalog mapping layer |

> **Version note:** The Next.js docs LLM index reports v16.2.2 as current stable (April 2026). Use `npx create-next-app@latest` to get the current scaffold. [MEDIUM confidence — confirmed from nextjs.org/docs/llms.txt]

### AI / Vision

| Technology | Version | Purpose | Why |
|------------|---------|---------|-----|
| @anthropic-ai/sdk | ^0.x latest | Claude API client | Claude claude-sonnet-4-6 (claude-sonnet-4-6) has strong vision + structured output. Use `claude-sonnet-4-6` as specified in the project prompt. Direct SDK preferred over Vercel AI SDK because prompt structure for component mapping requires tight control over tool_use/structured output — abstraction layers obscure error handling. |
| zod | ^3.x | Validate/parse AI JSON output | Claude returns structured JSON; Zod ensures the shape matches the component mapping schema before render. Critical safety layer. |

> **Why not Vercel AI SDK (ai package)?** It adds a useful DX abstraction but introduces a dependency that upgrades on Vercel's schedule, not Anthropic's. For a production app calling a specific Claude model with tool_use, the raw `@anthropic-ai/sdk` gives full control over system prompts, tool definitions, and response parsing with no middleman. [MEDIUM confidence — training data]

> **Why Claude claude-sonnet-4-6 specifically?** The project explicitly names this model. It has vision support, strong instruction-following for structured extraction, and reasonable latency. Do NOT use claude-opus-4 for this use case — it is 5-10x slower and more expensive with marginal gain for UI element recognition. [HIGH confidence — project requirement]

### Screenshot / Rendering Engine

| Technology | Version | Purpose | Why |
|------------|---------|---------|-----|
| Playwright | ^1.4x latest | Headless browser for rendering the reconstructed page and capturing screenshot | Playwright is the 2025/2026 standard for headless browser automation. It is faster, more reliable, and better maintained than Puppeteer. Full-page screenshot, element screenshot, and clip region support. Chromium bundled — no external dependency. |

> **Critical constraint:** Playwright CANNOT run inside a Vercel serverless function (or any Edge Runtime). The headless Chromium binary is ~300MB, exceeding serverless size limits and banned from Lambda-class environments. **Architecture consequence:** the Next.js app must run on a Node.js server (not Vercel Functions) OR Playwright must run in a separate microservice. See Architecture section.

> **Why not Puppeteer?** Playwright has superseded Puppeteer in adoption, has a better API, and handles Web Components (Lit Element custom elements) more reliably via `waitForSelector` with shadow DOM awareness. [MEDIUM confidence — training data]

> **Why not html2canvas / dom-to-image?** These in-browser libraries cannot handle Web Components / Shadow DOM reliably. They also run client-side, exposing component catalog internals to the browser. Server-side Playwright is the right choice. [HIGH confidence — known limitation of canvas-based screenshot tools]

### File Upload

| Technology | Version | Purpose | Why |
|------------|---------|---------|-----|
| react-dropzone | ^14.x | Client-side drag-and-drop file upload UI | De-facto standard for React file upload. Handles drag-and-drop, click-to-browse, file type filtering (PNG/JPG/WebP), and file size validation before anything hits the server. Non-technical users expect drag-and-drop. |
| Next.js Route Handler (built-in) | — | Server-side upload endpoint | Native `request.formData()` in App Router Route Handlers handles multipart upload. No extra library needed. Set `api.bodyParser = false` or configure `sizeLimit` in the route config. |

> **Why not UploadThing / Cloudinary?** Third-party upload services add SaaS dependency, data-leaving-org concerns, and cost. The screenshots are transient inputs (not persisted long-term). Handle uploads directly in the Next.js API route and store temporarily in `/tmp` or in-memory Buffer. [MEDIUM confidence — training data]

### Component Catalog Parsing

| Technology | Version | Purpose | Why |
|------------|---------|---------|-----|
| TypeScript AST (ts-morph) | ^22.x | Parse component source files to extract props, names, and usage examples | ts-morph wraps the TypeScript compiler API. Use it to walk component source files, extract exported component names, prop types, and JSDoc. This builds the "catalog" the AI references when mapping screenshot elements to components. |
| @storybook/csf-tools | ^0.x | Parse Storybook CSF story files | If CSF (Component Story Format) stories are available, `@storybook/csf-tools` can extract story names, args, and argTypes. Storybook stories are the best usage examples for the AI — they show the component with real props. |
| glob | ^11.x | Walk the monorepo to find component files and story files | Pure utility for file discovery across the multi-package monorepo. |

> **Why parse source + stories (not Storybook's REST API)?** The PROJECT.md notes that "Deployed Storybook URL access is uncertain; source code is always available." Parsing source code is reliable, environment-independent, and runs at startup. The parsed catalog is serialized to a JSON index at build/startup time, making AI calls fast (the catalog is injected into the system prompt as a static reference). [HIGH confidence — derived directly from project constraint]

> **What about the Storybook Composition API or iframe scraping?** Unreliable for a production tool. The source-parsing approach is deterministic and doesn't require a live Storybook server. [MEDIUM confidence — training data]

### UI / Styling

| Technology | Version | Purpose | Why |
|------------|---------|---------|-----|
| Tailwind CSS | ^4.x | Utility-first styling for the upload UI and comparison view | The app UI itself (upload form, before/after comparison, status states) needs styling. Tailwind v4 is production-stable as of early 2025 and removes the config file in favor of CSS-first configuration. No conflict with the component library since the component library is isolated in a Playwright iframe. |
| shadcn/ui | latest | Accessible component primitives for the web app UI | Provides accessible Button, Card, Progress, Alert, Toast components built on Radix UI. These are for the app's own UI (not the component library being analyzed). Zero-dependency on the target library — safe to use alongside it. |

> **Why Tailwind v4 not v3?** v4 was stable in early 2025 and the project is greenfield starting April 2026. There is no reason to start a new project on v3. [MEDIUM confidence — version based on training data; verify with `npm view tailwindcss version`]

### State Management

| Technology | Version | Purpose | Why |
|------------|---------|---------|-----|
| React built-in (useState, useReducer, Server Actions) | — | Upload state, analysis result, comparison view | This app has a simple linear flow: upload → analyze → render → show result. No global state manager needed. Use `useReducer` for the multi-step flow state machine and Next.js Server Actions for mutations. |

> **Why not Zustand/Redux?** The state is local to a single-page workflow. Shared state across routes doesn't exist. Adding a state library adds complexity with no benefit. [HIGH confidence]

### Infrastructure / Deployment

| Technology | Version | Purpose | Why |
|------------|---------|---------|-----|
| Docker | latest | Container for Playwright-capable Node.js process | Playwright needs its Chromium binary bundled. Docker is the only reliable way to package this without runtime surprises. Use `mcr.microsoft.com/playwright:v1.4x-jammy` as the base image — it comes with Chromium pre-installed and all required system deps. |
| Node.js | ^20 LTS | Runtime | LTS, required by Playwright and Next.js. |

> **Deployment target options (ranked):**
> 1. **Fly.io or Railway** — persistent Node.js servers with Docker support. Deploy the full Next.js app (including Playwright) in one container. Simplest for a greenfield internal tool.
> 2. **AWS ECS / Azure Container Apps** — if org has existing container infrastructure.
> 3. **Vercel** — NOT recommended because Playwright cannot run in Vercel's serverless functions. If Vercel is required, Playwright must be extracted into a separate microservice (adds ops complexity).
>
> [MEDIUM confidence — deployment constraint for Playwright in serverless is HIGH confidence; specific platform recommendation is MEDIUM]

---

## Alternatives Considered

| Category | Recommended | Alternative | Why Not |
|----------|-------------|-------------|---------|
| Backend framework | Next.js full-stack | Express + React SPA | Two separate processes (API + frontend) adds deployment complexity with no benefit for an internal tool. Next.js collocates both. |
| AI client | @anthropic-ai/sdk | Vercel AI SDK (`ai` package) | AI SDK abstracts too much; direct SDK needed for tool_use and structured output control with Claude. |
| AI model | claude-sonnet-4-6 | GPT-4o Vision | Project specifies Claude. Claude has strong instruction-following for structured JSON extraction from UI screenshots. |
| Headless browser | Playwright | Puppeteer | Playwright has better Chromium support, better Web Components / shadow DOM handling, is more actively maintained. |
| Screenshot (client-side) | Playwright (server) | html2canvas, dom-to-image | Cannot handle Lit Element Web Components / Shadow DOM. Client-side approach exposes catalog internals. |
| Catalog parsing | ts-morph + csf-tools | Storybook REST API / live scraping | Storybook URL access is uncertain per PROJECT.md. Source is always available. |
| Styling | Tailwind CSS v4 | styled-components, CSS Modules | Tailwind v4 is faster to prototype with. No runtime CSS-in-JS overhead. |
| State | Built-in React | Zustand, Redux | Single-page linear workflow doesn't need global state. |
| Upload service | Direct Route Handler | UploadThing, Cloudinary | Third-party SaaS dependency, data sovereignty concerns for internal screenshots. |

---

## Installation

```bash
# Bootstrap Next.js app with TypeScript + Tailwind
npx create-next-app@latest storybook-to-design \
  --typescript \
  --tailwind \
  --eslint \
  --app \
  --src-dir \
  --import-alias "@/*"

# AI / Vision
npm install @anthropic-ai/sdk zod

# File upload UI
npm install react-dropzone

# Component catalog parsing
npm install ts-morph glob @storybook/csf-tools

# UI primitives (shadcn - run after Next.js init)
npx shadcn@latest init

# Playwright (server-side screenshot)
npm install playwright
npx playwright install chromium

# Dev dependencies
npm install -D @types/node
```

**Docker base image for production:**
```dockerfile
FROM mcr.microsoft.com/playwright:v1.44.0-jammy
# ... rest of Next.js Dockerfile
```

---

## Key Architectural Constraint

Playwright runs in a Node.js server process, not a serverless function. The Next.js app must be deployed as a persistent Node.js server (not Vercel serverless). Use `next start` (not `next export`). The entire app — upload endpoint, AI analysis, catalog lookup, Playwright render, and screenshot return — runs in a single containerized Next.js process. This is the simplest and most reliable deployment model for an internal tool.

---

## Sources

| Source | URL | Confidence |
|--------|-----|------------|
| Next.js current version (v16.2.2) | https://nextjs.org/docs/llms.txt | HIGH — confirmed from official docs |
| Next.js App Router features | https://nextjs.org/docs/llms.txt | HIGH — confirmed from official docs |
| Playwright vs Puppeteer | Training data (August 2025 cutoff) | MEDIUM — verify current adoption |
| @anthropic-ai/sdk capabilities | Training data (August 2025 cutoff) | MEDIUM — verify version at install |
| ts-morph for AST parsing | Training data (August 2025 cutoff) | MEDIUM — stable library, unlikely to have changed |
| Playwright in serverless constraint | Training data + known limitation | HIGH — fundamental binary size constraint |
| Tailwind CSS v4 stability | Training data (August 2025 cutoff) | MEDIUM — verify current version |
| shadcn/ui | Training data (August 2025 cutoff) | MEDIUM — active project, verify current setup |

> **Versions to verify before install:** `@anthropic-ai/sdk`, `playwright`, `ts-morph`, `@storybook/csf-tools`, `react-dropzone`, `tailwindcss`. Run `npm view <package> version` to get current latest for each.
