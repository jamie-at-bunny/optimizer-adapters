import { defineProvider } from '@nuxt/image/runtime';
// @ts-expect-error Written by the module at build time.
import config from '#build/bunny-optimizer.mjs';

import type { BunnyModifiers } from '../index.js';
import { type BunnyProviderConfig, getBunnyUrl } from './url.js';

export interface BunnyProviderOptions {
  /** Bunny parameters for `<NuxtImg :modifiers>`, typed with your Pull Zones' Image Classes when known. */
  modifiers?: BunnyModifiers;
}

export default defineProvider<BunnyProviderOptions>({
  getImage(src, { modifiers }, ctx) {
    return { url: getBunnyUrl(src, modifiers, config as BunnyProviderConfig, ctx.options.nuxt.baseURL) };
  },
});
