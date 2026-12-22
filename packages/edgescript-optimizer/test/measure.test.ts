import { HTMLRewriter as WasmRewriter } from 'html-rewriter-wasm';
import { afterEach, beforeAll, describe, expect, test, vi } from 'vitest';

import { bunnyOptimizer, type EdgeScriptBunnyOptimizerOptions } from '../src/index.js';

const site = 'https://shop.example.com';
const widths = [640, 1280];

/** `htmlrewriter`, which the other tests use, can't run async handlers. Edge Scripting's can, and so can this. */
class HTMLRewriter {
  handlers: Parameters<WasmRewriter['on']>[] = [];

  on(...handler: Parameters<WasmRewriter['on']>): this {
    this.handlers.push(handler);
    return this;
  }

  transform(response: Response): Response {
    const { handlers } = this;
    const body = new ReadableStream({
      async start(controller) {
        const rewriter = new WasmRewriter((chunk) => chunk.length > 0 && controller.enqueue(chunk.slice()));

        for (const handler of handlers) {
          rewriter.on(...handler);
        }

        await rewriter.write(new Uint8Array(await response.arrayBuffer()));
        await rewriter.end();
        rewriter.free();
        controller.close();
      },
    });

    return new Response(body, response);
  }
}

beforeAll(() => {
  Object.assign(globalThis, { HTMLRewriter });
});

async function page(html: string, { options }: { options?: EdgeScriptBunnyOptimizerOptions } = {}): Promise<string> {
  const request = new Request('https://storage.bunnycdn.com:8998/deploys/', { headers: { host: new URL(site).host } });
  const response = new Response(html, { headers: { 'content-type': 'text/html' } });

  return (await bunnyOptimizer(options)({ request, response })).text();
}

describe('measure', () => {
  const options = { widths, measure: true };

  /** A PNG header, which is enough for image-size. */
  function png(width: number, height: number): Uint8Array<ArrayBuffer> {
    const bytes = new Uint8Array(33);
    const view = new DataView(bytes.buffer);

    bytes.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52]);
    view.setUint32(16, width);
    view.setUint32(20, height);

    return bytes;
  }

  function serve(
    body: BodyInit | null = png(1000, 500),
    init: ResponseInit = { headers: { 'content-type': 'image/png' } },
  ) {
    const fetch = vi.fn(async (_url: string, _init: RequestInit) => new Response(body, init));

    vi.stubGlobal('fetch', fetch);

    return fetch;
  }

  afterEach(() => vi.unstubAllGlobals());

  test('an image without a width gets a srcset up to its original width', async () => {
    const fetch = serve();

    expect(await page('<img src="/a.png?blur=5"><img src="/a.png">', { options })).toContain(
      '<img src="/a.png?width=1000" srcset="/a.png?width=640 640w, /a.png?width=1000 1000w" sizes="min(100vw, 1000px)">',
    );
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(fetch.mock.calls[0][0]).toBe(`${site}/a.png`);
  });

  test('nothing is fetched for images that have a width, are on other hosts, or are relative', async () => {
    const fetch = serve();

    await page(
      '<img src="/a.png" width="100"><img src="/a.svg"><img src="https://elsewhere.example.com/a.png"><img src="a.png">',
      { options },
    );
    await page('<img src="/a.png">');

    expect(fetch).not.toHaveBeenCalled();
  });

  test('a relative path is read when a <base href> says where it is', async () => {
    const fetch = serve();

    expect(await page('<base href="/assets/"><img src="a.png">', { options })).toContain('a.png?width=1000 1000w');
    expect(fetch.mock.calls[0][0]).toBe(`${site}/assets/a.png`);
  });

  test.each([
    ['a redirect', null, { status: 302, headers: { location: 'http://169.254.169.254/' } }],
    ['a page', '<p>', { headers: { 'content-type': 'text/html' } }],
    ['an unreadable image', 'not an image', { headers: { 'content-type': 'image/png' } }],
  ])('%s has no size, so the image gets one resized src', async (_name, body, init) => {
    const fetch = serve(body, init);

    expect(await page('<img src="/a.png">', { options })).toBe('<img src="/a.png?width=1280">');
    expect(fetch.mock.calls[0][1].redirect).toBe('manual');
  });

  test('a failed request leaves the rest of the page intact', async () => {
    vi.stubGlobal('fetch', () => Promise.reject(new Error('fetch limit reached')));

    expect(await page('<img src="/a.png"><p>End</p>', { options })).toBe('<img src="/a.png?width=1280"><p>End</p>');
  });

  test('only the first 25 images are measured', async () => {
    const fetch = serve();
    const images = Array.from({ length: 40 }, (_, index) => `<img src="/${index}.png">`).join('');

    expect((await page(images, { options })).match(/srcset=/g)).toHaveLength(25);
    expect(fetch).toHaveBeenCalledTimes(25);
  });

  test('a slow origin stops the measuring, rather than holding up the page for each image', async () => {
    const fetch = vi.fn(
      (_url: string, { signal }: RequestInit) =>
        new Promise((_resolve, reject) => {
          signal?.addEventListener('abort', () => reject(signal.reason));
        }),
    );

    vi.stubGlobal('fetch', fetch);
    expect(await page('<img src="/a.png"><img src="/b.png"><img src="/c.png">', { options })).not.toContain('srcset');
    expect(fetch.mock.calls.length).toBeLessThan(3);
  });

  test('a file larger than the range is only read in part', async () => {
    let pulled = 0;
    const body = new ReadableStream({
      pull(controller) {
        controller.enqueue(pulled++ === 0 ? png(1000, 500) : new Uint8Array(64 * 1024));
      },
    });

    serve(body);
    expect(await page('<img src="/a.png">', { options })).toContain('1000w');
    expect(pulled).toBeLessThan(8);
  });

  test('a path that looks like another host is only requested from this one', async () => {
    const fetch = serve();

    await page('<img src="/.//elsewhere.example.com/a.png"><img src="/x/..//169.254.169.254/a.png">', { options });

    expect(fetch.mock.calls.map(([url]) => new URL(String(url)).host)).toEqual(
      [site, site].map((url) => new URL(url).host),
    );
  });

  test("a page that lists itself as an image isn't measured again, and that copy isn't cached", async () => {
    const fetch = serve();
    const response = new Response('<img src="/a.png">', { headers: { 'content-type': 'text/html' } });
    const request = new Request(site, { headers: { 'x-bunny-optimizer-measure': '1' } });
    const rewritten = await bunnyOptimizer(options)({ request, response });

    expect(rewritten.headers.get('cache-control')).toBe('no-store');
    expect(await rewritten.text()).toBe('<img src="/a.png?width=1280">');
    expect(fetch).not.toHaveBeenCalled();
  });
});
