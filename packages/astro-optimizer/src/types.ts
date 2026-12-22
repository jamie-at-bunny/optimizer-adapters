import type {
  BunnyParams,
  BunnyZoneOptions,
  BunnyZones,
  PlaceholderOptions,
  PlaceholderType,
} from '@bunny.net/optimizer-core';

export interface BunnyOptimizerOptions extends BunnyZoneOptions {
  /** Default Bunny parameters for every image. An image's own options win over them. */
  params?: BunnyParams;
}

export type BunnyServiceConfig = BunnyZones & { params: BunnyParams };

/** `true` for a blurred placeholder, `'color'` for the average colour, or options for either. */
export type BunnyPlaceholderProp = boolean | PlaceholderType | PlaceholderOptions;
