import { describe, it, expect, vi, beforeEach } from 'vitest';
import { StepAOutputSchema } from '../../src/vision/schema';

vi.mock('@anthropic-ai/sdk', () => {
  const mockCreate = vi.fn();
  return {
    default: vi.fn().mockImplementation(() => ({
      messages: { create: mockCreate },
    })),
    __mockCreate: mockCreate,
  };
});

// Import after mock
const { runStepA } = await import('../../src/vision/StepA');
import Anthropic from '@anthropic-ai/sdk';

const mockCreate = (Anthropic as any).__mockCreate ?? (new (Anthropic as any)()).messages.create;

describe('runStepA', () => {
  beforeEach(() => { vi.clearAllMocks(); });

  it('returns parsed StepAOutput for a valid Claude response (ANLZ-01)', async () => {
    const fakeResponse = {
      regions: [
        { id: 'r1', type: 'button', position: { x: 10, y: 20, width: 80, height: 30 }, visibleText: 'Save' },
      ],
    };
    mockCreate.mockResolvedValue({
      content: [{ type: 'text', text: JSON.stringify(fakeResponse) }],
      usage: { input_tokens: 100, output_tokens: 50 },
    });
    const buffer = Buffer.from('fake-png-bytes');
    const result = await runStepA(buffer, 'abc123', 'image/png');
    expect(result.regions).toHaveLength(1);
    expect(result.regions[0].type).toBe('button');
  });

  it('captures visibleText from each region (ANLZ-02)', async () => {
    const fakeResponse = {
      regions: [
        { id: 'r1', type: 'input', position: { x: 0, y: 0, width: 50, height: 20 }, visibleText: 'Email address' },
      ],
    };
    mockCreate.mockResolvedValue({
      content: [{ type: 'text', text: JSON.stringify(fakeResponse) }],
      usage: { input_tokens: 100, output_tokens: 50 },
    });
    const result = await runStepA(Buffer.from('x'), 'hash1', 'image/png');
    expect(result.regions[0].visibleText).toBe('Email address');
  });

  it('logs imageHash and promptVersion to stdout', async () => {
    const fakeResponse = { regions: [] };
    mockCreate.mockResolvedValue({
      content: [{ type: 'text', text: JSON.stringify(fakeResponse) }],
      usage: { input_tokens: 10, output_tokens: 5 },
    });
    const spy = vi.spyOn(console, 'log');
    await runStepA(Buffer.from('x'), 'testhash', 'image/png');
    const loggedStr = spy.mock.calls.map(c => c[0]).join('');
    expect(loggedStr).toContain('testhash');
    expect(loggedStr).toContain('step-a-v1');
  });
});
