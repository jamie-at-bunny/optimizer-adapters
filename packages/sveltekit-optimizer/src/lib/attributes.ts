import {
  type BunnyParams,
  type BunnyZones,
  buildBunnyUrl,
  type Dimensions,
  getDefaultParams,
  getEncodeParams,
  getResizeParams,
  isRootRelative,
  isSvg,
  mergeParams,
  normalizeWidths,
  parseSize,
  resolveSourceUrl,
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

  if (config.dev && isRootRelative(src)) {
    return { src, ...size };
  }

  const source = resolveSourceUrl(src, config);

  if (!source) {
    return { src, ...size };
  }

  if (isSvg(source.pathname)) {
    return { src: buildBunnyUrl(source, {}), ...size };
  }

  const defaults = getDefaultParams(config.params, source);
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
  const responsive = (widths: number[], sizes: string): BunnyImageAttributes => ({
    src: atWidth(widths[widths.length - 1]),
    srcset: widths.map((candidate) => `${atWidth(candidate)} ${candidate}w`).join(', '),
    sizes,
  });
  const widths = () => normalizeWidths(options.widths ?? DEFAULT_WIDTHS);

  if (!width) {
    return height
      ? { src: url(getResizeParams({ height })), ...size }
      : responsive(widths(), options.sizes ?? DEFAULT_SIZES);
  }

  if (options.sizes) {
    return { ...responsive(getResponsiveWidths(widths(), original), options.sizes), ...size };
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
  const w = parseSize(width);
  const h = parseSize(height);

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

/** Widths up to the original's, with its own width in place of any larger ones. */
function getResponsiveWidths(widths: number[], original: Dimensions | undefined): number[] {
  if (!original) {
    return widths;
  }

  const fitting = widths.filter((width) => width < original.width);

  return fitting.length < widths.length ? [...fitting, original.width] : fitting;
}

/**
 * With `paths.relative`, the default, SvelteKit renders `base` and `asset()` as relative paths like `./hero.jpg` or
 * `../../hero.jpg`, which always lead back to `paths.base`. Bunny needs the path from the site root.
 */
function fromBase(src: string, base: string): string {
  // Any slashes after the dots go too, so `.//host/x.jpg` doesn't become `//host/x.jpg`, on another host. Browsers
  // read a backslash as a slash, and skip tabs and newlines.
  const relative = src.match(/^(?:\.\.?\/)+[/\\\t\n\r]*/);

  return relative ? `${base}/${src.slice(relative[0].length)}` : src;
}

/** With `paths.relative`, SvelteKit's client turns asset URLs into full URLs on the page's origin. */
function fromPageOrigin(src: string): string {
  const origin = globalThis.location?.origin;

  const path = origin && src.startsWith(`${origin}/`) ? src.slice(origin.length) : undefined;

  // A path like `//host/x.jpg` would be on another host without the origin.
  return path && !/^\/[/\\\t\n\r]/.test(path) ? path : src;
}
