import {
  type BunnyParams,
  type BunnyZones,
  buildBunnyUrl,
  getDefaultParams,
  getEncodeParams,
  getResizeParams,
  isRootRelative,
  isSvg,
  mergeParams,
  resolveSourceUrl,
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
  const local = isRootRelative(src);
  const path = local ? withBase(src, baseURL) : src;

  if (local && config.dev) {
    return path;
  }

  const source = resolveSourceUrl(path, config);

  if (!source) {
    return src;
  }

  if (isSvg(source.pathname)) {
    return buildBunnyUrl(source, {});
  }

  const { width, height, fit, position, format, quality, background, ...bunny } = modifiers;
  const imageParams: BunnyParams = {
    ...getResizeParams({ width, height, fit, position }),
    ...getEncodeParams(format, quality),
  };
  const defaults = withoutParams(getDefaultParams(config.params, source), Object.keys(imageParams));

  return buildBunnyUrl(source, mergeParams(defaults, imageParams, bunny as BunnyParams));
}

function withBase(path: string, baseURL: string): string {
  const base = baseURL.replace(/\/+$/, '');

  return base && !path.startsWith(`${base}/`) ? `${base}${path}` : path;
}
