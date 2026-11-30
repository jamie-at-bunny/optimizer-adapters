import { expect, test } from 'vitest';

import { clampQuality } from '../src/quality.js';

test.each([
  [70, 70],
  [72.6, 73],
  [150, 100],
  [-5, 1],
  [0.4, 1],
])('clampQuality(%p) -> %p', (quality, expected) => {
  expect(clampQuality(quality)).toBe(expected);
});
