import { describe, expect, test, vi } from 'vitest';

import {
  createPlaceholderCache,
  fetchPlaceholderDataUrl,
  getPlaceholderParams,
  getPlaceholderUrl,
  MAX_PLACEHOLDER_BYTES,
  toDataUrl,
} from '../src/placeholder.js';

const source = new URL('https://demo.b-cdn.net/a.jpg');

describe('getPlaceholderParams', () => {
  test('defaults to a small, blurred, low quality WebP', () => {
    expect(getPlaceholderParams()).toEqual({ width: 16, blur: 5, quality: 50, format: 'webp' });
  });

  test('takes its own width, blur and quality', () => {
    expect(getPlaceholderParams({ width: 24, blur: 20, quality: 30 })).toEqual({
      width: 24,
      blur: 20,
      quality: 30,
      format: 'webp',
    });
  });

  test.each([
    [{ width: 2 }, { width: 8 }],
    [{ width: 500 }, { width: 64 }],
    [{ width: 20.6 }, { width: 21 }],
    [{ blur: 150 }, { blur: 100 }],
    [{ blur: -1 }, { blur: 0 }],
    [{ quality: 0 }, { quality: 1 }],
  ])('keeps %o in range', (options, expected) => {
    expect(getPlaceholderParams(options)).toMatchObject(expected);
  });

  test('color is a single PNG pixel', () => {
    expect(getPlaceholderParams({ type: 'color' })).toEqual({ width: 1, height: 1, format: 'png' });
  });
});

describe('getPlaceholderUrl', () => {
  test('builds a placeholder URL', () => {
    expect(getPlaceholderUrl(source)).toBe('https://demo.b-cdn.net/a.jpg?width=16&blur=5&quality=50&format=webp');
  });

  test("keeps the image's crop and filters, and replaces its size, quality, blur and format", () => {
    const params = {
      crop: '822,822',
      crop_gravity: 'east',
      width: 400,
      height: 400,
      quality: 80,
      blur: 1,
      upscaling: 'resampling',
      saturation: -100,
      format: 'avif',
    } as const;

    expect(getPlaceholderUrl(source, params)).toBe(
      'https://demo.b-cdn.net/a.jpg?crop=822,822&crop_gravity=east&saturation=-100&width=16&blur=5&quality=50&format=webp',
    );
  });

  test("overrides the size in the image's own query", () => {
    expect(getPlaceholderUrl(new URL('https://demo.b-cdn.net/a.jpg?v=2&width=800'), {}, { type: 'color' })).toBe(
      'https://demo.b-cdn.net/a.jpg?v=2&width=1&height=1&format=png',
    );
  });
});

describe('createPlaceholderCache', () => {
  test('loads each key once, including while the first load is pending', async () => {
    const cached = createPlaceholderCache();
    const load = vi.fn(async () => 'data:image/webp;base64,AAAA');

    const results = await Promise.all([cached('a', load), cached('a', load)]);

    expect(results).toEqual(['data:image/webp;base64,AAAA', 'data:image/webp;base64,AAAA']);
    expect(load).toHaveBeenCalledOnce();
  });

  test('drops the oldest key past its size', async () => {
    const cached = createPlaceholderCache({ max: 2 });
    const load = vi.fn(async () => 'data:image/webp;base64,AAAA');

    for (const key of ['a', 'b', 'c', 'b', 'a']) {
      await cached(key, load);
    }

    expect(load).toHaveBeenCalledTimes(4);
  });

  test('tries a failure again once retryAfter has passed, and keeps successes', async () => {
    vi.useFakeTimers();

    try {
      const cached = createPlaceholderCache({ retryAfter: 1000 });
      const fail = vi.fn(async () => undefined);
      const succeed = vi.fn(async () => 'data:image/webp;base64,AAAA');

      await cached('failed', fail);
      await cached('ok', succeed);
      await cached('failed', fail);
      expect(fail).toHaveBeenCalledOnce();

      vi.advanceTimersByTime(1001);
      await cached('failed', fail);
      await cached('ok', succeed);

      expect(fail).toHaveBeenCalledTimes(2);
      expect(succeed).toHaveBeenCalledOnce();
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('toDataUrl', () => {
  test('base64-encodes every byte value', () => {
    const bytes = Uint8Array.from({ length: 256 }, (_, index) => index);

    const [prefix, base64] = toDataUrl('image/png', bytes).split(',');

    expect(prefix).toBe('data:image/png;base64');
    expect(Uint8Array.from(atob(base64), (char) => char.charCodeAt(0))).toEqual(bytes);
  });
});

describe('fetchPlaceholderDataUrl', () => {
  const webp = new Uint8Array([82, 73, 70, 70, 1, 2, 3]);

  function respond(body: BodyInit | null, init: ResponseInit = {}) {
    return vi.fn<typeof fetch>(async () => new Response(body, init));
  }

  test('returns the image as a data URL', async () => {
    const fetch = respond(webp, { headers: { 'content-type': 'image/webp' } });

    expect(await fetchPlaceholderDataUrl('https://demo.b-cdn.net/a.jpg?width=16', { fetch })).toBe(
      'data:image/webp;base64,UklGRgECAw==',
    );
    expect(fetch).toHaveBeenCalledWith('https://demo.b-cdn.net/a.jpg?width=16', { signal: expect.any(AbortSignal) });
  });

  test('keeps only the media type of the content type', async () => {
    const fetch = respond(webp, { headers: { 'content-type': 'Image/PNG; charset=binary' } });

    expect(await fetchPlaceholderDataUrl('https://demo.b-cdn.net/a.png', { fetch })).toMatch(
      /^data:image\/png;base64,/,
    );
  });

  test.each([
    ['an error status', respond(webp, { status: 404, headers: { 'content-type': 'image/webp' } })],
    ['a page instead of an image', respond('<html></html>', { headers: { 'content-type': 'text/html' } })],
    ['no content type', respond(webp)],
    ['an empty image', respond(new Uint8Array(), { headers: { 'content-type': 'image/webp' } })],
    [
      'an image too big to inline',
      respond(new Uint8Array(MAX_PLACEHOLDER_BYTES + 1), { headers: { 'content-type': 'image/jpeg' } }),
    ],
    [
      'a network error',
      vi.fn<typeof fetch>(async () => {
        throw new TypeError('fetch failed');
      }),
    ],
  ])('returns undefined for %s', async (_, fetch) => {
    expect(await fetchPlaceholderDataUrl('https://demo.b-cdn.net/a.jpg', { fetch })).toBeUndefined();
  });

  test("refuses a content type that isn't a plain image type", async () => {
    const fetch = async () => new Response('a', { headers: { 'content-type': "image/png' onload='alert(1)" } });

    expect(await fetchPlaceholderDataUrl('https://demo.b-cdn.net/a.jpg', { fetch })).toBeUndefined();
  });

  test('stops downloading a response that is too big', async () => {
    const cancel = vi.fn();
    const body = new ReadableStream({ pull: (stream) => stream.enqueue(new Uint8Array(1024)), cancel });
    const fetch = async () => new Response(body, { headers: { 'content-type': 'image/jpeg' } });

    expect(await fetchPlaceholderDataUrl('https://demo.b-cdn.net/a.jpg', { fetch })).toBeUndefined();
    expect(cancel).toHaveBeenCalledOnce();
  });

  test('gives up after the timeout', async () => {
    const hang: typeof fetch = (_, init) =>
      new Promise((_, reject) => init?.signal?.addEventListener('abort', () => reject(init.signal?.reason)));

    expect(await fetchPlaceholderDataUrl('https://demo.b-cdn.net/a.jpg', { fetch: hang, timeout: 10 })).toBeUndefined();
  });
});
