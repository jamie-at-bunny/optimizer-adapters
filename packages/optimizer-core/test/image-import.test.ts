import { describe, expect, test } from 'vitest';

import { getImageImportQuery, isImageImport, toImageImport } from '../src/image-import.js';
import { buildBunnyQuery } from '../src/url.js';

describe('toImageImport', () => {
  test.each([
    ['./team.jpg', { width: 640 }, './team.jpg?bunny-optimizer&width=640'],
    ['team.jpg?blur=5', { width: 400, height: 300 }, 'team.jpg?bunny-optimizer&width=400&height=300&blur=5'],
    ['./team.jpg#top', { width: 640.4 }, './team.jpg?bunny-optimizer&width=640'],
  ])('%s at %o is %s', (path, size, expected) => {
    expect(toImageImport(path, size)).toBe(expected);
  });
});

test.each([
  ['bunny-optimizer&width=640', true],
  ['url', false],
  ['', false],
])('isImageImport(%p) is %p', (query, expected) => {
  expect(isImageImport(query)).toBe(expected);
});

describe('getImageImportQuery', () => {
  test('turns the size into Bunny parameters, after the defaults and the import own parameters', () => {
    expect(getImageImportQuery('bunny-optimizer&width=640&blur=5', { quality: 80, blur: 10 })).toBe(
      '?quality=80&blur=5&width=640',
    );
  });

  test('crops exactly with the original size', () => {
    expect(getImageImportQuery('bunny-optimizer&width=400&height=400', {}, { width: 1600, height: 1000 })).toBe(
      '?crop=1000,1000&width=400',
    );
  });

  test('ignores size parameters in the defaults', () => {
    expect(getImageImportQuery('bunny-optimizer&width=640', { width: 100, crop: '10,10', sharpen: true })).toBe(
      '?sharpen=true&width=640',
    );
  });
});

test('buildBunnyQuery leaves out undefined parameters, and is empty without any', () => {
  expect(buildBunnyQuery({ width: 640, crop: '10,10', quality: undefined })).toBe('?width=640&crop=10,10');
  expect(buildBunnyQuery({})).toBe('');
});
