import { IMAGE_LOADER, type ImageLoader } from '@angular/common';
import { afterEach, beforeEach, describe, expect, expectTypeOf, test } from 'vitest';

import { createBunnyLoader, provideBunnyLoader } from '../src/index.js';

const loader = createBunnyLoader({ domain: 'demo.b-cdn.net', remoteZones: ['other-zone.b-cdn.net'] });

const angularGlobals = globalThis as { ngDevMode?: boolean };

function setDevMode(enabled: boolean) {
  angularGlobals.ngDevMode = enabled;
}

beforeEach(() => {
  setDevMode(false);
});

afterEach(() => {
  delete angularGlobals.ngDevMode;
});

describe('createBunnyLoader', () => {
  test('root-relative image', () => {
    expect(loader({ src: '/photos/team.jpg', width: 640 })).toBe('https://demo.b-cdn.net/photos/team.jpg?width=640');
  });

  test('relative image resolves from the site root', () => {
    expect(loader({ src: 'assets/team.jpg', width: 640 })).toBe('https://demo.b-cdn.net/assets/team.jpg?width=640');
  });

  test('the src attribute, which Angular requests without a width', () => {
    expect(loader({ src: '/photos/team.jpg' })).toBe('https://demo.b-cdn.net/photos/team.jpg');
  });

  test('remote image on the Pull Zone or a remote zone', () => {
    expect(loader({ src: 'https://demo.b-cdn.net/uploads/a.jpg', width: 384 })).toBe(
      'https://demo.b-cdn.net/uploads/a.jpg?width=384',
    );
    expect(loader({ src: 'https://other-zone.b-cdn.net/a.jpg', width: 384 })).toBe(
      'https://other-zone.b-cdn.net/a.jpg?width=384',
    );
  });

  test.each(['https://images.example.com/a.jpg', 'blob:https://example.com/1234'])('%s is left untouched', (src) => {
    expect(loader({ src, width: 384 })).toBe(src);
  });

  test('fractional widths from density srcsets are rounded', () => {
    expect(loader({ src: '/a.jpg', width: 333 * 1.5 })).toBe('https://demo.b-cdn.net/a.jpg?width=500');
  });

  test('svg is served without params', () => {
    expect(loader({ src: '/logo.svg', width: 384 })).toBe('https://demo.b-cdn.net/logo.svg');
  });

  test('placeholders ask for a low quality', () => {
    expect(loader({ src: '/a.jpg', width: 30, isPlaceholder: true })).toBe(
      'https://demo.b-cdn.net/a.jpg?width=30&quality=20',
    );
  });

  test("placeholders keep the image's own quality", () => {
    expect(loader({ src: '/a.jpg', width: 30, isPlaceholder: true, loaderParams: { quality: 40 } })).toBe(
      'https://demo.b-cdn.net/a.jpg?quality=40&width=30',
    );
    expect(loader({ src: '/a.jpg?quality=40', width: 30, isPlaceholder: true })).toBe(
      'https://demo.b-cdn.net/a.jpg?quality=40&width=30',
    );
  });

  test('a width in loaderParams or params never reaches the src attribute or preloads', () => {
    const withParams = createBunnyLoader({ domain: 'demo.b-cdn.net', params: { width: 50 } });

    expect(withParams({ src: '/a.jpg', loaderParams: { width: 1, blur: 5 } })).toBe(
      'https://demo.b-cdn.net/a.jpg?blur=5',
    );
  });

  test('size parameters in global params are ignored, but loaderParams can crop', () => {
    const withParams = createBunnyLoader({ domain: 'demo.b-cdn.net', params: { height: 100, aspect_ratio: '1:1' } });

    expect(withParams({ src: '/a.jpg', width: 640 })).toBe('https://demo.b-cdn.net/a.jpg?width=640');
    expect(withParams({ src: '/a.jpg', width: 640, loaderParams: { aspect_ratio: '16:9' } })).toBe(
      'https://demo.b-cdn.net/a.jpg?aspect_ratio=16:9&width=640',
    );
  });

  test('ignores the height Angular derives from the aspect ratio', () => {
    expect(loader({ src: '/a.jpg', width: 640, height: 427 })).toBe('https://demo.b-cdn.net/a.jpg?width=640');
  });

  test("loaderParams win over the src query, which wins over global params, and Angular's width wins over all", () => {
    const withParams = createBunnyLoader({ domain: 'demo.b-cdn.net', params: { sharpen: true, blur: 5, quality: 60 } });

    expect(
      withParams({ src: '/a.jpg?blur=20&quality=70&width=10', width: 640, loaderParams: { quality: 80, width: 1 } }),
    ).toBe('https://demo.b-cdn.net/a.jpg?blur=20&sharpen=true&quality=80&width=640');
  });

  test('same-origin without a domain', () => {
    expect(createBunnyLoader()({ src: 'hero.jpg', width: 640 })).toBe('/hero.jpg?width=640');
  });

  test('rejects a domain that is not a hostname', () => {
    expect(() => createBunnyLoader({ domain: 'demo.b-cdn.net/images' })).toThrow(
      '`domain` must be a Pull Zone hostname',
    );
  });

  test('is an ImageLoader', () => {
    expectTypeOf(loader).toExtend<ImageLoader>();
  });
});

describe('in dev mode', () => {
  test('local images are served as they are, since Bunny cannot reach the dev server', () => {
    setDevMode(true);

    expect(loader({ src: '/photos/team.jpg?blur=20', width: 384 })).toBe('/photos/team.jpg?blur=20');
    expect(loader({ src: 'assets/team.jpg', width: 384 })).toBe('assets/team.jpg');
  });

  test('remote images on a Pull Zone still use Bunny, which can reach them', () => {
    setDevMode(true);

    expect(loader({ src: 'https://other-zone.b-cdn.net/a.jpg', width: 384 })).toBe(
      'https://other-zone.b-cdn.net/a.jpg?width=384',
    );
  });
});

describe('provideBunnyLoader', () => {
  test('provides the loader as IMAGE_LOADER', () => {
    const [provider] = provideBunnyLoader({ domain: 'demo.b-cdn.net' }) as [
      { provide: unknown; useValue: ImageLoader },
    ];

    expect(provider.provide).toBe(IMAGE_LOADER);
    expect(provider.useValue({ src: '/a.jpg', width: 100 })).toBe('https://demo.b-cdn.net/a.jpg?width=100');
  });
});
