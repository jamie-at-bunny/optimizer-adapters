import {
  type FetchPlaceholderOptions,
  fetchPlaceholderDataUrl,
  getDefaultParams,
  getPlaceholderUrl,
  isSvg,
  type PlaceholderOptions,
} from '@bunny.net/optimizer-core';

import { type BunnyLoaderOptions, createSourceResolver } from './loader.js';

export interface BunnyPlaceholderOptions extends BunnyLoaderOptions, FetchPlaceholderOptions {
  /** Defaults for every placeholder, e.g. `{ type: 'color' }`. */
  placeholder?: PlaceholderOptions;
}

/** Props to spread on `next/image`. Empty when there's no placeholder, so the image renders without one. */
export type BunnyPlaceholderProps = { placeholder: 'blur'; blurDataURL: string } | { placeholder?: never };

export type BunnyPlaceholder = (
  src: string | { src: string },
  options?: PlaceholderOptions,
) => Promise<BunnyPlaceholderProps>;

/**
 * Placeholders for `next/image` made by Bunny, fetched on the server and inlined as data URLs. Pass it the same
 * options as `createBunnyLoader`. Images Bunny can't optimize, SVGs, and failed fetches get no placeholder.
 */
export function createBunnyPlaceholder({
  params = {},
  placeholder: defaults,
  fetch,
  timeout,
  ...sourceOptions
}: BunnyPlaceholderOptions = {}): BunnyPlaceholder {
  const resolveSource = createSourceResolver(sourceOptions);

  return async function bunnyPlaceholder(src, options) {
    const source = resolveSource(typeof src === 'string' ? src : src.src);

    if (!source || isSvg(source.pathname)) {
      return {};
    }

    const url = getPlaceholderUrl(source, getDefaultParams(params, source), { ...defaults, ...options });
    const blurDataURL = await fetchPlaceholderDataUrl(url, { fetch, timeout });

    return blurDataURL ? { placeholder: 'blur', blurDataURL } : {};
  };
}
