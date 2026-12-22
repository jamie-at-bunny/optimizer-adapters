import { describe, expect, test, vi } from 'vitest';

import { createHtmlImageOptimizer, limitSizes } from '../src/html.js';
import type { BunnyParams } from '../src/types.js';

const optimize = createHtmlImageOptimizer({ domain: 'demo.b-cdn.net', widths: [640, 1280] });
const zone = 'https://demo.b-cdn.net';
const size = (width: number, height: number) => () => ({ width, height });

describe('createHtmlImageOptimizer', () => {
  test("no width, and an original that isn't known: one resized src, since a srcset could shrink the image", () => {
    expect(optimize({ src: '/a.jpg' })).toEqual({ src: `${zone}/a.jpg?width=1280` });
    expect(optimize({ src: '/a.jpg', original: () => undefined })).toEqual({ src: `${zone}/a.jpg?width=1280` });
  });

  test('no width: a srcset across the widths, and sizes, up to the original width', () => {
    expect(optimize({ src: '/a.jpg', original: size(4000, 3000) })).toEqual({
      src: `${zone}/a.jpg?width=1280`,
      srcset: `${zone}/a.jpg?width=640 640w, ${zone}/a.jpg?width=1280 1280w`,
      sizes: 'min(100vw, 4000px)',
    });
  });

  test('an existing sizes is kept, up to the original width', () => {
    expect(optimize({ src: '/a.jpg', sizes: '50vw', original: size(4000, 3000) })).toEqual({
      src: `${zone}/a.jpg?width=1280`,
      srcset: `${zone}/a.jpg?width=640 640w, ${zone}/a.jpg?width=1280 1280w`,
      sizes: 'min(50vw, 4000px)',
    });
  });

  test('the srcset stops at the original width', () => {
    expect(optimize({ src: '/a.jpg', original: size(1000, 500) })).toMatchObject({
      src: `${zone}/a.jpg?width=1000`,
      srcset: `${zone}/a.jpg?width=640 640w, ${zone}/a.jpg?width=1000 1000w`,
      sizes: 'min(100vw, 1000px)',
    });
    expect(optimize({ src: '/icon.png', original: size(64, 64) })).toMatchObject({
      src: `${zone}/icon.png?width=64`,
      srcset: `${zone}/icon.png?width=64 64w`,
      sizes: 'min(100vw, 64px)',
    });
  });

  test('an aspect_ratio in the src narrows the original', () => {
    expect(optimize({ src: '/a.jpg?aspect_ratio=1:1', original: size(1600, 800) })).toMatchObject({
      src: `${zone}/a.jpg?aspect_ratio=1:1&width=800`,
      sizes: 'min(100vw, 800px)',
    });
  });

  test.each([
    'crop=100,100',
    'height=100',
    'class=thumb',
    'rotate=90',
    'face_crop=true',
    'aspect_ratio=x',
    'aspect_ratio=1:99999999',
  ])('%s changes the output size in ways the srcset cannot know, so there is none', (query) => {
    expect(optimize({ src: `/a.jpg?${query}`, original: size(1600, 800) })).not.toHaveProperty('srcset');
  });

  test('a global class or rotate drops the srcset, but global size params are ignored', () => {
    const srcset = (params: BunnyParams) =>
      createHtmlImageOptimizer({ params })({ src: '/a.jpg', original: size(1600, 800) })?.srcset;

    expect(srcset({ class: 'thumb' })).toBeUndefined();
    expect(srcset({ rotate: 90 })).toBeUndefined();
    expect(srcset({ crop: '10,10', height: 5 })).toContain('1600w');
  });

  test('a percentage width sizes the image itself, so it always gets a srcset', () => {
    expect(optimize({ src: '/a.jpg', width: '100%' })).toEqual({
      src: `${zone}/a.jpg?width=1280`,
      srcset: `${zone}/a.jpg?width=640 640w, ${zone}/a.jpg?width=1280 1280w`,
      sizes: '100vw',
    });
    expect(optimize({ src: '/a.jpg', width: '100%', original: size(500, 500) })).toEqual({
      src: `${zone}/a.jpg?width=500`,
      srcset: `${zone}/a.jpg?width=500 500w`,
      sizes: 'min(100vw, 500px)',
    });
  });

  test('the original is only looked up when it is needed', () => {
    const original = vi.fn(size(1600, 800));

    optimize({ src: '/a.jpg', width: 400, original });
    optimize({ src: '/a.svg', original });
    optimize({ src: 'https://example.com/a.jpg', original });

    expect(original).not.toHaveBeenCalled();

    optimize({ src: ' /a.jpg\n', original });
    expect(original).toHaveBeenCalledExactlyOnceWith('/a.jpg');
  });

  test('a numeric or string width gives 1x and 2x', () => {
    const expected = {
      src: `${zone}/a.jpg?width=400`,
      srcset: `${zone}/a.jpg?width=400 1x, ${zone}/a.jpg?width=800 2x`,
    };

    expect(optimize({ src: '/a.jpg', width: 400 })).toEqual(expected);
    expect(optimize({ src: '/a.jpg', width: '400' })).toEqual(expected);
  });

  test('width and height crop', () => {
    expect(optimize({ src: '/a.jpg', width: 400, height: 300 })?.src).toBe(`${zone}/a.jpg?aspect_ratio=4:3&width=400`);
  });

  test.each([
    [{ src: undefined }],
    [{ src: '/a.jpg', srcset: '/a.jpg 1x' }],
    [{ src: './a.jpg' }],
    [{ src: 'https://example.com/a.jpg' }],
  ])('%o is left alone', (image) => {
    expect(optimize(image)).toBeUndefined();
  });

  test.each(['9'.repeat(400), '9'.repeat(308)])('a width too big to be real is ignored', (width) => {
    expect(createHtmlImageOptimizer({ widths: [640] })({ src: '/a.jpg', width, height: '10' })?.src).toBe(
      '/a.jpg?width=640',
    );
  });

  test('SVGs get no parameters', () => {
    expect(optimize({ src: '/logo.svg', width: 100 })).toEqual({ src: `${zone}/logo.svg` });
  });

  test('empty widths throw', () => {
    expect(() => createHtmlImageOptimizer({ widths: [0] })).toThrow('`widths`');
  });

  test('relative paths go through relativeUrl when given, with the same widths and crops', () => {
    const withRelative = createHtmlImageOptimizer(
      { domain: 'demo.b-cdn.net', widths: [640, 1280] },
      { relativeUrl: (src, { width, height }) => `${src}#${width}x${height ?? ''}` },
    );

    expect(withRelative({ src: './a.jpg', original: size(4000, 3000) })).toEqual({
      src: './a.jpg#1280x',
      srcset: './a.jpg#640x 640w, ./a.jpg#1280x 1280w',
      sizes: 'min(100vw, 4000px)',
    });
    expect(withRelative({ src: 'img/a.jpg', width: 400, height: 300 })).toEqual({
      src: 'img/a.jpg#400x300',
      srcset: 'img/a.jpg#400x300 1x, img/a.jpg#800x600 2x',
    });
    expect(withRelative({ src: './logo.svg' })).toBeUndefined();
    expect(withRelative({ src: '/a.jpg', width: 400 })?.src).toBe(`${zone}/a.jpg?width=400`);
  });
});

describe('limitSizes', () => {
  test.each([
    ['100vw', 'min(100vw, 800px)'],
    ['(min-width: 60rem) 60rem, 100vw', '(min-width: 60rem) min(60rem, 800px), min(100vw, 800px)'],
    [
      '(min-width: 1px) and (max-width: 9px)  calc(50vw - 2rem)',
      '(min-width: 1px) and (max-width: 9px) min(calc(50vw - 2rem), 800px)',
    ],
    ['(min-width: 60rem)\n\t60rem,\n100vw', '(min-width: 60rem) min(60rem, 800px), min(100vw, 800px)'],
    ['auto, 100vw', 'auto, min(100vw, 800px)'],
    ['', ''],
  ])('%s', (sizes, limited) => {
    expect(limitSizes(sizes, 800)).toBe(limited);
  });
});

test('whitespace browsers ignore around or inside a src is ignored', () => {
  const optimize = createHtmlImageOptimizer({ domain: 'demo.b-cdn.net', widths: [640] }, { relativeUrl: (src) => src });

  expect(optimize({ src: ' \n/a\n.jpg\t ' })?.src).toBe('https://demo.b-cdn.net/a.jpg?width=640');
  expect(optimize({ src: ' a.jpg ' })?.src).toBe('a.jpg');
  expect(optimize({ src: '\n https://elsewhere.example.com/a.jpg' })).toBeUndefined();
  expect(optimize({ src: ' data:image/png;base64,AAAA' })).toBeUndefined();
});
