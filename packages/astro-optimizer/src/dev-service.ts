import { parsePosition } from '@bunny.net/optimizer-core';
import type { ImageService, ImageTransform } from 'astro';

import { toSharpPosition } from './position.js';

type Service = Partial<Pick<ImageService, 'validateOptions' | 'getHTMLAttributes'>>;

export function wrapDevService<T extends Service>(inner: T): T {
  const { validateOptions, getHTMLAttributes } = inner;
  const wrapped: T = Object.create(inner);

  wrapped.validateOptions = function (this: T, options: ImageTransform, ...rest) {
    const validated = validateOptions ? validateOptions.call(this, options, ...rest) : options;

    return validated instanceof Promise ? validated.then(withSharpPosition) : withSharpPosition(validated);
  } as T['validateOptions'];

  if (getHTMLAttributes) {
    wrapped.getHTMLAttributes = function (this: T, options: ImageTransform, ...rest) {
      const { bunny, bunnyPlaceholder, ...attributes } = options;

      return getHTMLAttributes.call(this, attributes, ...rest);
    } as T['getHTMLAttributes'];
  }

  return wrapped;
}

function withSharpPosition(options: ImageTransform): ImageTransform {
  const anchor = typeof options.position === 'string' ? parsePosition(options.position) : undefined;

  return anchor ? { ...options, position: toSharpPosition(anchor) } : options;
}
