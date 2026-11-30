import { type BunnyZoneOptions, normalizeZones, resolveSourceUrl } from './source.js';
import { getResizeParams } from './transform.js';
import type { BunnyParams } from './types.js';
import { buildBunnyUrl, mergeParams, withoutParams } from './url.js';

export interface HtmlImageOptions extends BunnyZoneOptions {
  /** Default Bunny parameters for every image. Parameters in an image's `src` query win over them. */
  params?: BunnyParams;
  /** `srcset` widths for images without a `width` attribute. */
  widths?: number[];
  /** `sizes` for images without a `width` or `sizes` attribute. */
  sizes?: string;
}

/** An `<img>` element's attributes, as written. */
export interface HtmlImage {
  src?: unknown;
  srcset?: unknown;
  sizes?: unknown;
  width?: unknown;
  height?: unknown;
}

/** The attributes to set on an `<img>`. Attributes that are left out stay as they are. */
export interface HtmlImageAttributes {
  src: string;
  srcset?: string;
  sizes?: string;
}

export const DEFAULT_HTML_WIDTHS = [640, 960, 1280, 1920];
const DEFAULT_SIZES = '100vw';
const DENSITIES = [1, 2];
/** Each image sets its own size, so these are never taken from `params`. */
const SIZE_PARAMS = ['width', 'height', 'aspect_ratio', 'crop', 'crop_gravity'];

/**
 * Returns a function that rewrites an `<img>` for Bunny Optimizer, for plugins that work on HTML or Markdown.
 * Images without a `width` get a `srcset` across `widths`, images with one get 1x and 2x, and a `height` crops them.
 * It returns `undefined` for images to leave alone: those with a `srcset`, and those Bunny can't reach.
 */
export function createHtmlImageOptimizer(
  options: HtmlImageOptions = {},
): (image: HtmlImage) => HtmlImageAttributes | undefined {
  const { params = {}, widths = DEFAULT_HTML_WIDTHS, sizes = DEFAULT_SIZES, ...zoneOptions } = options;
  const zones = normalizeZones(zoneOptions);
  const candidates = [...new Set(widths.map(Math.round))].filter((width) => width > 0).sort((a, b) => a - b);

  if (candidates.length === 0) {
    throw new Error('Bunny Optimizer: `widths` must include at least one positive width.');
  }

  return (image) => {
    if (typeof image.src !== 'string' || image.srcset !== undefined) {
      return undefined;
    }

    const source = resolveSourceUrl(image.src, zones);

    if (!source) {
      return undefined;
    }

    if (source.pathname.toLowerCase().endsWith('.svg')) {
      return { src: buildBunnyUrl(source, {}) };
    }

    const defaults = withoutParams(params, [...source.searchParams.keys(), ...SIZE_PARAMS]);
    const url = (resize: BunnyParams) => buildBunnyUrl(source, mergeParams(defaults, resize));
    const width = toSize(image.width);
    const height = toSize(image.height);

    if (width) {
      const urls = DENSITIES.map((density) =>
        url(getResizeParams({ width: width * density, height: height && height * density })),
      );

      return {
        src: urls[0],
        srcset: urls.map((candidate, index) => `${candidate} ${DENSITIES[index]}x`).join(', '),
      };
    }

    return {
      src: url({ width: candidates[candidates.length - 1] }),
      srcset: candidates.map((candidate) => `${url({ width: candidate })} ${candidate}w`).join(', '),
      ...(image.sizes === undefined && { sizes }),
    };
  };
}

function toSize(value: unknown): number | undefined {
  const size = typeof value === 'string' && /^\d+(\.\d+)?$/.test(value.trim()) ? Number(value) : value;

  return typeof size === 'number' && size > 0 ? size : undefined;
}
