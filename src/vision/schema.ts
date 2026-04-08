import { z } from 'zod';

// Step A — Vision Analysis output

export const UIRegionSchema = z.object({
  id: z.string(),
  type: z.string(),         // e.g. "button", "navbar", "card", "input", "table", "image", "unknown"
  position: z.object({
    x: z.number(),          // left offset as percentage 0–100
    y: z.number(),          // top offset as percentage 0–100
    width: z.number(),
    height: z.number(),
  }),
  visibleText: z.string(),  // empty string if no text in region (ANLZ-02)
});

export const StepAOutputSchema = z.object({
  regions: z.array(UIRegionSchema),
});

// Step B — Component Mapping output

export const ComponentMatchSchema = z.discriminatedUnion('matched', [
  z.object({
    matched: z.literal(true),
    regionId: z.string(),
    componentName: z.string(),
    confidence: z.number().min(0).max(1),
    propsHint: z.record(z.string(), z.unknown()).optional(),
  }),
  z.object({
    matched: z.literal(false),
    regionId: z.string(),
    reason: z.string(),     // human-readable — why no match (MAP-02)
  }),
]);

export const StepBOutputSchema = z.object({
  matches: z.array(ComponentMatchSchema),
});

// Inferred types
export type UIRegion = z.infer<typeof UIRegionSchema>;
export type StepAOutput = z.infer<typeof StepAOutputSchema>;
export type ComponentMatch = z.infer<typeof ComponentMatchSchema>;
export type StepBOutput = z.infer<typeof StepBOutputSchema>;
