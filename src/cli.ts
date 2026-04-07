import { CatalogService } from './catalog/CatalogService';

function printUsage(): void {
  console.error(
    'Usage: node dist/cli.js <monorepoRoot> [--storybook-url <url>] [--output <path>] [--glob <pattern>]'
  );
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);

  if (args.length === 0) {
    printUsage();
    process.exit(1);
  }

  // First positional arg is monorepoRoot
  const monorepoRoot = args[0];

  // Parse flags
  let storybookUrl: string | undefined;
  let outputPath = 'catalog-registry.json';
  let globPatterns: string[] | undefined;

  for (let i = 1; i < args.length; i++) {
    if (args[i] === '--storybook-url' && i + 1 < args.length) {
      storybookUrl = args[++i];
    } else if (args[i] === '--output' && i + 1 < args.length) {
      outputPath = args[++i];
    } else if (args[i] === '--glob' && i + 1 < args.length) {
      globPatterns = args[++i].split(',');
    }
  }

  const service = new CatalogService();
  const registry = await service.build({
    monorepoRoot,
    storybookUrl,
    registryOutputPath: outputPath,
    ...(globPatterns ? { globPatterns } : {}),
  });

  const count = Object.keys(registry.components).length;
  console.log(`Catalog built: ${count} components written to ${outputPath}`);
}

main().catch((err: unknown) => {
  console.error('Catalog build failed:', err);
  process.exit(1);
});
