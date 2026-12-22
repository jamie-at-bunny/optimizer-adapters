import {
  createPlaceholderCache,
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

/** A URL, or a statically imported image. */
export type BunnyPlaceholderSource = string | { src: string; blurDataURL?: string };

export type BunnyPlaceholder = (
  src: BunnyPlaceholderSource,
  options?: PlaceholderOptions,
) => Promise<BunnyPlaceholderProps>;

/**
 * Placeholders for `next/image` made by Bunny, fetched on the server and inlined as data URLs. Pass it the same
 * options as `createBunnyLoader`, from a server-only module rather than your `loaderFile`, which Next.js bundles for
 * the browser. Statically imported images keep the placeholder Next.js made for them. Images Bunny can't optimize,
 * SVGs, and failed fetches get no placeholder.
 */
export function createBunnyPlaceholder({
  params = {},
  placeholder: defaults,
  fetch,
  timeout,
  ...sourceOptions
}: BunnyPlaceholderOptions = {}): BunnyPlaceholder {
  const resolveSource = createSourceResolver(sourceOptions);
  const cached = createPlaceholderCache();

  return async function bunnyPlaceholder(src, options) {
    if (typeof src === 'object' && src.blurDataURL) {
      return { placeholder: 'blur', blurDataURL: src.blurDataURL };
    }

    const source = resolveSource(typeof src === 'string' ? src : src.src);

    if (!source || isSvg(source.pathname)) {
      return {};
    }

    const url = getPlaceholderUrl(source, getDefaultParams(params, source), { ...defaults, ...options });
    const blurDataURL = await cached(url, () => fetchPlaceholderDataUrl(url, { fetch: fetch ?? fetchCached, timeout }));

    return blurDataURL ? { placeholder: 'blur', blurDataURL } : {};
  };
}

/**
 * Next.js's `fetch`, kept in its Data Cache. With Cache Components, a prerender can't wait for a `fetch` that isn't
 * cached. Reads the global on each call, since Next.js replaces it.
 */
const fetchCached: typeof fetch = (input, init) => globalThis.fetch(input, { ...init, cache: 'force-cache' });
