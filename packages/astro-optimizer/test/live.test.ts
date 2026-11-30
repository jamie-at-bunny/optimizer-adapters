import type { ExternalImageService, ImageMetadata, ImageTransform } from 'astro';
import { imageMetadata } from 'astro/assets/utils';
import { beforeAll, describe, expect, test } from 'vitest';

import service from '../src/service.js';
import type { BunnyServiceConfig } from '../src/types.js';

type ImageConfig = Parameters<ExternalImageService<BunnyServiceConfig>['getURL']>[1];
type Logger = Parameters<ExternalImageService<BunnyServiceConfig>['getURL']>[2];

const live = process.env.BUNNY_LIVE_IMAGE;
const logger = { warn() {}, info() {}, error() {}, debug() {} } as unknown as Logger;

const MIME_FORMATS: Record<string, string> = {
  'image/webp': 'webp',
  'image/avif': 'avif',
  'image/jpeg': 'jpeg',
  'image/png': 'png',
};

async function fetchImage(url: string) {
  const response = await fetch(url);
  const data = new Uint8Array(await response.arrayBuffer());

  expect(response.status).toBe(200);

  return {
    contentType: response.headers.get('content-type') ?? '',
    ...(await imageMetadata(data, url)),
  };
}

describe.skipIf(!live)('live Pull Zone', () => {
  let source: ImageMetadata;
  let imageConfig: ImageConfig;

  beforeAll(async () => {
    const url = new URL(live as string);
    const unscaled = await fetchImage(`${url.origin}${url.pathname}?width=100000`);

    source = { src: url.pathname, width: unscaled.width, height: unscaled.height, format: unscaled.format };
    imageConfig = {
      domains: [],
      remotePatterns: [],
      service: { entrypoint: '', config: { domain: url.host, remoteZones: [], params: {} } },
    } as unknown as ImageConfig;
  });

  async function render(options: Partial<ImageTransform>) {
    const validated = await service.validateOptions?.({ src: source, ...options }, imageConfig, logger);
    const transform = validated as ImageTransform;
    const url = await service.getURL(transform, imageConfig, logger);
    const attributes = await service.getHTMLAttributes?.(transform, imageConfig, logger);

    return { transform, url, attributes: attributes as { width: number; height: number } };
  }

  function expectSizeWithinAPixel(
    actual: { width: number; height: number },
    expected: { width: number; height: number },
  ) {
    expect(Math.abs(actual.width - expected.width)).toBeLessThanOrEqual(1);
    expect(Math.abs(actual.height - expected.height)).toBeLessThanOrEqual(1);
  }

  const cover: [string, Partial<ImageTransform>][] = [
    ['width only', { width: 640 }],
    ['square centre crop', { width: 400, height: 400 }],
    ['wide crop from the top', { width: 600, height: 200, position: 'top' }],
    ['tall crop on the left', { width: 300, height: 400, position: 'left' }],
    ['right bottom crop', { width: 320, height: 320, position: 'right bottom' }],
  ];

  test.each(cover)('%s matches the HTML width and height', async (_, options) => {
    const { url, attributes } = await render(options);

    expectSizeWithinAPixel(await fetchImage(url), attributes);
  });

  test.each(['webp', 'avif', 'jpeg', 'png'])('serves %s', async (format) => {
    const { url } = await render({ width: 320, format });
    const image = await fetchImage(url);

    expect(MIME_FORMATS[image.contentType]).toBe(format);
  });

  test('contain fits inside the box and keeps the aspect ratio', async () => {
    const { url } = await render({ width: 400, height: 400, fit: 'contain' });
    const image = await fetchImage(url);
    const scale = Math.min(400 / source.width, 400 / source.height, 1);

    expectSizeWithinAPixel(image, {
      width: Math.round(source.width * scale),
      height: Math.round(source.height * scale),
    });
  });

  test('lower quality produces a smaller file', async () => {
    const [low, max] = await Promise.all(
      (['low', 'max'] as const).map(async (quality) => {
        const { url } = await render({ width: 640, quality, format: 'jpeg' });

        return (await (await fetch(url)).arrayBuffer()).byteLength;
      }),
    );

    expect(low).toBeLessThan(max);
  });

  test('every srcset candidate has the size it claims', async () => {
    const { transform } = await render({ width: 600, height: 300, widths: [300, 600, 900] });
    const srcSet = (await service.getSrcSet?.(transform, imageConfig, logger)) ?? [];

    expect(srcSet.length).toBeGreaterThan(0);

    for (const { transform: candidate } of srcSet) {
      const url = await service.getURL(candidate, imageConfig, logger);
      const width = Math.min(candidate.width as number, source.width);

      expectSizeWithinAPixel(await fetchImage(url), { width, height: Math.round(width / 2) });
    }
  });
});
