import { describe, expect, test } from 'vitest';

import { getEncodeParams, resolveQuality } from '../src/transform.js';

describe('getEncodeParams', () => {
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
    ['0.4', 1],
  ])('%p -> %p', (quality, expected) => {
    expect(resolveQuality(quality as never)).toBe(expected as never);
  });
});
