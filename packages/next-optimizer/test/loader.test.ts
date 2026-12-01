import type { ImageLoader } from 'next/image.js';
import { afterEach, describe, expect, expectTypeOf, test, vi } from 'vitest';

import { createBunnyLoader } from '../src/index.js';

const loader = createBunnyLoader({ domain: 'demo.b-cdn.net', remoteZones: ['other-zone.b-cdn.net'] });

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('createBunnyLoader', () => {
  test('statically imported image', () => {
    expect(loader({ src: '/_next/static/media/hero.a1b2c3.jpg', width: 640, quality: 75 })).toBe(
      'https://demo.b-cdn.net/_next/static/media/hero.a1b2c3.jpg?width=640&quality=75',
    );
  });

  test('imported image under a basePath', () => {
    expect(loader({ src: '/docs/_next/static/media/hero.a1b2c3.jpg', width: 640 })).toBe(
      'https://demo.b-cdn.net/docs/_next/static/media/hero.a1b2c3.jpg?width=640',
    );
  });

  test('imported image behind an absolute assetPrefix keeps only the path', () => {
    const withPrefix = createBunnyLoader({ domain: 'demo.b-cdn.net', assetPrefix: 'https://assets.example.com/' });

    expect(withPrefix({ src: 'https://assets.example.com/_next/static/media/hero.a1b2c3.jpg?dpl=1', width: 640 })).toBe(
      'https://demo.b-cdn.net/_next/static/media/hero.a1b2c3.jpg?width=640',
    );
  });

  test("another site's Next.js images are left as they are", () => {
    const src = 'https://othersite.com/_next/static/media/hero.a1b2c3.jpg';

    expect(loader({ src, width: 640 })).toBe(src);
  });

  test("another Next.js app's images on a remote zone stay on that zone", () => {
    expect(loader({ src: 'https://other-zone.b-cdn.net/_next/static/media/hero.a1b2c3.jpg', width: 640 })).toBe(
      'https://other-zone.b-cdn.net/_next/static/media/hero.a1b2c3.jpg?width=640',
    );
  });

  test('size parameters in global params are ignored', () => {
    const withParams = createBunnyLoader({
      domain: 'demo.b-cdn.net',
      params: { height: 100, aspect_ratio: '1:1', blur: 5 },
    });

    expect(withParams({ src: '/a.jpg', width: 640 })).toBe('https://demo.b-cdn.net/a.jpg?blur=5&width=640');
  });

  test('public folder image', () => {
    expect(loader({ src: '/photos/team.jpg', width: 1080 })).toBe('https://demo.b-cdn.net/photos/team.jpg?width=1080');
  });

  test('remote image on the Pull Zone or a remote zone', () => {
    expect(loader({ src: 'https://demo.b-cdn.net/uploads/a.jpg', width: 384 })).toBe(
      'https://demo.b-cdn.net/uploads/a.jpg?width=384',
    );
    expect(loader({ src: 'https://other-zone.b-cdn.net/a.jpg', width: 384 })).toBe(
      'https://other-zone.b-cdn.net/a.jpg?width=384',
    );
  });

  test('remote image elsewhere is left untouched', () => {
    expect(loader({ src: 'https://images.example.com/a.jpg', width: 384 })).toBe('https://images.example.com/a.jpg');
  });

  test('svg is served without params', () => {
    expect(loader({ src: '/_next/static/media/logo.a1b2c3.svg', width: 384 })).toBe(
      'https://demo.b-cdn.net/_next/static/media/logo.a1b2c3.svg',
    );
  });

  test('quality is clamped, and left to Bunny when unset or 0', () => {
    expect(loader({ src: '/a.jpg', width: 100, quality: 150 })).toBe(
      'https://demo.b-cdn.net/a.jpg?width=100&quality=100',
    );
    expect(loader({ src: '/a.jpg', width: 100, quality: 0 })).toBe('https://demo.b-cdn.net/a.jpg?width=100');
  });

  test("an image's own src params win over global params, and Next's width wins over both", () => {
    const withParams = createBunnyLoader({ domain: 'demo.b-cdn.net', params: { sharpen: true, blur: 5 } });

    expect(withParams({ src: '/a.jpg?blur=20&width=10', width: 640 })).toBe(
      'https://demo.b-cdn.net/a.jpg?blur=20&sharpen=true&width=640',
    );
  });

  test('same-origin without a domain', () => {
    expect(createBunnyLoader()({ src: '/_next/static/media/hero.a1b2c3.jpg', width: 640 })).toBe(
      '/_next/static/media/hero.a1b2c3.jpg?width=640',
    );
  });

  test('rejects a domain that is not a hostname', () => {
    expect(() => createBunnyLoader({ domain: 'demo.b-cdn.net/images' })).toThrow(
      '`domain` must be a Pull Zone hostname',
    );
  });
});

describe('in next dev', () => {
  test('local images are served as they are, since Bunny cannot reach the dev server', () => {
    vi.stubEnv('NODE_ENV', 'development');

    expect(loader({ src: '/_next/static/media/hero.a1b2c3.jpg', width: 640 })).toBe(
      '/_next/static/media/hero.a1b2c3.jpg',
    );
    expect(loader({ src: '/photos/team.jpg?blur=20', width: 384 })).toBe('/photos/team.jpg?blur=20');
  });

  test('remote images on a Pull Zone still use Bunny, which can reach them', () => {
    vi.stubEnv('NODE_ENV', 'development');

    expect(loader({ src: 'https://other-zone.b-cdn.net/a.jpg', width: 384 })).toBe(
      'https://other-zone.b-cdn.net/a.jpg?width=384',
    );
  });
});

test('works as a per-image loader prop', () => {
  expectTypeOf(loader).toExtend<ImageLoader>();
});
