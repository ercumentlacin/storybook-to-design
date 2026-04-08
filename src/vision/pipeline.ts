import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { runStepA } from './StepA';
import { filterCatalog } from './catalogFilter';
import { runStepB } from './StepB';
import { StepBOutput } from './schema';
import { CatalogRegistry } from '../types/catalog';

function detectMediaType(path: string): 'image/png' | 'image/jpeg' {
  return path.toLowerCase().endsWith('.png') ? 'image/png' : 'image/jpeg';
}

export async function runPipeline(
  imagePath: string,
  registry: CatalogRegistry,
): Promise<StepBOutput> {
  const imageBuffer = await readFile(imagePath);
  const imageHash = createHash('sha256').update(imageBuffer).digest('hex');

  const mediaType = detectMediaType(imagePath);
  const stepAResult = await runStepA(imageBuffer, imageHash, mediaType);

  const catalogSubset = filterCatalog(registry, stepAResult);

  const stepBResult = await runStepB(stepAResult.regions, catalogSubset, imageHash);

  const stepAIds = new Set(stepAResult.regions.map((r) => r.id));
  const stepBIds = new Set(stepBResult.matches.map((m) => m.regionId));
  const missing = [...stepAIds].filter((id) => !stepBIds.has(id));
  if (missing.length > 0) {
    throw new Error(
      `Region integrity check failed: Step B did not account for region IDs: ${missing.join(', ')}`,
    );
  }

  return stepBResult;
}
