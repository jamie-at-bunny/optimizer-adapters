import {
  type BunnyParams,
  type BunnyZoneOptions,
  type BunnyZones,
  buildBunnyUrl,
  clampQuality,
  mergeParams,
  normalizeZones,
  resolveAssetUrl,
  resolveSourceUrl,
  withoutParams,
} from '@bunny.net/optimizer-core';

export interface BunnyLoaderOptions extends BunnyZoneOptions {
  /** Default Bunny parameters for every image. Parameters in an image's `src` query win over them. */
  params?: BunnyParams;
}

export interface BunnyLoaderProps {
  src: string;
  width: number;
  quality?: number;
}

export type BunnyLoader = (props: BunnyLoaderProps) => string;

const NEXT_STATIC_MEDIA_PATH = '/_next/static/media/';

/** A `next/image` loader. Export it as the default of your `images.loaderFile`. */
export function createBunnyLoader({ params = {}, ...zoneOptions }: BunnyLoaderOptions = {}): BunnyLoader {
  const zones = normalizeZones(zoneOptions);

  return function bunnyLoader({ src, width, quality }) {
    if (isNextDev() && isLocal(src)) {
      return src;
    }

    const source = resolveImageSource(src, zones);

    if (!source) {
      return src;
    }

    if (source.pathname.toLowerCase().endsWith('.svg')) {
      return buildBunnyUrl(source, {});
    }

    const defaults = withoutParams(params, source.searchParams.keys());
    const loaderParams = { width, quality: quality ? clampQuality(quality) : undefined };

    return buildBunnyUrl(source, mergeParams(defaults, loaderParams));
  };
}

function resolveImageSource(src: string, zones: BunnyZones): URL | undefined {
  return isStaticImport(src) ? resolveAssetUrl(src, zones) : resolveSourceUrl(src, zones);
}

function isStaticImport(src: string): boolean {
  return src.includes(NEXT_STATIC_MEDIA_PATH);
}

function isLocal(src: string): boolean {
  return (src.startsWith('/') && !src.startsWith('//')) || isStaticImport(src);
}

function isNextDev(): boolean {
  return process.env.NODE_ENV === 'development';
}
