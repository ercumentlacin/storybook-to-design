import { describe, it, expect } from 'vitest';
import { ZodError } from 'zod';
import {
  PropSchema,
  UsageExampleSchema,
  ComponentEntrySchema,
  CatalogRegistrySchema,
} from '../../src/catalog/schema';
import type { ComponentEntry } from '../../src/types/catalog';

describe('PropSchema', () => {
  it('validates a prop with all fields', () => {
    const result = PropSchema.parse({
      name: 'label',
      type: 'string',
      required: true,
      description: 'The button label',
    });
    expect(result.name).toBe('label');
    expect(result.description).toBe('The button label');
  });

  it('validates a prop without optional description', () => {
    const result = PropSchema.parse({
      name: 'disabled',
      type: 'boolean',
      required: false,
    });
    expect(result.description).toBeUndefined();
  });

  it('throws ZodError when required field is missing', () => {
    expect(() =>
      PropSchema.parse({ name: 'label', required: true })
    ).toThrow(ZodError);
  });
});

describe('UsageExampleSchema', () => {
  it('validates a storybook usage example', () => {
    const result = UsageExampleSchema.parse({
      storyName: 'Primary',
      args: { label: 'Click me', disabled: false },
      source: 'storybook',
    });
    expect(result.storyName).toBe('Primary');
    expect(result.source).toBe('storybook');
  });

  it('validates an inferred usage example', () => {
    const result = UsageExampleSchema.parse({
      storyName: 'Default',
      args: {},
      source: 'inferred',
    });
    expect(result.source).toBe('inferred');
  });

  it('throws ZodError for invalid source enum value', () => {
    expect(() =>
      UsageExampleSchema.parse({
        storyName: 'Test',
        args: {},
        source: 'manual',
      })
    ).toThrow(ZodError);
  });
});

describe('ComponentEntrySchema', () => {
  const validEntry = {
    name: 'Button',
    filePath: 'src/Button.tsx',
    props: [{ name: 'label', type: 'string', required: true }],
    usageExamples: [
      { storyName: 'Primary', args: { label: 'Click' }, source: 'storybook' },
    ],
    tags: ['ui', 'action'],
  };

  it('validates a valid component entry', () => {
    const result = ComponentEntrySchema.parse(validEntry);
    expect(result.name).toBe('Button');
    expect(result.tags).toEqual(['ui', 'action']);
  });

  it('defaults tags to empty array when not provided', () => {
    const { tags: _tags, ...withoutTags } = validEntry;
    const result = ComponentEntrySchema.parse(withoutTags);
    expect(result.tags).toEqual([]);
  });

  it('throws ZodError when name is missing', () => {
    const { name: _name, ...withoutName } = validEntry;
    expect(() => ComponentEntrySchema.parse(withoutName)).toThrow(ZodError);
  });

  it('throws ZodError when filePath is missing', () => {
    const { filePath: _filePath, ...withoutFilePath } = validEntry;
    expect(() => ComponentEntrySchema.parse(withoutFilePath)).toThrow(ZodError);
  });

  it('produces a valid ComponentEntry TypeScript type', () => {
    const entry: ComponentEntry = ComponentEntrySchema.parse(validEntry);
    expect(entry.name).toBe('Button');
  });
});

describe('CatalogRegistrySchema', () => {
  const validRegistry = {
    version: '1.0.0',
    builtAt: '2026-04-07T10:00:00Z',
    components: {
      Button: {
        name: 'Button',
        filePath: 'src/Button.tsx',
        props: [{ name: 'label', type: 'string', required: true }],
        usageExamples: [],
        tags: [],
      },
    },
  };

  it('validates a valid registry', () => {
    const result = CatalogRegistrySchema.parse(validRegistry);
    expect(result.version).toBe('1.0.0');
    expect(result.components['Button'].name).toBe('Button');
  });

  it('throws ZodError when version is missing', () => {
    const { version: _version, ...withoutVersion } = validRegistry;
    expect(() => CatalogRegistrySchema.parse(withoutVersion)).toThrow(ZodError);
  });

  it('throws ZodError when builtAt is missing', () => {
    const { builtAt: _builtAt, ...withoutBuiltAt } = validRegistry;
    expect(() => CatalogRegistrySchema.parse(withoutBuiltAt)).toThrow(ZodError);
  });
});
