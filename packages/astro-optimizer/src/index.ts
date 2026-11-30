import { normalizeZones } from '@bunny.net/optimizer-core';
import {
  API_CLIENT,
  type ApiClientModule,
  bunnyPropType,
  inspectPullZones,
} from '@bunny.net/optimizer-core/zone-check';
import type { AstroIntegration } from 'astro';

import { devServicePlugin, toDevService } from './dev.js';
import type { BunnyOptimizerOptions, BunnyServiceConfig } from './types.js';

export type { BunnyFormat, BunnyGravity, BunnyParams, BunnyParamValue } from '@bunny.net/optimizer-core';
export type { BunnyOptimizerOptions } from './types.js';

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
            hosts: getZoneHosts(serviceConfig, config.site),
            params,
            logger,
            loadClient: () => import(API_CLIENT) as Promise<ApiClientModule>,
          });
        }

        if (command === 'dev') {
          logger.info("Using the project's image service in dev. Builds serve images through Bunny Optimizer.");
          updateConfig({
            image: { service: toDevService(config.image.service) },
            vite: { plugins: [devServicePlugin(NAME)] },
          });

          return;
        }

        updateConfig({
          image: {
            service: { entrypoint: `${NAME}/service`, config: serviceConfig },
          },
        });
      },
      'astro:config:done': ({ injectTypes }) => {
        injectTypes({
          filename: 'types.d.ts',
          content: `declare namespace Astro {
  interface CustomImageProps {
    /** Bunny Optimizer parameters for this image, e.g. \`{ sharpen: true }\`. */
    bunny?: ${bunnyPropType(NAME, zoneClasses)};
  }
}
`,
        });
      },
    },
  };
}

function getZoneHosts({ domain, remoteZones }: BunnyServiceConfig, site: string | undefined): string[] {
  const siteHost = site ? new URL(site).host : undefined;
  const hosts = [domain ?? siteHost, ...remoteZones].filter((host) => host !== undefined);

  return [...new Set(hosts)];
}
