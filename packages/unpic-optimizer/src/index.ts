import {
  type BunnyParams,
  type BunnyZoneOptions,
  buildBunnyUrl,
  getDefaultParams,
  getEncodeParams,
  getResizeParams,
  isRootRelative,
  isSvg,
  mergeParams,
  normalizeZones,
  resolveSourceUrl,
  withoutParams,
} from '@bunny.net/optimizer-core';

export type { BunnyFormat, BunnyGravity, BunnyParams, BunnyParamValue } from '@bunny.net/optimizer-core';

export interface BunnyTransformerOptions extends BunnyZoneOptions {
  /** Default Bunny parameters for every image. Parameters in an image's `src` query or `operations` win over them. */
  params?: BunnyParams;
  /** Serve root paths like `/hero.jpg` as they are, since Bunny can't reach a dev server. E.g. `import.meta.env.DEV`. */
  dev?: boolean;
}

/** `Omit` would lose `BunnyParams`' named keys to its index signature. Remapping keys keeps them. */
type Without<T, K> = { [P in keyof T as P extends K ? never : P]: T[P] };

/** What Unpic passes for each `srcset` candidate, plus any Bunny parameter from the `operations` prop. */
export interface BunnyOperations extends Without<BunnyParams, 'width' | 'height' | 'quality' | 'format'> {
  width?: number | string;
  height?: number | string;
  format?: string;
  quality?: number | string;
  /** With `width` and `height`: `cover` (the default) crops, `contain`, `inside` or `scale-down` fit inside both. */
  fit?: string;
  /** Anchors the crop. Keywords or percentages, like CSS `object-position`. */
  position?: string;
}

/**
 * Builds the URL for one image at one size. Images Bunny can't reach are returned as they are. `operations` is
 * required, since TypeScript can't infer Unpic's `operations` prop type from an optional parameter.
 */
export type BunnyTransformer = (src: string | URL, operations: BunnyOperations) => string;

/**
 * An image URL transformer for Bunny Optimizer. Pass it as the `transformer` prop of any `@unpic/*` component, or call
 * it from Qwik's `imageTransformer$`.
 */
export function createBunnyTransformer({
  params = {},
  dev = false,
  ...zoneOptions
}: BunnyTransformerOptions = {}): BunnyTransformer {
  const zones = normalizeZones(zoneOptions);

  return function bunnyTransformer(src, operations) {
    const url = String(src);

    if (dev && isRootRelative(url)) {
      return url;
    }

    const source = resolveSourceUrl(url, zones);

    if (!source) {
      return url;
    }

    if (isSvg(source.pathname)) {
      return buildBunnyUrl(source, {});
    }

    const { width, height, format, quality, fit, position, ...bunny } = operations;
    const imageParams: BunnyParams = {
      ...getResizeParams({ width: toNumber(width), height: toNumber(height), fit, position }),
      ...getEncodeParams(format, quality),
    };
    const defaults = withoutParams(getDefaultParams(params, source), Object.keys(imageParams));

    return buildBunnyUrl(source, mergeParams(defaults, imageParams, bunny as BunnyParams));
  };
}

function toNumber(value: number | string | undefined): number | undefined {
  const size = Number(value);

  return size > 0 ? size : undefined;
}
