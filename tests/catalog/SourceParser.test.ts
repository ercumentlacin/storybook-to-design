import { describe, it, expect } from 'vitest';
import { SourceParser, lookupComponent } from '../../src/catalog/SourceParser';
import { CatalogRegistrySchema } from '../../src/catalog/schema';

const FIXTURE_GLOB = 'tests/fixtures/simple-component/**/*.tsx';

describe('SourceParser — CAT-01: component discovery', () => {
  it('returns a registry containing Button and Card from fixtures', () => {
    const parser = new SourceParser();
    const registry = parser.buildFromSource([FIXTURE_GLOB]);

    expect(registry.components['Button']).toBeDefined();
    expect(registry.components['Card']).toBeDefined();
  });

  it('registry passes CatalogRegistrySchema.parse() without throwing', () => {
    const parser = new SourceParser();
    const registry = parser.buildFromSource([FIXTURE_GLOB]);

    expect(() => CatalogRegistrySchema.parse(registry)).not.toThrow();
  });

  it('excludes components whose names do not start with an uppercase letter', () => {
    const parser = new SourceParser();
    const registry = parser.buildFromSource([FIXTURE_GLOB]);

    const names = Object.keys(registry.components);
    for (const name of names) {
      expect(name[0]).toMatch(/[A-Z]/);
    }
  });

  it('excludes files from node_modules when negation glob is used', () => {
    const parser = new SourceParser();
    const registry = parser.buildFromSource([FIXTURE_GLOB, '!**/node_modules/**']);

    const filePaths = Object.values(registry.components).map((c) => c.filePath);
    for (const fp of filePaths) {
      expect(fp).not.toContain('node_modules');
    }
  });
});

describe('SourceParser — CAT-03: props extraction', () => {
  it('Button has label prop with required: true', () => {
    const parser = new SourceParser();
    const registry = parser.buildFromSource([FIXTURE_GLOB]);

    const button = registry.components['Button'];
    expect(button).toBeDefined();
    const labelProp = button.props.find((p) => p.name === 'label');
    expect(labelProp).toBeDefined();
    expect(labelProp!.required).toBe(true);
  });

  it('Button has disabled prop with required: false', () => {
    const parser = new SourceParser();
    const registry = parser.buildFromSource([FIXTURE_GLOB]);

    const button = registry.components['Button'];
    const disabledProp = button.props.find((p) => p.name === 'disabled');
    expect(disabledProp).toBeDefined();
    expect(disabledProp!.required).toBe(false);
  });

  it('Card has title prop with required: true', () => {
    const parser = new SourceParser();
    const registry = parser.buildFromSource([FIXTURE_GLOB]);

    const card = registry.components['Card'];
    expect(card).toBeDefined();
    const titleProp = card.props.find((p) => p.name === 'title');
    expect(titleProp).toBeDefined();
    expect(titleProp!.required).toBe(true);
  });

  it('usageExamples defaults to []', () => {
    const parser = new SourceParser();
    const registry = parser.buildFromSource([FIXTURE_GLOB]);

    expect(registry.components['Button'].usageExamples).toEqual([]);
    expect(registry.components['Card'].usageExamples).toEqual([]);
  });
});

describe('lookupComponent', () => {
  it('returns Button ComponentEntry (not undefined)', () => {
    const parser = new SourceParser();
    const registry = parser.buildFromSource([FIXTURE_GLOB]);

    const entry = lookupComponent(registry, 'Button');
    expect(entry).toBeDefined();
    expect(entry!.name).toBe('Button');
  });

  it('returns undefined for a component that does not exist', () => {
    const parser = new SourceParser();
    const registry = parser.buildFromSource([FIXTURE_GLOB]);

    expect(lookupComponent(registry, 'NonExistent')).toBeUndefined();
  });
});

describe('SourceParser — forwardRef and memo detection', () => {
  it('detects FancyInput wrapped in React.forwardRef', () => {
    const parser = new SourceParser();
    const registry = parser.buildFromSource([FIXTURE_GLOB]);

    expect(registry.components['FancyInput']).toBeDefined();
  });

  it('detects MemoCard wrapped in React.memo', () => {
    const parser = new SourceParser();
    const registry = parser.buildFromSource([FIXTURE_GLOB]);

    expect(registry.components['MemoCard']).toBeDefined();
  });

  it('FancyInput has value prop with required: true', () => {
    const parser = new SourceParser();
    const registry = parser.buildFromSource([FIXTURE_GLOB]);

    const fancyInput = registry.components['FancyInput'];
    expect(fancyInput).toBeDefined();
    const valueProp = fancyInput.props.find((p) => p.name === 'value');
    expect(valueProp).toBeDefined();
    expect(valueProp!.required).toBe(true);
  });
});
