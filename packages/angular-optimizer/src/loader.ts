import { IMAGE_LOADER, type ImageLoader, type ImageLoaderConfig } from '@angular/common';
import { isDevMode, type Provider } from '@angular/core';
import {
  type BunnyParams,
  type BunnyZoneOptions,
  buildBunnyUrl,
  mergeParams,
  normalizeZones,
  resolveSourceUrl,
  SIZE_PARAMS,
  withoutParams,
} from '@bunny.net/optimizer-core';

export interface BunnyLoaderOptions extends BunnyZoneOptions {
  /** Default Bunny parameters for every image. Parameters in an image's `ngSrc` query or `loaderParams` win over them. */
  params?: BunnyParams;
}

/** Angular's built-in loaders use the same quality for `placeholder` images that don't set their own. */
const PLACEHOLDER_QUALITY = 20;

/** Serves every `NgOptimizedImage` through Bunny Optimizer. Add it to your application's providers. */
export function provideBunnyLoader(options: BunnyLoaderOptions = {}): Provider[] {
  return [{ provide: IMAGE_LOADER, useValue: createBunnyLoader(options) }];
}

/** An `NgOptimizedImage` loader, for when you provide `IMAGE_LOADER` yourself. */
export function createBunnyLoader({ params = {}, ...zoneOptions }: BunnyLoaderOptions = {}): ImageLoader {
  const zones = normalizeZones(zoneOptions);

  return function bunnyLoader({ src, width, isPlaceholder, loaderParams }: ImageLoaderConfig) {
    const path = isRelative(src) ? `/${src}` : src;

    if (isDevMode() && isLocal(path)) {
      return src;
    }

    const source = resolveSourceUrl(path, zones);

    if (!source) {
      return src;
    }

    if (source.pathname.toLowerCase().endsWith('.svg')) {
      return buildBunnyUrl(source, {});
    }

    // Angular owns the width: the `src` attribute and priority preloads ask for none, and must stay full size.
    const defaults = withoutParams(params, [...source.searchParams.keys(), ...SIZE_PARAMS]);
    const imageParams = mergeParams(defaults, withoutParams(loaderParams ?? {}, ['width']));
    const hasQuality = imageParams.quality !== undefined || source.searchParams.has('quality');
    const loaderSize = {
      // Density srcsets like `1.5x` give fractional widths, which Bunny ignores, serving the original.
      width: width && Math.round(width),
      quality: isPlaceholder && !hasQuality ? PLACEHOLDER_QUALITY : undefined,
    };

    return buildBunnyUrl(source, mergeParams(imageParams, loaderSize));
  };
}

function isRelative(src: string): boolean {
  return !src.startsWith('/') && !/^[a-z][a-z\d+.-]*:/i.test(src);
}

function isLocal(src: string): boolean {
  return src.startsWith('/') && !src.startsWith('//');
}
