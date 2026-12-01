import { defineProvider } from '@nuxt/image/runtime';
// @ts-expect-error Nuxt and Nitro both provide `#imports`, so the provider also works with `useImage()` in server routes.
import { useRuntimeConfig } from '#imports';

import type { BunnyModifiers } from '../index.js';
import { type BunnyProviderConfig, getBunnyUrl } from './url.js';

export interface BunnyProviderOptions {
  /** Bunny parameters for `<NuxtImg :modifiers>`, typed with your Pull Zones' Image Classes when known. */
  modifiers?: BunnyModifiers;
}

export default defineProvider<BunnyProviderOptions>({
  getImage(src, { modifiers }, ctx) {
    const config = useRuntimeConfig().public.bunnyOptimizer as BunnyProviderConfig;

    return { url: getBunnyUrl(src, modifiers, config, ctx.options.nuxt.baseURL) };
  },
});
