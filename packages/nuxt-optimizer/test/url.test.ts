import { normalizeZones } from '@bunny.net/optimizer-core';
import { describe, expect, test } from 'vitest';

import { type BunnyProviderConfig, resolveImageUrl } from '../src/runtime/url.js';

function config(overrides: Partial<BunnyProviderConfig> = {}): BunnyProviderConfig {
  return {
    ...normalizeZones({ domain: 'demo.b-cdn.net', remoteZones: ['other-zone.b-cdn.net'] }),
    params: {},
    dev: false,
    ...overrides,
  };
}

describe('resolveImageUrl', () => {
  test('public image with a width', () => {
    expect(resolveImageUrl('/photos/team.jpg', { width: 640 }, config())).toBe(
      'https://demo.b-cdn.net/photos/team.jpg?width=640',
    );
  });

  test('width and height crop to cover with aspect_ratio by default', () => {
    expect(resolveImageUrl('/a.jpg', { width: 1200, height: 675 }, config())).toBe(
      'https://demo.b-cdn.net/a.jpg?aspect_ratio=16:9&width=1200',
    );
  });

  test.each(['contain', 'inside'])('fit="%s" fits inside both', (fit) => {
    expect(resolveImageUrl('/a.jpg', { width: 400, height: 300, fit }, config())).toBe(
      'https://demo.b-cdn.net/a.jpg?width=400&height=300',
    );
  });

  test('size parameters in global params are ignored', () => {
    const params = { width: 100, aspect_ratio: '1:1' as const, crop: '10,10' as const, sharpen: true };

    expect(resolveImageUrl('/a.jpg', { height: 300 }, config({ params }))).toBe(
      'https://demo.b-cdn.net/a.jpg?sharpen=true&height=300',
    );
    expect(resolveImageUrl('/a.jpg', { width: 400, height: 300, fit: 'contain' }, config({ params }))).toBe(
      'https://demo.b-cdn.net/a.jpg?sharpen=true&width=400&height=300',
    );
  });

  test('format and quality', () => {
    expect(resolveImageUrl('/a.jpg', { width: 400, format: 'webp', quality: 70 }, config())).toBe(
      'https://demo.b-cdn.net/a.jpg?width=400&quality=70&format=webp',
    );
    expect(resolveImageUrl('/a.jpg', { width: 400, format: 'jpg', quality: '150' }, config())).toBe(
      'https://demo.b-cdn.net/a.jpg?width=400&quality=100&format=jpeg',
    );
  });

  test('formats Bunny cannot output, and background, are dropped', () => {
    expect(resolveImageUrl('/a.jpg', { width: 400, format: 'heic', background: 'fff' }, config())).toBe(
      'https://demo.b-cdn.net/a.jpg?width=400',
    );
  });

  test('a keyword position anchors the crop', () => {
    expect(resolveImageUrl('/a.jpg', { width: 400, height: 400, position: 'top' }, config())).toBe(
      'https://demo.b-cdn.net/a.jpg?aspect_ratio=1:1&crop_gravity=north&width=400',
    );
  });

  test('other modifiers are Bunny parameters', () => {
    expect(resolveImageUrl('/a.jpg', { width: 400, blur: 20, sharpen: true, class: 'hero' }, config())).toBe(
      'https://demo.b-cdn.net/a.jpg?width=400&blur=20&sharpen=true&class=hero',
    );
  });

  test('modifiers win over the src query, which wins over global params', () => {
    const withParams = config({ params: { sharpen: true, blur: 5, quality: 60 } });

    expect(resolveImageUrl('/a.jpg?blur=20&quality=70', { width: 640, quality: 80 }, withParams)).toBe(
      'https://demo.b-cdn.net/a.jpg?blur=20&sharpen=true&width=640&quality=80',
    );
  });

  test("local images get the app's baseURL", () => {
    expect(resolveImageUrl('/a.jpg', { width: 400 }, config(), '/docs/')).toBe(
      'https://demo.b-cdn.net/docs/a.jpg?width=400',
    );
    expect(resolveImageUrl('/docs/a.jpg', { width: 400 }, config(), '/docs/')).toBe(
      'https://demo.b-cdn.net/docs/a.jpg?width=400',
    );
  });

  test('remote image on the Pull Zone or a remote zone', () => {
    expect(resolveImageUrl('https://demo.b-cdn.net/a.jpg', { width: 384 }, config())).toBe(
      'https://demo.b-cdn.net/a.jpg?width=384',
    );
    expect(resolveImageUrl('https://other-zone.b-cdn.net/a.jpg', { width: 384 }, config())).toBe(
      'https://other-zone.b-cdn.net/a.jpg?width=384',
    );
  });

  test('remote image elsewhere is left untouched', () => {
    expect(resolveImageUrl('https://images.example.com/a.jpg', { width: 384 }, config())).toBe(
      'https://images.example.com/a.jpg',
    );
  });

  test('svg is served without params', () => {
    expect(resolveImageUrl('/logo.svg', { width: 384, format: 'webp' }, config())).toBe(
      'https://demo.b-cdn.net/logo.svg',
    );
  });

  test('same-origin without a domain', () => {
    expect(resolveImageUrl('/a.jpg', { width: 640 }, config({ domain: undefined }))).toBe('/a.jpg?width=640');
  });

  test('in dev, local images are served as they are and remote zones still use Bunny', () => {
    const dev = config({ dev: true });

    expect(resolveImageUrl('/a.jpg', { width: 640 }, dev, '/docs/')).toBe('/docs/a.jpg');
    expect(resolveImageUrl('https://other-zone.b-cdn.net/a.jpg', { width: 384 }, dev)).toBe(
      'https://other-zone.b-cdn.net/a.jpg?width=384',
    );
  });
});
