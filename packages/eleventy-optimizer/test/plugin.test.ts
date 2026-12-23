import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import Eleventy from '@11ty/eleventy';
import { afterAll, describe, expect, test } from 'vitest';

import eleventyBunnyOptimizer, { type EleventyBunnyOptimizerOptions } from '../src/index.js';

const root = mkdtempSync(join(tmpdir(), 'bunny-eleventy-'));
const zones = { domain: 'demo.b-cdn.net', remoteZones: ['other-zone.b-cdn.net'], widths: [640, 1280] };
const zone = 'https://demo.b-cdn.net';
let runs = 0;

afterAll(() => rmSync(root, { recursive: true, force: true }));

interface Build {
  files: Record<string, string | Buffer>;
  runMode?: 'build' | 'serve' | 'watch';
  options?: EleventyBunnyOptimizerOptions;
  pathPrefix?: string;
  // biome-ignore lint/suspicious/noExplicitAny: Eleventy's config isn't typed.
  config?: (eleventyConfig: any) => void;
}

/** Builds a throwaway Eleventy site and returns each page's HTML by URL. */
async function build({ files, options = zones, pathPrefix, runMode, config }: Build): Promise<Record<string, string>> {
  const input = join(root, `site-${runs++}`);

  for (const [name, content] of Object.entries(files)) {
    mkdirSync(dirname(join(input, name)), { recursive: true });
    writeFileSync(join(input, name), content);
  }

  const eleventy = new Eleventy(input, join(input, '_site'), {
    quietMode: true,
    pathPrefix,
    runMode,
    // biome-ignore lint/suspicious/noExplicitAny: Eleventy's config isn't typed.
    config(eleventyConfig: any) {
      config?.(eleventyConfig);
      eleventyConfig.addPlugin(eleventyBunnyOptimizer, options);
    },
  });
  const pages: { url: string; content: string }[] = await eleventy.toJSON();

  return Object.fromEntries(pages.map(({ url, content }) => [url, content.trim()]));
}

/** A PNG header, which is enough for image-size. */
function png(width: number, height: number): Buffer {
  const header = Buffer.alloc(33);

  header.write('\x89PNG\r\n\x1a\n', 0, 'latin1');
  header.writeUInt32BE(13, 8);
  header.write('IHDR', 12, 'latin1');
  header.writeUInt32BE(width, 16);
  header.writeUInt32BE(height, 20);

  return header;
}

async function page(html: string, options?: EleventyBunnyOptimizerOptions): Promise<string> {
  return (await build({ files: { 'index.html': html }, options }))['/'];
}

describe('HTML templates', () => {
  test('an image without a width gets a srcset up to its original width, and sizes', async () => {
    const pages = await build({
      files: {
        'index.html': '<img src="/a.jpg" alt="A">\n<img src="/icon.png">',
        'a.jpg': png(4000, 3000),
        'icon.png': png(64, 64),
      },
    });

    expect(pages['/'].split('\n')).toEqual([
      `<img src="${zone}/a.jpg?width=1280" alt="A" srcset="${zone}/a.jpg?width=640 640w, ${zone}/a.jpg?width=1280 1280w" sizes="min(100vw, 4000px)">`,
      `<img src="${zone}/icon.png?width=64" srcset="${zone}/icon.png?width=64 64w" sizes="min(100vw, 64px)">`,
    ]);
  });

  test("an image whose file isn't found gets one resized src", async () => {
    expect(await page('<img src="/a.jpg" alt="A">')).toBe(`<img src="${zone}/a.jpg?width=1280" alt="A">`);
  });

  test('images are found through addPassthroughCopy, relative paths and the pathPrefix', async () => {
    const pages = await build({
      files: {
        'blog/post.html': '<img src="photo.jpg">\n<img src="/docs/img/hero.jpg">\n<img src="/docs/og.jpg">',
        'blog/post/photo.jpg': png(700, 400),
        'public/hero.jpg': png(800, 400),
        'cover.jpg': png(900, 400),
      },
      pathPrefix: '/docs/',
      config: (eleventyConfig) => {
        const input = eleventyConfig.directories.input;

        eleventyConfig.addPassthroughCopy({ [`${input}public`]: 'img', [`${input}cover.jpg`]: 'og.jpg' });
      },
    });

    expect([...pages['/blog/post/'].matchAll(/, (\d+)px\)"/g)].map(([, width]) => width)).toEqual([
      '700',
      '800',
      '900',
    ]);
  });

  test('a width gives 1x and 2x, and a height crops', async () => {
    expect(await page('<img src="/a.jpg" width="400" height="300">')).toBe(
      `<img src="${zone}/a.jpg?aspect_ratio=4:3&width=400" width="400" height="300" srcset="${zone}/a.jpg?aspect_ratio=4:3&width=400 1x, ${zone}/a.jpg?aspect_ratio=4:3&width=800 2x">`,
    );
  });

  test('relative paths are resolved against the page URL', async () => {
    const pages = await build({ files: { 'blog/post.html': '<img src="photo.jpg" width="400">' } });

    expect(pages['/blog/post/']).toContain(`src="${zone}/blog/post/photo.jpg?width=400"`);
  });

  test('pathPrefix is applied to relative paths', async () => {
    const pages = await build({ files: { 'blog.html': '<img src="../hero.jpg" width="400">' }, pathPrefix: '/docs/' });

    expect(pages['/blog/']).toContain(`src="${zone}/docs/hero.jpg?width=400"`);
  });

  test('runs after the HTML base plugin, so root paths get the pathPrefix', async () => {
    const { HtmlBasePlugin } = await import('@11ty/eleventy');
    const pages = await build({
      files: { 'index.html': '<img src="/hero.jpg" width="400">' },
      pathPrefix: '/docs/',
      config: (eleventyConfig) => eleventyConfig.addPlugin(HtmlBasePlugin),
    });

    expect(pages['/']).toContain(`src="${zone}/docs/hero.jpg?width=400"`);
  });

  test('the bunnyUrl filter adds the pathPrefix once', async () => {
    const pages = await build({
      files: { 'index.njk': '{{ "/og.jpg" | bunnyUrl(1200) }}\n{{ "/og.jpg" | url | bunnyUrl(1200) }}' },
      pathPrefix: '/docs/',
    });

    expect(pages['/'].split('\n')).toEqual([`${zone}/docs/og.jpg?width=1200`, `${zone}/docs/og.jpg?width=1200`]);
  });

  test('the bunnyUrl filter passes a missing value through', async () => {
    const pages = await build({ files: { 'index.njk': '[{{ cover | bunnyUrl(800) }}]' } });

    expect(pages['/']).toBe('[]');
  });

  test('query strings written with &amp; are read correctly', async () => {
    expect(await page('<img src="/a.jpg?blur=5&amp;sharpen=true" width="400">')).toContain(
      `src="${zone}/a.jpg?blur=5&sharpen=true&width=400"`,
    );
  });

  test('query strings written with numeric entities are read correctly', async () => {
    expect(await page('<img src="/a.jpg?blur=5&#38;sharpen=true" width="400">')).toContain(
      `src="${zone}/a.jpg?blur=5&sharpen=true&width=400"`,
    );
  });

  test('whitespace around a src is ignored', async () => {
    expect(await page('<img src="\n /a.jpg " width="400">')).toContain(`src="${zone}/a.jpg?width=400"`);
    expect(await page('<img src=" https://elsewhere.example.com/a.jpg">')).toBe(
      '<img src=" https://elsewhere.example.com/a.jpg">',
    );
  });

  test('bunny:ignore leaves an image alone and is removed', async () => {
    expect(await page('<img src="/a.jpg" bunny:ignore alt="">')).toBe('<img src="/a.jpg" alt="">');
  });

  test.each([
    '<img src="https://picsum.photos/600" alt="">',
    '<img src="/a.jpg" srcset="/a.jpg 1x" alt="">',
    '<picture><source srcset="/a.avif" type="image/avif"><img src="/a.jpg" alt=""></picture>',
    '<img src="data:image/png;base64,AAAA" alt="">',
    '<img alt="">',
  ])('%s is left as it is', async (html) => {
    expect(await page(html)).toBe(html);
  });

  test('remote zones and SVGs', async () => {
    expect(await page('<img src="https://other-zone.b-cdn.net/a.jpg" width="400">')).toContain(
      'src="https://other-zone.b-cdn.net/a.jpg?width=400"',
    );
    expect(await page('<img src="/logo.svg" width="100">')).toBe(`<img src="${zone}/logo.svg" width="100">`);
  });

  test('an entity in the decoded URL is not decoded again, which would move it to another host', async () => {
    expect(await page('<img src="/&amp;sol;evil.com/a.jpg" width="10">', { widths: [640] })).toContain(
      'src="/&amp;sol;evil.com/a.jpg?width=10"',
    );
  });

  test('the rest of the page is untouched', async () => {
    const html = '<p>Fish &amp; chips &lt;3</p>\n<!-- note -->\n<script>if (a < b) {}</script>';

    expect(await page(html)).toBe(html);
  });
});

describe('Markdown and Nunjucks', () => {
  test('Markdown images', async () => {
    const pages = await build({ files: { 'post.md': '![Team](/team.jpg)', 'team.jpg': png(4000, 3000) } });

    expect(pages['/post/']).toContain(`src="${zone}/team.jpg?width=1280"`);
    expect(pages['/post/']).toContain('sizes="min(100vw, 4000px)"');
  });

  test('images in Nunjucks layouts', async () => {
    const pages = await build({
      files: {
        '_includes/layout.njk': '<img src="{{ hero }}" width="300">{{ content | safe }}',
        'post.md': '---\nlayout: layout.njk\nhero: /hero.jpg\n---\nHello',
      },
    });

    expect(pages['/post/']).toContain(`src="${zone}/hero.jpg?width=300"`);
  });

  test('the bunnyUrl filter', async () => {
    const pages = await build({
      files: {
        'index.njk': [
          '{{ "/og.jpg" | bunnyUrl(1200, 630) }}',
          '{{ "/og.jpg?blur=5" | bunnyUrl }}',
          '{{ "https://picsum.photos/600" | bunnyUrl(400) }}',
          '{{ "/logo.svg" | bunnyUrl(400) }}',
          '{{ "/og.jpg" | bunnyUrl("1200", -630) }}',
        ].join('\n'),
      },
      options: { ...zones, params: { quality: 80 } },
    });

    expect(pages['/'].replaceAll('&amp;', '&').split('\n')).toEqual([
      `${zone}/og.jpg?quality=80&aspect_ratio=40:21&width=1200`,
      `${zone}/og.jpg?blur=5&quality=80`,
      'https://picsum.photos/600',
      `${zone}/logo.svg`,
      `${zone}/og.jpg?quality=80&width=1200`,
    ]);
  });
});

describe('eleventy --serve', () => {
  test('local images are left as they are, remote zone images still go through Bunny', async () => {
    const pages = await build({
      files: {
        'index.njk':
          '<img src="/a.jpg" width="400"><img src="https://other-zone.b-cdn.net/a.jpg" width="400">{{ "/a.jpg" | bunnyUrl(400) }}',
      },
      runMode: 'serve',
    });

    expect(pages['/']).toContain('<img src="/a.jpg" width="400">');
    expect(pages['/']).toContain('src="https://other-zone.b-cdn.net/a.jpg?width=400"');
    expect(pages['/']).toMatch(/>\/a\.jpg$/);
  });
});

describe('non-HTML output', () => {
  test('is left alone', async () => {
    const pages = await build({
      files: { 'feed.njk': '---\npermalink: /feed.xml\n---\n<img src="/a.jpg">' },
    });

    expect(pages['/feed.xml']).toBe('<img src="/a.jpg">');
  });
});
