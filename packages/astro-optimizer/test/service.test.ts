import { readFile } from 'node:fs/promises';

import type { ExternalImageService, ImageMetadata, ImageTransform } from 'astro';
import { baseService } from 'astro/assets';
import { afterEach, beforeEach, describe, expect, type Mock, test, vi } from 'vitest';

import service from '../src/service.js';
import type { BunnyServiceConfig } from '../src/types.js';

type ImageConfig = Parameters<ExternalImageService<BunnyServiceConfig>['getURL']>[1];
type Logger = Parameters<ExternalImageService<BunnyServiceConfig>['getURL']>[2];

const hero: ImageMetadata = { src: '/_astro/hero.Bx1.jpg', width: 1600, height: 1000, format: 'jpg' };

let warn: Mock;
let logger: Logger;

beforeEach(() => {
  warn = vi.fn();
  logger = { warn, info: vi.fn(), error: vi.fn(), debug: vi.fn() } as unknown as Logger;
});

function imageConfig(
  overrides: Partial<ImageConfig> = {},
  params: BunnyServiceConfig['params'] = {},
  remoteZones: string[] = [],
): ImageConfig {
  return {
    domains: [],
    remotePatterns: [],
    service: {
      entrypoint: '@bunny.net/astro-optimizer/service',
      config: { domain: 'demo.b-cdn.net', remoteZones, params },
    },
    ...overrides,
  } as unknown as ImageConfig;
}

async function url(options: ImageTransform & { bunny?: Record<string, unknown> }, config = imageConfig()) {
  return service.getURL(options, config, logger);
}

describe('getURL', () => {
  test('imported image', async () => {
    expect(await url({ src: hero, width: 800, height: 500, format: 'webp' })).toBe(
      'https://demo.b-cdn.net/_astro/hero.Bx1.jpg?width=800&format=webp',
    );
  });

  test('imported image cropped with position', async () => {
    expect(await url({ src: hero, width: 400, height: 400, position: 'right', format: 'avif', quality: 'mid' })).toBe(
      'https://demo.b-cdn.net/_astro/hero.Bx1.jpg?crop=1000,1000&crop_gravity=east&width=400&quality=50&format=avif',
    );
  });

  test('remote image outside the Pull Zone is untouched', async () => {
    expect(await url({ src: 'https://images.example.com/a.jpg', width: 400, height: 300 })).toBe(
      'https://images.example.com/a.jpg',
    );
  });

  test('remote image on one of remoteZones is transformed', async () => {
    const config = imageConfig({}, {}, ['other-zone.b-cdn.net']);

    expect(await url({ src: 'https://other-zone.b-cdn.net/a.jpg', width: 400, height: 300 }, config)).toBe(
      'https://other-zone.b-cdn.net/a.jpg?aspect_ratio=4:3&width=400',
    );
  });

  test("Astro's image.domains and remotePatterns do not opt a host in", async () => {
    const config = imageConfig({
      domains: ['images.unsplash.com'],
      remotePatterns: [{ protocol: 'https', hostname: '**.example.com' }],
    });

    expect(await url({ src: 'https://images.unsplash.com/photo-1', width: 400, height: 300 }, config)).toBe(
      'https://images.unsplash.com/photo-1',
    );
    expect(await url({ src: 'https://cdn.example.com/a.jpg', width: 400, height: 300 }, config)).toBe(
      'https://cdn.example.com/a.jpg',
    );
  });

  test('imported SVG component resolves against the Pull Zone', async () => {
    const component = Object.assign(() => '<svg />', { src: '/_astro/logo.Ab2.svg', width: 160, height: 48 });

    expect(await url({ src: component as unknown as ImageMetadata, width: 160, height: 48, format: 'svg' })).toBe(
      'https://demo.b-cdn.net/_astro/logo.Ab2.svg',
    );
  });

  test('svg is served without transforms', async () => {
    const logo: ImageMetadata = { src: '/_astro/logo.Ab2.svg', width: 100, height: 40, format: 'svg' };

    expect(await url({ src: logo, width: 100, height: 40, format: 'svg' })).toBe(
      'https://demo.b-cdn.net/_astro/logo.Ab2.svg',
    );
  });

  test('remote SVGs on the Pull Zone are served as they are, even with a raster format', async () => {
    expect(await url({ src: 'https://demo.b-cdn.net/logo.svg?v=2', width: 200, height: 100, format: 'webp' })).toBe(
      'https://demo.b-cdn.net/logo.svg?v=2',
    );
  });

  test('global params are defaults for every image', async () => {
    const config = imageConfig({}, { sharpen: true, quality: 70 });

    expect(await url({ src: hero, width: 800, height: 500 }, config)).toBe(
      'https://demo.b-cdn.net/_astro/hero.Bx1.jpg?width=800&sharpen=true&quality=70',
    );
  });

  test('size parameters in global params are ignored', async () => {
    const config = imageConfig({}, { height: 300, aspect_ratio: '1:1', crop: '10,10', sharpen: true });

    expect(await url({ src: hero, width: 800, height: 500, fit: 'contain', format: 'webp' }, config)).toBe(
      'https://demo.b-cdn.net/_astro/hero.Bx1.jpg?width=800&height=500&format=webp&sharpen=true',
    );
  });

  test("the image's own options win over global params", async () => {
    const config = imageConfig({}, { quality: 70, format: 'jpeg', width: 1000 });

    expect(await url({ src: hero, width: 800, height: 500, quality: 'low', format: 'avif' }, config)).toBe(
      'https://demo.b-cdn.net/_astro/hero.Bx1.jpg?width=800&quality=25&format=avif',
    );
  });

  test("parameters in a remote image's query win over global params", async () => {
    const config = imageConfig({}, { blur: 10, sharpen: true });

    expect(await url({ src: 'https://demo.b-cdn.net/a.jpg?blur=5', width: 400, inferSize: false }, config)).toBe(
      'https://demo.b-cdn.net/a.jpg?blur=5&width=400&sharpen=true',
    );
  });

  test('the bunny prop wins over everything', async () => {
    const config = imageConfig({}, { sharpen: true, quality: 70 });

    expect(
      await url({ src: hero, width: 800, height: 500, quality: 'low', bunny: { quality: 40, blur: 5 } }, config),
    ).toBe('https://demo.b-cdn.net/_astro/hero.Bx1.jpg?width=800&quality=40&sharpen=true&blur=5');
  });

  test('warns once per format Bunny cannot output, and leaves the format to Bunny', async () => {
    expect(await url({ src: hero, width: 400, format: 'tiff' })).toBe(
      'https://demo.b-cdn.net/_astro/hero.Bx1.jpg?width=400',
    );
    await url({ src: hero, width: 200, format: 'tiff' });

    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn.mock.calls[0][0]).toContain('format="tiff"');
  });

  test('an undefined bunny param keeps the global default', async () => {
    const config = imageConfig({}, { quality: 70 });

    expect(await url({ src: hero, width: 800, bunny: { quality: undefined, blur: undefined } }, config)).toBe(
      'https://demo.b-cdn.net/_astro/hero.Bx1.jpg?width=800&quality=70',
    );
  });

  test('warns once per unsupported fit', async () => {
    await url({ src: hero, width: 400, height: 400, fit: 'fill' });
    await url({ src: hero, width: 200, height: 200, fit: 'fill' });

    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn.mock.calls[0][0]).toContain('fit="fill"');
  });
});

test('remembers a bounded number of warnings, whatever fit values requests bring', async () => {
  for (let i = 0; i < 200; i++) {
    await url({ src: hero, width: 400, height: 400, fit: `fit-${i}` });
  }

  expect(warn.mock.calls.length).toBeGreaterThan(0);
  expect(warn.mock.calls.length).toBeLessThanOrEqual(50);
});

test('does not need a logger, which Astro only passes from 7.3', async () => {
  // A fresh module, so the warning isn't already used up by the tests above and the missing logger is reached.
  vi.resetModules();
  const { default: fresh } = await import('../src/service.js');
  const withoutLogger = fresh.getURL as (options: ImageTransform, config: ImageConfig) => string;

  expect(withoutLogger({ src: hero, width: 300, height: 300, fit: 'unsupported' }, imageConfig())).toContain('crop=');
});

describe('getHTMLAttributes', () => {
  test('strips the bunny prop and Astro transform props', async () => {
    const attributes = await service.getHTMLAttributes?.(
      { src: hero, width: 800, height: 500, alt: 'Hero', bunny: { blur: 5 }, fit: 'cover', format: 'webp' },
      imageConfig(),
      logger,
    );

    expect(attributes).toEqual({ alt: 'Hero', width: 800, height: 500, loading: 'lazy', decoding: 'async' });
  });
});

describe('bunnyPlaceholder', () => {
  async function style(options: ImageTransform & Record<string, unknown>, config = imageConfig()) {
    const attributes = await service.getHTMLAttributes?.({ alt: '', ...options }, config, logger);

    expect(attributes).not.toHaveProperty('bunnyPlaceholder');

    return attributes?.style;
  }

  test('a blurred copy of the image as its background', async () => {
    expect(await style({ src: hero, width: 800, height: 500, bunnyPlaceholder: true })).toBe(
      'background-image:url("https://demo.b-cdn.net/_astro/hero.Bx1.jpg?width=24&blur=5&quality=50");' +
        'background-size:cover;background-position:center;background-repeat:no-repeat',
    );
  });

  test("keeps the image's crop, format and bunny params", async () => {
    const options = {
      src: hero,
      width: 400,
      height: 400,
      position: 'right',
      format: 'avif',
      quality: 'high',
      bunny: { saturation: -100 },
      bunnyPlaceholder: 'color',
    };

    expect(await style(options)).toBe(
      'background-image:url("https://demo.b-cdn.net/_astro/hero.Bx1.jpg?crop=1000,1000&crop_gravity=east&format=avif&saturation=-100&width=1&height=1");' +
        'background-size:cover;background-position:right;background-repeat:no-repeat',
    );
  });

  test('takes placeholder options and contains like the image', async () => {
    expect(
      await style({ src: hero, width: 800, height: 400, fit: 'contain', bunnyPlaceholder: { width: 16, blur: 20 } }),
    ).toContain('hero.Bx1.jpg?width=16&blur=20&quality=50");background-size:contain');
  });

  test('adds to an existing style string or object', async () => {
    expect(await style({ src: hero, width: 800, style: 'border-radius: 8px;', bunnyPlaceholder: true })).toMatch(
      /^border-radius: 8px;background-image:url\(/,
    );
    expect(
      await style({ src: hero, width: 800, style: { borderRadius: '8px' }, bunnyPlaceholder: true }),
    ).toMatchObject({ borderRadius: '8px', 'background-repeat': 'no-repeat' });
  });

  test.each([
    ['remote images outside the Pull Zone', 'https://images.example.com/a.jpg'],
    ['SVGs', 'https://demo.b-cdn.net/logo.svg'],
  ])('none for %s', async (_, src) => {
    expect(await style({ src, width: 400, height: 300, bunnyPlaceholder: true })).toBeUndefined();
  });
});

describe('getSrcSet', () => {
  test('keeps the bunny prop on every srcset transform', async () => {
    const srcSet = await service.getSrcSet?.(
      { src: hero, width: 800, height: 500, widths: [400, 800], format: 'webp', bunny: { sharpen: true } },
      imageConfig(),
      logger,
    );

    const urls = await Promise.all(srcSet?.map(({ transform }) => url(transform)) ?? []);

    expect(urls).toEqual([
      'https://demo.b-cdn.net/_astro/hero.Bx1.jpg?width=400&format=webp&sharpen=true',
      'https://demo.b-cdn.net/_astro/hero.Bx1.jpg?width=800&format=webp&sharpen=true',
    ]);
  });
});

describe('validateOptions', () => {
  test("drops Astro's default format, so Bunny picks one per browser", async () => {
    const options = await service.validateOptions?.({ src: hero, width: 799.6 }, imageConfig(), logger);

    expect(options).toMatchObject({ width: 800 });
    expect(options?.format).toBeUndefined();
    expect(await url(options as ImageTransform)).toBe('https://demo.b-cdn.net/_astro/hero.Bx1.jpg?width=800');
  });

  test('keeps a format the image asks for', async () => {
    const options = await service.validateOptions?.({ src: hero, width: 800, format: 'webp' }, imageConfig(), logger);

    expect(options).toMatchObject({ format: 'webp' });
  });

  test('a global params.format replaces the default format', async () => {
    const options = await service.validateOptions?.(
      { src: hero, width: 800 },
      imageConfig({}, { format: 'avif' }),
      logger,
    );

    expect(options).toMatchObject({ format: 'avif' });
    expect(await url(options as ImageTransform, imageConfig({}, { format: 'avif' }))).toBe(
      'https://demo.b-cdn.net/_astro/hero.Bx1.jpg?width=800&format=avif',
    );
  });

  test("an image's own format wins over params.format", async () => {
    const options = await service.validateOptions?.(
      { src: hero, width: 800, format: 'png' },
      imageConfig({}, { format: 'avif' }),
      logger,
    );

    expect(options).toMatchObject({ format: 'png' });
  });

  test('imported SVGs stay SVGs with a params.format', async () => {
    const logo: ImageMetadata = { src: '/_astro/logo.Bx1.svg', width: 100, height: 40, format: 'svg' };
    const options = await service.validateOptions?.({ src: logo }, imageConfig({}, { format: 'avif' }), logger);

    expect(await url(options as ImageTransform)).toBe('https://demo.b-cdn.net/_astro/logo.Bx1.svg');
  });

  test('still requires dimensions for remote images', () => {
    expect(() => service.validateOptions?.({ src: 'https://demo.b-cdn.net/a.jpg' }, imageConfig(), logger)).toThrow(
      'Missing width and height attributes',
    );
  });
});

// Astro 5's base service has no `getRemoteSize`, and Astro 5 never calls a service's own.
describe.skipIf(!baseService.getRemoteSize)('getRemoteSize', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  // Pull Zones are allowed image domains, as the integration sets them.
  const config = imageConfig({ domains: ['demo.b-cdn.net'] });

  function serve(body: BodyInit, type: string) {
    vi.stubGlobal('fetch', async (request: Request) => {
      const response = new Response(body, { headers: { 'content-type': type } });

      // Astro checks the URL the response came from against the allowed domains.
      return Object.defineProperty(response, 'url', { value: request.url });
    });
  }

  test("leaves out the image's format, so Astro doesn't make it the output format", async () => {
    const jpeg = await readFile(new URL('./fixtures/same-origin/src/assets/landscape.jpg', import.meta.url));

    serve(new Uint8Array(jpeg), 'image/jpeg');

    const size = await service.getRemoteSize?.('https://demo.b-cdn.net/a.jpg', config, logger);

    expect(size).toMatchObject({ width: 1600, height: 1067 });
    expect(size?.format).toBeUndefined();
  });

  test('keeps the format of an SVG, which is served as it is', async () => {
    serve('<svg xmlns="http://www.w3.org/2000/svg" width="40" height="20"></svg>', 'image/svg+xml');

    const size = await service.getRemoteSize?.('https://demo.b-cdn.net/logo', config, logger);

    expect(size).toMatchObject({ width: 40, height: 20, format: 'svg' });
  });
});
