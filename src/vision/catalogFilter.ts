import type { CatalogRegistry, ComponentEntry } from '../types/catalog';
import type { StepAOutput } from './schema';

const COMPONENT_CAP = 30;

const TYPE_HINTS: Record<string, string[]> = {
  button: ['button', 'btn', 'action', 'cta'],
  navbar: ['nav', 'header', 'navigation', 'topbar'],
  card: ['card', 'panel', 'tile', 'item'],
  input: ['input', 'field', 'textfield', 'form'],
  table: ['table', 'grid', 'list', 'data'],
  image: ['image', 'avatar', 'icon', 'media'],
};

function getKeywordsForType(regionType: string): string[] {
  return TYPE_HINTS[regionType] ?? [regionType];
}

function scoreEntry(entry: ComponentEntry, keywords: string[]): number {
  const nameLower = entry.name.toLowerCase();
  const tagsLower = entry.tags.map((t) => t.toLowerCase());
  let score = 0;
  for (const keyword of keywords) {
    if (nameLower.includes(keyword)) {
      score++;
    }
    for (const tag of tagsLower) {
      if (tag.includes(keyword)) {
        score++;
        break; // count once per keyword even if multiple tags match
      }
    }
  }
  return score;
}

export function filterCatalog(
  registry: CatalogRegistry,
  stepAOutput: StepAOutput,
): ComponentEntry[] {
  // Collect all keywords from detected region types
  const allKeywords: string[] = [];
  for (const region of stepAOutput.regions) {
    const keywords = getKeywordsForType(region.type);
    for (const kw of keywords) {
      if (!allKeywords.includes(kw)) {
        allKeywords.push(kw);
      }
    }
  }

  // Score each component entry
  const entries = Object.values(registry.components);
  const scored: Array<{ entry: ComponentEntry; score: number }> = [];

  for (const entry of entries) {
    const score = scoreEntry(entry, allKeywords);
    if (score > 0) {
      scored.push({ entry, score });
    }
  }

  // Sort descending by score and cap at COMPONENT_CAP
  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, COMPONENT_CAP).map((s) => s.entry);
}
