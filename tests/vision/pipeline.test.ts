import { describe, it, expect, vi } from 'vitest';

vi.mock('../../src/vision/StepA', () => ({
  runStepA: vi.fn(),
}));
vi.mock('../../src/vision/StepB', () => ({
  runStepB: vi.fn(),
}));
vi.mock('../../src/vision/catalogFilter', () => ({
  filterCatalog: vi.fn(),
}));
vi.mock('node:fs/promises', () => ({
  readFile: vi.fn(),
}));

// pipeline.ts does not exist yet — this import will fail until implementation exists (RED state)
import { runPipeline } from '../../src/vision/pipeline';
import { runStepA } from '../../src/vision/StepA';
import { runStepB } from '../../src/vision/StepB';
import { filterCatalog } from '../../src/vision/catalogFilter';
import { readFile } from 'node:fs/promises';
import type { CatalogRegistry } from '../../src/types/catalog';

const mockRegistry: CatalogRegistry = {
  version: '1.0',
  builtAt: new Date().toISOString(),
  components: {
    Button: { name: 'Button', filePath: 'src/Button.tsx', props: [], usageExamples: [], tags: ['button'] },
  },
};

describe('runPipeline', () => {
  it('calls StepA then StepB with filtered catalog subset', async () => {
    const fakeBuffer = Buffer.from('png-bytes');
    vi.mocked(readFile).mockResolvedValue(fakeBuffer);
    const stepAResult = {
      regions: [{ id: 'r1', type: 'button', position: { x: 0, y: 0, width: 10, height: 5 }, visibleText: 'OK' }],
    };
    vi.mocked(runStepA).mockResolvedValue(stepAResult);
    vi.mocked(filterCatalog).mockReturnValue([mockRegistry.components.Button]);
    const stepBResult = {
      matches: [{ matched: true as const, regionId: 'r1', componentName: 'Button', confidence: 0.9 }],
    };
    vi.mocked(runStepB).mockResolvedValue(stepBResult);

    const result = await runPipeline('/tmp/test.png', mockRegistry);
    expect(runStepA).toHaveBeenCalled();
    expect(filterCatalog).toHaveBeenCalledWith(mockRegistry, stepAResult);
    expect(runStepB).toHaveBeenCalled();
    expect(result.matches).toHaveLength(1);
  });

  it('throws when StepB returns fewer matches than Step A regions (integrity check)', async () => {
    const fakeBuffer = Buffer.from('png-bytes');
    vi.mocked(readFile).mockResolvedValue(fakeBuffer);
    const stepAResult = {
      regions: [
        { id: 'r1', type: 'button', position: { x: 0, y: 0, width: 10, height: 5 }, visibleText: '' },
        { id: 'r2', type: 'card', position: { x: 0, y: 50, width: 10, height: 5 }, visibleText: '' },
      ],
    };
    vi.mocked(runStepA).mockResolvedValue(stepAResult);
    vi.mocked(filterCatalog).mockReturnValue([]);
    // Step B drops r2 — only one match returned
    vi.mocked(runStepB).mockResolvedValue({
      matches: [{ matched: true as const, regionId: 'r1', componentName: 'Button', confidence: 0.9 }],
    });

    await expect(runPipeline('/tmp/test.png', mockRegistry)).rejects.toThrow(/region.*integrity/i);
  });
});
