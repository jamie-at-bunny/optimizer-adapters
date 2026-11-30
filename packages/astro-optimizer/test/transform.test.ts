import { describe, expect, test } from 'vitest';

import { getEncodeParams, resolveQuality } from '../src/transform.js';

describe('getEncodeParams', () => {
  test('maps formats Bunny understands', () => {
    expect(getEncodeParams({ format: 'webp' })).toEqual({ format: 'webp' });
    expect(getEncodeParams({ format: 'avif' })).toEqual({ format: 'avif' });
    expect(getEncodeParams({ format: 'jpg' })).toEqual({ format: 'jpeg' });
    expect(getEncodeParams({ format: 'png' })).toEqual({ format: 'png' });
  });

  test('omits formats Bunny cannot output', () => {
    expect(getEncodeParams({ format: 'tiff' })).toEqual({});
    expect(getEncodeParams({ format: 'svg' })).toEqual({});
  });

  test('combines quality and format', () => {
    expect(getEncodeParams({ quality: 'high', format: 'webp' })).toEqual({ quality: 80, format: 'webp' });
  });
});

describe('resolveQuality', () => {
  test.each([
    [undefined, undefined],
    [null, undefined],
    ['', undefined],
    [70, 70],
    ['70', 70],
    ['low', 25],
    ['mid', 50],
    ['high', 80],
    ['max', 100],
    ['extreme', undefined],
    [150, 100],
    [-5, 1],
    ['0.4', 1],
    [72.6, 73],
  ])('%p -> %p', (quality, expected) => {
    expect(resolveQuality(quality as never)).toBe(expected as never);
  });
});
