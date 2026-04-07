import { describe, it, expect } from 'vitest';
import * as os from 'node:os';
import * as path from 'node:path';
import * as fs from 'node:fs';
import { CacheManager } from '../../src/catalog/CacheManager';

function createTempFile(content: string): string {
  const tmpDir = os.tmpdir();
  const filePath = path.join(tmpDir, `cache-test-${Date.now()}-${Math.random().toString(36).slice(2)}.txt`);
  fs.writeFileSync(filePath, content);
  return filePath;
}

function cleanupFiles(files: string[]): void {
  for (const f of files) {
    try {
      fs.unlinkSync(f);
    } catch {
      // ignore
    }
  }
}

describe('CacheManager.buildHashManifest', () => {
  it('returns a record mapping each file path to its SHA-256 hash', () => {
    const file1 = createTempFile('hello');
    const file2 = createTempFile('world');

    try {
      const manifest = CacheManager.buildHashManifest([file1, file2]);
      expect(manifest).toHaveProperty(file1);
      expect(manifest).toHaveProperty(file2);
      expect(typeof manifest[file1]).toBe('string');
      expect(typeof manifest[file2]).toBe('string');
      // SHA-256 hex is 64 chars
      expect(manifest[file1]).toHaveLength(64);
      expect(manifest[file2]).toHaveLength(64);
    } finally {
      cleanupFiles([file1, file2]);
    }
  });

  it('produces deterministic hashes for the same content', () => {
    const file1 = createTempFile('same content');
    const file2 = createTempFile('same content');

    try {
      const manifest = CacheManager.buildHashManifest([file1, file2]);
      // Same content → same hash
      expect(manifest[file1]).toBe(manifest[file2]);
    } finally {
      cleanupFiles([file1, file2]);
    }
  });

  it('produces different hashes for different content', () => {
    const file1 = createTempFile('content A');
    const file2 = createTempFile('content B');

    try {
      const manifest = CacheManager.buildHashManifest([file1, file2]);
      expect(manifest[file1]).not.toBe(manifest[file2]);
    } finally {
      cleanupFiles([file1, file2]);
    }
  });

  it('returns empty record for empty input', () => {
    const manifest = CacheManager.buildHashManifest([]);
    expect(manifest).toEqual({});
  });
});

describe('CacheManager.isCacheValid', () => {
  it('returns true when all file hashes match the manifest', () => {
    const file1 = createTempFile('content A');
    const file2 = createTempFile('content B');

    try {
      const manifest = CacheManager.buildHashManifest([file1, file2]);
      const valid = CacheManager.isCacheValid([file1, file2], manifest);
      expect(valid).toBe(true);
    } finally {
      cleanupFiles([file1, file2]);
    }
  });

  it('returns false when a file content has changed', () => {
    const file1 = createTempFile('original content');

    try {
      const manifest = CacheManager.buildHashManifest([file1]);
      // Modify the file
      fs.writeFileSync(file1, 'modified content');
      const valid = CacheManager.isCacheValid([file1], manifest);
      expect(valid).toBe(false);
    } finally {
      cleanupFiles([file1]);
    }
  });

  it('returns false when a new file is not in the manifest', () => {
    const file1 = createTempFile('content A');
    const file2 = createTempFile('content B');

    try {
      // Only build manifest with file1
      const manifest = CacheManager.buildHashManifest([file1]);
      // Validate with both file1 and file2
      const valid = CacheManager.isCacheValid([file1, file2], manifest);
      expect(valid).toBe(false);
    } finally {
      cleanupFiles([file1, file2]);
    }
  });

  it('returns true for empty file list with empty manifest', () => {
    const valid = CacheManager.isCacheValid([], {});
    expect(valid).toBe(true);
  });
});

describe('CacheManager.readManifest / writeManifest', () => {
  it('round-trips a manifest through write and read', async () => {
    const tmpDir = os.tmpdir();
    const manifestPath = path.join(tmpDir, `manifest-${Date.now()}.json`);

    try {
      const manifest: Record<string, string> = {
        '/path/to/file.ts': 'abc123hash',
        '/other/file.tsx': 'def456hash',
      };

      await CacheManager.writeManifest(manifestPath, manifest);
      const result = await CacheManager.readManifest(manifestPath);
      expect(result).toEqual(manifest);
    } finally {
      try {
        fs.unlinkSync(manifestPath);
      } catch {
        // ignore
      }
    }
  });

  it('returns null when manifest file does not exist', async () => {
    const result = await CacheManager.readManifest('/nonexistent/path/manifest.json');
    expect(result).toBeNull();
  });

  it('auto-creates parent directory when writing manifest', async () => {
    const tmpDir = os.tmpdir();
    const nestedPath = path.join(tmpDir, `nested-${Date.now()}`, 'deep', 'manifest.json');

    try {
      const manifest: Record<string, string> = { '/file.ts': 'hash' };
      await CacheManager.writeManifest(nestedPath, manifest);
      expect(fs.existsSync(nestedPath)).toBe(true);
    } finally {
      try {
        fs.unlinkSync(nestedPath);
      } catch {
        // ignore
      }
    }
  });
});
