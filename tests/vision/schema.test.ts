import { describe, it, expect } from 'vitest';
import { StepAOutputSchema, StepBOutputSchema, UIRegionSchema } from '../../src/vision/schema';

describe('UIRegionSchema', () => {
  it('parses a valid region', () => {
    const valid = { id: 'r1', type: 'button', position: { x: 10, y: 20, width: 80, height: 30 }, visibleText: 'Submit' };
    expect(() => UIRegionSchema.parse(valid)).not.toThrow();
  });
  it('rejects a region missing visibleText', () => {
    const invalid = { id: 'r1', type: 'button', position: { x: 0, y: 0, width: 10, height: 10 } };
    expect(() => UIRegionSchema.parse(invalid)).toThrow();
  });
});

describe('StepAOutputSchema', () => {
  it('parses empty regions array', () => {
    expect(() => StepAOutputSchema.parse({ regions: [] })).not.toThrow();
  });
});

describe('StepBOutputSchema', () => {
  it('parses a matched entry', () => {
    const match = { matched: true, regionId: 'r1', componentName: 'Button', confidence: 0.9 };
    expect(() => StepBOutputSchema.parse({ matches: [match] })).not.toThrow();
  });
  it('parses an unmatched entry', () => {
    const unmatched = { matched: false, regionId: 'r2', reason: 'No suitable component found' };
    expect(() => StepBOutputSchema.parse({ matches: [unmatched] })).not.toThrow();
  });
  it('rejects a match without confidence', () => {
    const bad = { matched: true, regionId: 'r1', componentName: 'Button' };
    expect(() => StepBOutputSchema.parse({ matches: [bad] })).toThrow();
  });
});
