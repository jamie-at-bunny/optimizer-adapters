import {
  type BunnyParams,
  type BunnyZoneOptions,
  buildBunnyUrl,
  getDefaultParams,
  getEncodeParams,
  getResizeParams,
  isSvg,
  mergeParams,
  normalizeWidths,
  normalizeZones,
  resolveSourceUrl,
} from '@bunny.net/optimizer-core';

export type { BunnyFormat, BunnyGravity, BunnyParams, BunnyParamValue } from '@bunny.net/optimizer-core';

export interface BunnySourceOptions extends BunnyZoneOptions {
  /** Default Bunny parameters for every image. Parameters in an image's `src` query or its own options win over them. */
  params?: BunnyParams;
  /** Widths in physical pixels to offer for every image. */
  widths?: number[];
}

interface ImageOptions {
  /** Widths in physical pixels for this image, e.g. `[32]` for a `placeholder`. */
  widths?: number[];
  /** `cover` (the default) crops to the box. `contain`, `inside` and `scale-down` fit the image inside it. */
  fit?: string;
  /** Anchors the crop. `top`, `left`, `bottom right` and other keywords, like CSS `object-position`. */
  position?: string;
  /** 1 to 100, or `low`, `mid`, `high` or `max`. Without it, Bunny uses your Pull Zone's setting. */
  quality?: number | string;
  /** Without it, Bunny serves WebP if the device accepts it, or the original format. */
  format?: string;
  /** Bunny parameters for this image. They win over everything else. */
  params?: BunnyParams;
}

/**
 * The shape of the box the image fills, as an `aspectRatio` (width / height) or the box's `width` and `height`.
 * iOS and Android pick a source by comparing its size with the box's, so every source needs both.
 */
export type BunnyImageOptions = ImageOptions &
  ({ aspectRatio: number; width?: never; height?: never } | { width: number; height: number; aspectRatio?: never });

/** One entry of a `source` array, for expo-image's `<Image>` and React Native's own. Sizes are physical pixels. */
export interface BunnyImageSource {
  uri: string;
  width?: number;
  height?: number;
}

/**
 * Builds a `source` array for one image: a Bunny URL at each width, so the image loads at the size the screen needs.
 * Images Bunny can't reach come back as one source with their own URL, and `require()`d images as they are.
 */
export interface BunnySource {
  (src: string, options: BunnyImageOptions): BunnyImageSource[];
  <Local extends number | object>(src: Local, options: BunnyImageOptions): Local;
}

export const DEFAULT_WIDTHS = [320, 640, 960, 1280, 1920, 2560];

const MAX_RATIO_TERM = 1000;

/** Returns a {@link BunnySource} for your Pull Zones. Create it once and use it for every image. */
export function createBunnySource({
  params = {},
  widths = DEFAULT_WIDTHS,
  ...zoneOptions
}: BunnySourceOptions = {}): BunnySource {
  const zones = normalizeZones(zoneOptions);
  const defaultWidths = normalizeWidths(widths);

  return function bunnySource(src: unknown, options: BunnyImageOptions) {
    if (typeof src !== 'string') {
      return src;
    }

    const source = resolveSourceUrl(src, zones);

    if (!source) {
      return [{ uri: src }];
    }

    if (isSvg(source.pathname)) {
      return [{ uri: buildBunnyUrl(source, {}) }];
    }

    const { fit, position, quality, format } = options;
    const ratio = options.aspectRatio ?? options.width / options.height;

    if (!(ratio > 0) || !Number.isFinite(ratio)) {
      throw new Error('Bunny Optimizer: an image needs a positive `aspectRatio`, or a `width` and `height`.');
    }

    const encode = getEncodeParams(format, quality);
    const candidates = options.widths ? normalizeWidths(options.widths) : defaultWidths;
    const aspectRatio = toAspectRatio(ratio);

    return candidates.map((width) => {
      const height = Math.round(width / ratio);
      const resize = getResizeParams({ width, height, fit, position });
      // Each width's rounded height would give a slightly different ratio, like 320:213 for 3:2.
      const own = { ...resize, ...(resize.aspect_ratio && { aspect_ratio: aspectRatio }), ...encode };
      const url = buildBunnyUrl(source, mergeParams(own, getDefaultParams(params, source, own), options.params));

      return { uri: url, width, height };
    });
  } as BunnySource;
}

/**
 * Builds a `source` array for one image, for when you don't want to create a {@link BunnySource} first. `params` are
 * this image's own.
 */
export function bunnySource(src: string, options: BunnyImageOptions & BunnyZoneOptions): BunnyImageSource[];
export function bunnySource<Local extends number | object>(
  src: Local,
  options: BunnyImageOptions & BunnyZoneOptions,
): Local;
export function bunnySource(src: string | number | object, options: BunnyImageOptions & BunnyZoneOptions) {
  const { domain, remoteZones, ...image } = options;

  return createBunnySource({ domain, remoteZones })(src as string, image as BunnyImageOptions);
}

/** The closest `width:height` with small whole numbers, like `16:9` for 1.777…, so Bunny gets the exact shape. */
function toAspectRatio(ratio: number): `${number}:${number}` {
  // Continued fractions give the best approximations with a denominator up to the limit.
  let [previousNumerator, numerator] = [0, 1];
  let [previousDenominator, denominator] = [1, 0];
  let remainder = ratio;

  while (true) {
    const whole = Math.floor(remainder);
    const nextDenominator = whole * denominator + previousDenominator;

    if (nextDenominator > MAX_RATIO_TERM) {
      break;
    }

    [previousNumerator, numerator] = [numerator, whole * numerator + previousNumerator];
    [previousDenominator, denominator] = [denominator, nextDenominator];

    if (Math.abs(numerator / denominator - ratio) < 1e-9 || remainder === whole) {
      break;
    }

    remainder = 1 / (remainder - whole);
  }

  return `${numerator}:${denominator}`;
}
