import type { ImageTransform } from 'astro';
import { describe, expect, test } from 'vitest';

import { wrapDevService } from '../src/dev-service.js';

const src = '/_astro/hero.Bx1.jpg';

function sharpLike() {
  return {
    getURL: () => '',
    validateOptions: (options: ImageTransform) => ({ ...options, format: 'webp' }),
    getHTMLAttributes: (options: Record<string, unknown>) => options,
  };
}

describe('wrapDevService', () => {
  test("strips the bunny and bunnyPlaceholder props from the service's attributes", async () => {
    const wrapped = wrapDevService(sharpLike());

    expect(await wrapped.getHTMLAttributes({ alt: 'Hero', bunny: { blur: 5 }, bunnyPlaceholder: true })).toEqual({
      alt: 'Hero',
    });
  });

  test.each([
    ['bottom left', 'left bottom'],
    ['top right', 'right top'],
    ['20% 80%', 'left bottom'],
    ['center', 'center'],
  ])('rewrites position %p to the sharp keywords %p', async (position, expected) => {
    const wrapped = wrapDevService(sharpLike());

    expect(await wrapped.validateOptions({ src, position })).toEqual({ src, position: expected, format: 'webp' });
  });

  test.each(['entropy', 'attention'])('leaves %p for the inner service', async (position) => {
    const wrapped = wrapDevService(sharpLike());

    expect(await wrapped.validateOptions({ src, position })).toMatchObject({ position });
  });

  test('works with async validateOptions', async () => {
    const inner = { ...sharpLike(), validateOptions: async (options: ImageTransform) => options };

    expect(await wrapDevService(inner).validateOptions({ src, position: 'bottom left' })).toEqual({
      src,
      position: 'left bottom',
    });
  });

  test('works without validateOptions or getHTMLAttributes', async () => {
    const inner: { getURL: () => string; validateOptions?: (options: ImageTransform) => ImageTransform } = {
      getURL: () => '',
    };
    const wrapped = wrapDevService(inner);

    expect(wrapped.validateOptions?.({ src, position: 'bottom' })).toEqual({ src, position: 'bottom' });
    expect('getHTMLAttributes' in wrapped).toBe(false);
  });

  test('keeps methods a service defines on its prototype', async () => {
    class Inner {
      transform() {
        return 'transformed';
      }

      getHTMLAttributes(options: Record<string, unknown>) {
        return options;
      }
    }

    const wrapped = wrapDevService(new Inner());

    expect('transform' in wrapped).toBe(true);
    expect(wrapped.transform()).toBe('transformed');
    expect(await wrapped.getHTMLAttributes({ alt: 'Hero', bunny: {} })).toEqual({ alt: 'Hero' });
  });
});
