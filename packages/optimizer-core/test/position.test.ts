import { describe, expect, test } from 'vitest';

import { parsePosition } from '../src/position.js';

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
    ['0 0', { x: 0, y: 0 }],
    ['50% 0', { x: 0.5, y: 0 }],
    ['150% 0%', { x: 1, y: 0 }],
    ['-10% 50%', { x: 0, y: 0.5 }],
    ['left -20%', { x: 0, y: 0 }],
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
