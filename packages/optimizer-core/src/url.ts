import { SAME_ORIGIN_HOST } from './source.js';
import { SIZE_PARAMS } from './transform.js';
import type { BunnyParams } from './types.js';

export function buildBunnyUrl(source: URL, params: BunnyParams): string {
  const definedParams = Object.entries(params).filter(([, value]) => value !== undefined);
  const names = new Set(definedParams.map(([name]) => name));
  const sourcePairs = source.search
    .slice(1)
    .split('&')
    .filter((pair) => pair && !names.has(getParamName(pair)));
  const query = [...sourcePairs, ...toPairs(definedParams)].join('&');

  // Without an origin, a path like `//host/x.jpg` would be a URL on another host, so it's written `/.//host/x.jpg`.
  const sameOriginPrefix = source.pathname.startsWith('//') ? '/.' : '';
  const origin = source.host === SAME_ORIGIN_HOST ? sameOriginPrefix : source.origin;

  return `${origin}${source.pathname}${query && `?${query}`}${source.hash}`;
}

/** A query string like `?width=640&blur=5` for `params`, or an empty string when there are none. */
export function buildBunnyQuery(params: BunnyParams): string {
  const query = toPairs(Object.entries(params).filter(([, value]) => value !== undefined)).join('&');

  return query && `?${query}`;
}

export function mergeParams(...layers: (BunnyParams | undefined)[]): BunnyParams {
  const merged: BunnyParams = {};

  for (const layer of layers) {
    for (const [name, value] of Object.entries(layer ?? {})) {
      if (value !== undefined) {
        merged[name] = value;
      }
    }
  }

  return merged;
}

export function withoutParams(params: BunnyParams, names: Iterable<string>): BunnyParams {
  const excluded = new Set(names);

  return Object.fromEntries(Object.entries(params).filter(([name]) => !excluded.has(name)));
}

/**
 * Global default parameters for one image, without size parameters, which each image sets, or parameters already in
 * its `src` query or in `own`, the image's own parameters, which win over the defaults.
 */
export function getDefaultParams(params: BunnyParams, source: URL, own: BunnyParams = {}): BunnyParams {
  return withoutParams(params, [...source.searchParams.keys(), ...Object.keys(own), ...SIZE_PARAMS]);
}

function getParamName(pair: string): string {
  const name = pair.split('=', 1)[0].replaceAll('+', ' ');

  try {
    return decodeURIComponent(name);
  } catch {
    return name;
  }
}

function toPairs(params: [string, BunnyParams[string]][]): string[] {
  return params.map(([name, value]) => `${encodeReadably(name)}=${encodeReadably(String(value))}`);
}

function encodeReadably(value: string): string {
  return encodeURIComponent(value).replace(/%2C/gi, ',').replace(/%3A/gi, ':');
}
