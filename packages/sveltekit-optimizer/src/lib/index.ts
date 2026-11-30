/// <reference path="./ambient.d.ts" />
import { type BunnyImageAttributes, type BunnyImageOptions, getImageAttributes } from './attributes.js';
import config from './config.js';

export type { BunnyParams } from '@bunny.net/optimizer-core';
export type { BunnyImageAttributes, BunnyImageOptions, BunnyImageSource } from './attributes.js';
export { default as Image } from './Image.svelte';

/** The `<img>` attributes for an image, for when you don't use `<Image>`. */
export function bunnyImage(options: BunnyImageOptions): BunnyImageAttributes {
  return getImageAttributes(options, config);
}
