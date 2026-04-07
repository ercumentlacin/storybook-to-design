import { createHash } from 'node:crypto';
import { readFileSync, existsSync } from 'node:fs';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { dirname } from 'node:path';

export class CacheManager {
  /**
   * Builds a record mapping each file path to its SHA-256 hash.
   * Uses synchronous I/O — files are small and this is a one-time check per run.
   */
  static buildHashManifest(filePaths: string[]): Record<string, string> {
    const manifest: Record<string, string> = {};

    for (const filePath of filePaths) {
      const content = readFileSync(filePath);
      const hash = createHash('sha256').update(content).digest('hex');
      manifest[filePath] = hash;
    }

    return manifest;
  }

  /**
   * Returns true when all file hashes match the manifest.
   * Returns false when any file's hash differs, or when a file in filePaths
   * does not appear in the manifest (new file added since last run).
   */
  static isCacheValid(
    filePaths: string[],
    manifest: Record<string, string>
  ): boolean {
    const currentManifest = CacheManager.buildHashManifest(filePaths);

    for (const filePath of filePaths) {
      if (!(filePath in manifest)) {
        // New file not in manifest
        return false;
      }
      if (currentManifest[filePath] !== manifest[filePath]) {
        // Hash differs
        return false;
      }
    }

    return true;
  }

  /**
   * Reads a manifest file from disk. Returns null if the file does not exist.
   */
  static async readManifest(
    manifestPath: string
  ): Promise<Record<string, string> | null> {
    if (!existsSync(manifestPath)) {
      return null;
    }

    const content = await readFile(manifestPath, 'utf-8');
    return JSON.parse(content) as Record<string, string>;
  }

  /**
   * Writes a manifest to disk as JSON.
   * Auto-creates the parent directory if it does not exist.
   */
  static async writeManifest(
    manifestPath: string,
    manifest: Record<string, string>
  ): Promise<void> {
    const dir = dirname(manifestPath);
    await mkdir(dir, { recursive: true });
    await writeFile(manifestPath, JSON.stringify(manifest, null, 2), 'utf-8');
  }
}
