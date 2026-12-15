import { describe, expect, test } from 'vitest';

import { getPlaceholderParams, getPlaceholderUrl } from '../src/placeholder.js';

const source = new URL('https://demo.b-cdn.net/a.jpg');

describe('getPlaceholderParams', () => {
  test('defaults to a small, blurred, low quality image', () => {
    expect(getPlaceholderParams()).toEqual({ width: 24, blur: 5, quality: 50 });
  });

  test('takes its own width, blur and quality', () => {
    expect(getPlaceholderParams({ width: 16, blur: 20, quality: 30 })).toEqual({ width: 16, blur: 20, quality: 30 });
  });

  test.each([
    [{ width: 2 }, { width: 8 }],
    [{ width: 500 }, { width: 64 }],
    [{ width: 20.6 }, { width: 21 }],
    [{ blur: 150 }, { blur: 100 }],
    [{ blur: -1 }, { blur: 0 }],
    [{ quality: 0 }, { quality: 1 }],
  ])('keeps %o in range', (options, expected) => {
    expect(getPlaceholderParams(options)).toMatchObject(expected);
  });

  test('color is a single pixel', () => {
    expect(getPlaceholderParams({ type: 'color' })).toEqual({ width: 1, height: 1 });
  });
});

describe('getPlaceholderUrl', () => {
  test('builds a placeholder URL', () => {
    expect(getPlaceholderUrl(source)).toBe('https://demo.b-cdn.net/a.jpg?width=24&blur=5&quality=50');
  });

  test("keeps the image's crop, filters and format, and replaces its size, quality and blur", () => {
    const params = {
      crop: '822,822',
      crop_gravity: 'east',
      width: 400,
      height: 400,
      quality: 80,
      blur: 1,
      upscaling: 'resampling',
      saturation: -100,
      format: 'webp',
    } as const;

    expect(getPlaceholderUrl(source, params)).toBe(
      'https://demo.b-cdn.net/a.jpg?crop=822,822&crop_gravity=east&saturation=-100&format=webp&width=24&blur=5&quality=50',
    );
  });

  test("overrides the size in the image's own query", () => {
    expect(getPlaceholderUrl(new URL('https://demo.b-cdn.net/a.jpg?v=2&width=800'), {}, { type: 'color' })).toBe(
      'https://demo.b-cdn.net/a.jpg?v=2&width=1&height=1',
    );
  });
});
