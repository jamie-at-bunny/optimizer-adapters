import { transformBaseImageProps, transformBaseSourceProps } from '@unpic/core/base';
import { describe, expect, test } from 'vitest';

import { createBunnyTransformer } from '../src/index.js';

// Every `@unpic/*` component, from Solid to Lit, builds its attributes with these, so they stand in for all of them.
const transformer = createBunnyTransformer({ domain: 'demo.b-cdn.net', params: { sharpen: true } });
const zone = 'https://demo.b-cdn.net';

function srcset(value: unknown): string[] {
  return String(value).split(/,\s*/);
}

describe('with @unpic/core', () => {
  test('a fixed image gets 1x and 2x crops, with operations on every candidate', () => {
    const image = transformBaseImageProps({
      src: '/a.jpg',
      width: 400,
      height: 300,
      layout: 'fixed',
      transformer,
      operations: { blur: 5 },
    });

    expect(image.src).toBe(`${zone}/a.jpg?sharpen=true&aspect_ratio=4:3&width=400&blur=5`);
    expect(srcset(image.srcset)).toEqual([
      `${zone}/a.jpg?sharpen=true&aspect_ratio=4:3&width=400&blur=5 400w`,
      `${zone}/a.jpg?sharpen=true&aspect_ratio=4:3&width=800&blur=5 800w`,
    ]);
  });

  test('a full-width image gets a width for every breakpoint', () => {
    const image = transformBaseImageProps({ src: '/a.jpg', layout: 'fullWidth', transformer });
    const entries = srcset(image.srcset);

    expect(entries.length).toBeGreaterThan(3);
    expect(
      entries.every((entry) => /^https:\/\/demo\.b-cdn\.net\/a\.jpg\?sharpen=true&width=(\d+) \1w$/.test(entry)),
    ).toBe(true);
  });

  test('a <source> asks Bunny for its type', () => {
    const source = transformBaseSourceProps({
      src: '/a.jpg',
      width: 400,
      height: 300,
      layout: 'constrained',
      type: 'image/avif',
      transformer,
    });

    expect(srcset(source.srcset).every((entry) => entry.includes('&format=avif '))).toBe(true);
  });

  test('operations are typed as Bunny parameters', () => {
    const props = { src: '/a.jpg', width: 400, height: 300, layout: 'fixed', transformer } as const;

    expect(transformBaseImageProps({ ...props, operations: { flip: true, new_param: 'x' } }).src).toContain(
      'flip=true&new_param=x',
    );
    // @ts-expect-error Bunny only rotates by quarter turns.
    transformBaseImageProps({ ...props, operations: { rotate: 45 } });
  });

  test('images Bunny cannot reach keep their URL', () => {
    const image = transformBaseImageProps({
      src: 'https://images.example.com/a.jpg',
      width: 400,
      height: 300,
      layout: 'fixed',
      transformer,
    });

    expect(image.src).toBe('https://images.example.com/a.jpg');
  });
});
