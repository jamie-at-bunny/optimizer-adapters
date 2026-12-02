import { describe, expect, test } from 'vitest';

import { clampQuality, resolveQuality } from '../src/quality.js';

test.each([
  [70, 70],
  [72.6, 73],
  [150, 100],
  [-5, 1],
  [0.4, 1],
])('clampQuality(%p) -> %p', (quality, expected) => {
  expect(clampQuality(quality)).toBe(expected);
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
    ['High', 80],
    ['extreme', undefined],
    ['toString', undefined],
    ['0.4', 1],
  ])('%p -> %p', (quality, expected) => {
    expect(resolveQuality(quality as never)).toBe(expected as never);
  });
});
