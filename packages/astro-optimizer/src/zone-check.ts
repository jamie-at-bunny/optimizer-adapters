import type { createBunnyCore, PullZonePublicIndexAllSuccess } from '@bunny.net/api-client-zod-core';
import type { BunnyParams } from '@bunny.net/optimizer-core';
import type { AstroIntegrationLogger } from 'astro';

type BunnyCore = ReturnType<typeof createBunnyCore>;

export type PullZone = Extract<PullZonePublicIndexAllSuccess['value'], readonly unknown[]>[number];

export interface ZoneReport {
  classes: string[] | undefined;
  warnings: string[];
}

const API_CLIENT = '@bunny.net/api-client-zod-core';

export async function inspectPullZones(
  hosts: readonly string[],
  params: BunnyParams,
  logger: AstroIntegrationLogger,
): Promise<string[] | undefined> {
  const apiKey = process.env.BUNNYNET_API_KEY;

  if (!apiKey || hosts.length === 0) {
    return undefined;
  }

  let client: typeof import('@bunny.net/api-client-zod-core');

  try {
    client = await import(API_CLIENT);
  } catch {
    logger.info(
      `BUNNYNET_API_KEY is set. Install ${API_CLIENT} and zod to check your Pull Zones and type their Image Classes.`,
    );

    return undefined;
  }

  try {
    const report = checkZones(await listPullZones(client.createBunnyCore({ accessKey: apiKey })), hosts, params);

    for (const warning of report.warnings) {
      logger.warn(warning);
    }

    return report.classes;
  } catch (error) {
    logger.warn(`Could not check your Pull Zones with BUNNYNET_API_KEY: ${(error as Error).message}`);

    return undefined;
  }
}

export async function listPullZones(core: BunnyCore): Promise<PullZone[]> {
  const { value } = await core.pullZonePublicIndexAll({});

  return Array.isArray(value) ? value : (value.Items ?? []);
}

export function checkZones(pullZones: readonly PullZone[], hosts: readonly string[], params: BunnyParams): ZoneReport {
  const classes = new Set<string>();
  const warnings: string[] = [];
  let foundEveryZone = true;

  for (const host of hosts) {
    const zone = pullZones.find((candidate) =>
      candidate.Hostnames?.some((hostname) => hostname.Value?.toLowerCase() === host),
    );

    if (!zone) {
      foundEveryZone = false;
      warnings.push(`No Pull Zone in this bunny.net account has the hostname "${host}".`);
      continue;
    }

    const name = zone.Name ?? host;

    if (zone.OptimizerEnabled === false) {
      warnings.push(`Bunny Optimizer is off on Pull Zone "${name}", so its images are not resized.`);
    } else if (zone.OptimizerEnableManipulationEngine === false) {
      warnings.push(
        `The Dynamic Image API is off on Pull Zone "${name}", so width, crop and every other parameter are ignored.`,
      );
    }

    if (zone.OptimizerForceClasses && !params.class) {
      warnings.push(
        `Pull Zone "${name}" forces Image Classes, so Bunny rejects image URLs without one. Set a default with \`params: { class: '...' }\`.`,
      );
    }

    for (const optimizerClass of zone.OptimizerClasses ?? []) {
      if (optimizerClass.Name) {
        classes.add(optimizerClass.Name);
      }
    }
  }

  return { classes: foundEveryZone ? [...classes].sort() : undefined, warnings };
}

export function bunnyPropType(packageName: string, classes: readonly string[] | undefined): string {
  const params = `import('${packageName}').BunnyParams`;

  if (!classes) {
    return params;
  }

  return `${params}<${classes.map((name) => JSON.stringify(name)).join(' | ') || 'never'}>`;
}
