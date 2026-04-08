import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { StepAOutput, ComponentMatch } from '../../src/vision/schema';

vi.mock('@anthropic-ai/sdk', () => {
  const mockCreate = vi.fn();
  return {
    default: vi.fn().mockImplementation(() => ({
      messages: { create: mockCreate },
    })),
    __mockCreate: mockCreate,
  };
});

// StepB.ts does not exist yet — this import will fail until implementation exists (RED state)
import Anthropic from '@anthropic-ai/sdk';
import { runStepB } from '../../src/vision/StepB';

const mockCreate = (Anthropic as any).__mockCreate as ReturnType<typeof vi.fn>;

const regions: StepAOutput['regions'] = [
  { id: 'r1', type: 'button', position: { x: 0, y: 0, width: 10, height: 5 }, visibleText: 'Save' },
  { id: 'r2', type: 'unknown', position: { x: 50, y: 50, width: 10, height: 5 }, visibleText: '' },
];

const catalogSubset = [
  { name: 'Button', filePath: 'src/Button.tsx', props: [], usageExamples: [], tags: ['button', 'action'] },
];

describe('runStepB', () => {
  beforeEach(() => { vi.clearAllMocks(); });

  it('returns a match for each region (MAP-01)', async () => {
    const fakeResponse = {
      matches: [
        { matched: true, regionId: 'r1', componentName: 'Button', confidence: 0.9 },
        { matched: false, regionId: 'r2', reason: 'No match found' },
      ],
    };
    mockCreate.mockResolvedValue({
      content: [{ type: 'text', text: JSON.stringify(fakeResponse) }],
      usage: { input_tokens: 200, output_tokens: 80 },
    });
    const result = await runStepB(regions, catalogSubset, 'hash1');
    expect(result.matches).toHaveLength(2);
  });

  it('includes explicit unmatched entry for unknown region (MAP-02)', async () => {
    const fakeResponse = {
      matches: [
        { matched: true, regionId: 'r1', componentName: 'Button', confidence: 0.85 },
        { matched: false, regionId: 'r2', reason: 'No suitable component for unknown type' },
      ],
    };
    mockCreate.mockResolvedValue({
      content: [{ type: 'text', text: JSON.stringify(fakeResponse) }],
      usage: { input_tokens: 200, output_tokens: 80 },
    });
    const result = await runStepB(regions, catalogSubset, 'hash1');
    const unmatched = result.matches.filter((m: ComponentMatch) => !m.matched);
    expect(unmatched).toHaveLength(1);
    expect(unmatched[0].matched).toBe(false);
    if (!unmatched[0].matched) {
      expect(unmatched[0].reason).toBeTruthy();
    }
  });

  it('logs imageHash and promptVersion to stdout', async () => {
    const fakeResponse = { matches: [
      { matched: true, regionId: 'r1', componentName: 'Button', confidence: 0.9 },
      { matched: false, regionId: 'r2', reason: 'no match' },
    ]};
    mockCreate.mockResolvedValue({
      content: [{ type: 'text', text: JSON.stringify(fakeResponse) }],
      usage: { input_tokens: 200, output_tokens: 80 },
    });
    const spy = vi.spyOn(console, 'log');
    await runStepB(regions, catalogSubset, 'logtest');
    const loggedStr = spy.mock.calls.map(c => c[0]).join('');
    expect(loggedStr).toContain('logtest');
    expect(loggedStr).toContain('step-b-v1');
  });
});
