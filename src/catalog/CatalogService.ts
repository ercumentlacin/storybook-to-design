import { SourceParser } from './SourceParser';
import { fetchStorybookIndex, extractUsageExamples } from './StorybookFetcher';
import { CacheManager } from './CacheManager';
import { CatalogRegistrySchema } from './schema';
import type { CatalogRegistry } from '../types/catalog';
import { writeFile, readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import fg from 'fast-glob';

export interface CatalogBuildOptions {
  monorepoRoot: string;
  globPatterns?: string[];
  storybookUrl?: string;
  cacheManifestPath?: string;
  registryOutputPath?: string;
}

const DEFAULT_GLOB_PATTERNS = [
  'packages/*/src/**/*.tsx',
  '!**/node_modules/**',
  '!**/*.stories.tsx',
  '!**/*.test.tsx',
];

export class CatalogService {
  async build(options: CatalogBuildOptions): Promise<CatalogRegistry> {
    const {
      monorepoRoot,
      globPatterns = DEFAULT_GLOB_PATTERNS,
      storybookUrl,
      cacheManifestPath = resolve(monorepoRoot, '.cache/catalog-cache.json'),
      registryOutputPath = resolve(monorepoRoot, 'catalog-registry.json'),
    } = options;

    // Resolve absolute output paths
    const absoluteCachePath = resolve(monorepoRoot, cacheManifestPath);
    const absoluteRegistryPath = resolve(monorepoRoot, registryOutputPath);

    // Step 1: Resolve source files using fast-glob (rooted at monorepoRoot)
    const sourceFiles = await fg(globPatterns, { cwd: monorepoRoot, absolute: true });

    // Step 2: Check cache validity
    const existingManifest = await CacheManager.readManifest(absoluteCachePath);
    let registry: CatalogRegistry;

    if (existingManifest && CacheManager.isCacheValid(sourceFiles, existingManifest)) {
      console.log('Cache hit — skipping re-parse');

      // Try to load registry from disk
      if (existsSync(absoluteRegistryPath)) {
        const content = await readFile(absoluteRegistryPath, 'utf-8');
        registry = CatalogRegistrySchema.parse(JSON.parse(content));
      } else {
        // Registry file missing despite valid manifest — fall through to re-parse
        console.log('Cache miss — parsing source files (registry file missing)');
        registry = new SourceParser().buildFromSource(sourceFiles);
        const manifest = CacheManager.buildHashManifest(sourceFiles);
        await CacheManager.writeManifest(absoluteCachePath, manifest);
      }
    } else {
      // Step 3: Cache miss — parse source files
      console.log('Cache miss — parsing source files');
      registry = new SourceParser().buildFromSource(sourceFiles);
      const manifest = CacheManager.buildHashManifest(sourceFiles);
      await CacheManager.writeManifest(absoluteCachePath, manifest);
    }

    // Step 4: Storybook enrichment (optional)
    if (storybookUrl) {
      const storybookIndex = await fetchStorybookIndex(storybookUrl);

      if (storybookIndex === null) {
        console.warn('Storybook unreachable — using source-only data');
      } else {
        // Merge usage examples into matching registry entries
        for (const [name, entry] of Object.entries(registry.components)) {
          const examples = extractUsageExamples(storybookIndex, name);
          if (examples.length > 0) {
            entry.usageExamples = [...entry.usageExamples, ...examples];
          }
        }
      }
    }

    // Step 5: Validate final registry
    const validatedRegistry = CatalogRegistrySchema.parse(registry);

    // Step 6: Write registry to disk
    await writeFile(absoluteRegistryPath, JSON.stringify(validatedRegistry, null, 2));

    return validatedRegistry;
  }
}
