import { describe, expect, test } from 'vitest';

import { normalizeZones, resolveSourceUrl } from '../src/source.js';
import { buildBunnyUrl, getDefaultParams, mergeParams, withoutParams } from '../src/url.js';

describe('buildBunnyUrl', () => {
  test('keeps crop and aspect_ratio readable', () => {
    const url = buildBunnyUrl(new URL('https://demo.b-cdn.net/a.jpg'), {
      crop: '1000,1000',
      aspect_ratio: '16:9',
      width: 400,
    });

    expect(url).toBe('https://demo.b-cdn.net/a.jpg?crop=1000,1000&aspect_ratio=16:9&width=400');
  });

  test('leaves encoded characters in the path alone', () => {
    expect(buildBunnyUrl(new URL('https://demo.b-cdn.net/a%2Cb%3A.jpg'), { width: 1 })).toBe(
      'https://demo.b-cdn.net/a%2Cb%3A.jpg?width=1',
    );
  });

  test('encodes spaces and unicode in the path', () => {
    expect(buildBunnyUrl(new URL('https://demo.b-cdn.net/my photo é.jpg'), { width: 1 })).toBe(
      'https://demo.b-cdn.net/my%20photo%20%C3%A9.jpg?width=1',
    );
  });

  test('keeps existing query params and overrides clashing ones', () => {
    expect(buildBunnyUrl(new URL('https://demo.b-cdn.net/a.jpg?v=2&width=10'), { width: 400 })).toBe(
      'https://demo.b-cdn.net/a.jpg?v=2&width=400',
    );
  });

  test('keeps the source query byte for byte, so signed URLs still verify', () => {
    expect(
      buildBunnyUrl(new URL('https://demo.b-cdn.net/a.jpg?token=ab/cd%2Bef+g&expires=1%3A2&flag'), { width: 400 }),
    ).toBe('https://demo.b-cdn.net/a.jpg?token=ab/cd%2Bef+g&expires=1%3A2&flag&width=400');
  });

  test('encodes param values', () => {
    expect(buildBunnyUrl(new URL('https://demo.b-cdn.net/a.jpg'), { text: 'a b&c=d' })).toBe(
      'https://demo.b-cdn.net/a.jpg?text=a%20b%26c%3Dd',
    );
  });

  test('no params leaves no trailing question mark', () => {
    expect(buildBunnyUrl(new URL('https://demo.b-cdn.net/logo.svg'), {})).toBe('https://demo.b-cdn.net/logo.svg');
  });

  test('skips undefined params', () => {
    expect(buildBunnyUrl(new URL('https://demo.b-cdn.net/a.jpg?blur=5'), { width: 400, blur: undefined })).toBe(
      'https://demo.b-cdn.net/a.jpg?blur=5&width=400',
    );
  });

  test('serialises booleans', () => {
    expect(buildBunnyUrl(new URL('https://demo.b-cdn.net/a.jpg'), { sharpen: true })).toBe(
      'https://demo.b-cdn.net/a.jpg?sharpen=true',
    );
  });
});

test.each(['/.//evil.com/a.jpg', '/x/..//evil.com/a.jpg'])('%s stays on the site without a domain', (src) => {
  const url = buildBunnyUrl(resolveSourceUrl(src, normalizeZones()) as URL, { width: 10 });

  expect(url).toBe('/.//evil.com/a.jpg?width=10');
  expect(new URL(url, 'https://site.com').host).toBe('site.com');
});

describe('mergeParams', () => {
  test('later layers win and keep the first key order', () => {
    expect(Object.entries(mergeParams({ width: 400, quality: 50 }, { quality: 80, sharpen: true }))).toEqual([
      ['width', 400],
      ['quality', 80],
      ['sharpen', true],
    ]);
  });

  test('undefined never clears an earlier value', () => {
    expect(mergeParams({ quality: 70 }, { quality: undefined, blur: undefined }, undefined)).toEqual({ quality: 70 });
  });
});

describe('withoutParams', () => {
  test('drops the named params', () => {
    expect(withoutParams({ quality: 70, sharpen: true, blur: 5 }, ['quality', 'blur'])).toEqual({ sharpen: true });
  });
});

describe('getDefaultParams', () => {
  test("drops size parameters and the ones in the image's query", () => {
    const params = { width: 100, crop: '10,10' as const, blur: 10, sharpen: true };

    expect(getDefaultParams(params, new URL('https://demo.b-cdn.net/a.jpg?blur=5'))).toEqual({ sharpen: true });
  });

  test("drops the image's own parameters", () => {
    const params = { quality: 60, format: 'webp' as const, sharpen: true };
    const own = { quality: 80 };

    expect(getDefaultParams(params, new URL('https://demo.b-cdn.net/a.jpg?format=png'), own)).toEqual({
      sharpen: true,
    });
  });
});
