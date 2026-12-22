import { normalizeZones } from '@bunny.net/optimizer-core';
import { describe, expect, test, vi } from 'vitest';

import { type BunnyImageConfig, getImageAttributes } from '../src/lib/attributes.js';

function config(overrides: Partial<BunnyImageConfig> = {}): BunnyImageConfig {
  return {
    ...normalizeZones({ domain: 'demo.b-cdn.net', remoteZones: ['other-zone.b-cdn.net'] }),
    params: {},
    dev: false,
    ...overrides,
  };
}

const hero = { src: '/_app/immutable/assets/hero.abc.jpg', width: 1600, height: 1067 };
const zone = 'https://demo.b-cdn.net';

describe('string sources', () => {
  test('a width gives 1x and 2x', () => {
    expect(getImageAttributes({ src: '/a.jpg', width: 400 }, config())).toEqual({
      src: `${zone}/a.jpg?width=400`,
      srcset: `${zone}/a.jpg?width=400 1x, ${zone}/a.jpg?width=800 2x`,
      width: 400,
    });
  });

  test('width and height crop to cover with aspect_ratio', () => {
    expect(getImageAttributes({ src: '/a.jpg', width: '400', height: '300' }, config()).srcset).toBe(
      `${zone}/a.jpg?aspect_ratio=4:3&width=400 1x, ${zone}/a.jpg?aspect_ratio=4:3&width=800 2x`,
    );
  });

  test('a keyword position anchors the crop', () => {
    expect(getImageAttributes({ src: '/a.jpg', width: 400, height: 400, position: 'top' }, config()).src).toBe(
      `${zone}/a.jpg?aspect_ratio=1:1&crop_gravity=north&width=400`,
    );
  });

  test('fit="contain" fits inside both', () => {
    expect(getImageAttributes({ src: '/a.jpg', width: 400, height: 300, fit: 'contain' }, config()).src).toBe(
      `${zone}/a.jpg?width=400&height=300`,
    );
  });

  test('sizes makes the srcset responsive', () => {
    expect(getImageAttributes({ src: '/a.jpg', width: 800, sizes: '50vw', widths: [400, 800] }, config())).toEqual({
      src: `${zone}/a.jpg?width=800`,
      srcset: `${zone}/a.jpg?width=400 400w, ${zone}/a.jpg?width=800 800w`,
      sizes: '50vw',
      width: 800,
    });
  });

  test('no width is responsive across the default widths', () => {
    const image = getImageAttributes({ src: '/a.jpg' }, config());

    expect(image.sizes).toBe('100vw');
    expect(image.src).toBe(`${zone}/a.jpg?width=3840`);
    expect(image.srcset?.split(', ')).toHaveLength(8);
  });

  test('without a width, widths are sorted and deduplicated', () => {
    const image = getImageAttributes({ src: '/a.jpg', widths: [1280, 640.4, 640, 0] }, config());

    expect(image.src).toBe(`${zone}/a.jpg?width=1280`);
    expect(image.srcset).toBe(`${zone}/a.jpg?width=640 640w, ${zone}/a.jpg?width=1280 1280w`);
  });

  test('an empty widths list is an error, not a broken srcset', () => {
    expect(() => getImageAttributes({ src: '/a.jpg', widths: [] }, config())).toThrow(
      '`widths` must include at least one positive width',
    );
  });

  test('a height alone', () => {
    expect(getImageAttributes({ src: '/a.jpg', height: 300 }, config())).toEqual({
      src: `${zone}/a.jpg?height=300`,
      height: 300,
    });
  });

  test('format and quality', () => {
    expect(getImageAttributes({ src: '/a.jpg', width: 400, format: 'jpg', quality: 150 }, config()).src).toBe(
      `${zone}/a.jpg?width=400&quality=100&format=jpeg`,
    );
  });

  test('precedence: params < src query < image size < image params', () => {
    const image = getImageAttributes(
      { src: '/a.jpg?blur=5&sharpen=false', width: 400, params: { blur: 10 } },
      config({ params: { blur: 1, sharpen: true, saturation: -100, width: 50, aspect_ratio: '1:1' } }),
    );

    expect(image.src).toBe(`${zone}/a.jpg?sharpen=false&saturation=-100&width=400&blur=10`);
  });

  test('without a domain, URLs stay on the site', () => {
    expect(getImageAttributes({ src: '/a.jpg', width: 400 }, config({ domain: undefined })).src).toBe(
      '/a.jpg?width=400',
    );
  });

  test('remote zones are optimized, other hosts are left as they are', () => {
    expect(getImageAttributes({ src: 'https://other-zone.b-cdn.net/a.jpg', width: 400 }, config()).src).toBe(
      'https://other-zone.b-cdn.net/a.jpg?width=400',
    );
    expect(getImageAttributes({ src: 'https://picsum.photos/600', width: 400 }, config())).toEqual({
      src: 'https://picsum.photos/600',
      width: 400,
    });
  });

  test('SVGs move to the zone without parameters', () => {
    expect(getImageAttributes({ src: '/logo.svg', width: 160, height: 48 }, config())).toEqual({
      src: `${zone}/logo.svg`,
      width: 160,
      height: 48,
    });
  });

  test('dev serves local images as they are, and remote zone images through Bunny', () => {
    expect(getImageAttributes({ src: '/a.jpg', width: 400 }, config({ dev: true }))).toEqual({
      src: '/a.jpg',
      width: 400,
    });
    expect(getImageAttributes({ src: `${zone}/a.jpg`, width: 400 }, config({ dev: true })).src).toBe(
      `${zone}/a.jpg?width=400`,
    );
  });
});

describe('relative paths from paths.relative', () => {
  test.each(['./hero.jpg', '../hero.jpg', '../../hero.jpg'])('%s resolves from the base path', (src) => {
    expect(getImageAttributes({ src, width: 400 }, config({ base: '/docs' })).src).toBe(
      `${zone}/docs/hero.jpg?width=400`,
    );
    expect(getImageAttributes({ src, width: 400 }, config()).src).toBe(`${zone}/hero.jpg?width=400`);
  });
});

test.each(['.//evil.com/a.jpg', '..//evil.com/a.jpg', './\\evil.com/a.jpg', './\t/evil.com/a.jpg'])(
  'a relative path stays on the site: %j',
  (src) => {
    expect(getImageAttributes({ src, height: 10 }, config()).src).toBe(`${zone}/evil.com/a.jpg?height=10`);
    expect(getImageAttributes({ src, height: 10 }, config({ dev: true })).src).toBe('/evil.com/a.jpg');
  },
);

describe('imported sources', () => {
  test('the original size fills in width and height', () => {
    expect(getImageAttributes({ src: hero }, config())).toEqual({
      src: `${zone}${hero.src}?width=1600`,
      srcset: `${zone}${hero.src}?width=1600 1x`,
      width: 1600,
      height: 1067,
    });
  });

  test('a width keeps the original aspect ratio', () => {
    expect(getImageAttributes({ src: hero, width: 800 }, config())).toMatchObject({ width: 800, height: 534 });
  });

  test('crops are exact, and positions can use percentages', () => {
    expect(getImageAttributes({ src: hero, width: 400, height: 400, position: '25% 50%' }, config()).src).toBe(
      `${zone}${hero.src}?crop=1067,1067,133,0&width=400`,
    );
  });

  test('responsive widths stop at the original width', () => {
    expect(
      getImageAttributes({ src: hero, width: 800, sizes: '100vw', widths: [640, 1080, 1920] }, config()).srcset,
    ).toBe(
      `${zone}${hero.src}?width=640 640w, ${zone}${hero.src}?width=1080 1080w, ${zone}${hero.src}?width=1600 1600w`,
    );
  });

  test('widths smaller than the original are used as they are', () => {
    const image = getImageAttributes({ src: hero, sizes: '100vw', widths: [400, 800] }, config());

    expect(image.src).toBe(`${zone}${hero.src}?width=800`);
    expect(image.srcset).toBe(`${zone}${hero.src}?width=400 400w, ${zone}${hero.src}?width=800 800w`);
  });

  test('2x is dropped when it would be larger than the original', () => {
    expect(getImageAttributes({ src: hero, width: 1000 }, config()).srcset).toBe(`${zone}${hero.src}?width=1000 1x`);
  });

  test('full URLs on the page origin, from paths.relative in the browser, are treated as site paths', () => {
    vi.stubGlobal('location', new URL('https://example.com/docs/page'));

    try {
      const image = getImageAttributes(
        { src: { ...hero, src: 'https://example.com/docs/_app/immutable/assets/hero.abc.jpg' }, width: 400 },
        config(),
      );

      expect(image.src).toBe(`${zone}/docs/_app/immutable/assets/hero.abc.jpg?width=400`);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

test('a page origin URL whose path starts with two slashes stays on the page origin', () => {
  vi.stubGlobal('location', { origin: 'https://site.com' });

  try {
    expect(getImageAttributes({ src: 'https://site.com//evil.com/a.jpg' }, config()).src).toBe(
      'https://site.com//evil.com/a.jpg',
    );
  } finally {
    vi.unstubAllGlobals();
  }
});
