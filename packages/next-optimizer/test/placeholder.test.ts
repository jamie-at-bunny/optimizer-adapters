import { afterEach, describe, expect, test, vi } from 'vitest';

import { createBunnyPlaceholder } from '../src/index.js';

const webp = new Uint8Array([82, 73, 70, 70]);

function image(type = 'image/webp') {
  return vi.fn<typeof fetch>(async () => new Response(webp, { headers: { 'content-type': type } }));
}

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe('createBunnyPlaceholder', () => {
  test("fetches a blurred placeholder for next/image's placeholder and blurDataURL", async () => {
    const fetch = image();
    const placeholder = createBunnyPlaceholder({ domain: 'demo.b-cdn.net', fetch });

    expect(await placeholder('/photos/team.jpg')).toEqual({
      placeholder: 'blur',
      blurDataURL: 'data:image/webp;base64,UklGRg==',
    });
    expect(fetch).toHaveBeenCalledWith(
      'https://demo.b-cdn.net/photos/team.jpg?width=16&blur=5&quality=50&format=webp',
      expect.anything(),
    );
  });

  test('uses the global fetch by default', async () => {
    const fetch = image();
    vi.stubGlobal('fetch', fetch);

    expect(await createBunnyPlaceholder({ domain: 'demo.b-cdn.net' })('/a.jpg')).toHaveProperty('blurDataURL');
    // Next.js can only prerender a cached fetch with Cache Components.
    expect(fetch).toHaveBeenCalledExactlyOnceWith(
      expect.any(String),
      expect.objectContaining({ cache: 'force-cache', signal: expect.any(AbortSignal) }),
    );
  });

  test('a single colour, set per image or for every image', async () => {
    const fetch = image('image/png');
    const placeholder = createBunnyPlaceholder({ domain: 'demo.b-cdn.net', fetch });
    const colors = createBunnyPlaceholder({ domain: 'demo.b-cdn.net', fetch, placeholder: { type: 'color' } });

    expect(await placeholder('/a.jpg', { type: 'color' })).toEqual({
      placeholder: 'blur',
      blurDataURL: 'data:image/png;base64,UklGRg==',
    });
    await colors('/b.jpg');

    expect(fetch.mock.calls.map(([url]) => url)).toEqual([
      'https://demo.b-cdn.net/a.jpg?width=1&height=1&format=png',
      'https://demo.b-cdn.net/b.jpg?width=1&height=1&format=png',
    ]);
  });

  test('keeps global params and the src query, apart from size, quality and format', async () => {
    const fetch = image();
    const placeholder = createBunnyPlaceholder({
      domain: 'demo.b-cdn.net',
      params: { saturation: -100, width: 800, format: 'avif' },
      fetch,
    });

    await placeholder('https://demo.b-cdn.net/a.jpg?aspect_ratio=1:1&quality=90');

    expect(fetch).toHaveBeenCalledWith(
      'https://demo.b-cdn.net/a.jpg?aspect_ratio=1:1&saturation=-100&width=16&blur=5&quality=50&format=webp',
      expect.anything(),
    );
  });

  test('takes a statically imported image', async () => {
    const fetch = image();
    const hero = { src: '/_next/static/media/hero.a1b2c3.jpg', width: 1600, height: 900 };

    await createBunnyPlaceholder({ domain: 'demo.b-cdn.net', fetch })(hero);

    expect(fetch.mock.calls[0][0]).toMatch(/^https:\/\/demo\.b-cdn\.net\/_next\/static\/media\/hero\.a1b2c3\.jpg\?/);
  });

  test('keeps the placeholder Next.js made for a statically imported image, without fetching', async () => {
    const fetch = image();
    const hero = { src: '/_next/static/media/hero.a1b2c3.jpg', blurDataURL: 'data:image/jpeg;base64,AAAA' };

    expect(await createBunnyPlaceholder({ domain: 'demo.b-cdn.net', fetch })(hero)).toEqual({
      placeholder: 'blur',
      blurDataURL: 'data:image/jpeg;base64,AAAA',
    });
    expect(fetch).not.toHaveBeenCalled();
  });

  test('fetches each placeholder once, however often it is asked for', async () => {
    const fetch = image();
    const placeholder = createBunnyPlaceholder({ domain: 'demo.b-cdn.net', fetch });

    await Promise.all([placeholder('/a.jpg'), placeholder('/a.jpg'), placeholder('/a.jpg', { type: 'color' })]);
    await placeholder('/a.jpg');

    expect(fetch).toHaveBeenCalledTimes(2);
  });

  test.each(['https://example.com/a.jpg', '/logo.svg'])(
    'nothing for %s, which Bunny does not optimize, without fetching',
    async (src) => {
      const fetch = image();

      expect(await createBunnyPlaceholder({ domain: 'demo.b-cdn.net', fetch })(src)).toEqual({});
      expect(fetch).not.toHaveBeenCalled();
    },
  );

  test('nothing when the fetch fails', async () => {
    const badGateway: typeof fetch = async () => new Response('Bad gateway', { status: 502 });

    expect(await createBunnyPlaceholder({ domain: 'demo.b-cdn.net', fetch: badGateway })('/a.jpg')).toEqual({});
  });

  test('nothing for local images in next dev, which Bunny cannot reach', async () => {
    vi.stubEnv('NODE_ENV', 'development');
    const fetch = image();
    const placeholder = createBunnyPlaceholder({ domain: 'demo.b-cdn.net', fetch });

    expect(await placeholder('/a.jpg')).toEqual({});
    expect(await placeholder('https://demo.b-cdn.net/uploads/a.jpg')).toHaveProperty('placeholder', 'blur');
  });

  test('remembers a failed fetch for a while, so a slow Pull Zone only costs one timeout per image', async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async () => new Response('Bad gateway', { status: 502 }));
    const placeholder = createBunnyPlaceholder({ domain: 'demo.b-cdn.net', fetch });

    await placeholder('/a.jpg');
    await placeholder('/a.jpg');

    expect(fetch).toHaveBeenCalledOnce();
  });
});
