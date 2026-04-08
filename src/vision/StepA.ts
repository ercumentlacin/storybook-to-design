import Anthropic from '@anthropic-ai/sdk';
import { StepAOutputSchema, StepAOutput } from './schema';

const STEP_A_PROMPT_VERSION = 'step-a-v1';

const stepAJsonSchema = {
  type: 'object',
  properties: {
    regions: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          type: { type: 'string' },
          position: {
            type: 'object',
            properties: {
              x: { type: 'number' },
              y: { type: 'number' },
              width: { type: 'number' },
              height: { type: 'number' },
            },
            required: ['x', 'y', 'width', 'height'],
          },
          visibleText: { type: 'string' },
        },
        required: ['id', 'type', 'position', 'visibleText'],
      },
    },
  },
  required: ['regions'],
};

export async function runStepA(
  imageBuffer: Buffer,
  imageHash: string,
  mediaType: 'image/png' | 'image/jpeg',
): Promise<StepAOutput> {
  const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

  const response = await client.messages.create({
    model: 'claude-sonnet-4-6',
    max_tokens: 4096,
    messages: [
      {
        role: 'user',
        content: [
          {
            type: 'image',
            source: {
              type: 'base64',
              media_type: mediaType,
              data: imageBuffer.toString('base64'),
            },
          },
          {
            type: 'text',
            text: 'Analyze this UI screenshot. For each distinct UI region or component you can see, return its type (button, navbar, card, input, table, image, text block, etc.), approximate position as a percentage of the image dimensions (0–100), and any visible text. Cover every visible element. If you cannot identify the type, use "unknown".',
          },
        ],
      },
    ],
    output_config: {
      format: {
        type: 'json_schema' as const,
        schema: stepAJsonSchema as { [key: string]: unknown },
      },
    },
  });

  const rawText = (response.content[0] as { type: string; text: string }).text;

  console.log(
    JSON.stringify({
      step: 'A',
      imageHash,
      promptVersion: STEP_A_PROMPT_VERSION,
      model: 'claude-sonnet-4-6',
      inputTokens: response.usage.input_tokens,
      outputTokens: response.usage.output_tokens,
      rawResponse: rawText,
      timestamp: new Date().toISOString(),
    }),
  );

  try {
    return StepAOutputSchema.parse(JSON.parse(rawText));
  } catch (err) {
    throw err;
  }
}
