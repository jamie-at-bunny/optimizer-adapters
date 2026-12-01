import type { BunnyParams } from '@bunny.net/optimizer-core';
import { normalizeZones } from '@bunny.net/optimizer-core';
import {
  API_CLIENT,
  type ApiClientModule,
  bunnyClassType,
  inspectPullZones,
} from '@bunny.net/optimizer-core/zone-check';
import { addTypeTemplate, createResolver, defineNuxtModule, useLogger } from '@nuxt/kit';
import type { NuxtModule } from '@nuxt/schema';

import type { BunnyProviderConfig } from './runtime/url.js';

export type { BunnyFormat, BunnyGravity, BunnyParams, BunnyParamValue } from '@bunny.net/optimizer-core';

export interface BunnyOptimizerOptions {
  /** Your Pull Zone's hostname, e.g. `my-zone.b-cdn.net`. Leave it out when the site is served through the zone. */
  domain?: string;
  /** Other Pull Zones whose remote images should be optimized. */
  remoteZones?: string[];
  /** Default Bunny parameters for every image. An image's own modifiers win over them. */
  params?: BunnyParams;
}

/** Filled in with your Pull Zones' Image Classes when `BUNNYNET_API_KEY` is set. */
// biome-ignore lint/suspicious/noEmptyInterface: augmented by the generated types.
export interface BunnyImageClassRegistry {}

export type BunnyImageClass = BunnyImageClassRegistry extends { classes: infer Class extends string } ? Class : string;

export type BunnyModifiers = BunnyParams<BunnyImageClass>;

const NAME = '@bunny.net/nuxt-optimizer';
const PROVIDER = 'bunnyOptimizer';
const resolver = createResolver(import.meta.url);

const bunnyOptimizer: NuxtModule<BunnyOptimizerOptions> = defineNuxtModule<BunnyOptimizerOptions>({
  meta: {
    name: NAME,
    configKey: 'bunnyOptimizer',
    compatibility: { nuxt: '>=4.1.0' },
  },
  moduleDependencies: {
    '@nuxt/image': {
      version: '>=2.0.0',
      defaults: {
        provider: PROVIDER,
        providers: {
          [PROVIDER]: { provider: resolver.resolve('./runtime/provider') },
        },
      },
    },
  },
  async setup({ params = {}, ...zoneOptions }, nuxt) {
    const logger = useLogger(NAME);
    const config: BunnyProviderConfig = { ...normalizeZones(zoneOptions), params, dev: nuxt.options.dev };

    nuxt.options.build.transpile.push(resolver.resolve('./runtime'));

    // Runtime config reaches both the app and Nitro, where `useImage()` in server routes can't import `#build`.
    nuxt.options.runtimeConfig.public.bunnyOptimizer = config;

    if (nuxt.options.dev) {
      logger.info('Serving local images as they are in dev. Builds serve them through Bunny Optimizer.');
    }

    const classes = await inspectPullZones({
      apiKey: process.env.BUNNYNET_API_KEY,
      hosts: [...new Set([config.domain, ...config.remoteZones].filter((host) => host !== undefined))],
      params,
      logger,
      loadClient: () => import(API_CLIENT) as Promise<ApiClientModule>,
    });

    if (classes) {
      addTypeTemplate({
        filename: 'types/bunny-optimizer.d.ts',
        getContents: () =>
          `declare module '${NAME}' {\n  interface BunnyImageClassRegistry {\n    classes: ${bunnyClassType(classes)};\n  }\n}\n\nexport {};\n`,
      });
    }
  },
});

export default bunnyOptimizer;
