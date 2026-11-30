import { type BunnyParams, clampQuality, toBunnyFormat } from '@bunny.net/optimizer-core';
import type { ImageTransform } from 'astro';

export type EncodeTransform = Pick<ImageTransform, 'quality' | 'format'>;

const SHARP_QUALITY_PRESETS: Record<string, number> = {
  low: 25,
  mid: 50,
  high: 80,
  max: 100,
};

export function getEncodeParams({ quality, format }: EncodeTransform): BunnyParams {
  const bunnyQuality = resolveQuality(quality);
  const bunnyFormat = format ? toBunnyFormat(format) : undefined;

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
