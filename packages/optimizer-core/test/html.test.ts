import { describe, expect, test } from 'vitest';

import { createHtmlImageOptimizer } from '../src/html.js';

const optimize = createHtmlImageOptimizer({ domain: 'demo.b-cdn.net', widths: [640, 1280] });
const zone = 'https://demo.b-cdn.net';

describe('createHtmlImageOptimizer', () => {
  test('no width: a srcset across the widths, and sizes', () => {
    expect(optimize({ src: '/a.jpg' })).toEqual({
      src: `${zone}/a.jpg?width=1280`,
      srcset: `${zone}/a.jpg?width=640 640w, ${zone}/a.jpg?width=1280 1280w`,
      sizes: '100vw',
    });
  });

  test('an existing sizes is not replaced', () => {
    expect(optimize({ src: '/a.jpg', sizes: '50vw' })).toEqual({
      src: `${zone}/a.jpg?width=1280`,
      srcset: `${zone}/a.jpg?width=640 640w, ${zone}/a.jpg?width=1280 1280w`,
    });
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

    expect(withRelative({ src: './a.jpg' })).toEqual({
      src: './a.jpg#1280x',
      srcset: './a.jpg#640x 640w, ./a.jpg#1280x 1280w',
      sizes: '100vw',
    });
    expect(withRelative({ src: 'img/a.jpg', width: 400, height: 300 })).toEqual({
      src: 'img/a.jpg#400x300',
      srcset: 'img/a.jpg#400x300 1x, img/a.jpg#800x600 2x',
    });
    expect(withRelative({ src: './logo.svg' })).toBeUndefined();
    expect(withRelative({ src: '/a.jpg', width: 400 })?.src).toBe(`${zone}/a.jpg?width=400`);
  });
});

test('whitespace browsers ignore around or inside a src is ignored', () => {
  const optimize = createHtmlImageOptimizer({ domain: 'demo.b-cdn.net', widths: [640] }, { relativeUrl: (src) => src });

  expect(optimize({ src: ' \n/a\n.jpg\t ' })?.src).toBe('https://demo.b-cdn.net/a.jpg?width=640');
  expect(optimize({ src: ' a.jpg ' })?.src).toBe('a.jpg');
  expect(optimize({ src: '\n https://elsewhere.example.com/a.jpg' })).toBeUndefined();
  expect(optimize({ src: ' data:image/png;base64,AAAA' })).toBeUndefined();
});
