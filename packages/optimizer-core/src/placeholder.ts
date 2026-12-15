import { clampQuality } from './quality.js';
import type { BunnyParams } from './types.js';
import { buildBunnyUrl, mergeParams, withoutParams } from './url.js';

/**
 * `blur` is a tiny, blurred copy of the image. `color` is a single pixel: Bunny averages the image down to one
 * colour when it resizes it to 1x1.
 */
export type PlaceholderType = 'blur' | 'color';

export interface PlaceholderOptions {
  /** `blur` (the default) or `color`. */
  type?: PlaceholderType;
  /** Width of a `blur` placeholder in pixels, from 8 to 64. Defaults to 24. */
  width?: number;
  /** Bunny `blur`, from 0 to 100. Defaults to 5. Bunny blurs after resizing, so small values go a long way. */
  blur?: number;
  /** Bunny `quality`, from 1 to 100. Defaults to 50. Lower values tint the colours more than they save bytes. */
  quality?: number;
}

export const PLACEHOLDER_DEFAULTS = { width: 24, blur: 5, quality: 50 } as const;

/** Parameters the placeholder sets itself, so the image's own values for them are dropped. */
const PLACEHOLDER_PARAMS = ['width', 'height', 'quality', 'blur', 'upscaling'];

const MIN_WIDTH = 8;
const MAX_WIDTH = 64;

/** Bunny parameters for a placeholder. Size, quality and blur only, so it can be merged over an image's own. */
export function getPlaceholderParams({ type = 'blur', width, blur, quality }: PlaceholderOptions = {}): BunnyParams {
  if (type === 'color') {
    return { width: 1, height: 1 };
  }

  return {
    width: clamp(Math.round(width ?? PLACEHOLDER_DEFAULTS.width), MIN_WIDTH, MAX_WIDTH),
    blur: clamp(Math.round(blur ?? PLACEHOLDER_DEFAULTS.blur), 0, 100),
    quality: clampQuality(quality ?? PLACEHOLDER_DEFAULTS.quality),
  };
}

/**
 * A placeholder URL for an image. `params` are the image's own parameters: crops, filters and `format` carry over,
 * so the placeholder matches the image, and its size, quality and blur are replaced.
 */
export function getPlaceholderUrl(source: URL, params: BunnyParams = {}, options: PlaceholderOptions = {}): string {
  return buildBunnyUrl(source, mergeParams(withoutParams(params, PLACEHOLDER_PARAMS), getPlaceholderParams(options)));
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}
