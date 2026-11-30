import { type BunnyFormat, type BunnyGravity, type BunnyParams, clampQuality } from '@bunny.net/optimizer-core';
import type { ImageMetadata, ImageTransform } from 'astro';

import { type Anchor, CENTER, parsePosition } from './position.js';

type Dimensions = Pick<ImageMetadata, 'width' | 'height'>;

export type ResizeTransform = Pick<ImageTransform, 'width' | 'height' | 'fit' | 'position'>;

export type EncodeTransform = Pick<ImageTransform, 'quality' | 'format'>;

type FitStrategy = 'cover' | 'inside';

const FIT_STRATEGIES: Record<string, FitStrategy> = {
  cover: 'cover',
  contain: 'inside',
  inside: 'inside',
  'scale-down': 'inside',
};

const SHARP_QUALITY_PRESETS: Record<string, number> = {
  low: 25,
  mid: 50,
  high: 80,
  max: 100,
};

const ASTRO_TO_BUNNY_FORMAT: Record<string, BunnyFormat> = {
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

export function isSupportedFit(fit: string): boolean {
  return Object.hasOwn(FIT_STRATEGIES, fit);
}

export function isSupportedFormat(format: string): boolean {
  return Object.hasOwn(ASTRO_TO_BUNNY_FORMAT, format);
}

export function getResizeParams({ width, height, fit, position }: ResizeTransform, original?: Dimensions): BunnyParams {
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
    return { aspect_ratio: toRatio(width, height), width };
  }

  const crop = getCoverCrop(original, width, height);

  if (!crop) {
    return { width };
  }

  return { ...getCropParams(original, crop, parsePosition(position) ?? CENTER), width };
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

export function getEncodeParams({ quality, format }: EncodeTransform): BunnyParams {
  const bunnyQuality = resolveQuality(quality);
  const bunnyFormat = format ? ASTRO_TO_BUNNY_FORMAT[format] : undefined;

  return {
    ...(bunnyQuality !== undefined && { quality: bunnyQuality }),
    ...(bunnyFormat && { format: bunnyFormat }),
  };
}

export function resolveQuality(quality: ImageTransform['quality']): number | undefined {
  if (!quality) {
    return undefined;
  }

  const value = typeof quality === 'number' ? quality : Number.parseInt(quality, 10);

  if (Number.isNaN(value)) {
    return SHARP_QUALITY_PRESETS[quality];
  }

  return clampQuality(value);
}

function toRatio(width: number, height: number): `${number}:${number}` {
  const divisor = gcd(width, height);

  return `${width / divisor}:${height / divisor}`;
}

function gcd(a: number, b: number): number {
  return b === 0 ? a : gcd(b, a % b);
}
