/** Astro's Sharp quality presets, so `quality="high"` means the same in every integration. */
const QUALITY_PRESETS: Record<string, number> = {
  low: 25,
  mid: 50,
  high: 80,
  max: 100,
};

export function clampQuality(quality: number): number {
  return Math.min(100, Math.max(1, Math.round(quality)));
}

/** A Bunny quality from 1 to 100 for a number, a numeric string or a preset like `high`, or `undefined`. */
export function resolveQuality(quality: number | string | null | undefined): number | undefined {
  if (!quality) {
    return undefined;
  }

  const value = typeof quality === 'number' ? quality : Number.parseInt(quality, 10);

  if (Number.isNaN(value)) {
    const preset = String(quality).toLowerCase();

    return Object.hasOwn(QUALITY_PRESETS, preset) ? QUALITY_PRESETS[preset] : undefined;
  }

  return clampQuality(value);
}
