import { mkdtempSync, rmSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

import type { ExternalImageService, ImageMetadata, ImageTransform } from 'astro';
import { baseService } from 'astro/assets';
import { afterEach, beforeEach, describe, expect, type Mock, test, vi } from 'vitest';
import { setUpLocalPlaceholders } from '../src/local-placeholders.js';
import { setLocalPlaceholders } from '../src/local-registry.js';
import service from '../src/service.js';
import type { BunnyServiceConfig } from '../src/types.js';

type ImageConfig = Parameters<ExternalImageService<BunnyServiceConfig>['getURL']>[1];
type Logger = Parameters<ExternalImageService<BunnyServiceConfig>['getURL']>[2];

// Astro's own copy, like the build uses.
const sharp = createRequire(createRequire(import.meta.url).resolve('astro'))('sharp');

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
  const webp = new Uint8Array([82, 73, 70, 70]);
  let fetch: Mock<typeof globalThis.fetch>;

  beforeEach(() => {
    fetch = vi.fn<typeof globalThis.fetch>(
      async () => new Response(webp, { headers: { 'content-type': 'image/webp' } }),
    );
    vi.stubGlobal('fetch', fetch);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  async function style(options: ImageTransform & Record<string, unknown>, config = imageConfig()) {
    const attributes = await service.getHTMLAttributes?.({ alt: '', ...options }, config, logger);

    expect(attributes).not.toHaveProperty('bunnyPlaceholder');

    return attributes?.style;
  }

  /** The SVG inside a placeholder's background, decoded. */
  function svg(css: unknown): string {
    const url = String(css).match(/background-image:url\("data:image\/svg\+xml;charset=utf-8,([^"]*)"\)/)?.[1];

    return decodeURIComponent(url ?? '');
  }

  function imported(name: string, file?: string): ImageMetadata {
    const image = { ...hero, src: `/_astro/${name}.Bx1.jpg` };

    return file ? Object.defineProperty(image, 'fsPath', { value: file, enumerable: false }) : image;
  }

  test("inlines Bunny's blurred copy of the image, blurred again like Next.js", async () => {
    const css = await style({
      src: 'https://demo.b-cdn.net/blur.jpg',
      width: 800,
      height: 500,
      bunnyPlaceholder: true,
    });

    expect(fetch).toHaveBeenCalledWith(
      'https://demo.b-cdn.net/blur.jpg?aspect_ratio=8:5&width=16&blur=5&quality=50&format=webp',
      expect.anything(),
    );
    expect(css).toMatch(
      /^background-image:url\("data:image\/svg\+xml;charset=utf-8,[^"]*"\);background-size:100% 100%;background-repeat:no-repeat$/,
    );
    expect(svg(css)).toBe(
      "<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 800 500' preserveAspectRatio='xMidYMid slice'><filter id='b' color-interpolation-filters='sRGB'><feGaussianBlur stdDeviation='20'/><feColorMatrix values='1 0 0 0 0 0 1 0 0 0 0 0 1 0 0 0 0 0 100 -1' result='s'/><feFlood x='0' y='0' width='100%' height='100%'/><feComposite operator='out' in='s'/><feComposite in2='SourceGraphic'/><feGaussianBlur stdDeviation='20'/></filter>" +
        "<image x='0' y='0' width='800' height='500' preserveAspectRatio='none' style='filter: url(#b);' href='data:image/webp;base64,UklGRg=='/></svg>",
    );
  });

  test("keeps the image's crop and bunny params, and a colour isn't blurred", async () => {
    const css = await style({
      src: imported('crop'),
      width: 400,
      height: 400,
      position: 'right',
      format: 'avif',
      quality: 'high',
      bunny: { saturation: -100 },
      bunnyPlaceholder: 'color',
    });

    expect(fetch).toHaveBeenCalledWith(
      'https://demo.b-cdn.net/_astro/crop.Bx1.jpg?crop=1000,1000&crop_gravity=east&saturation=-100&width=1&height=1&format=png',
      expect.anything(),
    );
    expect(svg(css)).not.toContain('filter');
  });

  test('takes placeholder options, and covers only where a contained image will be', async () => {
    const css = await style({
      src: imported('contain'),
      width: 800,
      height: 800,
      fit: 'contain',
      bunnyPlaceholder: { width: 24, blur: 20 },
    });

    expect(fetch.mock.calls[0][0]).toBe(
      'https://demo.b-cdn.net/_astro/contain.Bx1.jpg?width=24&blur=20&quality=50&format=webp',
    );
    expect(svg(css)).toContain("<image x='0' y='150' width='800' height='500'");
  });

  test('fills an image that CSS gives another shape, unless the image is contained', async () => {
    const image = { src: imported('shape'), width: 800, height: 400, bunnyPlaceholder: 'color' };

    expect(svg(await style(image))).toContain("viewBox='0 0 800 400' preserveAspectRatio='xMidYMid slice'>");
    expect(svg(await style({ ...image, fit: 'contain' }))).toContain("viewBox='0 0 800 400'>");
  });

  test('adds to an existing style string or object', async () => {
    expect(
      await style({ src: imported('string'), width: 800, style: 'border-radius: 8px;', bunnyPlaceholder: true }),
    ).toMatch(/^border-radius: 8px;background-image:url\(/);
    expect(
      await style({ src: imported('object'), width: 800, style: { borderRadius: '8px' }, bunnyPlaceholder: true }),
    ).toMatchObject({ borderRadius: '8px', 'background-repeat': 'no-repeat' });
  });

  describe('imported images, which are not on the Pull Zone before a deploy', () => {
    const file = resolve(import.meta.dirname, '../../../playgrounds/astro/src/assets/landscape.jpg');

    afterEach(() => {
      setLocalPlaceholders(undefined);
    });

    test("a colour is averaged from the image's crop", async () => {
      const dir = mkdtempSync(join(tmpdir(), 'bunny-colour-'));
      const halves = join(dir, 'halves.png');

      // Red on the left, blue on the right.
      await sharp({ create: { width: 800, height: 400, channels: 3, background: '#f00' } })
        .composite([
          { input: { create: { width: 400, height: 400, channels: 3, background: '#00f' } }, left: 400, top: 0 },
        ])
        .png()
        .toFile(halves);

      try {
        const { render } = setUpLocalPlaceholders(resolve(import.meta.dirname, '..'));
        const image = { file: halves, width: 200, height: 200, position: 'left' };
        const color = await render(image, { type: 'color' });
        const [red, , blue] = await sharp(Buffer.from(color?.split(',')[1] ?? '', 'base64'))
          .raw()
          .toBuffer();

        expect(red).toBeGreaterThan(250);
        expect(blue).toBeLessThan(5);
      } finally {
        rmSync(dir, { recursive: true, force: true });
      }
    });

    test('the build renders them from the file Astro 7 gives', async () => {
      setUpLocalPlaceholders(resolve(import.meta.dirname, '..'));

      const blur = svg(await style({ src: imported('local', file), width: 400, height: 400, bunnyPlaceholder: true }));
      const color = svg(
        await style({ src: imported('local', file), width: 400, height: 400, bunnyPlaceholder: 'color' }),
      );

      expect(fetch).not.toHaveBeenCalled();
      expect(blur).toMatch(/href='data:image\/webp;base64,[\w+/=]+'/);
      expect(color).toMatch(/href='data:image\/png;base64,[\w+/=]+'/);
    });

    test('and fetches them from Bunny outside a build', async () => {
      await style({ src: imported('outside', file), width: 400, height: 400, bunnyPlaceholder: true });

      expect(fetch).toHaveBeenCalledOnce();
    });
  });

  test('none when Bunny has no placeholder', async () => {
    fetch.mockResolvedValue(new Response('Bad gateway', { status: 502 }));

    expect(await style({ src: imported('missing'), width: 800, bunnyPlaceholder: true })).toBeUndefined();
  });

  test.each([
    ['remote images outside the Pull Zone', 'https://images.example.com/a.jpg'],
    ['SVGs', 'https://demo.b-cdn.net/logo.svg'],
  ])('none for %s, without fetching', async (_, src) => {
    expect(await style({ src, width: 400, height: 300, bunnyPlaceholder: true })).toBeUndefined();
    expect(fetch).not.toHaveBeenCalled();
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
