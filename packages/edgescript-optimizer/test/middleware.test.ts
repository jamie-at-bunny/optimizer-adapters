import { HTMLRewriter } from 'htmlrewriter';
import { beforeAll, describe, expect, test } from 'vitest';

import { bunnyOptimizer, type EdgeScriptBunnyOptimizerOptions } from '../src/index.js';

const site = 'https://shop.example.com';
const widths = [640, 1280];

beforeAll(() => {
  Object.assign(globalThis, { HTMLRewriter });
});

interface Page {
  options?: EdgeScriptBunnyOptimizerOptions;
  path?: string;
  status?: number;
  type?: string;
}

// As in Edge Scripting on a Bunny Storage Pull Zone: the request URL points at the origin, with its port and the
// storage zone's own folders, and the Host header has the hostname visitors use.
const origin = 'https://storage.bunnycdn.com:8998';

async function page(html: string, { options = { widths }, path = '/', status, type }: Page = {}): Promise<string> {
  const request = new Request(`${origin}/deploys/f6e479b2c2d9/${path}`, { headers: { host: new URL(site).host } });
  const response = new Response(html, {
    status,
    headers: { 'content-type': type ?? 'text/html; charset=utf-8', 'content-length': String(html.length) },
  });

  return (await bunnyOptimizer(options)({ request, response })).text();
}

describe('images', () => {
  test('an image without a width gets one resized src on the same Pull Zone', async () => {
    expect(await page('<img src="/a.jpg" alt="A">')).toBe('<img src="/a.jpg?width=1280" alt="A">');
  });

  test('a percentage width gets a srcset and sizes', async () => {
    expect(await page('<img src="/a.jpg" width="100%">')).toBe(
      '<img src="/a.jpg?width=1280" width="100%" srcset="/a.jpg?width=640 640w, /a.jpg?width=1280 1280w" sizes="100vw">',
    );
  });

  test('a width gives 1x and 2x, and a height crops', async () => {
    expect(await page('<img src="/a.jpg" width="400" height="300">')).toBe(
      '<img src="/a.jpg?aspect_ratio=4:3&width=400" width="400" height="300" srcset="/a.jpg?aspect_ratio=4:3&width=400 1x, /a.jpg?aspect_ratio=4:3&width=800 2x">',
    );
  });

  test('an absolute URL on the hostname visitors use is optimized, and other hosts are left alone', async () => {
    const html = await page(
      `<img src="${site}/a.jpg"><img src="https://elsewhere.example.com/b.jpg"><img src="${origin}/c.jpg">`,
    );

    expect(html).toContain(`<img src="${site}/a.jpg?width=1280">`);
    expect(html).toContain('<img src="https://elsewhere.example.com/b.jpg">');
    expect(html).toContain(`<img src="${origin}/c.jpg">`);
  });

  test('without a Host header, the request URL is the page', async () => {
    const request = new Request(`${site}/`);
    const response = new Response(`<img src="${site}/a.jpg" width="100">`, {
      headers: { 'content-type': 'text/html' },
    });

    expect(await (await bunnyOptimizer()({ request, response })).text()).toContain(
      `<img src="${site}/a.jpg?width=100"`,
    );
  });

  test('a relative path stays relative, so the browser resolves it against the page', async () => {
    expect(await page('<img src="../photo.jpg?blur=5&amp;sharpen=true" width="400">', { path: '/blog/post/' })).toBe(
      '<img src="../photo.jpg?blur=5&sharpen=true&width=400" width="400" srcset="../photo.jpg?blur=5&sharpen=true&width=400 1x, ../photo.jpg?blur=5&sharpen=true&width=800 2x">',
    );
  });

  test('spaces in a relative path are encoded, since they would end the URL in a srcset', async () => {
    expect(await page('<img src="my photo.jpg" width="400">')).toContain(
      '<img src="my%20photo.jpg?width=400" width="400" srcset="my%20photo.jpg?width=400 1x, my%20photo.jpg?width=800 2x"',
    );
  });

  test('a relative path under a <base href> on the same site stays relative too', async () => {
    expect(await page('<base href="/assets/"><img src="photo.jpg">')).toContain('<img src="photo.jpg?width=1280">');
  });

  test('a <base href> on another host moves paths there, optimized when it is in remoteZones', async () => {
    const options = { widths, remoteZones: ['uploads.b-cdn.net'] };

    expect(
      await page('<base href="https://uploads.b-cdn.net/img/"><img src="a.jpg" width="100">', { options }),
    ).toContain('<img src="https://uploads.b-cdn.net/img/a.jpg?width=100"');
    expect(await page('<base href="https://elsewhere.example.com/"><img src="/a.jpg">')).toContain(
      '<img src="/a.jpg">',
    );
  });

  test('a <base> without an href does not hide the <base href> after it', async () => {
    const options = { widths, remoteZones: ['uploads.b-cdn.net'] };

    expect(
      await page('<base target="_blank"><base href="https://uploads.b-cdn.net/img/"><img src="a.jpg" width="100">', {
        options,
      }),
    ).toContain('<img src="https://uploads.b-cdn.net/img/a.jpg?width=100"');
  });

  test('numeric entities in the src query are decoded, as WordPress writes them', async () => {
    expect(await page('<img src="/a.jpg?blur=5&#038;sharpen=true&#x26;quality=75" width="400">')).toContain(
      '<img src="/a.jpg?blur=5&sharpen=true&quality=75&width=400"',
    );
  });

  test('an entity in the decoded URL is not decoded again, which would move it to another host', async () => {
    expect(await page('<img src="/&amp;sol;evil.com/a.jpg" width="10">')).toContain(
      '<img src="/&amp;sol;evil.com/a.jpg?width=10" width="10" srcset="/&amp;sol;evil.com/a.jpg?width=10 1x,',
    );
  });

  test('a width too big to be real does not break the page', async () => {
    expect(await page(`<img src="/a.jpg" width="${'9'.repeat(400)}" height="10"><p>After</p>`)).toContain(
      '<p>After</p>',
    );
  });

  test('parameters in the src query are kept, and win over params', async () => {
    const options = { widths, params: { quality: 75, blur: 5 } };

    expect(await page('<img src="/a.jpg?blur=20&amp;sharpen=true" width="400">', { options })).toContain(
      '<img src="/a.jpg?blur=20&sharpen=true&quality=75&width=400"',
    );
  });

  test('domain serves root paths from another Pull Zone, and leaves relative paths alone', async () => {
    const options = { domain: 'demo.b-cdn.net' };

    expect(await page('<img src="/a.jpg" width="400">', { options })).toContain(
      '<img src="https://demo.b-cdn.net/a.jpg?width=400"',
    );
    expect(await page('<img src="a.jpg" width="400">', { options })).toBe('<img src="a.jpg" width="400">');
  });

  test('an SVG is left without parameters', async () => {
    const html = '<img src="/logo.svg" width="100"/>';

    expect(await page(html)).toBe(html);
  });
});

describe('images left alone', () => {
  test.each([
    ['with a srcset', '<img src="/a.jpg" srcset="/a.jpg 1x, /a@2x.jpg 2x">'],
    ['inside a <picture>', '<picture><source srcset="/a.avif" type="image/avif"><img src="/a.jpg"></picture>'],
    ['with a data URL', '<img src="data:image/png;base64,AAAA">'],
    ['with a malformed path', '<img src="/\\">'],
    ['with only backslashes', '<img src="\\\\">'],
    ['on another host, after a space', '<img src=" https://elsewhere.example.com/a.jpg">'],
    ['with a data URL after a newline', '<img src="\ndata:image/png;base64,AAAA">'],
    ['without a src', '<img alt="">'],
  ])('%s', async (_name, html) => {
    expect(await page(html)).toBe(html);
  });

  test('an image after a <picture> is optimized', async () => {
    expect(await page('<picture><img src="/a.jpg"></picture><img src="/b.jpg" width="100">')).toContain(
      '<img src="/b.jpg?width=100"',
    );
  });

  test('bunny:ignore skips an image and is removed', async () => {
    expect(await page('<img src="/a.jpg" bunny:ignore alt="A">')).toBe('<img src="/a.jpg" alt="A">');
  });
});

describe('responses left alone', () => {
  const html = '<img src="/a.jpg">';

  test.each([
    ['JSON', { type: 'application/json' }],
    ['an error page', { status: 404 }],
    ['a slice of a page, from cache slicing', { status: 206 }],
  ])('%s', async (_name, response) => {
    expect(await page(html, response)).toBe(html);
  });

  test('the same response is returned, so its headers are untouched', async () => {
    const response = new Response('{}', { headers: { 'content-type': 'application/json', etag: '"1"' } });

    expect(await bunnyOptimizer()({ request: new Request(site), response })).toBe(response);
  });
});

test('without HTMLRewriter, it says where the middleware runs', async () => {
  Object.assign(globalThis, { HTMLRewriter: undefined });

  try {
    await expect(page('<img src="/a.jpg">')).rejects.toThrow('runs in Bunny Edge Scripting');
  } finally {
    Object.assign(globalThis, { HTMLRewriter });
  }
});
