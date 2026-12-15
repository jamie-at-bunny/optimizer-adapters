import { getDefaultParams, getPlaceholderUrl, isSvg, type PlaceholderOptions } from '@bunny.net/optimizer-core';

import { type BunnyLoaderOptions, createSourceResolver } from './loader.js';

export interface BunnyPlaceholderOptions extends BunnyLoaderOptions {
  /** Defaults for every placeholder, e.g. `{ type: 'color' }`. */
  placeholder?: PlaceholderOptions;
}

/** Inline styles for `next/image`'s `style` prop. The placeholder shows until the image paints over it. */
export interface BunnyPlaceholderStyle {
  backgroundImage: string;
  backgroundSize: string;
  backgroundPosition: string;
  backgroundRepeat: string;
}

export type BunnyPlaceholder = (
  src: string | { src: string },
  options?: PlaceholderOptions,
) => BunnyPlaceholderStyle | undefined;

/**
 * Placeholder styles for `next/image`, made by Bunny. Pass it the same options as `createBunnyLoader`. It returns
 * `undefined` for images Bunny can't optimize, for SVGs, and in `next dev`.
 */
export function createBunnyPlaceholder({
  params = {},
  placeholder: defaults,
  ...sourceOptions
}: BunnyPlaceholderOptions = {}): BunnyPlaceholder {
  const resolveSource = createSourceResolver(sourceOptions);

  return function bunnyPlaceholder(src, options) {
    const source = resolveSource(typeof src === 'string' ? src : src.src);

    if (!source || isSvg(source.pathname)) {
      return undefined;
    }

    const url = getPlaceholderUrl(source, getDefaultParams(params, source), { ...defaults, ...options });

    return {
      backgroundImage: `url("${url}")`,
      backgroundSize: 'cover',
      backgroundPosition: '50% 50%',
      backgroundRepeat: 'no-repeat',
    };
  };
}
