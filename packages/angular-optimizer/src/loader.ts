import {
  APP_BASE_HREF,
  IMAGE_LOADER,
  type ImageLoader,
  type ImageLoaderConfig,
  PlatformLocation,
} from '@angular/common';
import { inject, isDevMode, type Provider } from '@angular/core';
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
  /**
   * What relative paths like `assets/hero.jpg` resolve against, as the browser would. `provideBunnyLoader` uses the
   * app's `APP_BASE_HREF` or `<base href>`. Defaults to `/` with `createBunnyLoader`.
   */
  baseHref?: string;
}

/** Angular's built-in loaders use the same quality for `placeholder` images that don't set their own. */
const PLACEHOLDER_QUALITY = 20;
const SAME_ORIGIN = new URL('https://same-origin.invalid/');

/** Serves every `NgOptimizedImage` through Bunny Optimizer. Add it to your application's providers. */
export function provideBunnyLoader(options: BunnyLoaderOptions = {}): Provider[] {
  return [
    {
      provide: IMAGE_LOADER,
      useFactory: () => createBunnyLoader({ ...options, baseHref: options.baseHref ?? getAppBaseHref() }),
    },
  ];
}

/** An `NgOptimizedImage` loader, for when you provide `IMAGE_LOADER` yourself. */
export function createBunnyLoader({
  params = {},
  baseHref = '/',
  ...zoneOptions
}: BunnyLoaderOptions = {}): ImageLoader {
  const zones = normalizeZones(zoneOptions);
  const base = new URL(baseHref, SAME_ORIGIN);

  return function bunnyLoader({ src, width, isPlaceholder, loaderParams }: ImageLoaderConfig) {
    const path = isRelative(src) ? fromBase(src, base) : src;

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

/** The base href the router uses: `APP_BASE_HREF` when it's provided, otherwise the document's `<base href>`. */
function getAppBaseHref(): string {
  return inject(APP_BASE_HREF, { optional: true }) ?? inject(PlatformLocation).getBaseHrefFromDOM() ?? '/';
}

/** Resolves a relative path against the base href, like the browser does, as a root-relative path when it can. */
function fromBase(src: string, base: URL): string {
  const url = new URL(src, base);

  return url.origin === SAME_ORIGIN.origin ? `${url.pathname}${url.search}${url.hash}` : url.href;
}

function isRelative(src: string): boolean {
  return !src.startsWith('/') && !/^[a-z][a-z\d+.-]*:/i.test(src);
}

function isLocal(src: string): boolean {
  return src.startsWith('/') && !src.startsWith('//');
}
