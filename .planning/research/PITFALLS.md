# Domain Pitfalls

**Domain:** Screenshot-to-UI-Component recreation web app (Claude Vision + React/Lit Element + Playwright)
**Researched:** 2026-04-07
**Confidence note:** Research tools (WebSearch, Bash, template read) were denied during this session. All findings are drawn from training knowledge (cutoff August 2025) combined with deep familiarity with each sub-domain. Confidence levels are assigned conservatively.

---

## Critical Pitfalls

Mistakes that cause rewrites, project abandonment, or permanently wrong outputs.

---

### Pitfall 1: Prompt Engineering for Vision is an Ongoing Product, Not a One-Time Task

**What goes wrong:** The team writes one system prompt for Claude vision, it works on the first 10 screenshots, and is never iterated. In production, every unusual screenshot (dark themes, dense data tables, overlapping elements, low-resolution scans, custom iconography) degrades output quality silently — the AI still returns JSON, it just maps to wrong components.

**Why it happens:** Vision prompts look "finished" when they produce correct output on the happy path. There is no compile-time error when the prompt fails; the failure is a plausible-but-wrong component mapping that neither the AI nor the app detects.

**Consequences:**
- Business analysts see wrong output and lose trust in the tool permanently.
- The team diagnoses "bad AI" rather than "bad prompt" and considers switching models.
- Without a logged prompt/response corpus, there is no way to understand which screenshot types fail most.

**Prevention:**
- Treat the vision prompt as a versioned, tested artifact from day one. Store it in source control with a version identifier sent in every AI call.
- Log every vision API call: input image hash, prompt version, raw response, mapped components. Keep this log permanently (not just for debugging).
- Build a small golden-set of 10–20 annotated screenshots (screen type, expected components) and run regression checks against them whenever the prompt changes.
- Design the prompt to return structured output (JSON schema) with an explicit `confidence` field per element. Reject low-confidence mappings rather than silently passing them through.

**Detection (warning signs):**
- Analysts start re-uploading the same screenshot hoping for a different result.
- "It works on simple screens but not on real ones."
- AI response JSON contains component names that don't exist in the library (hallucinations not caught by downstream validation).

**Phase:** Address in the core AI integration phase. The logging infrastructure must exist before the first real analyst test.

---

### Pitfall 2: Component Catalog Becomes Stale and Diverges from the Real Library

**What goes wrong:** The catalog (the list of components the AI can map to) is built once from Storybook stories or source code, then the UI library ships new components, renames existing ones, or deprecates variants. The AI keeps mapping to old component names. Rendered output either silently uses wrong variants or crashes when the component no longer exists.

**Why it happens:** The catalog build is a manual or one-shot process. There is no contract between the catalog and the live library versions.

**Consequences:**
- Rendered screens use deprecated props or component names, producing wrong visual output.
- If the renderer imports by name and the component was renamed, the render crashes.
- Over time, the catalog-to-library gap widens and becomes expensive to reconcile.

**Prevention:**
- Make catalog generation a repeatable, automated script that is tied to the library's release cycle — not a one-time import.
- Store the library version that produced each catalog snapshot. When the library version changes, require a catalog rebuild.
- Include a catalog validation step in the render pipeline: before attempting to render, verify all component names in the AI's output exist in the current catalog. Fail loudly (with a user-visible error message) rather than silently.
- If parsing Storybook stories: parse the CSF (Component Story Format) `meta.title` and `args` — these are stable. Avoid parsing rendered HTML from Storybook's preview iframe, which is fragile.

**Detection (warning signs):**
- Render step throws "component X not found" errors intermittently.
- AI consistently maps to components that have been renamed.
- Catalog file's modification date is older than the library's last release date.

**Phase:** Address in the component catalog phase, before AI integration. Catalog freshness must be solvable before the rest of the pipeline depends on it.

---

### Pitfall 3: Rendering Web Components (Lit Element) in Playwright Requires Specific Setup That Is Non-Obvious

**What goes wrong:** Playwright launches Chromium, the HTML page loads, but Lit Element custom elements are not defined at paint time. The screenshot captures the element's outer shell (usually an empty div or the light DOM fallback) rather than the rendered shadow DOM. The output screenshot looks blank or partially rendered.

**Why it happens:** Lit Element components are defined via `customElements.define()` which runs when the JS bundle executes. In a static HTML page served to Playwright, the bundle must be explicitly imported and fully executed before `page.screenshot()` is called. `networkidle` is often insufficient because custom element upgrade happens synchronously after JS execution, not via a network event.

**Consequences:**
- Screenshots show unstyled/empty components. Analysts see a blank or broken screen.
- The bug is intermittent: fast machines or cached bundles may appear to work; slow CI machines fail.
- Shadow DOM content is invisible to Playwright's default DOM queries, making it hard to verify render completion.

**Prevention:**
- After navigation, add an explicit wait: `await page.waitForFunction(() => customElements.get('your-component-name') !== undefined)` for each Lit Element type used in the render.
- Alternatively, add a sentinel element to the rendered HTML that is only visible once all custom elements have upgraded, and wait for that sentinel.
- Serve the rendered page from a local HTTP server controlled by the app (not `file://` protocol — some browsers restrict module imports on `file://`).
- Test the render pipeline against a known Lit Element component as the very first integration test, before building the rest of the pipeline.
- Use Playwright's `waitForLoadState('networkidle')` plus a fixed `waitForTimeout(500)` as a fallback only — do not rely solely on networkidle for Web Components.

**Detection (warning signs):**
- Screenshots show empty or unstyled elements.
- `page.locator('your-component')` finds the element but `.screenshot()` of it shows nothing.
- Works locally, fails in CI (font/network timing differences exposing a race condition).

**Phase:** Address in the rendering/Playwright phase. Build a standalone "render and screenshot a Lit Element" proof of concept before integrating it with the AI pipeline.

---

### Pitfall 4: CSS Isolation Failures Produce Screenshots That Don't Match the Real Library

**What goes wrong:** The rendered page picks up CSS from the hosting app, the browser's default stylesheet, or system fonts, and the screenshot looks different from how the components appear in the real product. Analysts compare the output to the actual UI and conclude the tool is wrong.

**Why it happens:** React and Lit Element components may rely on global CSS custom properties (design tokens), a CSS reset, or fonts loaded from the company CDN. When the render page doesn't replicate that environment, components render with wrong colors, wrong spacing, or wrong typography.

**Consequences:**
- Visual output is technically correct (right components, right props) but looks wrong to the analyst.
- Hard to diagnose because "the components are there" — the issue is environmental, not structural.

**Prevention:**
- The render page must load the same global stylesheet, CSS custom properties, and font declarations that the real application loads. Treat this as a first-class requirement, not an afterthought.
- Explicitly load fonts during Playwright render: use `page.waitForLoadState('networkidle')` and verify fonts are loaded with `document.fonts.ready` before screenshotting.
- Add a snapshot test of a known component in the render environment and compare it to a reference screenshot from the library's own Storybook. Any environment delta becomes immediately visible.

**Detection (warning signs):**
- Colors or spacing look "almost right but slightly off."
- Font renders as a system fallback (Arial, sans-serif) rather than the brand font.
- The same component looks different in the output screenshot vs. the Storybook screenshot.

**Phase:** Address in the rendering phase, immediately after basic Playwright setup. CSS environment parity must be verified before any AI-driven renders are attempted.

---

### Pitfall 5: "What Is This Component?" Ambiguity Is Unresolvable Without a Fallback Strategy

**What goes wrong:** The AI identifies a UI element that has no close match in the internal library (e.g., an old custom date-picker, a proprietary chart, a legacy badge style). Without a fallback strategy, the AI either hallucinates a component name, picks the closest wrong match, or returns nothing. The render either crashes or produces something clearly wrong.

**Why it happens:** The component library has 100+ components but will never cover every element in every old screen. Old screens may use patterns that predate the design system entirely.

**Consequences:**
- Crash if a non-existent component name is passed to the renderer.
- Misleading output if the AI picks the closest-but-wrong component.
- No signal to the analyst that something was unmatched — they just see a wrong screen.

**Prevention:**
- Define a formal "unmatched element" handling strategy before building the AI prompt. Options: placeholder component (gray box with label), skip the element, use a generic container. Pick one and implement it explicitly.
- The AI prompt must explicitly list what to do when no match exists. "If no component matches, return `{ type: 'unmatched', description: '...' }` rather than guessing."
- The output screenshot should visually distinguish unmatched elements (e.g., a dashed border or a label "unrecognized element") so analysts know which parts were not recreated.
- Track unmatched element frequency — high frequency signals that the library catalog is missing important component types, which is actionable library feedback.

**Detection (warning signs):**
- AI returns component names not in the catalog (hallucinations).
- Analyst feedback: "It skipped the whole header" or "that part looks completely wrong."
- High rate of render crashes on first integration tests.

**Phase:** Address in AI integration phase, as part of the component-mapping prompt design. The fallback strategy must be in the first production prompt, not added later.

---

## Moderate Pitfalls

---

### Pitfall 6: Storybook Story Parsing Is Fragile Against CSF Version and Custom Decorators

**What goes wrong:** The catalog build script parses Storybook story files. The library uses a mix of CSF2 and CSF3 formats, some stories have `decorators` that wrap components in providers (theme, router, i18n), and some have dynamic `args`. The parser extracts incorrect prop lists or misses component variants entirely.

**Prevention:**
- Parse the compiled Storybook `stories.json` / `index.json` (generated by `storybook build --docs`) rather than raw TypeScript source files. This is the canonical, format-normalized representation Storybook itself produces and is more stable than AST parsing.
- If parsing source: handle both CSF2 (`storiesOf` API) and CSF3 (`export default { component }`) explicitly. Don't assume uniformity.
- Treat decorators as opaque — extract only `args` and `argTypes` for the component API, not decorator-injected props.

**Phase:** Catalog ingestion phase.

---

### Pitfall 7: Large Images Inflate AI API Costs and Latency Beyond Expectations

**What goes wrong:** Analysts upload high-resolution screenshots (2560×1440, Retina displays). Claude Vision charges per image token, and large images significantly increase both cost and latency. At scale, this becomes a budget problem.

**Prevention:**
- Resize/downsample uploaded images server-side before sending to Claude. 1280px wide is sufficient for UI layout analysis; most component details are visible at this resolution.
- Display the processing time to analysts during the first few weeks to calibrate expectations. "Analyzing screenshot (usually 15–30 seconds)" is better than an unexplained spinner.
- Add server-side file size limits (e.g., max 5MB) with a clear error message.

**Phase:** File upload / API integration phase.

---

### Pitfall 8: Playwright Sandbox Restrictions Block Access to Component Bundle Assets

**What goes wrong:** The rendered HTML page tries to load component JS/CSS bundles from the monorepo's local paths or from a CDN that is inaccessible from the Playwright sandbox environment (especially in Docker/CI). Components fail to load silently.

**Prevention:**
- Serve all required assets (component bundles, global CSS, fonts) from a local HTTP server started by the app, not from external URLs or file system paths.
- In CI/Docker, explicitly verify the asset server is reachable before the Playwright step runs.
- Include a smoke test that renders one component and asserts the shadow DOM contains expected content — this catches asset loading failures immediately.

**Phase:** Rendering phase. Must be resolved before deploying to any non-local environment.

---

### Pitfall 9: Non-Technical Users Misunderstand What "Recreated" Means

**What goes wrong:** Analysts expect the output to be a pixel-perfect replica of their screenshot. When the output looks "similar but not identical," they report it as a bug rather than understanding it as a design-system translation. This creates a constant stream of invalid bug reports and erodes trust.

**Why it happens:** The core value proposition ("see it in the new design system") is conceptually clear but visually confusing when the before/after comparison shows differences. The mental model "it should look the same" is natural and incorrect.

**Prevention:**
- Use explicit, non-technical language in the UI: "Here is your screen rebuilt with the new component library. Layout and structure will match; exact visual style follows the new design system."
- Show the before/after side by side with a clear label: "Original" and "Rebuilt with [Library Name]."
- Add a short onboarding tooltip or one-time explanation the first time a user views an output.
- In the output view, list the components used — this reinforces that translation happened, not pixel replication.

**Phase:** UI/UX phase and onboarding design.

---

### Pitfall 10: Slow End-to-End Pipeline Creates Anxiety Without Feedback

**What goes wrong:** The full pipeline (upload → vision AI call → component mapping → render → screenshot) takes 20–60 seconds. Without progress indicators at each stage, analysts assume the app is broken and reload the page, triggering a second (expensive) pipeline run.

**Prevention:**
- Show a step-by-step progress indicator: "Analyzing screenshot..." → "Mapping components..." → "Rendering..." → "Done."
- If the AI call is the bottleneck (likely), provide an estimated time ("This usually takes 15–30 seconds").
- Implement idempotent job IDs so a page reload recovers the existing job rather than starting a new one.
- Cache results by image hash: if the same screenshot is uploaded again, return the cached result instantly.

**Phase:** Backend job architecture phase. Progress feedback must be designed in, not retrofitted.

---

### Pitfall 11: Component Prop Extraction Is Incomplete, Producing Components That Render with No Content

**What goes wrong:** The AI correctly identifies "this is a Button component" but doesn't extract the button label from the screenshot text. The renderer creates a Button with no `label` prop, producing an empty button in the output. The analyst sees a blank button and assumes the tool failed.

**Why it happens:** Text extraction and component identification are often treated as separate concerns. The vision prompt may identify components well but not bind extracted text back to the correct component's required props.

**Prevention:**
- The vision prompt must explicitly instruct the AI to extract text content and bind it to the appropriate prop for each component (e.g., `label`, `children`, `text`, `placeholder`). This must be part of the structured JSON schema returned by the AI.
- Build the component catalog to include "required props" and "text-bearing props" so the AI prompt can reference them. "For Button, the label text goes in the `label` prop."
- Validate AI output: if a component has known required props and they are absent from the AI's response, either re-query the AI or surface this as a warning in the output.

**Phase:** AI integration phase, component catalog design.

---

## Minor Pitfalls

---

### Pitfall 12: Overlapping Z-Index Elements Confuse the Layout Reconstruction

**What goes wrong:** Old screens often have modals, tooltips, dropdowns, or sticky headers that are rendered on top of the main content. The AI may identify these as separate layout elements rather than overlay elements, producing a flat layout that doesn't reflect the original's structure.

**Prevention:**
- Instruct the AI prompt to detect overlay/floating elements explicitly and mark them with a `position: overlay` or similar flag. Handle them as a separate layer in the renderer.
- For v1, accept that overlay elements (modals, tooltips) will not be faithfully reproduced and document this as a known limitation.

**Phase:** AI integration phase (prompt design).

---

### Pitfall 13: React vs. Lit Element Component Disambiguation

**What goes wrong:** The library has both React components and Lit Element (Web Components) versions of some components. The AI doesn't know which to use, and the render page may not support both in the same document cleanly.

**Prevention:**
- Decide in the catalog whether to expose React or Lit Element components (or both), and be explicit about the decision. For a Playwright-rendered HTML page, Lit Element Web Components are simpler to use (no React runtime needed). For a React-based render page, React components are simpler.
- Document the choice in the catalog schema — each component entry includes `framework: 'react' | 'lit'`.
- Do not attempt to mix both frameworks in the same render page without explicit testing of interoperability.

**Phase:** Component catalog phase and rendering architecture phase.

---

### Pitfall 14: File Upload UX Lacks Validation, Allowing Non-Screenshot Inputs

**What goes wrong:** Analysts upload PDFs, Word documents, or photos of physical screens taken with a phone. The AI receives a non-screenshot image, produces poor output, and the analyst blames the tool.

**Prevention:**
- Validate file type (PNG, JPG, WEBP only) and dimensions (minimum resolution check) on upload.
- Show clear guidance on what makes a good input: "Upload a screenshot from your computer. Photos of screens may produce poor results."
- Consider a pre-flight check: display the uploaded image back to the analyst with "Is this the screen you want to recreate?" before starting the pipeline.

**Phase:** Upload/UI phase.

---

## Phase-Specific Warnings

| Phase Topic | Likely Pitfall | Mitigation |
|-------------|---------------|------------|
| Component catalog ingestion | Stale catalog, CSF parsing fragility | Automate from `stories.json`, tie to library version |
| Vision AI integration (prompt design) | Silent hallucinations, missing props, no fallback for unmatched elements | Structured JSON schema output, explicit fallback instruction, golden-set regression tests |
| AI integration (cost/performance) | Large image costs, no user feedback during wait | Resize images server-side, step-by-step progress UI |
| Rendering architecture (Playwright) | Lit Element not upgraded at screenshot time, CSS environment mismatch | Wait for `customElements.define`, match global CSS/fonts |
| Rendering (CI/Docker) | Bundle assets unreachable from sandbox | Local HTTP asset server, smoke test in CI |
| UI/UX layer | Analyst misunderstands "recreated" ≠ "identical" | Explicit language, side-by-side comparison with labels |
| Component mapping (ambiguous matches) | Wrong component selected, crash on missing component | Formal unmatched-element strategy in prompt and renderer |
| Prop extraction (AI output) | Text not bound to component props, empty components rendered | Catalog includes prop metadata, prompt binds text to props |
| Job pipeline | Long wait with no feedback triggers reloads / double execution | Step indicators, job ID idempotency, result caching |

---

## Sources

**Confidence note:** WebSearch and official documentation access were denied during this research session. All findings are based on training knowledge (cutoff August 2025) applied to each sub-domain:

- Claude Vision API behavior and prompt engineering patterns — HIGH confidence (well-documented behavior, consistent across training data)
- Playwright Web Components / Lit Element rendering — HIGH confidence (known documented behavior: `customElements.define` timing, shadow DOM, `file://` restrictions)
- Storybook CSF2/CSF3 story format differences — HIGH confidence (stable, well-documented)
- CSS isolation in headless rendering — HIGH confidence (fundamental browser behavior)
- Non-technical user mental models for AI tools — MEDIUM confidence (based on general UX patterns, not this specific user type)
- Component catalog staleness patterns — HIGH confidence (universal API/catalog drift problem)
- React + Lit Element interoperability in the same document — MEDIUM confidence (framework-specific; verify during implementation)
