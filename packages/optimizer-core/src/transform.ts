import { type Anchor, CENTER, parsePosition } from './position.js';
import { resolveQuality } from './quality.js';
import type { BunnyFormat, BunnyGravity, BunnyParams } from './types.js';

export interface Dimensions {
  width: number;
  height: number;
}

export interface ResizeOptions {
  width?: number;
  height?: number;
  /** `cover` (the default), `contain`, `inside` or `scale-down`. Anything else falls back to `cover`. */
  fit?: string;
  /** Keywords or percentages, like CSS `object-position`. */
  position?: string;
}

type FitStrategy = 'cover' | 'inside';

const FIT_STRATEGIES: Record<string, FitStrategy> = {
  cover: 'cover',
  contain: 'inside',
  inside: 'inside',
  'scale-down': 'inside',
};

const BUNNY_FORMATS: Record<string, BunnyFormat> = {
  avif: 'avif',
  webp: 'webp',
  jpeg: 'jpeg',
  jpg: 'jpeg',
  png: 'png',
  gif: 'gif',
};

const GRAVITY_BY_ANCHOR: Record<string, BunnyGravity> = {
  '0,0': 'northwest',
  '0.5,0': 'north',
  '1,0': 'northeast',
  '0,0.5': 'west',
  '0.5,0.5': 'center',
  '1,0.5': 'east',
  '0,1': 'southwest',
  '0.5,1': 'south',
  '1,1': 'southeast',
};

const SRCSET_ROUNDING_TOLERANCE = 0.01;

/** Parameters that size or crop an image. Each image sets its own, so integrations ignore them in global defaults. */
export const SIZE_PARAMS = ['width', 'height', 'aspect_ratio', 'crop', 'crop_gravity'] as const;

export function isSupportedFit(fit: string): boolean {
  return Object.hasOwn(FIT_STRATEGIES, fit);
}

export function isSupportedFormat(format: string): boolean {
  return Object.hasOwn(BUNNY_FORMATS, format.toLowerCase());
}

/** The Bunny `format` for a file extension or format name in any case, or `undefined` when Bunny can't output it. */
export function toBunnyFormat(format: string): BunnyFormat | undefined {
  return isSupportedFormat(format) ? BUNNY_FORMATS[format.toLowerCase()] : undefined;
}

/**
 * Resize parameters for a target box. With both `width` and `height`, `cover` crops: precisely when the
 * `original` size is known, with `aspect_ratio` when it isn't. Without the original, only keyword positions apply.
 * Sizes are rounded, since Bunny ignores a fractional `width` and serves the original.
 */
export function getResizeParams(options: ResizeOptions, original?: Dimensions): BunnyParams {
  const { fit, position } = options;
  const width = roundSize(options.width);
  const height = roundSize(options.height);

  if (!width || !height) {
    if (width) {
      return { width };
    }

    return height ? { height } : {};
  }

  const strategy = fit && isSupportedFit(fit) ? FIT_STRATEGIES[fit] : 'cover';

  if (strategy === 'inside') {
    return { width, height };
  }

  if (!original) {
    return { aspect_ratio: toRatio(width, height), ...getGravityParams(position), width };
  }

  const crop = getCoverCrop(original, width, height);

  if (!crop) {
    return { width };
  }

  return { ...getCropParams(original, crop, parsePosition(position) ?? CENTER), width };
}

/** `format` and `quality` parameters, leaving out formats Bunny can't output and qualities that aren't numbers or presets. */
export function getEncodeParams(format: string | undefined, quality: number | string | undefined): BunnyParams {
  const bunnyFormat = format ? toBunnyFormat(format) : undefined;
  const bunnyQuality = resolveQuality(quality);

  return {
    ...(bunnyQuality && { quality: bunnyQuality }),
    ...(bunnyFormat && { format: bunnyFormat }),
  };
}

/** A positive size from a number or an attribute like `"400"`, or `undefined`, also for a size too big to be real. */
export function parseSize(value: unknown): number | undefined {
  const size = typeof value === 'string' && /^\d+(\.\d+)?$/.test(value.trim()) ? Number(value) : value;

  return typeof size === 'number' && size > 0 && size <= Number.MAX_SAFE_INTEGER ? size : undefined;
}

/** `srcset` widths rounded, without duplicates, and sorted. Throws when none is positive. */
export function normalizeWidths(widths: readonly number[]): number[] {
  const sorted = [...new Set(widths.map(Math.round))].filter((width) => width > 0).sort((a, b) => a - b);

  if (sorted.length === 0) {
    throw new Error('Bunny Optimizer: `widths` must include at least one positive width.');
  }

  return sorted;
}

/** EXIF orientations that turn the image a quarter, so its width and height swap. */
const QUARTER_TURNS = new Set([5, 6, 7, 8]);

/** An image's displayed size, from its stored size and EXIF orientation. */
export function getOrientedSize(width: number, height: number, orientation?: number): Dimensions {
  return orientation && QUARTER_TURNS.has(orientation) ? { width: height, height: width } : { width, height };
}

export function getCoverCrop(original: Dimensions, width: number, height: number): Dimensions | undefined {
  const originalRatio = original.width / original.height;
  const ratio = width / height;

  if (Math.abs(ratio / originalRatio - 1) < SRCSET_ROUNDING_TOLERANCE) {
    return undefined;
  }

  if (originalRatio > ratio) {
    return { width: Math.round(original.height * ratio), height: original.height };
  }

  return { width: original.width, height: Math.round(original.width / ratio) };
}

export function getCropParams(original: Dimensions, crop: Dimensions, anchor: Anchor): BunnyParams {
  const croppedHorizontally = crop.width < original.width;
  const croppedVertically = crop.height < original.height;
  const x = croppedHorizontally ? anchor.x : CENTER.x;
  const y = croppedVertically ? anchor.y : CENTER.y;
  const gravity = GRAVITY_BY_ANCHOR[`${x},${y}`];

  if (gravity === 'center') {
    return { crop: `${crop.width},${crop.height}` };
  }

  if (gravity) {
    return { crop: `${crop.width},${crop.height}`, crop_gravity: gravity };
  }

  const left = Math.round((original.width - crop.width) * x);
  const top = Math.round((original.height - crop.height) * y);

  return { crop: `${crop.width},${crop.height},${left},${top}` };
}

function getGravityParams(position: string | undefined): BunnyParams {
  const anchor = parsePosition(position);
  const gravity = anchor && GRAVITY_BY_ANCHOR[`${anchor.x},${anchor.y}`];

  return gravity && gravity !== 'center' ? { crop_gravity: gravity } : {};
}

function roundSize(size: number | undefined): number | undefined {
  return size && Number.isFinite(size) ? Math.round(size) : undefined;
}

function toRatio(width: number, height: number): `${number}:${number}` {
  const divisor = gcd(width, height);

  return `${width / divisor}:${height / divisor}`;
}

function gcd(a: number, b: number): number {
  return b === 0 ? a : gcd(b, a % b);
}
