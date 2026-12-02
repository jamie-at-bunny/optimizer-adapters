import { createBunnyCore } from '@bunny.net/api-client-zod-core';
import { afterEach, describe, expect, test, vi } from 'vitest';

import {
  bunnyClassType,
  bunnyPropType,
  checkZones,
  inspectPullZones,
  listPullZones,
  type PullZone,
} from '../src/zone-check.js';

function zone(overrides: Record<string, unknown> = {}) {
  return {
    Id: 1,
    Name: 'demo',
    Hostnames: [{ Id: 10, Value: 'demo.b-cdn.net', IsSystemHostname: true }],
    OptimizerEnabled: true,
    OptimizerEnableManipulationEngine: true,
    OptimizerForceClasses: false,
    OptimizerClasses: [
      { Name: 'thumbnail', Properties: { width: '200' } },
      { Name: 'hero', Properties: { width: '1600' } },
    ],
    ...overrides,
  };
}

function fakeApi(zones: unknown[]) {
  const requests: Request[] = [];
  const fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    requests.push(new Request(input, init));

    return Response.json(zones);
  });

  return { fetch, requests };
}

function logger() {
  return { info: vi.fn(), warn: vi.fn() };
}

function inspect(apiKey: string | undefined, log = logger()) {
  return inspectPullZones({
    apiKey,
    hosts: ['demo.b-cdn.net'],
    params: {},
    logger: log,
    loadClient: () => import('@bunny.net/api-client-zod-core'),
  });
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('listPullZones', () => {
  test('reads every zone through the core API client', async () => {
    const api = fakeApi([zone(), zone({ Id: 2, Name: 'uploads' })]);
    const core = createBunnyCore({ accessKey: 'key', fetch: api.fetch as typeof fetch });

    const zones = await listPullZones(core);

    expect(zones.map((pullZone) => pullZone.Name)).toEqual(['demo', 'uploads']);
    expect(new URL(api.requests[0].url).pathname).toBe('/pullzone');
    expect(api.requests[0].headers.get('AccessKey')).toBe('key');
  });
});

describe('checkZones', () => {
  const zones = [zone()] as PullZone[];

  test('collects the Image Classes of every zone, sorted', () => {
    expect(checkZones(zones, ['demo.b-cdn.net'], {})).toEqual({ classes: ['hero', 'thumbnail'], warnings: [] });
  });

  test('matches hostnames case-insensitively, including custom ones', () => {
    const custom = [zone({ Hostnames: [{ Value: 'CDN.Example.com' }] })] as PullZone[];

    expect(checkZones(custom, ['cdn.example.com'], {}).classes).toEqual(['hero', 'thumbnail']);
  });

  test('a missing zone leaves the classes unknown', () => {
    expect(checkZones(zones, ['demo.b-cdn.net', 'other.b-cdn.net'], {})).toEqual({
      classes: undefined,
      warnings: ['No Pull Zone in this bunny.net account has the hostname "other.b-cdn.net".'],
    });
  });

  test('warns when Optimizer is off', () => {
    const off = [zone({ OptimizerEnabled: false })] as PullZone[];

    expect(checkZones(off, ['demo.b-cdn.net'], {}).warnings).toEqual([
      'Bunny Optimizer is off on Pull Zone "demo", so its images are not resized.',
    ]);
  });

  test('warns when the Dynamic Image API is off', () => {
    const off = [zone({ OptimizerEnableManipulationEngine: false })] as PullZone[];

    expect(checkZones(off, ['demo.b-cdn.net'], {}).warnings[0]).toContain('The Dynamic Image API is off');
  });

  test('warns when classes are forced and no default class is set', () => {
    const forced = [zone({ OptimizerForceClasses: true })] as PullZone[];

    expect(checkZones(forced, ['demo.b-cdn.net'], {}).warnings[0]).toContain('forces Image Classes');
    expect(checkZones(forced, ['demo.b-cdn.net'], { class: 'thumbnail' }).warnings).toEqual([]);
  });
});

describe('bunnyPropType', () => {
  test('narrows class to the known classes', () => {
    expect(bunnyPropType('pkg', ['hero', 'thumbnail'])).toBe(`import('pkg').BunnyParams<"hero" | "thumbnail">`);
  });

  test('a zone without classes accepts none', () => {
    expect(bunnyPropType('pkg', [])).toBe(`import('pkg').BunnyParams<never>`);
  });

  test('unknown classes keep the plain type', () => {
    expect(bunnyPropType('pkg', undefined)).toBe(`import('pkg').BunnyParams`);
  });
});

describe('bunnyClassType', () => {
  test('a union of the classes', () => {
    expect(bunnyClassType(['hero', 'thumbnail'])).toBe('"hero" | "thumbnail"');
  });

  test('no classes is never', () => {
    expect(bunnyClassType([])).toBe('never');
  });
});

describe('inspectPullZones', () => {
  test('does nothing without an API key', async () => {
    const api = fakeApi([zone()]);
    vi.stubGlobal('fetch', api.fetch);

    expect(await inspect(undefined)).toBeUndefined();
    expect(await inspect('')).toBeUndefined();
    expect(api.fetch).not.toHaveBeenCalled();
  });

  test('reads the zones with the key and logs their warnings', async () => {
    const api = fakeApi([zone({ OptimizerForceClasses: true })]);
    vi.stubGlobal('fetch', api.fetch);
    const log = logger();

    expect(await inspect('secret', log)).toEqual(['hero', 'thumbnail']);
    expect(api.requests[0].headers.get('AccessKey')).toBe('secret');
    expect(log.warn).toHaveBeenCalledWith(expect.stringContaining('forces Image Classes'));
  });

  test('an API failure is a warning, never a broken build', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('Unauthorized', { status: 401 })),
    );
    const log = logger();

    expect(await inspect('wrong', log)).toBeUndefined();
    expect(log.warn).toHaveBeenCalledWith(expect.stringContaining('Could not check your Pull Zones'));
  });

  test('a slow API is cancelled and skipped, never holding up the build', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(
        (_input: RequestInfo | URL, init?: RequestInit) =>
          new Promise<Response>((_resolve, reject) => {
            init?.signal?.addEventListener('abort', () => reject(init.signal?.reason));
          }),
      ),
    );
    const log = logger();
    const result = await inspectPullZones({
      apiKey: 'secret',
      hosts: ['demo.b-cdn.net'],
      params: {},
      logger: log,
      loadClient: () => import('@bunny.net/api-client-zod-core'),
      timeoutMs: 50,
    });

    expect(result).toBeUndefined();
    expect(log.warn).toHaveBeenCalledWith(expect.stringContaining('Could not check your Pull Zones'));
  });

  test("the client's own signal still cancels the request alongside the timeout", async () => {
    const fetchMock = vi.fn(
      (_input: RequestInfo | URL, init?: RequestInit) =>
        new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => reject(init.signal?.reason));
        }),
    );
    vi.stubGlobal('fetch', fetchMock);
    const controller = new AbortController();
    const log = logger();
    const result = inspectPullZones({
      apiKey: 'secret',
      hosts: ['demo.b-cdn.net'],
      params: {},
      logger: log,
      loadClient: async () => ({
        createBunnyCore: ({ fetch: clientFetch = fetch }) => ({
          pullZonePublicIndexAll: async () => {
            await clientFetch('https://api.bunny.net/pullzone', { signal: controller.signal });

            return { value: [] };
          },
        }),
      }),
    });

    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalled());
    controller.abort(new Error('client gave up'));

    expect(await result).toBeUndefined();
    expect(log.warn).toHaveBeenCalledWith(expect.stringContaining('client gave up'));
  });

  test('a missing API client is a hint, not a warning', async () => {
    const log = logger();
    const result = await inspectPullZones({
      apiKey: 'secret',
      hosts: ['demo.b-cdn.net'],
      params: {},
      logger: log,
      loadClient: () => Promise.reject(new Error('Cannot find package')),
    });

    expect(result).toBeUndefined();
    expect(log.info).toHaveBeenCalledWith(expect.stringContaining('Install @bunny.net/api-client-zod-core'));
    expect(log.warn).not.toHaveBeenCalled();
  });
});
