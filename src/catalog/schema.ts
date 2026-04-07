import { z } from 'zod';

export const PropSchema = z.object({
  name: z.string(),
  type: z.string(),
  required: z.boolean(),
  description: z.string().optional(),
});

export const UsageExampleSchema = z.object({
  storyName: z.string(),
  args: z.record(z.string(), z.unknown()),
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
  components: z.record(z.string(), ComponentEntrySchema),
});
