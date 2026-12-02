import {
  type BunnyParams,
  type BunnyZones,
  buildBunnyUrl,
  clampQuality,
  type Dimensions,
  getResizeParams,
  mergeParams,
  resolveSourceUrl,
  SIZE_PARAMS,
  toBunnyFormat,
  withoutParams,
} from '@bunny.net/optimizer-core';

/** A local image imported with `?bunny`, with its original size. */
export interface BunnyImageSource extends Dimensions {
  src: string;
}

export interface BunnyImageOptions {
  /** A path, a URL, or an image imported with `?bunny`. */
  src: string | BunnyImageSource;
  width?: number | string;
  /** With `width`, the image is cropped to cover both unless `fit` is `contain` or `inside`. */
  height?: number | string;
  /** Makes the image responsive: the `srcset` covers `widths` instead of 1x and 2x. */
  sizes?: string;
  /** `srcset` widths for responsive images. */
  widths?: number[];
  /** `cover` (the default), `contain`, `inside` or `scale-down`. */
  fit?: string;
  /** Anchors the crop. Keywords or percentages, like CSS `object-position`. */
  position?: string;
  quality?: number | string;
  format?: string;
  /** Bunny parameters for this image. They win over everything else. */
  params?: BunnyParams;
}

export interface BunnyImageAttributes {
  src: string;
  srcset?: string;
  sizes?: string;
  width?: number;
  height?: number;
}

export interface BunnyImageConfig extends BunnyZones {
  /** Default Bunny parameters for every image. */
  params: BunnyParams;
  /** Serve local images as they are, since Bunny can't reach the dev server. */
  dev: boolean;
  /** SvelteKit's `paths.base`, which relative paths from `paths.relative` lead back to. */
  base?: string;
}

export const DEFAULT_WIDTHS = [640, 750, 828, 1080, 1200, 1920, 2048, 3840];
const DEFAULT_SIZES = '100vw';
const DENSITIES = [1, 2];

/** The `<img>` attributes for an image served through Bunny Optimizer. */
export function getImageAttributes(options: BunnyImageOptions, config: BunnyImageConfig): BunnyImageAttributes {
  const original = typeof options.src === 'string' ? undefined : options.src;
  const src = fromBase(fromPageOrigin(original ? original.src : (options.src as string)), config.base ?? '');
  const { width, height } = getSize(options, original);
  const size = { ...(width && { width }), ...(height && { height }) };

  if (config.dev && isLocal(src)) {
    return { src, ...size };
  }

  const source = resolveSourceUrl(src, config);

  if (!source) {
    return { src, ...size };
  }

  if (source.pathname.toLowerCase().endsWith('.svg')) {
    return { src: buildBunnyUrl(source, {}), ...size };
  }

  const defaults = withoutParams(config.params, [...source.searchParams.keys(), ...SIZE_PARAMS]);
  const encode = getEncodeParams(options.format, options.quality);
  const url = (resize: BunnyParams) => buildBunnyUrl(source, mergeParams(defaults, resize, encode, options.params));
  const atWidth = (candidate: number) =>
    url(
      getResizeParams(
        {
          width: candidate,
          height: height && width && (candidate * height) / width,
          fit: options.fit,
          position: options.position,
        },
        original,
      ),
    );

  if (!width) {
    if (height) {
      return { src: url(getResizeParams({ height })), ...size };
    }

    const widths = toWidths(options.widths);

    return {
      src: atWidth(widths[widths.length - 1]),
      srcset: widths.map((candidate) => `${atWidth(candidate)} ${candidate}w`).join(', '),
      sizes: options.sizes ?? DEFAULT_SIZES,
    };
  }

  if (options.sizes) {
    const widths = getResponsiveWidths(toWidths(options.widths), original);

    return {
      src: atWidth(widths[widths.length - 1]),
      srcset: widths.map((candidate) => `${atWidth(candidate)} ${candidate}w`).join(', '),
      sizes: options.sizes,
      ...size,
    };
  }

  const densities = DENSITIES.filter((density) => density === 1 || !original || width * density <= original.width);

  return {
    src: atWidth(width),
    srcset: densities.map((density) => `${atWidth(width * density)} ${density}x`).join(', '),
    ...size,
  };
}

function getSize(
  { width, height }: BunnyImageOptions,
  original: Dimensions | undefined,
): { width?: number; height?: number } {
  const w = toSize(width);
  const h = toSize(height);

  if (!original) {
    return { width: w, height: h };
  }

  const ratio = original.width / original.height;

  if (w && h) {
    return { width: w, height: h };
  }

  if (w) {
    return { width: w, height: Math.round(w / ratio) };
  }

  if (h) {
    return { width: Math.round(h * ratio), height: h };
  }

  return { width: original.width, height: original.height };
}

/** `widths` rounded, without duplicates, and sorted. */
function toWidths(widths: number[] = DEFAULT_WIDTHS): number[] {
  const sorted = [...new Set(widths.map(Math.round))].filter((width) => width > 0).sort((a, b) => a - b);

  if (sorted.length === 0) {
    throw new Error('Bunny Optimizer: `widths` must include at least one positive width.');
  }

  return sorted;
}

/** Widths no larger than the original, plus the original's own width. */
function getResponsiveWidths(widths: number[], original: Dimensions | undefined): number[] {
  if (!original) {
    return widths;
  }

  const fitting = widths.filter((width) => width < original.width);

  return [...fitting, original.width];
}

function getEncodeParams(format: string | undefined, quality: number | string | undefined): BunnyParams {
  const bunnyFormat = format ? toBunnyFormat(format) : undefined;
  const bunnyQuality = quality ? clampQuality(Number(quality)) : undefined;

  return {
    ...(bunnyQuality && { quality: bunnyQuality }),
    ...(bunnyFormat && { format: bunnyFormat }),
  };
}

function toSize(value: number | string | undefined): number | undefined {
  const size = typeof value === 'string' && /^\d+(\.\d+)?$/.test(value.trim()) ? Number(value) : value;

  return typeof size === 'number' && size > 0 ? size : undefined;
}

function isLocal(src: string): boolean {
  return src.startsWith('/') && !src.startsWith('//');
}

/**
 * With `paths.relative`, the default, SvelteKit renders `base` and `asset()` as relative paths like `./hero.jpg` or
 * `../../hero.jpg`, which always lead back to `paths.base`. Bunny needs the path from the site root.
 */
function fromBase(src: string, base: string): string {
  const relative = src.match(/^(?:\.\.?\/)+/);

  return relative ? `${base}/${src.slice(relative[0].length)}` : src;
}

/** With `paths.relative`, SvelteKit's client turns asset URLs into full URLs on the page's origin. */
function fromPageOrigin(src: string): string {
  const origin = globalThis.location?.origin;

  return origin && src.startsWith(`${origin}/`) ? src.slice(origin.length) : src;
}
