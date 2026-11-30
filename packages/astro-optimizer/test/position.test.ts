import { describe, expect, test } from 'vitest';

import { parsePosition, toSharpPosition } from '../src/position.js';

describe('parsePosition', () => {
  test.each([
    ['center', { x: 0.5, y: 0.5 }],
    ['top', { x: 0.5, y: 0 }],
    ['bottom', { x: 0.5, y: 1 }],
    ['left', { x: 0, y: 0.5 }],
    ['right', { x: 1, y: 0.5 }],
    ['top left', { x: 0, y: 0 }],
    ['left top', { x: 0, y: 0 }],
    ['bottom right', { x: 1, y: 1 }],
    ['right-bottom', { x: 1, y: 1 }],
    ['Top Center', { x: 0.5, y: 0 }],
    ['center top', { x: 0.5, y: 0 }],
    ['25% 75%', { x: 0.25, y: 0.75 }],
    ['30%', { x: 0.3, y: 0.5 }],
    ['left 30%', { x: 0, y: 0.3 }],
    ['30% bottom', { x: 0.3, y: 1 }],
    ['12.5% 0%', { x: 0.125, y: 0 }],
    ['150% 0%', { x: 1, y: 0 }],
  ])('%p', (position, anchor) => {
    expect(parsePosition(position)).toEqual(anchor);
  });

  test.each([undefined, '', '   ', 'entropy', 'attention', '10px 20px', 'left top 10%', 'nowhere'])(
    '%p is not recognised',
    (position) => {
      expect(parsePosition(position)).toBeUndefined();
    },
  );
});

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
