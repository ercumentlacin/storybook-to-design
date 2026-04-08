import Anthropic from '@anthropic-ai/sdk';
import { StepBOutputSchema, StepBOutput, UIRegion } from './schema';
import { ComponentEntry } from '../types/catalog';

const STEP_B_PROMPT_VERSION = 'step-b-v1';

const stepBJsonSchema = {
  type: 'object',
  properties: {
    matches: {
      type: 'array',
      items: {
        oneOf: [
          {
            type: 'object',
            properties: {
              matched: { type: 'boolean', enum: [true] },
              regionId: { type: 'string' },
              componentName: { type: 'string' },
              confidence: { type: 'number', minimum: 0, maximum: 1 },
              propsHint: { type: 'object' },
            },
            required: ['matched', 'regionId', 'componentName', 'confidence'],
          },
          {
            type: 'object',
            properties: {
              matched: { type: 'boolean', enum: [false] },
              regionId: { type: 'string' },
              reason: { type: 'string' },
            },
            required: ['matched', 'regionId', 'reason'],
          },
        ],
      },
    },
  },
  required: ['matches'],
};

function serializeCatalog(catalogSubset: ComponentEntry[]): string {
  const lines = catalogSubset.map((entry) => {
    const tagsStr = entry.tags && entry.tags.length > 0 ? `tags: ${entry.tags.join(', ')}` : '';
    const example =
      entry.usageExamples && entry.usageExamples.length > 0
        ? ` | example: ${entry.usageExamples[0]}`
        : '';
    const tagsPart = tagsStr ? ` (${tagsStr})` : '';
    return `- ${entry.name}${tagsPart}${example}`;
  });
  return `Available components:\n${lines.join('\n')}`;
}

export async function runStepB(
  regions: UIRegion[],
  catalogSubset: ComponentEntry[],
  imageHash: string,
): Promise<StepBOutput> {
  const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

  const catalogText = serializeCatalog(catalogSubset);
  const regionsJson = JSON.stringify(
    regions.map((r) => ({ id: r.id, type: r.type, visibleText: r.visibleText })),
  );

  const prompt = `You are mapping UI regions to React components from a component library. For EVERY region listed, return either a matched component (with confidence 0–1) or an explicit unmatched entry. You MUST include every region ID in your response — do not drop any region.

${catalogText}

Regions to map:
${regionsJson}`;

  const response = await client.messages.create({
    model: 'claude-sonnet-4-6',
    max_tokens: 4096,
    messages: [
      {
        role: 'user',
        content: [{ type: 'text', text: prompt }],
      },
    ],
    output_config: {
      format: {
        type: 'json_schema' as const,
        schema: stepBJsonSchema as { [key: string]: unknown },
      },
    },
  });

  const rawText = (response.content[0] as { type: string; text: string }).text;

  console.log(
    JSON.stringify({
      step: 'B',
      imageHash,
      promptVersion: STEP_B_PROMPT_VERSION,
      model: 'claude-sonnet-4-6',
      inputTokens: response.usage.input_tokens,
      outputTokens: response.usage.output_tokens,
      rawResponse: rawText,
      timestamp: new Date().toISOString(),
    }),
  );

  return StepBOutputSchema.parse(JSON.parse(rawText));
}
