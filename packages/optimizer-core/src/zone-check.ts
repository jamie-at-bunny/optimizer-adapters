import type { BunnyParams } from './types.js';

/** The Pull Zone fields the check reads, as returned by `@bunny.net/api-client-zod-core`. */
export interface PullZone {
  Name?: string | null;
  Hostnames?: readonly { Value?: string | null }[] | null;
  OptimizerEnabled?: boolean | null;
  OptimizerEnableManipulationEngine?: boolean | null;
  OptimizerForceClasses?: boolean | null;
  OptimizerClasses?: readonly { Name?: string | null }[] | null;
}

export interface PullZoneClient {
  pullZonePublicIndexAll(input: Record<string, never>): Promise<{
    value: readonly PullZone[] | { Items?: readonly PullZone[] | null };
  }>;
}

export interface ApiClientModule {
  createBunnyCore(options: { accessKey: string; fetch?: typeof fetch }): PullZoneClient;
}

export interface ZoneCheckLogger {
  info(message: string): void;
  warn(message: string): void;
}

export interface InspectPullZonesOptions {
  /** Usually `process.env.BUNNYNET_API_KEY`. The check is skipped without one. */
  apiKey: string | undefined;
  hosts: readonly string[];
  params: BunnyParams;
  logger: ZoneCheckLogger;
  /**
   * Imports `@bunny.net/api-client-zod-core`. Pass it from the integration, which declares the client as an
   * optional peer dependency, so it resolves from the user's project.
   */
  loadClient: () => Promise<ApiClientModule>;
  /** How long to wait for the API before skipping the check, so a slow API never holds up a build. */
  timeoutMs?: number;
}

export interface ZoneReport {
  classes: string[] | undefined;
  warnings: string[];
}

export const API_CLIENT = '@bunny.net/api-client-zod-core';

/**
 * Checks the Pull Zones behind `hosts` and logs any setting that stops images being optimized. Resolves to the
 * zones' Image Classes, or `undefined` when they're unknown. It never throws.
 */
export async function inspectPullZones({
  apiKey,
  hosts,
  params,
  logger,
  loadClient,
  timeoutMs = 10_000,
}: InspectPullZonesOptions): Promise<string[] | undefined> {
  if (!apiKey || hosts.length === 0) {
    return undefined;
  }

  let client: ApiClientModule;

  try {
    client = await loadClient();
  } catch {
    logger.info(
      `BUNNYNET_API_KEY is set. Install ${API_CLIENT} and zod to check your Pull Zones and type their Image Classes.`,
    );

    return undefined;
  }

  try {
    // `AbortSignal.timeout` cancels the request itself, and its timer never keeps the process alive. A signal the
    // client passes still applies.
    const fetchWithTimeout: typeof fetch = (input, init) => {
      const timeout = AbortSignal.timeout(timeoutMs);

      return fetch(input, { ...init, signal: init?.signal ? AbortSignal.any([init.signal, timeout]) : timeout });
    };
    const core = client.createBunnyCore({ accessKey: apiKey, fetch: fetchWithTimeout });
    const report = checkZones(await listPullZones(core), hosts, params);

    for (const warning of report.warnings) {
      logger.warn(warning);
    }

    return report.classes;
  } catch (error) {
    logger.warn(`Could not check your Pull Zones with BUNNYNET_API_KEY: ${(error as Error).message}`);

    return undefined;
  }
}

export async function listPullZones(client: PullZoneClient): Promise<readonly PullZone[]> {
  const { value } = await client.pullZonePublicIndexAll({});

  return isPullZoneList(value) ? value : (value.Items ?? []);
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

/** The type of a `BunnyParams` prop, with `class` narrowed to the known Image Classes. */
export function bunnyPropType(packageName: string, classes: readonly string[] | undefined): string {
  const params = `import('${packageName}').BunnyParams`;

  return classes ? `${params}<${bunnyClassType(classes)}>` : params;
}

/** A union type of the Image Classes, or `never` when a zone has none. */
export function bunnyClassType(classes: readonly string[]): string {
  return classes.map((name) => JSON.stringify(name)).join(' | ') || 'never';
}

function isPullZoneList(value: readonly PullZone[] | object): value is readonly PullZone[] {
  return Array.isArray(value);
}
