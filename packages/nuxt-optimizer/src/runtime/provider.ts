import { defineProvider } from '@nuxt/image/runtime';

import type { BunnyModifiers } from '../index.js';
import { type BunnyProviderConfig, resolveImageUrl } from './url.js';

export interface BunnyProviderOptions {
  /** Bunny parameters for `<NuxtImg :modifiers>`, typed with your Pull Zones' Image Classes when known. */
  modifiers?: BunnyModifiers;
}

export default defineProvider<BunnyProviderOptions>({
  getImage(src, { modifiers }, ctx) {
    // Nuxt Image hands the provider its runtime config, in the app and in server routes. Reading it here rather than
    // calling `useRuntimeConfig()` keeps `$img()` working outside a component's setup, e.g. in event handlers.
    const config = ctx.options.runtimeConfig.public.bunnyOptimizer as BunnyProviderConfig;

    return { url: resolveImageUrl(src, modifiers, config, ctx.options.nuxt.baseURL) };
  },
});
