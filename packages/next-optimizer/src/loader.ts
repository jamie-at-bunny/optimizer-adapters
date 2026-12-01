import {
  type BunnyParams,
  type BunnyZoneOptions,
  buildBunnyUrl,
  clampQuality,
  mergeParams,
  normalizeZones,
  resolveAssetUrl,
  resolveSourceUrl,
  SIZE_PARAMS,
  withoutParams,
} from '@bunny.net/optimizer-core';

export interface BunnyLoaderOptions extends BunnyZoneOptions {
  /** Default Bunny parameters for every image. Parameters in an image's `src` query win over them. */
  params?: BunnyParams;
  /** Your `assetPrefix`, when it's another host, so statically imported images served from it are optimized. */
  assetPrefix?: string;
}

export interface BunnyLoaderProps {
  src: string;
  width: number;
  quality?: number;
}

export type BunnyLoader = (props: BunnyLoaderProps) => string;

const NEXT_STATIC_MEDIA_PATH = '/_next/static/media/';

/** A `next/image` loader. Export it as the default of your `images.loaderFile`. */
export function createBunnyLoader({ params = {}, assetPrefix, ...zoneOptions }: BunnyLoaderOptions = {}): BunnyLoader {
  const zones = normalizeZones(zoneOptions);
  const assetHost = assetPrefix ? toHost(assetPrefix) : undefined;

  return function bunnyLoader({ src, width, quality }) {
    const staticImport = isStaticImport(src, assetHost);

    if (isNextDev() && (staticImport || isRootRelative(src))) {
      return src;
    }

    const source = staticImport ? resolveAssetUrl(src, zones) : resolveSourceUrl(src, zones);

    if (!source) {
      return src;
    }

    if (source.pathname.toLowerCase().endsWith('.svg')) {
      return buildBunnyUrl(source, {});
    }

    const defaults = withoutParams(params, [...source.searchParams.keys(), ...SIZE_PARAMS]);
    const loaderParams = { width, quality: quality ? clampQuality(quality) : undefined };

    return buildBunnyUrl(source, mergeParams(defaults, loaderParams));
  };
}

/**
 * A statically imported image from this app, served from the site or from `assetPrefix`. Another site's Next.js
 * images share the path, so absolute URLs only count on the `assetPrefix` host. Pull Zone URLs are handled as remote images.
 */
function isStaticImport(src: string, assetHost: string | undefined): boolean {
  if (!src.includes(NEXT_STATIC_MEDIA_PATH)) {
    return false;
  }

  if (isRootRelative(src)) {
    return true;
  }

  return assetHost !== undefined && toHost(src) === assetHost;
}

function isRootRelative(src: string): boolean {
  return src.startsWith('/') && !src.startsWith('//');
}

function toHost(url: string): string | undefined {
  try {
    return new URL(url.startsWith('//') ? `https:${url}` : url).host;
  } catch {
    return undefined;
  }
}

function isNextDev(): boolean {
  return process.env.NODE_ENV === 'development';
}
