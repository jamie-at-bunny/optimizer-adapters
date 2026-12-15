import { afterEach, describe, expect, test, vi } from 'vitest';

import { createBunnyPlaceholder } from '../src/index.js';

const placeholder = createBunnyPlaceholder({ domain: 'demo.b-cdn.net' });

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('createBunnyPlaceholder', () => {
  test('a blurred placeholder as a background', () => {
    expect(placeholder('/_next/static/media/hero.a1b2c3.jpg')).toEqual({
      backgroundImage: 'url("https://demo.b-cdn.net/_next/static/media/hero.a1b2c3.jpg?width=24&blur=5&quality=50")',
      backgroundSize: 'cover',
      backgroundPosition: '50% 50%',
      backgroundRepeat: 'no-repeat',
    });
  });

  test('takes a statically imported image', () => {
    const hero = { src: '/_next/static/media/hero.a1b2c3.jpg', width: 1600, height: 900 };

    expect(placeholder(hero)?.backgroundImage).toBe(
      'url("https://demo.b-cdn.net/_next/static/media/hero.a1b2c3.jpg?width=24&blur=5&quality=50")',
    );
  });

  test('a single colour, set per image or for every image', () => {
    const colors = createBunnyPlaceholder({ domain: 'demo.b-cdn.net', placeholder: { type: 'color' } });

    expect(placeholder('/a.jpg', { type: 'color' })?.backgroundImage).toBe(
      'url("https://demo.b-cdn.net/a.jpg?width=1&height=1")',
    );
    expect(colors('/a.jpg')?.backgroundImage).toBe('url("https://demo.b-cdn.net/a.jpg?width=1&height=1")');
  });

  test('keeps global params and the src query, apart from size and quality', () => {
    const withParams = createBunnyPlaceholder({ domain: 'demo.b-cdn.net', params: { saturation: -100, width: 800 } });

    expect(withParams('/a.jpg?aspect_ratio=1:1&quality=90')?.backgroundImage).toBe(
      'url("https://demo.b-cdn.net/a.jpg?aspect_ratio=1:1&saturation=-100&width=24&blur=5&quality=50")',
    );
  });

  test.each(['https://example.com/a.jpg', '/logo.svg'])('nothing for %s, which Bunny does not optimize', (src) => {
    expect(placeholder(src)).toBeUndefined();
  });

  test('nothing for local images in next dev', () => {
    vi.stubEnv('NODE_ENV', 'development');

    expect(placeholder('/_next/static/media/hero.a1b2c3.jpg')).toBeUndefined();
    expect(placeholder('https://demo.b-cdn.net/uploads/a.jpg')).toBeDefined();
  });
});
