import type { AstroIntegration } from 'astro';
import { describe, expect, test, vi } from 'vitest';

import bunnyOptimizer from '../src/index.js';

type Setup = NonNullable<AstroIntegration['hooks']['astro:config:setup']>;

async function setup(command: 'build' | 'dev', domains: string[] = []) {
  const updateConfig = vi.fn();
  const integration = bunnyOptimizer({ domain: 'My-Zone.b-cdn.net', remoteZones: ['uploads.b-cdn.net'] });
  const hook = integration.hooks['astro:config:setup'] as Setup;
  const logger = { info: vi.fn(), warn: vi.fn() };

  await hook({
    command,
    config: {
      root: new URL('../', import.meta.url),
      outDir: new URL('../dist/', import.meta.url),
      build: { client: new URL('../dist/client/', import.meta.url) },
      image: { domains, service: { entrypoint: 'astro/assets/services/sharp', config: {} } },
    },
    updateConfig,
    logger,
  } as unknown as Parameters<Setup>[0]);

  return updateConfig.mock.calls[0][0];
}

describe('astro:config:setup', () => {
  test.each(['build', 'dev'] as const)(
    'allows the Pull Zones as image domains in %s, for inferSize',
    async (command) => {
      expect((await setup(command)).image.domains).toEqual(['my-zone.b-cdn.net', 'uploads.b-cdn.net']);
    },
  );

  test("doesn't repeat domains the project already allows", async () => {
    expect((await setup('build', ['uploads.b-cdn.net'])).image.domains).toEqual(['my-zone.b-cdn.net']);
  });
});
