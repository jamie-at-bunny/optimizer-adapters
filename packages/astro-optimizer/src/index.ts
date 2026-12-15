import { fileURLToPath } from 'node:url';

import { getZoneHosts, normalizeZones } from '@bunny.net/optimizer-core';
import {
  API_CLIENT,
  type ApiClientModule,
  bunnyPropType,
  inspectPullZones,
} from '@bunny.net/optimizer-core/zone-check';
import type { AstroIntegration } from 'astro';

import { devServicePlugin, toDevService } from './dev.js';
import { setUpLocalPlaceholders } from './local-placeholders.js';
import type { BunnyOptimizerOptions, BunnyServiceConfig } from './types.js';

export type {
  BunnyFormat,
  BunnyGravity,
  BunnyParams,
  BunnyParamValue,
  PlaceholderOptions,
  PlaceholderType,
} from '@bunny.net/optimizer-core';
export type { BunnyOptimizerOptions, BunnyPlaceholderProp } from './types.js';

const NAME = '@bunny.net/astro-optimizer';

export default function bunnyOptimizer({ params = {}, ...zones }: BunnyOptimizerOptions = {}): AstroIntegration {
  const serviceConfig: BunnyServiceConfig = { ...normalizeZones(zones), params };
  let zoneClasses: string[] | undefined;

  return {
    name: NAME,
    hooks: {
      'astro:config:setup': async ({ command, config, updateConfig, logger }) => {
        if (command !== 'preview') {
          zoneClasses = await inspectPullZones({
            apiKey: process.env.BUNNYNET_API_KEY,
            hosts: getZoneHosts({ ...serviceConfig, domain: serviceConfig.domain ?? getSiteHost(config.site) }),
            params,
            logger,
            loadClient: () => import(API_CLIENT) as Promise<ApiClientModule>,
          });
        }

        // Astro only fetches remote images from allowed domains, e.g. for `inferSize`. Pull Zones are always allowed.
        const domains = getAllowedDomains(serviceConfig, config.image.domains);

        if (command === 'dev') {
          logger.info("Using the project's image service in dev. Builds serve images through Bunny Optimizer.");
          updateConfig({
            image: { service: toDevService(config.image.service), domains },
            vite: { plugins: [devServicePlugin(NAME)] },
          });

          return;
        }

        const local = setUpLocalPlaceholders(fileURLToPath(config.root), [
          fileURLToPath(config.outDir),
          fileURLToPath(config.build.client),
        ]);

        updateConfig({
          image: {
            service: { entrypoint: `${NAME}/service`, config: serviceConfig },
            domains,
          },
          vite: { plugins: [local.plugin(NAME)] },
        });
      },
      'astro:config:done': ({ injectTypes }) => {
        injectTypes({
          filename: 'types.d.ts',
          content: `declare namespace Astro {
  interface CustomImageProps {
    /** Bunny Optimizer parameters for this image, e.g. \`{ sharpen: true }\`. */
    bunny?: ${bunnyPropType(NAME, zoneClasses)};
    /** A placeholder behind the image, made by Bunny: \`true\` for a blurred one, \`'color'\` for its average colour. */
    bunnyPlaceholder?: import('${NAME}').BunnyPlaceholderProp;
  }
}
`,
        });
      },
    },
  };
}

/** The Pull Zones the project doesn't already allow. `updateConfig` appends them to `image.domains`. */
function getAllowedDomains(zones: BunnyServiceConfig, allowed: string[] = []): string[] {
  return getZoneHosts(zones).filter((host) => !allowed.includes(host));
}

function getSiteHost(site: string | undefined): string | undefined {
  return site ? new URL(site).host : undefined;
}
