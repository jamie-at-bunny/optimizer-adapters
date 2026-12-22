import { describe, expect, test } from 'vitest';

import { CENTER } from '../src/position.js';
import {
  getCoverCrop,
  getCropParams,
  getEncodeParams,
  getOrientedSize,
  getResizeParams,
  isSupportedFit,
  isSupportedFormat,
  normalizeWidths,
  parseSize,
  toBunnyFormat,
} from '../src/transform.js';

const landscape = { width: 1600, height: 1000 };

describe('getResizeParams', () => {
  test('no dimensions', () => {
    expect(getResizeParams({})).toEqual({});
  });

  test('width only', () => {
    expect(getResizeParams({ width: 800 })).toEqual({ width: 800 });
  });

  test('height only', () => {
    expect(getResizeParams({ height: 300 })).toEqual({ height: 300 });
  });

  test('fractional sizes are rounded, since Bunny ignores them', () => {
    expect(getResizeParams({ width: 499.5 })).toEqual({ width: 500 });
    expect(getResizeParams({ width: 499.5, height: 333 })).toEqual({ aspect_ratio: '500:333', width: 500 });
    expect(getResizeParams({ width: 499.5, height: 333 }, { width: 1000, height: 666 })).toEqual({ width: 500 });
  });

  test('infinite sizes are ignored', () => {
    expect(getResizeParams({ width: Infinity, height: 10 })).toEqual({ height: 10 });
  });

  test('matching aspect ratio only sends width', () => {
    expect(getResizeParams({ width: 800, height: 500 }, landscape)).toEqual({ width: 800 });
  });

  test('rounding from srcset heights does not trigger a crop', () => {
    const original = { width: 1600, height: 1067 };

    expect(getResizeParams({ width: 640, height: 427 }, original)).toEqual({ width: 640 });
    expect(getResizeParams({ width: 1600, height: 1068 }, original)).toEqual({ width: 1600 });
    expect(getResizeParams({ width: 3840, height: 2563 }, original)).toEqual({ width: 3840 });
  });

  test('a deliberate small change in shape still crops', () => {
    expect(getResizeParams({ width: 1600, height: 1000 }, { width: 1600, height: 1067 })).toEqual({
      crop: '1600,1000',
      width: 1600,
    });
  });

  test('cover is the default and crops a centred region', () => {
    expect(getResizeParams({ width: 400, height: 400 }, landscape)).toEqual({ crop: '1000,1000', width: 400 });
  });

  test('cover crops a taller target from a landscape source', () => {
    expect(getResizeParams({ width: 300, height: 400, fit: 'cover' }, landscape)).toEqual({
      crop: '750,1000',
      width: 300,
    });
  });

  test('cover crops a wider target from a portrait source', () => {
    expect(getResizeParams({ width: 1600, height: 400 }, { width: 1000, height: 1500 })).toEqual({
      crop: '1000,250',
      width: 1600,
    });
  });

  test('cover with a position adds crop gravity on the axis the crop can move along', () => {
    expect(getResizeParams({ width: 400, height: 400, position: 'top right' }, landscape)).toEqual({
      crop: '1000,1000',
      crop_gravity: 'east',
      width: 400,
    });
    expect(getResizeParams({ width: 400, height: 100, position: 'bottom left' }, landscape)).toEqual({
      crop: '1600,400',
      crop_gravity: 'south',
      width: 400,
    });
  });

  test('cover with a percentage position crops at pixel offsets', () => {
    expect(getResizeParams({ width: 400, height: 400, position: '25% 50%' }, landscape)).toEqual({
      crop: '1000,1000,150,0',
      width: 400,
    });
  });

  test('a position the crop cannot move along is dropped', () => {
    expect(getResizeParams({ width: 400, height: 400, position: 'top' }, landscape)).toEqual({
      crop: '1000,1000',
      width: 400,
    });
  });

  test('unrecognised positions crop from the centre', () => {
    expect(getResizeParams({ width: 400, height: 400, position: 'entropy' }, landscape)).toEqual({
      crop: '1000,1000',
      width: 400,
    });
  });

  test('cover without the source size uses aspect_ratio', () => {
    expect(getResizeParams({ width: 1200, height: 675 })).toEqual({ aspect_ratio: '16:9', width: 1200 });
  });

  test('cover without the source size uses crop_gravity for keyword positions', () => {
    expect(getResizeParams({ width: 400, height: 400, position: 'top' })).toEqual({
      aspect_ratio: '1:1',
      crop_gravity: 'north',
      width: 400,
    });
    expect(getResizeParams({ width: 400, height: 400, position: 'right bottom' })).toEqual({
      aspect_ratio: '1:1',
      crop_gravity: 'southeast',
      width: 400,
    });
  });

  test('cover without the source size ignores centre and percentage positions', () => {
    expect(getResizeParams({ width: 400, height: 400, position: 'center' })).toEqual({
      aspect_ratio: '1:1',
      width: 400,
    });
    expect(getResizeParams({ width: 400, height: 400, position: '25% 50%' })).toEqual({
      aspect_ratio: '1:1',
      width: 400,
    });
  });

  test.each(['contain', 'inside', 'scale-down'])('%s fits inside the box', (fit) => {
    expect(getResizeParams({ width: 400, height: 400, fit }, landscape)).toEqual({ width: 400, height: 400 });
  });

  test.each(['fill', 'outside', 'none', 'unknown-fit'])('%s falls back to cover', (fit) => {
    expect(getResizeParams({ width: 400, height: 400, fit }, landscape)).toEqual({ crop: '1000,1000', width: 400 });
  });
});

describe('isSupportedFit', () => {
  test.each(['cover', 'contain', 'inside', 'scale-down'])('%s is supported', (fit) => {
    expect(isSupportedFit(fit)).toBe(true);
  });

  test.each(['fill', 'outside', 'none', 'toString'])('%s is not', (fit) => {
    expect(isSupportedFit(fit)).toBe(false);
  });
});

describe('getCropParams', () => {
  const wide = { width: 1600, height: 400 };

  test('centre needs no gravity', () => {
    expect(getCropParams(landscape, wide, CENTER)).toEqual({ crop: '1600,400' });
  });

  test.each([
    [{ x: 0.5, y: 0 }, 'north'],
    [{ x: 0, y: 1 }, 'south'],
    [{ x: 1, y: 0.5 }, 'center'],
  ])('keyword anchor %o uses crop_gravity %s', (anchor, gravity) => {
    const expected = gravity === 'center' ? { crop: '1600,400' } : { crop: '1600,400', crop_gravity: gravity };

    expect(getCropParams(landscape, wide, anchor)).toEqual(expected);
  });

  test('corner anchors on a crop smaller on both axes', () => {
    expect(getCropParams(landscape, { width: 800, height: 500 }, { x: 1, y: 1 })).toEqual({
      crop: '800,500',
      crop_gravity: 'southeast',
    });
  });

  test('anchors between keywords become offsets from the top left', () => {
    expect(getCropParams(landscape, wide, { x: 0.5, y: 0.3 })).toEqual({ crop: '1600,400,0,180' });
    expect(getCropParams(landscape, { width: 800, height: 500 }, { x: 0.25, y: 1 })).toEqual({
      crop: '800,500,200,500',
    });
  });
});

describe('getCoverCrop', () => {
  test('returns undefined when ratios match', () => {
    expect(getCoverCrop(landscape, 160, 100)).toBeUndefined();
  });

  test('never exceeds the source', () => {
    const crop = getCoverCrop({ width: 999, height: 333 }, 7, 3);

    expect(crop).toEqual({ width: 777, height: 333 });
  });
});

describe('isSupportedFormat', () => {
  test.each(['webp', 'avif', 'jpeg', 'jpg', 'png', 'gif'])('%s is supported', (format) => {
    expect(isSupportedFormat(format)).toBe(true);
  });

  test.each(['svg', 'tiff', 'heic', 'toString'])('%s is not', (format) => {
    expect(isSupportedFormat(format)).toBe(false);
  });
});

describe('toBunnyFormat', () => {
  test('maps jpg to jpeg', () => {
    expect(toBunnyFormat('jpg')).toBe('jpeg');
  });

  test.each([
    ['WEBP', 'webp'],
    ['JPG', 'jpeg'],
    ['Avif', 'avif'],
  ])('%s in any case maps to %s', (format, expected) => {
    expect(toBunnyFormat(format)).toBe(expected);
  });

  test.each(['svg', 'tiff', 'toString'])('%s has no Bunny format', (format) => {
    expect(toBunnyFormat(format)).toBeUndefined();
  });
});

describe('getEncodeParams', () => {
  test('maps the format and clamps the quality', () => {
    expect(getEncodeParams('jpg', '150')).toEqual({ format: 'jpeg', quality: 100 });
  });

  test('maps a quality preset', () => {
    expect(getEncodeParams(undefined, 'high')).toEqual({ quality: 80 });
  });

  test.each([
    ['tiff', 'extreme'],
    [undefined, 0],
  ])('leaves out format %p and quality %p', (format, quality) => {
    expect(getEncodeParams(format, quality)).toEqual({});
  });
});

describe('parseSize', () => {
  test.each([
    [400, 400],
    ['400', 400],
    [' 12.5 ', 12.5],
    ['400px', undefined],
    [0, undefined],
    [-1, undefined],
    [true, undefined],
  ])('%p -> %p', (value, expected) => {
    expect(parseSize(value)).toBe(expected);
  });
});

describe('normalizeWidths', () => {
  test('rounds, dedupes and sorts', () => {
    expect(normalizeWidths([1280, 640.4, 640, 0])).toEqual([640, 1280]);
  });

  test('throws without a positive width', () => {
    expect(() => normalizeWidths([0, -5])).toThrow('`widths`');
  });
});

describe('getOrientedSize', () => {
  test.each([undefined, 1, 3])('orientation %p keeps the size', (orientation) => {
    expect(getOrientedSize(1600, 1000, orientation)).toEqual({ width: 1600, height: 1000 });
  });

  test.each([5, 6, 7, 8])('orientation %p turns a quarter, swapping the size', (orientation) => {
    expect(getOrientedSize(1600, 1000, orientation)).toEqual({ width: 1000, height: 1600 });
  });
});
