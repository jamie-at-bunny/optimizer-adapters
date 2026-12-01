import {
  type BunnyParams,
  type BunnyZones,
  buildBunnyUrl,
  clampQuality,
  getResizeParams,
  mergeParams,
  resolveSourceUrl,
  SIZE_PARAMS,
  toBunnyFormat,
  withoutParams,
} from '@bunny.net/optimizer-core';

export interface BunnyProviderConfig extends BunnyZones {
  params: BunnyParams;
  /** Serve local images as they are, since Bunny can't reach the dev server. */
  dev: boolean;
}

export interface NuxtModifiers {
  width?: number;
  height?: number;
  fit?: string;
  position?: string;
  format?: string;
  quality?: number | string;
  /** Bunny can't fill a background, so it's dropped. */
  background?: string;
  [param: string]: unknown;
}

/** The Bunny URL for a Nuxt Image source and its modifiers. `baseURL` is the app's `app.baseURL`. */
export function getBunnyUrl(src: string, modifiers: NuxtModifiers, config: BunnyProviderConfig, baseURL = '/'): string {
  const local = isLocal(src);
  const path = local ? withBase(src, baseURL) : src;

  if (local && config.dev) {
    return path;
  }

  const source = resolveSourceUrl(path, config);

  if (!source) {
    return src;
  }

  if (source.pathname.toLowerCase().endsWith('.svg')) {
    return buildBunnyUrl(source, {});
  }

  const { width, height, fit, position, format, quality, background, ...bunny } = modifiers;
  const imageParams: BunnyParams = {
    ...getResizeParams({ width, height, fit, position }),
    ...getEncodeParams(format, quality),
  };
  const defaults = withoutParams(config.params, [
    ...source.searchParams.keys(),
    ...Object.keys(imageParams),
    ...SIZE_PARAMS,
  ]);

  return buildBunnyUrl(source, mergeParams(defaults, imageParams, bunny as BunnyParams));
}

function getEncodeParams(format: string | undefined, quality: number | string | undefined): BunnyParams {
  const bunnyFormat = format ? toBunnyFormat(format) : undefined;
  const bunnyQuality = quality ? clampQuality(Number(quality)) : undefined;

  return {
    ...(bunnyQuality && { quality: bunnyQuality }),
    ...(bunnyFormat && { format: bunnyFormat }),
  };
}

function isLocal(src: string): boolean {
  return src.startsWith('/') && !src.startsWith('//');
}

function withBase(path: string, baseURL: string): string {
  const base = baseURL.replace(/\/+$/, '');

  return base && !path.startsWith(`${base}/`) ? `${base}${path}` : path;
}
