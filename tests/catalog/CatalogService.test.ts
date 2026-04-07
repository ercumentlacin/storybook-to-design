import { describe, it, expect, vi, beforeEach, type MockedFunction } from 'vitest';
import { writeFile, readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';

// Mock modules before importing CatalogService
vi.mock('../../src/catalog/SourceParser', () => ({
  SourceParser: vi.fn().mockImplementation(() => ({
    buildFromSource: vi.fn(),
  })),
  lookupComponent: vi.fn(),
}));

vi.mock('../../src/catalog/StorybookFetcher', () => ({
  fetchStorybookIndex: vi.fn(),
  extractUsageExamples: vi.fn(),
}));

vi.mock('../../src/catalog/CacheManager', () => ({
  CacheManager: {
    buildHashManifest: vi.fn(),
    isCacheValid: vi.fn(),
    readManifest: vi.fn(),
    writeManifest: vi.fn(),
  },
}));

vi.mock('fast-glob', () => ({
  default: vi.fn(),
  glob: vi.fn(),
}));

vi.mock('node:fs/promises', () => ({
  writeFile: vi.fn(),
  readFile: vi.fn(),
  mkdir: vi.fn(),
}));

vi.mock('node:fs', () => ({
  existsSync: vi.fn(),
}));

import { CatalogService } from '../../src/catalog/CatalogService';
import { SourceParser } from '../../src/catalog/SourceParser';
import { fetchStorybookIndex, extractUsageExamples } from '../../src/catalog/StorybookFetcher';
import { CacheManager } from '../../src/catalog/CacheManager';
import fg from 'fast-glob';

const mockWriteFile = writeFile as MockedFunction<typeof writeFile>;
const mockReadFile = readFile as MockedFunction<typeof readFile>;
const mockExistsSync = existsSync as MockedFunction<typeof existsSync>;
const mockFetchStorybookIndex = fetchStorybookIndex as MockedFunction<typeof fetchStorybookIndex>;
const mockExtractUsageExamples = extractUsageExamples as MockedFunction<typeof extractUsageExamples>;
const mockFg = fg as unknown as MockedFunction<(patterns: string[], options?: object) => Promise<string[]>>;

const SAMPLE_REGISTRY = {
  version: '1',
  builtAt: new Date().toISOString(),
  components: {
    Button: {
      name: 'Button',
      filePath: '/repo/packages/ui/src/Button.tsx',
      props: [{ name: 'label', type: 'string', required: true }],
      usageExamples: [],
      tags: [],
    },
  },
};

describe('CatalogService.build()', () => {
  let service: CatalogService;
  let mockSourceParserInstance: { buildFromSource: MockedFunction<() => typeof SAMPLE_REGISTRY> };

  beforeEach(() => {
    vi.clearAllMocks();
    service = new CatalogService();

    // Set up mock source parser instance
    mockSourceParserInstance = {
      buildFromSource: vi.fn().mockReturnValue(SAMPLE_REGISTRY),
    };
    (SourceParser as unknown as MockedFunction<() => typeof mockSourceParserInstance>).mockImplementation(
      () => mockSourceParserInstance
    );

    // Default: fast-glob returns a list of files
    mockFg.mockResolvedValue(['/repo/packages/ui/src/Button.tsx']);

    // Default: no cache manifest
    (CacheManager.readManifest as MockedFunction<typeof CacheManager.readManifest>).mockResolvedValue(null);
    (CacheManager.buildHashManifest as MockedFunction<typeof CacheManager.buildHashManifest>).mockReturnValue({
      '/repo/packages/ui/src/Button.tsx': 'abc123',
    });
    (CacheManager.writeManifest as MockedFunction<typeof CacheManager.writeManifest>).mockResolvedValue(undefined);

    // Default: writeFile succeeds
    mockWriteFile.mockResolvedValue(undefined);
    // Default: existsSync returns false (no registry file)
    mockExistsSync.mockReturnValue(false);
  });

  describe('Cache hit path', () => {
    it('does NOT call SourceParser.buildFromSource when cache is valid', async () => {
      // Arrange: valid cache
      (CacheManager.readManifest as MockedFunction<typeof CacheManager.readManifest>).mockResolvedValue({
        '/repo/packages/ui/src/Button.tsx': 'abc123',
      });
      (CacheManager.isCacheValid as MockedFunction<typeof CacheManager.isCacheValid>).mockReturnValue(true);
      // Registry file exists
      mockExistsSync.mockReturnValue(true);
      mockReadFile.mockResolvedValue(JSON.stringify(SAMPLE_REGISTRY) as unknown as Buffer);

      // Act
      await service.build({ monorepoRoot: '/repo' });

      // Assert
      expect(mockSourceParserInstance.buildFromSource).not.toHaveBeenCalled();
    });

    it('logs "Cache hit — skipping re-parse" when cache is valid', async () => {
      const consoleSpy = vi.spyOn(console, 'log').mockImplementation(() => {});

      (CacheManager.readManifest as MockedFunction<typeof CacheManager.readManifest>).mockResolvedValue({
        '/repo/packages/ui/src/Button.tsx': 'abc123',
      });
      (CacheManager.isCacheValid as MockedFunction<typeof CacheManager.isCacheValid>).mockReturnValue(true);
      mockExistsSync.mockReturnValue(true);
      mockReadFile.mockResolvedValue(JSON.stringify(SAMPLE_REGISTRY) as unknown as Buffer);

      await service.build({ monorepoRoot: '/repo' });

      expect(consoleSpy).toHaveBeenCalledWith(expect.stringContaining('Cache hit'));
      consoleSpy.mockRestore();
    });
  });

  describe('Cache miss path', () => {
    it('calls SourceParser.buildFromSource when no cache manifest exists', async () => {
      (CacheManager.readManifest as MockedFunction<typeof CacheManager.readManifest>).mockResolvedValue(null);

      await service.build({ monorepoRoot: '/repo' });

      expect(mockSourceParserInstance.buildFromSource).toHaveBeenCalledOnce();
    });

    it('calls SourceParser.buildFromSource when cache is invalid', async () => {
      (CacheManager.readManifest as MockedFunction<typeof CacheManager.readManifest>).mockResolvedValue({
        '/repo/packages/ui/src/Button.tsx': 'old-hash',
      });
      (CacheManager.isCacheValid as MockedFunction<typeof CacheManager.isCacheValid>).mockReturnValue(false);

      await service.build({ monorepoRoot: '/repo' });

      expect(mockSourceParserInstance.buildFromSource).toHaveBeenCalledOnce();
    });

    it('writes new manifest after cache miss parse', async () => {
      (CacheManager.readManifest as MockedFunction<typeof CacheManager.readManifest>).mockResolvedValue(null);

      await service.build({ monorepoRoot: '/repo' });

      expect(CacheManager.writeManifest).toHaveBeenCalledOnce();
    });
  });

  describe('Storybook enrichment', () => {
    it('merges usage examples when fetchStorybookIndex returns a valid index', async () => {
      const storybookIndex = {
        v: 3,
        stories: {
          'button--primary': {
            id: 'button--primary',
            title: 'Button',
            name: 'Primary',
            importPath: './Button.stories.tsx',
            type: 'story' as const,
            args: { label: 'Click me', disabled: false },
          },
        },
      };
      mockFetchStorybookIndex.mockResolvedValue(storybookIndex);
      mockExtractUsageExamples.mockReturnValue([
        { storyName: 'Primary', args: { label: 'Click me', disabled: false }, source: 'storybook' },
      ]);

      const result = await service.build({
        monorepoRoot: '/repo',
        storybookUrl: 'http://localhost:6006',
      });

      expect(mockFetchStorybookIndex).toHaveBeenCalledWith('http://localhost:6006');
      expect(result.components['Button'].usageExamples).toHaveLength(1);
      expect(result.components['Button'].usageExamples[0].storyName).toBe('Primary');
    });

    it('resolves without throwing when fetchStorybookIndex returns null', async () => {
      mockFetchStorybookIndex.mockResolvedValue(null);

      await expect(
        service.build({ monorepoRoot: '/repo', storybookUrl: 'http://unreachable:9999' })
      ).resolves.toBeDefined();
    });

    it('logs fallback warning when fetchStorybookIndex returns null', async () => {
      const consoleSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
      mockFetchStorybookIndex.mockResolvedValue(null);

      await service.build({ monorepoRoot: '/repo', storybookUrl: 'http://unreachable:9999' });

      expect(consoleSpy).toHaveBeenCalledWith(expect.stringContaining('Storybook unreachable'));
      consoleSpy.mockRestore();
    });

    it('skips Storybook fetch entirely when storybookUrl is not provided', async () => {
      await service.build({ monorepoRoot: '/repo' });

      expect(mockFetchStorybookIndex).not.toHaveBeenCalled();
    });
  });

  describe('Registry output', () => {
    it('writes registry JSON to disk after build', async () => {
      await service.build({ monorepoRoot: '/repo' });

      expect(mockWriteFile).toHaveBeenCalledOnce();
    });

    it('uses default registryOutputPath when not specified', async () => {
      await service.build({ monorepoRoot: '/repo' });

      const callArgs = mockWriteFile.mock.calls[0];
      expect(callArgs[0]).toContain('catalog-registry.json');
    });

    it('uses custom registryOutputPath when specified', async () => {
      await service.build({ monorepoRoot: '/repo', registryOutputPath: '/custom/output.json' });

      const callArgs = mockWriteFile.mock.calls[0];
      expect(callArgs[0]).toContain('/custom/output.json');
    });
  });
});
