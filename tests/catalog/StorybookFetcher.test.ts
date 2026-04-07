import { describe, it, expect, vi, afterEach } from 'vitest';
import { fetchStorybookIndex, extractUsageExamples } from '../../src/catalog/StorybookFetcher';
import type { StorybookIndex } from '../../src/catalog/StorybookFetcher';

afterEach(() => {
  vi.unstubAllGlobals();
});

function makeResponse(status: number, body: unknown): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: () => Promise.resolve(body),
  } as unknown as Response;
}

describe('fetchStorybookIndex', () => {
  it('returns parsed index.json when /index.json returns 200', async () => {
    const mockIndex: StorybookIndex = {
      v: 4,
      entries: {
        'button--primary': {
          id: 'button--primary',
          title: 'Components/Button',
          name: 'Primary',
          importPath: './src/Button.stories.ts',
          type: 'story',
        },
      },
    };

    const fetchMock = vi.fn().mockResolvedValueOnce(makeResponse(200, mockIndex));
    vi.stubGlobal('fetch', fetchMock);

    const result = await fetchStorybookIndex('http://storybook.example');
    expect(result).toEqual(mockIndex);
    expect(fetchMock).toHaveBeenCalledOnce();
    expect(fetchMock.mock.calls[0][0]).toContain('/index.json');
  });

  it('falls back to /stories.json when /index.json returns non-200', async () => {
    const mockStories: StorybookIndex = {
      v: 3,
      stories: {
        'button--primary': {
          id: 'button--primary',
          title: 'Components/Button',
          name: 'Primary',
          importPath: './src/Button.stories.ts',
          type: 'story',
          args: { label: 'Primary' },
        },
      },
    };

    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(makeResponse(404, {}))
      .mockResolvedValueOnce(makeResponse(200, mockStories));
    vi.stubGlobal('fetch', fetchMock);

    const result = await fetchStorybookIndex('http://storybook.example');
    expect(result).toEqual(mockStories);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock.mock.calls[1][0]).toContain('/stories.json');
  });

  it('returns null when both /index.json and /stories.json return non-200', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(makeResponse(404, {}))
      .mockResolvedValueOnce(makeResponse(404, {}));
    vi.stubGlobal('fetch', fetchMock);

    const result = await fetchStorybookIndex('http://storybook.example');
    expect(result).toBeNull();
  });

  it('returns null when fetch throws (network error)', async () => {
    const fetchMock = vi.fn().mockRejectedValue(new Error('Network error'));
    vi.stubGlobal('fetch', fetchMock);

    const result = await fetchStorybookIndex('http://storybook.example');
    expect(result).toBeNull();
  });

  it('returns null when request times out (AbortError)', async () => {
    const abortError = new DOMException('The operation was aborted', 'AbortError');
    const fetchMock = vi.fn().mockRejectedValue(abortError);
    vi.stubGlobal('fetch', fetchMock);

    const result = await fetchStorybookIndex('http://storybook.example', 100);
    expect(result).toBeNull();
  });

  it('uses custom timeout when provided', async () => {
    const fetchMock = vi.fn().mockRejectedValue(new Error('Network error'));
    vi.stubGlobal('fetch', fetchMock);

    await fetchStorybookIndex('http://storybook.example', 1000);
    expect(fetchMock).toHaveBeenCalled();
  });
});

describe('extractUsageExamples', () => {
  it('returns usage examples for matching component entries with args (v3 stories.json)', () => {
    const index: StorybookIndex = {
      v: 3,
      stories: {
        'button--primary': {
          id: 'button--primary',
          title: 'Components/Button',
          name: 'Primary',
          importPath: './src/Button.stories.ts',
          type: 'story',
          args: { label: 'Primary', disabled: false },
        },
        'button--disabled': {
          id: 'button--disabled',
          title: 'Components/Button',
          name: 'Disabled',
          importPath: './src/Button.stories.ts',
          type: 'story',
          args: { label: 'Disabled', disabled: true },
        },
        'card--default': {
          id: 'card--default',
          title: 'Components/Card',
          name: 'Default',
          importPath: './src/Card.stories.ts',
          type: 'story',
          args: { title: 'Hello' },
        },
      },
    };

    const examples = extractUsageExamples(index, 'Button');
    expect(examples).toHaveLength(2);
    expect(examples[0]).toMatchObject({
      storyName: 'Primary',
      args: { label: 'Primary', disabled: false },
      source: 'storybook',
    });
    expect(examples[1]).toMatchObject({
      storyName: 'Disabled',
      args: { label: 'Disabled', disabled: true },
      source: 'storybook',
    });
  });

  it('returns [] for v4 index.json entries without args', () => {
    const index: StorybookIndex = {
      v: 4,
      entries: {
        'button--primary': {
          id: 'button--primary',
          title: 'Components/Button',
          name: 'Primary',
          importPath: './src/Button.stories.ts',
          type: 'story',
          // no args — v4 index.json does not include args
        },
      },
    };

    const examples = extractUsageExamples(index, 'Button');
    expect(examples).toEqual([]);
  });

  it('returns [] when component name does not match any entry', () => {
    const index: StorybookIndex = {
      v: 3,
      stories: {
        'card--default': {
          id: 'card--default',
          title: 'Components/Card',
          name: 'Default',
          importPath: './src/Card.stories.ts',
          type: 'story',
          args: { title: 'Hello' },
        },
      },
    };

    const examples = extractUsageExamples(index, 'Button');
    expect(examples).toEqual([]);
  });

  it('excludes docs entries even when they match component name', () => {
    const index: StorybookIndex = {
      v: 3,
      stories: {
        'button--docs': {
          id: 'button--docs',
          title: 'Components/Button',
          name: 'Docs',
          importPath: './src/Button.stories.ts',
          type: 'docs',
          args: { label: 'Primary' },
        },
      },
    };

    const examples = extractUsageExamples(index, 'Button');
    expect(examples).toEqual([]);
  });

  it('returns [] for empty index', () => {
    const index: StorybookIndex = { v: 4, entries: {} };
    const examples = extractUsageExamples(index, 'Button');
    expect(examples).toEqual([]);
  });
});
