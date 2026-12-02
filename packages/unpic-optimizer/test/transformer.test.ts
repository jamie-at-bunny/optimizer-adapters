import { describe, expect, test } from 'vitest';

import { createBunnyTransformer } from '../src/index.js';

const zone = 'https://demo.b-cdn.net';
const bunny = createBunnyTransformer({ domain: 'demo.b-cdn.net', remoteZones: ['other-zone.b-cdn.net'] });

describe('createBunnyTransformer', () => {
  test('a width resizes', () => {
    expect(bunny('/photos/team.jpg', { width: 640 })).toBe(`${zone}/photos/team.jpg?width=640`);
  });

  test('width and height crop to cover, or fit inside with fit', () => {
    expect(bunny('/a.jpg', { width: 1200, height: 675 })).toBe(`${zone}/a.jpg?aspect_ratio=16:9&width=1200`);
    expect(bunny('/a.jpg', { width: 400, height: 300, fit: 'contain' })).toBe(`${zone}/a.jpg?width=400&height=300`);
  });

  test('a position anchors the crop', () => {
    expect(bunny('/a.jpg', { width: 400, height: 400, position: 'top' })).toBe(
      `${zone}/a.jpg?aspect_ratio=1:1&crop_gravity=north&width=400`,
    );
  });

  test('sizes Unpic passes as strings are read as numbers', () => {
    expect(bunny('/a.jpg', { width: '400', height: '300' })).toBe(`${zone}/a.jpg?aspect_ratio=4:3&width=400`);
  });

  test("sizes that aren't plain numbers are left out, as in the other integrations", () => {
    expect(bunny('/a.jpg', { width: '0x190', height: '4e2' })).toBe(`${zone}/a.jpg`);
  });

  test('format and quality are mapped and clamped, and unknown formats left to Bunny', () => {
    expect(bunny('/a.jpg', { width: 400, format: 'jpg', quality: '150' })).toBe(
      `${zone}/a.jpg?width=400&quality=100&format=jpeg`,
    );
    expect(bunny('/a.jpg', { width: 400, format: 'heic' })).toBe(`${zone}/a.jpg?width=400`);
  });

  test('other operations are Bunny parameters', () => {
    expect(bunny('/a.jpg', { width: 400, blur: 20, sharpen: true, class: 'hero' })).toBe(
      `${zone}/a.jpg?width=400&blur=20&sharpen=true&class=hero`,
    );
  });

  test('global params are defaults, below the src query and operations, and size params in them are ignored', () => {
    const withParams = createBunnyTransformer({
      domain: 'demo.b-cdn.net',
      params: { blur: 10, quality: 70, sharpen: true, width: 100, aspect_ratio: '1:1' },
    });

    expect(withParams('/a.jpg?blur=5', { width: 640, quality: 80 })).toBe(
      `${zone}/a.jpg?blur=5&sharpen=true&width=640&quality=80`,
    );
  });

  test('remote images on the Pull Zone or a remote zone, and URL objects', () => {
    expect(bunny(new URL('https://demo.b-cdn.net/a.jpg'), { width: 384 })).toBe(`${zone}/a.jpg?width=384`);
    expect(bunny('https://other-zone.b-cdn.net/a.jpg', { width: 384 })).toBe(
      'https://other-zone.b-cdn.net/a.jpg?width=384',
    );
  });

  test.each(['https://images.example.com/a.jpg', './a.jpg', 'data:image/png;base64,AAAA'])(
    '%s is left as it is',
    (src) => {
      expect(bunny(src, { width: 384 })).toBe(src);
    },
  );

  test('SVGs get no parameters', () => {
    expect(bunny('/logo.svg', { width: 384, format: 'webp' })).toBe(`${zone}/logo.svg`);
  });

  test('without a domain, root paths stay on the site', () => {
    expect(createBunnyTransformer()('/a.jpg', { width: 640 })).toBe('/a.jpg?width=640');
  });

  test('in dev, root paths are served as they are, and Pull Zone images still use Bunny', () => {
    const dev = createBunnyTransformer({ domain: 'demo.b-cdn.net', dev: true });

    expect(dev('/a.jpg', { width: 640 })).toBe('/a.jpg');
    expect(dev('https://demo.b-cdn.net/a.jpg', { width: 640 })).toBe(`${zone}/a.jpg?width=640`);
  });

  test('rejects a domain that is not a hostname', () => {
    expect(() => createBunnyTransformer({ domain: 'demo.b-cdn.net/images' })).toThrow(
      '`domain` must be a Pull Zone hostname',
    );
  });
});
