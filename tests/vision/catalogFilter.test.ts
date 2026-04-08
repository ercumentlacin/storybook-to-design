import { describe, it, expect } from 'vitest';
// catalogFilter.ts does not exist yet — this import will fail until implementation exists (RED state)
import { filterCatalog } from '../../src/vision/catalogFilter';
import type { CatalogRegistry, ComponentEntry } from '../../src/types/catalog';
import type { StepAOutput } from '../../src/vision/schema';

const makeRegistry = (names: string[], tagSets: string[][]): CatalogRegistry => ({
  version: '1.0',
  builtAt: new Date().toISOString(),
  components: Object.fromEntries(
    names.map((name, i) => [name, {
      name,
      filePath: `src/${name}.tsx`,
      props: [],
      usageExamples: [],
      tags: tagSets[i] ?? [],
    }])
  ),
});

describe('filterCatalog', () => {
  it('returns at most 30 components', () => {
    const names = Array.from({ length: 50 }, (_, i) => `Comp${i}`);
    const tags = names.map(() => ['button']);
    const registry = makeRegistry(names, tags);
    const stepAOutput: StepAOutput = {
      regions: [{ id: 'r1', type: 'button', position: { x: 0, y: 0, width: 10, height: 5 }, visibleText: '' }],
    };
    const result = filterCatalog(registry, stepAOutput);
    expect(result.length).toBeLessThanOrEqual(30);
  });

  it('selects components whose tags match detected region types', () => {
    const registry = makeRegistry(
      ['Button', 'DataTable', 'Avatar'],
      [['button', 'action'], ['table', 'grid'], ['image', 'avatar']],
    );
    const stepAOutput: StepAOutput = {
      regions: [{ id: 'r1', type: 'button', position: { x: 0, y: 0, width: 10, height: 5 }, visibleText: '' }],
    };
    const result = filterCatalog(registry, stepAOutput);
    const names = result.map((c: ComponentEntry) => c.name);
    expect(names).toContain('Button');
    expect(names).not.toContain('DataTable');
  });

  it('returns empty array when no components match any detected type', () => {
    const registry = makeRegistry(['SpecialWidget'], [['special', 'widget']]);
    const stepAOutput: StepAOutput = {
      regions: [{ id: 'r1', type: 'button', position: { x: 0, y: 0, width: 10, height: 5 }, visibleText: '' }],
    };
    const result = filterCatalog(registry, stepAOutput);
    expect(result).toHaveLength(0);
  });
});
