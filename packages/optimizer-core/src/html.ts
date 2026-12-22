import { type BunnyZoneOptions, isRelativePath, isSvg, normalizeZones, resolveSourceUrl, trimUrl } from './source.js';
import {
  type Dimensions,
  getCoverCrop,
  getResizeParams,
  normalizeWidths,
  parseSize,
  SIZE_PARAMS,
} from './transform.js';
import type { BunnyParams } from './types.js';
import { buildBunnyUrl, getDefaultParams, mergeParams } from './url.js';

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
  /**
   * Finds the original image's size from its `src`, or `undefined` when it can't. It's only called when the size is
   * needed. Without it, an image that nothing else sizes gets no `srcset`.
   */
  original?: (src: string) => Dimensions | undefined;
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

/** Parameters that change the size of Bunny's output in ways that can't be worked out from the original's size. */
const RESHAPING_PARAMS = ['height', 'crop', 'focus_crop', 'face_crop', 'rotate', 'class'];
/** The ones that apply as global defaults, where size parameters are ignored. */
const RESHAPING_DEFAULTS = RESHAPING_PARAMS.filter((name) => !(SIZE_PARAMS as readonly string[]).includes(name));

/**
 * Returns a function that rewrites an `<img>` for Bunny Optimizer, for plugins that work on HTML or Markdown.
 * Images without a `width` get a `srcset` across `widths` when their original size is known, images with one get 1x and
 * 2x, and a `height` crops them.
 * It returns `undefined` for images to leave alone: those with a `srcset`, and those Bunny can't reach.
 */
export function createHtmlImageOptimizer(
  options: HtmlImageOptions = {},
  { relativeUrl }: HtmlImageOptimizerHooks = {},
): (image: HtmlImage) => HtmlImageAttributes | undefined {
  const { params = {}, widths = DEFAULT_HTML_WIDTHS, sizes = DEFAULT_SIZES, ...zoneOptions } = options;
  const zones = normalizeZones(zoneOptions);
  const candidates = normalizeWidths(widths);

  return (image) => {
    if (typeof image.src !== 'string' || image.srcset !== undefined) {
      return undefined;
    }

    const src = trimUrl(image.src);

    if (relativeUrl && isRelativePath(src)) {
      return isSvg(src) ? undefined : getAttributes(image, (size) => relativeUrl(src, size));
    }

    const source = resolveSourceUrl(src, zones);

    if (!source) {
      return undefined;
    }

    if (isSvg(source.pathname)) {
      return { src: buildBunnyUrl(source, {}) };
    }

    const defaults = getDefaultParams(params, source);

    return getAttributes(image, (size) => buildBunnyUrl(source, mergeParams(defaults, getResizeParams(size))));
  };

  function getAttributes(image: HtmlImage, url: (size: HtmlImageSize) => string): HtmlImageAttributes {
    const width = parseSize(image.width);
    const height = parseSize(image.height);

    if (width) {
      const urls = DENSITIES.map((density) => url({ width: width * density, height: height && height * density }));

      return {
        src: urls[0],
        srcset: urls.map((candidate, index) => `${candidate} ${DENSITIES[index]}x`).join(', '),
      };
    }

    const original = getServedSize(trimUrl(String(image.src)), params, image.original);

    // Browsers work out an unsized image's natural size from its `srcset` label, so labelling a 600px original `1280w`
    // would shrink it on the page. Bunny doesn't enlarge images, so the label is only right when the original is known.
    if (!isPercentage(image.width) && !original) {
      return { src: url({ width: candidates[candidates.length - 1] }) };
    }

    const fitting = original ? fitWidths(candidates, original.width) : candidates;

    return {
      src: url({ width: fitting[fitting.length - 1] }),
      srcset: fitting.map((candidate) => `${url({ width: candidate })} ${candidate}w`).join(', '),
      ...getSizes(image.sizes, original),
    };
  }

  /** With the original's size, `sizes` stops there too, or the browser would stretch a small image to fill it. */
  function getSizes(own: unknown, original: Dimensions | undefined): { sizes?: string } {
    if (original) {
      return { sizes: limitSizes(typeof own === 'string' ? own : sizes, original.width) };
    }

    return own === undefined ? { sizes } : {};
  }
}

/**
 * The size Bunny serves an image at when it isn't resized, from its `original` size and the parameters in its `src`
 * and the global `params`. `undefined` when it can't be worked out.
 */
export function getServedSize(
  src: string,
  params: BunnyParams,
  original?: (src: string) => Dimensions | undefined,
): Dimensions | undefined {
  const own = new URLSearchParams(src.split('#', 1)[0].split('?', 2)[1]);

  if (RESHAPING_PARAMS.some((name) => own.has(name)) || RESHAPING_DEFAULTS.some((name) => params[name] !== undefined)) {
    return undefined;
  }

  const size = original?.(src);
  const ratio = own.get('aspect_ratio');

  if (!size || ratio === null) {
    return size;
  }

  const [width, height] = ratio.split(':').map(Number);

  if (!(width > 0 && height > 0)) {
    return undefined;
  }

  const crop = getCoverCrop(size, width, height) ?? size;

  // An extreme ratio can round a side down to nothing.
  return crop.width > 0 && crop.height > 0 ? crop : undefined;
}

/** `widths` up to the original's, with the original's in place of any that are larger. */
export function fitWidths(widths: readonly number[], original: number): number[] {
  const fitting = widths.filter((width) => width < original);

  return fitting.length < widths.length ? [...fitting, original] : fitting;
}

/**
 * A `sizes` that never asks for more than `width` pixels, by wrapping each length: `(min-width: 60rem) 60rem, 100vw`
 * becomes `(min-width: 60rem) min(60rem, 800px), min(100vw, 800px)`.
 */
export function limitSizes(sizes: string, width: number): string {
  return splitOutsideParentheses(sizes.replace(/\s+/g, ' '), ',')
    .map((entry) => {
      const parts = splitOutsideParentheses(entry.trim(), ' ').filter(Boolean);
      const length = parts.pop();

      return length && length !== 'auto' ? [...parts, `min(${length}, ${width}px)`].join(' ') : entry.trim();
    })
    .join(', ');
}

function splitOutsideParentheses(value: string, separator: string): string[] {
  const parts = [''];
  let depth = 0;

  for (const character of value) {
    if (character === separator && depth === 0) {
      parts.push('');
      continue;
    }

    depth += character === '(' ? 1 : character === ')' ? -1 : 0;
    parts[parts.length - 1] += character;
  }

  return parts;
}

/** Whether an attribute is a percentage. A `width="100%"` sizes the image whatever its `srcset` says. */
export function isPercentage(value: unknown): boolean {
  return typeof value === 'string' && /^\s*\d+(\.\d+)?%/.test(value);
}
