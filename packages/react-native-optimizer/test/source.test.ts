import { describe, expect, test } from 'vitest';

import { bunnySource, createBunnySource, DEFAULT_WIDTHS } from '../src/index.js';

const bunny = createBunnySource({ domain: 'demo.b-cdn.net', remoteZones: ['other.b-cdn.net'], widths: [320, 640] });

describe('createBunnySource', () => {
  test('offers each width, cropped to the aspect ratio, with its size in pixels', () => {
    expect(bunny('https://demo.b-cdn.net/a.jpg', { aspectRatio: 16 / 9 })).toEqual([
      { uri: 'https://demo.b-cdn.net/a.jpg?aspect_ratio=16:9&width=320', width: 320, height: 180 },
      { uri: 'https://demo.b-cdn.net/a.jpg?aspect_ratio=16:9&width=640', width: 640, height: 360 },
    ]);
  });

  test("takes the aspect ratio from the box's width and height", () => {
    expect(bunny('https://demo.b-cdn.net/a.jpg', { width: 200, height: 100 })).toEqual([
      { uri: 'https://demo.b-cdn.net/a.jpg?aspect_ratio=2:1&width=320', width: 320, height: 160 },
      { uri: 'https://demo.b-cdn.net/a.jpg?aspect_ratio=2:1&width=640', width: 640, height: 320 },
    ]);
  });

  test('keeps the exact aspect ratio at widths where the height rounds', () => {
    expect(bunny('/a.jpg', { aspectRatio: 3 / 2 })).toEqual([
      { uri: 'https://demo.b-cdn.net/a.jpg?aspect_ratio=3:2&width=320', width: 320, height: 213 },
      { uri: 'https://demo.b-cdn.net/a.jpg?aspect_ratio=3:2&width=640', width: 640, height: 427 },
    ]);
    expect(bunny('/a.jpg', { aspectRatio: 9 / 16, widths: [320] })[0].uri).toBe(
      'https://demo.b-cdn.net/a.jpg?aspect_ratio=9:16&width=320',
    );
    expect(bunny('/a.jpg', { width: 300, height: 169, widths: [320] })[0].uri).toBe(
      'https://demo.b-cdn.net/a.jpg?aspect_ratio=300:169&width=320',
    );
  });

  test('uses the default widths', () => {
    const sources = createBunnySource({ domain: 'demo.b-cdn.net' })('/a.jpg', { aspectRatio: 1 });

    expect(sources.map((source) => source.width)).toEqual(DEFAULT_WIDTHS);
  });

  test('widths for one image, e.g. a placeholder', () => {
    expect(bunny('/a.jpg', { aspectRatio: 1, widths: [32], quality: 'low' })).toEqual([
      { uri: 'https://demo.b-cdn.net/a.jpg?aspect_ratio=1:1&width=32&quality=25', width: 32, height: 32 },
    ]);
  });

  test('position anchors the crop', () => {
    expect(bunny('/a.jpg', { aspectRatio: 1, position: 'top', widths: [400] })[0].uri).toBe(
      'https://demo.b-cdn.net/a.jpg?aspect_ratio=1:1&crop_gravity=north&width=400',
    );
  });

  test('contain fits the image inside the box', () => {
    expect(bunny('/a.jpg', { aspectRatio: 2, fit: 'contain', widths: [400] })[0].uri).toBe(
      'https://demo.b-cdn.net/a.jpg?width=400&height=200',
    );
  });

  test('quality and format', () => {
    expect(bunny('/a.jpg', { aspectRatio: 1, quality: 'high', format: 'webp', widths: [400] })[0].uri).toBe(
      'https://demo.b-cdn.net/a.jpg?aspect_ratio=1:1&width=400&quality=80&format=webp',
    );
  });

  test("global params are defaults, and the image's own options and src query win over them", () => {
    const withParams = createBunnySource({
      domain: 'demo.b-cdn.net',
      params: { sharpen: true, quality: 70, blur: 10, width: 999 },
      widths: [400],
    });

    expect(withParams('/a.jpg?blur=5', { aspectRatio: 1, quality: 'low' })[0].uri).toBe(
      'https://demo.b-cdn.net/a.jpg?blur=5&aspect_ratio=1:1&width=400&quality=25&sharpen=true',
    );
  });

  test("the image's params win over everything", () => {
    expect(
      bunny('/a.jpg', { aspectRatio: 1, quality: 'low', params: { quality: 40, blur: 5 }, widths: [400] })[0].uri,
    ).toBe('https://demo.b-cdn.net/a.jpg?aspect_ratio=1:1&width=400&quality=40&blur=5');
  });

  test('root paths are served from the Pull Zone', () => {
    expect(bunny('/img/a.jpg', { aspectRatio: 1, widths: [400] })[0].uri).toBe(
      'https://demo.b-cdn.net/img/a.jpg?aspect_ratio=1:1&width=400',
    );
  });

  test('remote zones are optimized, and http is upgraded to https', () => {
    expect(bunny('http://other.b-cdn.net/a.jpg', { aspectRatio: 1, widths: [400] })[0].uri).toBe(
      'https://other.b-cdn.net/a.jpg?aspect_ratio=1:1&width=400',
    );
  });

  test('other hosts keep their URL as a single source', () => {
    expect(bunny('https://example.com/a.jpg', { aspectRatio: 1 })).toEqual([{ uri: 'https://example.com/a.jpg' }]);
  });

  test('SVGs are served as they are', () => {
    expect(bunny('/logo.svg', { aspectRatio: 1 })).toEqual([{ uri: 'https://demo.b-cdn.net/logo.svg' }]);
  });

  test('bundled images pass through untouched', () => {
    const asset = { uri: 'file:///bundle/a.png', width: 10, height: 10 };

    expect(bunny(42, { aspectRatio: 1 })).toBe(42);
    expect(bunny(asset, { aspectRatio: 1 })).toBe(asset);
  });

  test('needs an aspect ratio, so iOS and Android can pick a source', () => {
    expect(() => bunny('/a.jpg', { aspectRatio: 0 })).toThrow('positive `aspectRatio`');
    expect(() => bunny('/a.jpg', { width: 100, height: 0 })).toThrow('positive `aspectRatio`');
  });

  test('rejects a domain that is not a hostname', () => {
    expect(() => createBunnySource({ domain: 'https://demo.b-cdn.net/images' })).toThrow('Pull Zone hostname');
  });
});

describe('bunnySource', () => {
  test('takes the Pull Zone options with the image options', () => {
    expect(
      bunnySource('/a.jpg', { domain: 'demo.b-cdn.net', aspectRatio: 1, widths: [400], params: { blur: 5 } }),
    ).toEqual([{ uri: 'https://demo.b-cdn.net/a.jpg?aspect_ratio=1:1&width=400&blur=5', width: 400, height: 400 }]);
  });
});
