# Phase 1: Component Catalog - Research

**Researched:** 2026-04-07
**Domain:** TypeScript AST parsing (ts-morph), Storybook stories/index JSON, content-hash caching
**Confidence:** MEDIUM-HIGH

---

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|-----------------|
| CAT-01 | App parses the monorepo source code to build a component catalog (ts-morph) | ts-morph Project API, glob patterns, interface/type extraction via getParameters + getType().getProperties() |
| CAT-02 | App enriches the catalog with Storybook stories.json when the deployed URL is accessible; falls back to source-only when unavailable | Storybook index.json (/index.json route) or stories.json (/stories.json route); Node.js fetch with try/catch timeout guard |
| CAT-03 | Catalog includes component names, props, and usage examples for each component | JSON registry schema design; args from story entries serve as usage examples; prop type text from ts-morph type symbols |
</phase_requirements>

---

## Summary

Phase 1 builds the component registry that all downstream pipeline steps depend on. The catalog is a JSON file (or in-memory object) mapping component names to their props schema and usage examples. It is produced by two independent data sources: ts-morph static analysis of the monorepo TypeScript source (always available, always primary) and Storybook's machine-readable story index (enrichment only, fetched from the deployed URL if reachable).

The ts-morph library (v27.x, wraps the TypeScript Compiler API) provides the correct tool for source parsing — it handles cross-file type resolution, generic types, and complex intersection types that simpler tools like react-docgen-typescript cannot. The catalog service must implement content-hash cache invalidation so that repeated invocations skip re-parsing when source files have not changed, satisfying the success criterion that "unchanged runs complete without re-parsing."

The Storybook enrichment layer must be guarded by a reachability check with a short timeout. If the deployed URL is unreachable (network failure, timeout, non-200 response), the service falls back to source-only data and continues without error. Story `args` objects serve as ready-made usage examples since they represent the default prop values used to render a story.

**Primary recommendation:** Build a `CatalogService` TypeScript class with two methods — `buildFromSource(monorepoRoot)` and `enrichFromStorybook(storybookUrl)` — wired together by an orchestrator that writes the final JSON registry to disk with a content-addressed cache manifest.

---

## Standard Stack

### Core

| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| ts-morph | ^27.0.2 | TypeScript AST traversal — extract component names, props, JSDoc | Official TypeScript Compiler API wrapper; handles cross-file type resolution; more capable than react-docgen-typescript for monorepos |
| zod | ^3.x | Validate and type the JSON registry schema at runtime | TypeScript-first schema validation; prevents malformed entries from reaching downstream pipeline |
| node (built-in crypto) | Node 18+ | SHA-256 / MD5 content hashing for cache keys | No dependency; crypto.createHash('sha256') is stable and fast |
| node (built-in fs/promises) | Node 18+ | Read source files, write cache manifest and registry JSON | Async file I/O, no extra dependency |

### Supporting

| Library | Version | Purpose | When to Use |
|---------|---------|---------|-------------|
| glob / fast-glob | ^3.x | Find all component source files across monorepo packages | When tsconfig files are not consistent across packages; glob patterns like `packages/*/src/**/*.tsx` |
| node-fetch / native fetch | Node 18+ built-in | HTTP GET for Storybook index.json | Use native `fetch` (Node 18+) with `AbortController` for timeout; no extra dep needed |

### Alternatives Considered

| Instead of | Could Use | Tradeoff |
|------------|-----------|----------|
| ts-morph | react-docgen-typescript | react-docgen-typescript is simpler but limited: only named exports, broken tree-shaking in monorepos, no complex generic resolution |
| ts-morph | TypeScript Compiler API directly | ts-morph's wrapper API is much simpler; direct compiler API is verbose and error-prone |
| SHA-256 content hash | mtime (file modification time) | mtime can be wrong after git operations (checkout resets mtime to now); content hash is reliable |
| Zod | Manual JSON validation | Zod gives TypeScript types for free and produces readable errors when malformed entries reach the service |

**Installation:**
```bash
npm install ts-morph zod
npm install --save-dev fast-glob vitest
```

---

## Architecture Patterns

### Recommended Project Structure

```
src/
├── catalog/
│   ├── CatalogService.ts        # orchestrator: buildFromSource + enrichFromStorybook
│   ├── SourceParser.ts          # ts-morph AST traversal, prop extraction
│   ├── StorybookFetcher.ts      # HTTP fetch of index.json / stories.json with fallback
│   ├── CacheManager.ts          # content-hash cache read/write
│   ├── schema.ts                # Zod schemas for ComponentEntry, CatalogRegistry
│   └── index.ts                 # public exports
├── types/
│   └── catalog.ts               # TypeScript types derived from Zod schemas
tests/
├── catalog/
│   ├── SourceParser.test.ts
│   ├── StorybookFetcher.test.ts
│   └── CacheManager.test.ts
dist/                            # compiled output
catalog-registry.json            # written output (git-ignored)
catalog-cache.json               # hash manifest (git-ignored)
```

### Pattern 1: Content-Hash Cache Manifest

**What:** Before re-parsing source files, hash every `.tsx`/`.ts` component file and compare against a stored manifest. If all hashes match, return cached registry. If any changed, re-parse all and update manifest.

**When to use:** Every invocation of the catalog service.

**Example:**
```typescript
// Source: Node.js built-in crypto
import { createHash } from 'crypto';
import { readFileSync } from 'fs';

function hashFile(filePath: string): string {
  const content = readFileSync(filePath);
  return createHash('sha256').update(content).digest('hex');
}

interface CacheManifest {
  fileHashes: Record<string, string>; // filePath -> sha256
  registryPath: string;
  builtAt: string;
}

async function isCacheValid(
  sourceFiles: string[],
  manifest: CacheManifest
): Promise<boolean> {
  for (const file of sourceFiles) {
    const currentHash = hashFile(file);
    if (manifest.fileHashes[file] !== currentHash) return false;
  }
  return true;
}
```

### Pattern 2: ts-morph Component + Props Extraction

**What:** Use `Project.addSourceFilesAtPaths()` to load component files, then extract exported functions/arrow-functions whose name starts with an uppercase letter. Walk the first parameter's type to get prop names and types.

**When to use:** During source parsing phase (CAT-01).

**Example:**
```typescript
// Source: ts-morph.com docs + souporserious.com tutorial
import { Project } from 'ts-morph';

function extractComponents(globPatterns: string[]) {
  const project = new Project({ skipAddingFilesFromTsConfig: true });
  project.addSourceFilesAtPaths(globPatterns);

  const results = [];

  for (const sourceFile of project.getSourceFiles()) {
    // Exported named function declarations: export function Button(...)
    const fnDeclarations = sourceFile.getFunctions().filter(fn =>
      fn.hasExportKeyword() && /^[A-Z]/.test(fn.getName() ?? '')
    );

    // Exported arrow functions: export const Button = (...)
    const arrowFunctions = sourceFile.getVariableDeclarations().filter(v => {
      const initializer = v.getInitializer();
      return (
        v.getVariableStatement()?.hasExportKeyword() &&
        /^[A-Z]/.test(v.getName()) &&
        initializer?.getKindName() === 'ArrowFunction'
      );
    });

    for (const fn of fnDeclarations) {
      const [propsParam] = fn.getParameters();
      if (!propsParam) continue;
      const propType = propsParam.getType();
      const props = propType.getProperties().map(prop => ({
        name: prop.getName(),
        type: prop.getTypeAtLocation(fn).getText(),
        required: !prop.isOptional(),
      }));
      results.push({ name: fn.getName(), props, filePath: sourceFile.getFilePath() });
    }
  }

  return results;
}
```

### Pattern 3: Storybook Index Fetch with Graceful Fallback

**What:** Attempt to fetch `/index.json` (Storybook v7+) from the deployed URL with a short timeout. Fall back to `/stories.json` for older Storybook versions. If both fail or URL is unreachable, return `null` and continue without enrichment.

**When to use:** After source parsing, during enrichment phase (CAT-02).

**Example:**
```typescript
// Source: Node.js built-in fetch (Node 18+)
interface StorybookEntry {
  id: string;
  title: string;       // e.g. "Components/Button"
  name: string;        // e.g. "Primary"
  importPath: string;
  type: 'story' | 'docs';
  args?: Record<string, unknown>;
}

interface StorybookIndex {
  v: number;
  entries: Record<string, StorybookEntry>;  // index.json shape
  stories?: Record<string, StorybookEntry>; // stories.json shape (older)
}

async function fetchStorybookIndex(
  storybookUrl: string,
  timeoutMs = 5000
): Promise<StorybookIndex | null> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);

  try {
    // Try modern index.json first (v7+)
    const res = await fetch(`${storybookUrl}/index.json`, {
      signal: controller.signal,
    });
    if (res.ok) return res.json();

    // Fallback to legacy stories.json
    const res2 = await fetch(`${storybookUrl}/stories.json`, {
      signal: controller.signal,
    });
    if (res2.ok) return res2.json();

    return null;
  } catch {
    // Network failure, timeout, or CORS — degrade gracefully
    return null;
  } finally {
    clearTimeout(timeout);
  }
}
```

### Pattern 4: Registry Schema (Zod)

**What:** Define the canonical shape of a `ComponentEntry` and the top-level `CatalogRegistry`. Validate every entry before writing to disk.

**When to use:** At schema definition time; validate before persist.

**Example:**
```typescript
// Source: zod.dev docs
import { z } from 'zod';

export const PropSchema = z.object({
  name: z.string(),
  type: z.string(),
  required: z.boolean(),
  description: z.string().optional(),
});

export const UsageExampleSchema = z.object({
  storyName: z.string(),
  args: z.record(z.unknown()),
  source: z.enum(['storybook', 'inferred']),
});

export const ComponentEntrySchema = z.object({
  name: z.string(),
  filePath: z.string(),
  props: z.array(PropSchema),
  usageExamples: z.array(UsageExampleSchema),
  tags: z.array(z.string()).default([]),
});

export const CatalogRegistrySchema = z.object({
  version: z.string(),
  builtAt: z.string(),
  components: z.record(ComponentEntrySchema), // keyed by component name
});

export type ComponentEntry = z.infer<typeof ComponentEntrySchema>;
export type CatalogRegistry = z.infer<typeof CatalogRegistrySchema>;
```

### Anti-Patterns to Avoid

- **Parsing `node_modules` with ts-morph:** Always exclude `node_modules` from glob patterns. ts-morph will follow imports into `node_modules` if you call `resolveSourceFileDependencies()` without constraints — this is extremely slow on a large monorepo.
- **Blocking the event loop with synchronous file reads during hashing:** For the cache check, hash files synchronously for simplicity (small files, one-time check). For the ts-morph parse, avoid `readFileSync` on every file — ts-morph handles this internally.
- **Using mtime for cache keys:** Git checkout resets mtime; content hashing is reliable across all Git operations.
- **Failing hard when Storybook is unreachable:** The fallback must not throw. Wrap in try/catch and return `null` — the orchestrator decides whether to log a warning.
- **Assuming `index.json` entries always have `args`:** Story entries in `index.json` (v8+) do NOT include `parameters` or `args`. Only the older `stories.json` had limited parameter support. Usage examples from Storybook will require reading the story source files or using the older stories.json format if it is available.

---

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| TypeScript type resolution across files | Custom regex/string parser for interfaces | ts-morph | Handles generics, intersection types, re-exports, module resolution — regex will miss half the components |
| Schema validation of catalog JSON | Manual type guards | Zod | Zod generates TypeScript types and runtime validation in one; edge cases in hand-rolled guards are common |
| File glob traversal in monorepo | Custom recursive fs.readdir | fast-glob | Handles negation patterns, symlinks, gitignore-style exclusions |
| HTTP fetch with timeout | Custom timer + XHR | Node 18+ `fetch` + `AbortController` | Native, no dep, `AbortController.abort()` is the canonical pattern |

**Key insight:** The TypeScript Compiler API's type resolution is deeply complex — ts-morph is a maintained wrapper that has solved the hard parts. Custom string parsing of TypeScript source will produce an unreliable catalog that the downstream AI pipeline cannot trust.

---

## Common Pitfalls

### Pitfall 1: ts-morph Project Startup Cost

**What goes wrong:** Creating a `new Project()` and calling `addSourceFilesAtPaths()` on a large monorepo (100+ components) takes 5-15 seconds on first run because ts-morph performs full type-checking including following all imports.

**Why it happens:** ts-morph uses the TypeScript Compiler API which does deep type analysis by default.

**How to avoid:** Use `skipFileDependencyResolution: true` in the Project constructor for the initial file scan. Only resolve dependencies if cross-file type resolution is needed (e.g., props are imported from a shared `types` package). Measure and document the parse time; if >10s, add `skipLibCheck: true` to the tsconfig used by the Project.

**Warning signs:** First run takes >30 seconds; add logging around `project.addSourceFilesAtPaths()` to measure.

### Pitfall 2: index.json vs stories.json Structure Difference

**What goes wrong:** Code written for the old `stories.json` (v3 format, `stories` key, includes `parameters`) breaks against the new `index.json` (v4 format, `entries` key, NO `parameters`).

**Why it happens:** Storybook v7+ renamed the file and changed the schema. The `args` for usage examples are NOT in `index.json` — only basic story metadata (id, title, name, type) is present.

**How to avoid:** Check the `v` field in the fetched JSON. If `v >= 4`, use the `entries` key and accept that `args` are not available — usage examples will need to be sourced from the TypeScript story files via ts-morph, or inferred from prop defaults. If `v === 3`, use the `stories` key and extract `args` directly.

**Warning signs:** `JSON.parse` succeeds but `data.stories` is `undefined` — the Storybook instance is v7+ returning `index.json`.

### Pitfall 3: React.forwardRef and HOC Components Are Invisible to Simple Function Detection

**What goes wrong:** Many library components are wrapped in `React.forwardRef(...)` or `React.memo(...)`. A simple `getFunctions()` scan misses these because they are variable declarations assigned a call expression, not function declarations.

**Why it happens:** `export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>((props, ref) => {...})` is a `VariableDeclaration`, not a `FunctionDeclaration`.

**How to avoid:** After scanning `getFunctions()`, also scan `getVariableDeclarations()` where the initializer is a `CallExpression` whose expression is `React.forwardRef` or `forwardRef`. Extract props from the first argument's first parameter.

**Warning signs:** Catalog has significantly fewer components than expected; known components are missing.

### Pitfall 4: Monorepo tsconfig Paths Break Cross-Package Type Resolution

**What goes wrong:** A component's props are defined in `@design-system/types` but ts-morph cannot resolve the import, so `getProperties()` returns an empty array.

**Why it happens:** ts-morph needs the `paths` config from `tsconfig.json` to resolve workspace package aliases. If the Project is initialized without the correct tsconfig, path aliases are unknown.

**How to avoid:** Initialize the ts-morph `Project` with each package's own `tsconfig.json` (or the root tsconfig with `paths` configured). Verify at phase start by printing resolved properties for one known component.

**Warning signs:** `props: []` for components that clearly have props in source; ts-morph logs type resolution errors.

### Pitfall 5: Cache Manifest File Location Conflicts

**What goes wrong:** The cache manifest is written inside the monorepo being scanned, triggering re-parse on next run because the manifest file itself is detected as a changed file.

**Why it happens:** The glob pattern for source files accidentally includes the cache manifest path.

**How to avoid:** Write the cache manifest to a location outside the scanned glob patterns (e.g., a `.cache/` directory at the app root, not inside the monorepo packages). Or explicitly exclude the manifest path from the hash scan.

---

## Code Examples

### Initializing ts-morph Project for a Monorepo Package

```typescript
// Source: ts-morph.com/setup/adding-source-files
import { Project } from 'ts-morph';

const project = new Project({
  tsConfigFilePath: '/path/to/monorepo/packages/components/tsconfig.json',
  skipAddingFilesFromTsConfig: false, // let tsconfig control included files
  skipFileDependencyResolution: true, // faster; enable only if cross-file types needed
});

// Or use glob patterns across all packages
const project2 = new Project({ skipAddingFilesFromTsConfig: true });
project2.addSourceFilesAtPaths([
  'packages/*/src/**/*.tsx',
  '!packages/*/src/**/*.test.tsx',
  '!packages/*/src/**/*.stories.tsx',
]);
```

### Hashing All Source Files for Cache Manifest

```typescript
// Source: Node.js crypto built-in
import { createHash } from 'crypto';
import { readFileSync } from 'fs';

function buildHashManifest(filePaths: string[]): Record<string, string> {
  return Object.fromEntries(
    filePaths.map(fp => [fp, createHash('sha256').update(readFileSync(fp)).digest('hex')])
  );
}
```

### Lookup by Component Name

```typescript
// Pattern for CAT-03 success criterion: lookup returns props + at least one example
function lookupComponent(
  registry: CatalogRegistry,
  name: string
): ComponentEntry | undefined {
  return registry.components[name];
}
```

---

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| react-docgen-typescript | ts-morph for complex monorepos | ~2022 | ts-morph handles generics, cross-file resolution, and monorepo package aliases |
| stories.json (Storybook v3/v6) | index.json (Storybook v7+) | Storybook 7.0 (2023) | `args` not in index.json v4+; only story metadata |
| mtime-based caching | Content-hash (SHA-256) caching | General practice | Git operations reset mtime; content hash is stable |
| `storybook extract` CLI command | `storybook build --docs` or `/index.json` route | Storybook 8.0 (2024) | `extract` command removed in v8; use the live server's `/index.json` endpoint or build output |

**Deprecated/outdated:**
- `storybook extract` command: Removed in Storybook 8.0. Do not reference in tasks.
- `stories.json` as primary target: Still served as a compatibility alias on some versions, but `index.json` is the canonical endpoint for v7+.

---

## Open Questions

1. **Which Storybook version is the deployed instance?**
   - What we know: The deployed URL exists; Storybook enrichment is optional fallback.
   - What's unclear: Whether to expect `stories.json` (v3 schema) or `index.json` (v4 schema); whether `args` are available in the served JSON.
   - Recommendation: Implement both — try `/index.json` first, fall back to `/stories.json`. Handle both schema shapes. At phase start, manually fetch the deployed URL and inspect the `v` field.

2. **Are components defined in React, Lit Element, or both — and how should the catalog schema handle this?**
   - What we know: STATE.md flags "Must resolve framework split (React vs. Lit Element) in catalog schema before building — inspect actual library source at phase start."
   - What's unclear: The proportion of React vs. Lit/Web Component files; how Lit Element components declare their props (often via `@property()` decorators, not TypeScript interface parameters).
   - Recommendation: Wave 0 task: inspect the monorepo source structure. If Lit Element components are present, add a `framework: 'react' | 'lit'` field to `ComponentEntry` and a separate Lit parser using ts-morph decorator detection. For v1 (React-only rendering), Lit components can be cataloged without rendering support.

3. **Is stories.json pre-built in the repo or requires a build step?**
   - What we know: STATE.md flags this as a concern for Phase 1.
   - What's unclear: Whether `catalog-static/stories.json` or similar exists in the monorepo already.
   - Recommendation: Inspect monorepo at phase start. If present, add a local file path option to `StorybookFetcher` as an alternative to the HTTP fetch (useful for CI where the deployed URL is not reachable).

---

## Validation Architecture

### Test Framework

| Property | Value |
|----------|-------|
| Framework | Vitest ^2.x |
| Config file | `vitest.config.ts` (Wave 0 — does not exist yet) |
| Quick run command | `npx vitest run src/catalog` |
| Full suite command | `npx vitest run` |

### Phase Requirements to Test Map

| Req ID | Behavior | Test Type | Automated Command | File Exists? |
|--------|----------|-----------|-------------------|-------------|
| CAT-01 | Given a monorepo fixture directory with known .tsx files, `buildFromSource()` returns a registry with all expected component names | unit | `npx vitest run tests/catalog/SourceParser.test.ts` | Wave 0 |
| CAT-01 | Given source unchanged (same hash), second call completes without re-parsing (observable via a spy or counter) | unit | `npx vitest run tests/catalog/CacheManager.test.ts` | Wave 0 |
| CAT-02 | When Storybook URL returns 200 with valid index.json, `enrichFromStorybook()` adds usage examples to existing entries | unit (mock fetch) | `npx vitest run tests/catalog/StorybookFetcher.test.ts` | Wave 0 |
| CAT-02 | When Storybook URL times out, `enrichFromStorybook()` returns null without throwing | unit (mock fetch, abort) | `npx vitest run tests/catalog/StorybookFetcher.test.ts` | Wave 0 |
| CAT-03 | Registry entry for a known component has `props` array with at least one entry and `usageExamples` array with at least one entry | unit | `npx vitest run tests/catalog/SourceParser.test.ts` | Wave 0 |
| CAT-03 | `lookupComponent(registry, 'Button')` returns the entry with props and usage examples | unit | `npx vitest run tests/catalog/SourceParser.test.ts` | Wave 0 |

### Sampling Rate
- **Per task commit:** `npx vitest run src/catalog`
- **Per wave merge:** `npx vitest run`
- **Phase gate:** Full suite green before `/gsd:verify-work`

### Wave 0 Gaps
- [ ] `vitest.config.ts` — framework config (does not exist; greenfield project)
- [ ] `tests/catalog/SourceParser.test.ts` — covers CAT-01, CAT-03
- [ ] `tests/catalog/StorybookFetcher.test.ts` — covers CAT-02 fallback behavior
- [ ] `tests/catalog/CacheManager.test.ts` — covers CAT-01 cache invalidation observable behavior
- [ ] `tests/fixtures/simple-component/` — minimal React component fixture for deterministic tests
- [ ] Framework install: `npm install --save-dev vitest`

---

## Sources

### Primary (HIGH confidence)

- ts-morph GitHub (dsherret/ts-morph) — current version 27.0.2, confirmed Oct 2025
- ts-morph.com/setup/adding-source-files — `addSourceFilesAtPaths`, `addSourceFilesFromTsConfig`, Project constructor options
- ts-morph.com/navigation — `forEachDescendant`, traversal control, child iteration
- souporserious.com/generate-typescript-docs-using-ts-morph — verified `getParameters()`, `getType().getProperties()`, `getTypeAtLocation()`, `getLeadingCommentRanges()` code pattern
- Node.js crypto docs (nodejs.org/api/crypto.html) — `createHash('sha256')` pattern
- zod.dev — `z.object`, `z.record`, `z.infer`, registry shape

### Secondary (MEDIUM confidence)

- Storybook GitHub discussion #12336 — confirmed index.json (v7+) vs stories.json (v6), `v` field, lack of `parameters` in index.json v4+
- storybook.js.org/blog/storybook-8 — confirmed `storybook extract` removed in v8.0
- vitest.dev/guide — confirmed `vitest run` command, TypeScript support out-of-the-box, `describe`/`it`/`expect` API

### Tertiary (LOW confidence — needs validation)

- Storybook deployed URL JSON structure with `args` field: could not confirm whether `args` appear in index.json v4 entries. Needs manual inspection of the actual deployed Storybook instance.
- Lit Element component prop extraction via ts-morph decorator detection: pattern not directly verified via docs. Needs proof-of-concept at phase start.

---

## Metadata

**Confidence breakdown:**
- Standard stack (ts-morph, zod, built-in crypto/fetch): HIGH — confirmed current version (27.0.2), APIs from official docs and souporserious tutorial
- Architecture patterns (cache manifest, source parser, Storybook fetcher): HIGH — based on verified APIs; structure is standard Node.js service pattern
- Storybook JSON schema shape (index.json vs stories.json): MEDIUM — confirmed schema changed in v7, but `args` availability in index.json v4 needs manual verification
- Pitfalls (forwardRef detection, monorepo tsconfig paths): MEDIUM — derived from ts-morph patterns and React documentation; not verified against the specific target monorepo
- Lit Element component handling: LOW — flagged as open question; needs inspection of actual library source

**Research date:** 2026-04-07
**Valid until:** 2026-05-07 (ts-morph and Storybook are relatively stable; re-verify if Storybook major version changes)
