import type { UsageExample } from '../types/catalog';

export interface StorybookEntry {
  id: string;
  title: string;
  name: string;
  importPath: string;
  type: 'story' | 'docs';
  args?: Record<string, unknown>;
}

export interface StorybookIndex {
  v: number;
  entries?: Record<string, StorybookEntry>; // v4+ index.json
  stories?: Record<string, StorybookEntry>; // v3 stories.json
}

export async function fetchStorybookIndex(
  storybookUrl: string,
  timeoutMs = 5000
): Promise<StorybookIndex | null> {
  const baseUrl = storybookUrl.replace(/\/$/, '');

  // Try /index.json first (v4+), then fall back to /stories.json (v3)
  for (const endpoint of ['/index.json', '/stories.json']) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const response = await fetch(`${baseUrl}${endpoint}`, {
        signal: controller.signal,
      });

      if (response.ok) {
        const data = await response.json() as StorybookIndex;
        return data;
      }
      // Non-200 on this endpoint — continue to next
    } catch {
      // Network error or abort — return null immediately
      return null;
    } finally {
      clearTimeout(timer);
    }
  }

  // Both endpoints returned non-200
  return null;
}

export function extractUsageExamples(
  index: StorybookIndex,
  componentName: string
): UsageExample[] {
  const entriesMap = index.entries ?? index.stories ?? {};
  const results: UsageExample[] = [];

  for (const entry of Object.values(entriesMap)) {
    // Only process story type (not docs)
    if (entry.type !== 'story') {
      continue;
    }

    // Match entries whose title ends with the component name
    // e.g., "Components/Button" matches componentName "Button"
    const titleParts = entry.title.split('/');
    const lastPart = titleParts[titleParts.length - 1];
    if (lastPart !== componentName) {
      continue;
    }

    // Only include if args are present (v4 index.json doesn't include args)
    if (entry.args === undefined) {
      continue;
    }

    results.push({
      storyName: entry.name,
      args: entry.args,
      source: 'storybook',
    });
  }

  return results;
}
