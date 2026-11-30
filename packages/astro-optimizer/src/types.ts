import type { BunnyParams, BunnyZoneOptions, BunnyZones } from '@bunny.net/optimizer-core';

export interface BunnyOptimizerOptions extends BunnyZoneOptions {
  /** Default Bunny parameters for every image. An image's own options win over them. */
  params?: BunnyParams;
}

export type BunnyServiceConfig = BunnyZones & { params: BunnyParams };
