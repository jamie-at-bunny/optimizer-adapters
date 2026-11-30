import { expectTypeOf, test } from 'vitest';

import type { BunnyParams } from '../src/index.js';

test('documented params are typed, other params pass through', () => {
  expectTypeOf({ blur: 20, sharpen: true, crop_gravity: 'north', rotate: 90 } as const).toExtend<BunnyParams>();
  expectTypeOf({ crop: '400,300,10,20', aspect_ratio: '16:9', class: 'thumbnail' } as const).toExtend<BunnyParams>();
  expectTypeOf({ some_new_param: 'value', blur: undefined }).toExtend<BunnyParams>();

  // @ts-expect-error
  const rotate: BunnyParams = { rotate: 45 };
  // @ts-expect-error
  const gravity: BunnyParams = { crop_gravity: 'top' };
  // @ts-expect-error
  const format: BunnyParams = { format: 'tiff' };
  // @ts-expect-error
  const ratio: BunnyParams = { aspect_ratio: '16/9' };

  expectTypeOf([rotate, gravity, format, ratio]).toBeArray();
});

test('class can be narrowed to the Image Classes a zone has', () => {
  expectTypeOf({ class: 'thumbnail', blur: 5 } as const).toExtend<BunnyParams<'thumbnail' | 'hero'>>();

  // @ts-expect-error
  const unknownClass: BunnyParams<'thumbnail' | 'hero'> = { class: 'thumbnial' };

  expectTypeOf(unknownClass).toExtend<BunnyParams>();
});
