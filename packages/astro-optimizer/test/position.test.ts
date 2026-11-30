import { describe, expect, test } from 'vitest';

import { toSharpPosition } from '../src/position.js';

describe('toSharpPosition', () => {
  test.each([
    [{ x: 0.5, y: 0.5 }, 'center'],
    [{ x: 0.5, y: 0 }, 'top'],
    [{ x: 0, y: 0.5 }, 'left'],
    [{ x: 1, y: 1 }, 'right bottom'],
    [{ x: 0, y: 0 }, 'left top'],
    [{ x: 0.3, y: 0.9 }, 'bottom'],
    [{ x: 0.2, y: 0.9 }, 'left bottom'],
    [{ x: 0.8, y: 0.3 }, 'right'],
  ])('%o -> %p', (anchor, expected) => {
    expect(toSharpPosition(anchor)).toBe(expected);
  });
});
