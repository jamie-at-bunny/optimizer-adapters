import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { compile } from '@mdx-js/mdx';
import rehypeRaw from 'rehype-raw';
import rehypeStringify from 'rehype-stringify';
import remarkParse from 'remark-parse';
import remarkRehype from 'remark-rehype';
import { unified } from 'unified';
import { afterAll, describe, expect, test } from 'vitest';

import rehypeBunnyOptimizer, { type RehypeBunnyOptimizerOptions } from '../src/index.js';

const publicDir = mkdtempSync(join(tmpdir(), 'bunny-public-'));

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

afterAll(() => rmSync(publicDir, { recursive: true, force: true }));

mkdirSync(join(publicDir, 'photos'));
writeFileSync(join(publicDir, 'photos/team.jpg'), png(4000, 3000));
writeFileSync(join(publicDir, 'a.jpg'), png(4000, 3000));
writeFileSync(join(publicDir, 'my icon.png'), png(64, 64));

const zones = { domain: 'demo.b-cdn.net', remoteZones: ['other-zone.b-cdn.net'], publicDir };

async function render(markdown: string, options: RehypeBunnyOptimizerOptions = zones): Promise<string> {
  const file = await unified()
    .use(remarkParse)
    .use(remarkRehype, { allowDangerousHtml: true })
    .use(rehypeRaw)
    .use(rehypeBunnyOptimizer, options)
    .use(rehypeStringify)
    .process(markdown);

  return String(file).replaceAll('&#x26;', '&').replaceAll('&amp;', '&');
}

function img(html: string): Record<string, string> {
  const tag = html.match(/<img\b[^>]*>/)?.[0];

  if (!tag) {
    throw new Error(`No image in ${html}`);
  }

  return Object.fromEntries([...tag.matchAll(/\s([a-z-]+)="([^"]*)"/g)].map(([, name, value]) => [name, value]));
}

describe('Markdown images', () => {
  test('get a srcset across the default widths', async () => {
    expect(img(await render('![Team](/photos/team.jpg)'))).toEqual({
      src: 'https://demo.b-cdn.net/photos/team.jpg?width=1920',
      srcset: [640, 960, 1280, 1920].map((w) => `https://demo.b-cdn.net/photos/team.jpg?width=${w} ${w}w`).join(', '),
      sizes: 'min(100vw, 4000px)',
      alt: 'Team',
    });
  });

  test('stop at the original width, so small images keep their size', async () => {
    expect(img(await render('![](</my icon.png>)'))).toEqual({
      src: 'https://demo.b-cdn.net/my%20icon.png?width=64',
      srcset: 'https://demo.b-cdn.net/my%20icon.png?width=64 64w',
      sizes: 'min(100vw, 64px)',
      alt: '',
    });
  });

  test.each(['/missing.jpg', '/..%2Fpackage.json', 'https://other-zone.b-cdn.net/a.jpg'])(
    '%s has no size to read, so it gets one resized src',
    async (src) => {
      const attrs = img(await render(`![](${src})`));

      expect(attrs.src).toMatch(/\?width=1920$/);
      expect(attrs).not.toHaveProperty('srcset');
    },
  );

  test('custom widths and sizes', async () => {
    const attrs = img(
      await render('![](/a.jpg)', { ...zones, widths: [800, 400, 400.4], sizes: '(min-width: 60rem) 60rem, 100vw' }),
    );

    expect(attrs.srcset).toBe(
      'https://demo.b-cdn.net/a.jpg?width=400 400w, https://demo.b-cdn.net/a.jpg?width=800 800w',
    );
    expect(attrs.sizes).toBe('(min-width: 60rem) min(60rem, 4000px), min(100vw, 4000px)');
  });

  test('without a domain, URLs stay on the site', async () => {
    expect(img(await render('![](/a.jpg)', { widths: [640] })).src).toBe('/a.jpg?width=640');
  });

  test('Bunny parameters in the src query are kept, and win over params', async () => {
    const attrs = img(
      await render('![](/a.jpg?saturation=-100&quality=90)', {
        ...zones,
        widths: [640],
        params: { quality: 70, sharpen: true },
      }),
    );

    expect(attrs.src).toBe('https://demo.b-cdn.net/a.jpg?saturation=-100&quality=90&sharpen=true&width=640');
  });

  test('size params never apply to every image', async () => {
    const attrs = img(
      await render('![](/a.jpg)', {
        ...zones,
        widths: [640],
        params: { width: 100, aspect_ratio: '1:1', crop: '10,10' },
      }),
    );

    expect(attrs.src).toBe('https://demo.b-cdn.net/a.jpg?width=640');
  });

  test('remote images on the zone and on remoteZones', async () => {
    expect(img(await render('![](https://demo.b-cdn.net/a.jpg)', { ...zones, widths: [640] })).src).toBe(
      'https://demo.b-cdn.net/a.jpg?width=640',
    );
    expect(img(await render('![](https://other-zone.b-cdn.net/a.jpg)', { ...zones, widths: [640] })).src).toBe(
      'https://other-zone.b-cdn.net/a.jpg?width=640',
    );
  });

  test.each(['https://picsum.photos/600/400', './relative.jpg', 'relative.jpg', 'data:image/png;base64,AAAA'])(
    '%s is left as it is',
    async (src) => {
      expect(img(await render(`![](${src})`))).toEqual({ src, alt: '' });
    },
  );

  test('SVGs move to the zone without parameters', async () => {
    expect(img(await render('![](/logo.svg)'))).toEqual({ src: 'https://demo.b-cdn.net/logo.svg', alt: '' });
  });
});

describe('HTML images', () => {
  test('a width gives a 1x and 2x srcset', async () => {
    expect(img(await render('<img src="/a.jpg" width="400" alt="">'))).toEqual({
      src: 'https://demo.b-cdn.net/a.jpg?width=400',
      width: '400',
      alt: '',
      srcset: 'https://demo.b-cdn.net/a.jpg?width=400 1x, https://demo.b-cdn.net/a.jpg?width=800 2x',
    });
  });

  test('width and height crop to cover', async () => {
    expect(img(await render('<img src="/a.jpg" width="400" height="300">')).srcset).toBe(
      'https://demo.b-cdn.net/a.jpg?aspect_ratio=4:3&width=400 1x, https://demo.b-cdn.net/a.jpg?aspect_ratio=4:3&width=800 2x',
    );
  });

  test('a percentage width gets the widths', async () => {
    expect(img(await render('<img src="/a.jpg" width="100%">', { ...zones, widths: [640] })).srcset).toBe(
      'https://demo.b-cdn.net/a.jpg?width=640 640w',
    );
  });

  test('a sizes attribute is kept', async () => {
    expect(img(await render('<img src="/a.jpg" sizes="50vw">', { ...zones, widths: [640] })).sizes).toBe(
      'min(50vw, 4000px)',
    );
  });

  test('an existing srcset is left as it is', async () => {
    expect(img(await render('<img src="/a.jpg" srcset="/a.jpg 1x, /a@2x.jpg 2x">'))).toEqual({
      src: '/a.jpg',
      srcset: '/a.jpg 1x, /a@2x.jpg 2x',
    });
  });

  test('images inside <picture> are left as they are', async () => {
    const html = await render('<picture><source srcset="/a.avif" type="image/avif"><img src="/a.jpg"></picture>');

    expect(img(html)).toEqual({ src: '/a.jpg' });
  });
});

describe('options', () => {
  test('an empty widths list throws', () => {
    expect(() => rehypeBunnyOptimizer({ widths: [] })).toThrow('`widths` must include at least one positive width');
  });

  test('an invalid domain throws', () => {
    expect(() => rehypeBunnyOptimizer({ domain: 'my-zone.b-cdn.net/path' })).toThrow('Pull Zone hostname');
  });
});

describe('MDX', () => {
  test('Markdown images in MDX are optimized', async () => {
    const code = String(
      await compile('![Team](/a.jpg)', { rehypePlugins: [[rehypeBunnyOptimizer, { ...zones, widths: [640] }]] }),
    );

    expect(code).toContain('src: "https://demo.b-cdn.net/a.jpg?width=640"');
    expect(code).toContain('srcSet: "https://demo.b-cdn.net/a.jpg?width=640 640w"');
    expect(code).toContain('sizes: "min(100vw, 4000px)"');
  });

  test('Markdown images inside components are optimized, except in a <picture>', async () => {
    const mdx = '<Callout>\n\n![Team](/team.jpg)\n\n</Callout>\n\n<picture>\n\n![Hero](/hero.jpg)\n\n</picture>';
    const code = String(await compile(mdx, { rehypePlugins: [[rehypeBunnyOptimizer, { ...zones, widths: [640] }]] }));

    expect(code).toContain('src: "https://demo.b-cdn.net/team.jpg?width=640"');
    expect(code).toContain('src: "/hero.jpg"');
  });
});
