import { type BunnyZoneOptions, normalizeZones, resolveSourceUrl } from './source.js';
import { getResizeParams, SIZE_PARAMS } from './transform.js';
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

/** The size to serve a relative image at, for {@link HtmlImageOptimizerHooks.relativeUrl}. */
export interface HtmlImageSize {
  width: number;
  /** With `width`, the image is cropped to cover both. */
  height?: number;
}

export interface HtmlImageOptimizerHooks {
  /**
   * Builds the URL for a relative path like `./team.jpg` at one size. Without it, relative paths are left alone,
   * since only the bundler knows where they end up. VitePress uses it to hand them to a Vite plugin.
   */
  relativeUrl?: (src: string, size: HtmlImageSize) => string;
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

/**
 * Returns a function that rewrites an `<img>` for Bunny Optimizer, for plugins that work on HTML or Markdown.
 * Images without a `width` get a `srcset` across `widths`, images with one get 1x and 2x, and a `height` crops them.
 * It returns `undefined` for images to leave alone: those with a `srcset`, and those Bunny can't reach.
 */
export function createHtmlImageOptimizer(
  options: HtmlImageOptions = {},
  { relativeUrl }: HtmlImageOptimizerHooks = {},
): (image: HtmlImage) => HtmlImageAttributes | undefined {
  const { params = {}, widths = DEFAULT_HTML_WIDTHS, sizes = DEFAULT_SIZES, ...zoneOptions } = options;
  const zones = normalizeZones(zoneOptions);
  const candidates = [...new Set(widths.map(Math.round))].filter((width) => width > 0).sort((a, b) => a - b);

  if (candidates.length === 0) {
    throw new Error('Bunny Optimizer: `widths` must include at least one positive width.');
  }

  return (image) => {
    const { src } = image;

    if (typeof src !== 'string' || image.srcset !== undefined) {
      return undefined;
    }

    if (relativeUrl && isRelative(src)) {
      return isSvg(src) ? undefined : getAttributes(image, (size) => relativeUrl(src, size));
    }

    const source = resolveSourceUrl(src, zones);

    if (!source) {
      return undefined;
    }

    if (isSvg(source.pathname)) {
      return { src: buildBunnyUrl(source, {}) };
    }

    const defaults = withoutParams(params, [...source.searchParams.keys(), ...SIZE_PARAMS]);

    return getAttributes(image, (size) => buildBunnyUrl(source, mergeParams(defaults, getResizeParams(size))));
  };

  function getAttributes(image: HtmlImage, url: (size: HtmlImageSize) => string): HtmlImageAttributes {
    const width = toSize(image.width);
    const height = toSize(image.height);

    if (width) {
      const urls = DENSITIES.map((density) => url({ width: width * density, height: height && height * density }));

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
  }
}

function isRelative(src: string): boolean {
  return src !== '' && !src.startsWith('/') && !src.startsWith('#') && !/^[a-z][a-z\d+.-]*:/i.test(src);
}

function isSvg(path: string): boolean {
  return path.split(/[?#]/, 1)[0].toLowerCase().endsWith('.svg');
}

function toSize(value: unknown): number | undefined {
  const size = typeof value === 'string' && /^\d+(\.\d+)?$/.test(value.trim()) ? Number(value) : value;

  return typeof size === 'number' && size > 0 ? size : undefined;
}
