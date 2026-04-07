export type { PropSchema, UsageExampleSchema, ComponentEntrySchema, CatalogRegistrySchema } from '../catalog/schema';
import { z } from 'zod';
import { ComponentEntrySchema, CatalogRegistrySchema, PropSchema, UsageExampleSchema } from '../catalog/schema';
export type Prop = z.infer<typeof PropSchema>;
export type UsageExample = z.infer<typeof UsageExampleSchema>;
export type ComponentEntry = z.infer<typeof ComponentEntrySchema>;
export type CatalogRegistry = z.infer<typeof CatalogRegistrySchema>;
