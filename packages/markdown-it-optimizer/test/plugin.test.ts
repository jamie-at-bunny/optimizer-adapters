import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import MarkdownIt from 'markdown-it';
import MarkdownIt14 from 'markdown-it-14';
import markdownItAttrs from 'markdown-it-attrs';
import { afterAll, describe, expect, test } from 'vitest';

import markdownItBunnyOptimizer, { type MarkdownItBunnyOptimizerOptions } from '../src/index.js';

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

writeFileSync(join(publicDir, 'team.jpg'), png(4000, 3000));
writeFileSync(join(publicDir, 'icon.png'), png(64, 64));

const zones = { domain: 'demo.b-cdn.net', remoteZones: ['other-zone.b-cdn.net'], widths: [640, 1280], publicDir };
const zone = 'https://demo.b-cdn.net';

function render(markdown: string, options: MarkdownItBunnyOptimizerOptions = zones, md = new MarkdownIt()): string {
  return md.use(markdownItAttrs).use(markdownItBunnyOptimizer, options).renderInline(markdown).replaceAll('&amp;', '&');
}

describe('Markdown images', () => {
  test('get a srcset and sizes', () => {
    expect(render('![Team](/team.jpg)')).toBe(
      `<img src="${zone}/team.jpg?width=1280" alt="Team" srcset="${zone}/team.jpg?width=640 640w, ${zone}/team.jpg?width=1280 1280w" sizes="min(100vw, 4000px)">`,
    );
  });

  test('the srcset stops at the original width, so small images keep their size', () => {
    expect(render('![](/icon.png)')).toBe(
      `<img src="${zone}/icon.png?width=64" alt="" srcset="${zone}/icon.png?width=64 64w" sizes="min(100vw, 64px)">`,
    );
  });

  test("an image whose size can't be read gets one resized src", () => {
    expect(render('![](/missing.jpg)')).toBe(`<img src="${zone}/missing.jpg?width=1280" alt="">`);
  });

  test('width from markdown-it-attrs gives 1x and 2x', () => {
    expect(render('![](/a.jpg){width=400}')).toBe(
      `<img src="${zone}/a.jpg?width=400" alt="" width="400" srcset="${zone}/a.jpg?width=400 1x, ${zone}/a.jpg?width=800 2x">`,
    );
  });

  test('width and height crop', () => {
    expect(render('![](/a.jpg){width=400 height=400}')).toContain(`src="${zone}/a.jpg?aspect_ratio=1:1&width=400"`);
  });

  test('a sizes attribute is kept', () => {
    expect(render('![](/team.jpg){sizes=50vw}')).toContain('sizes="min(50vw, 4000px)"');
  });

  test('query params are kept, and win over params', () => {
    expect(render('![](/a.jpg?saturation=-100&quality=90)', { ...zones, params: { quality: 70 } })).toContain(
      `src="${zone}/a.jpg?saturation=-100&quality=90&width=1280"`,
    );
  });

  test('spaces in paths are encoded once', () => {
    expect(render('![](</my photo.jpg>)')).toContain(`src="${zone}/my%20photo.jpg?width=1280"`);
  });

  test('remote zones are optimized', () => {
    expect(render('![](https://other-zone.b-cdn.net/a.jpg)')).toContain(
      'src="https://other-zone.b-cdn.net/a.jpg?width=1280"',
    );
  });

  test.each(['https://picsum.photos/600', './a.jpg', 'a.jpg'])('%s is left as it is', (src) => {
    expect(render(`![](${src})`)).toBe(`<img src="${src}" alt="">`);
  });

  test('SVGs move to the zone without parameters', () => {
    expect(render('![](/logo.svg)')).toBe(`<img src="${zone}/logo.svg" alt="">`);
  });

  test('without a domain, URLs stay on the site', () => {
    expect(render('![](/a.jpg)', { widths: [640] })).toContain('src="/a.jpg?width=640"');
  });

  test('works with markdown-it 14', () => {
    expect(render('![](/a.jpg)', zones, new MarkdownIt14())).toContain(`src="${zone}/a.jpg?width=1280"`);
  });

  test('using the plugin twice on one instance wraps the image rule once', () => {
    const md = new MarkdownIt().use(markdownItBunnyOptimizer, zones);
    const rule = md.renderer.rules.image;

    md.use(markdownItBunnyOptimizer, zones);

    expect(md.renderer.rules.image).toBe(rule);
  });

  test('an existing image renderer still runs', () => {
    const md = new MarkdownIt();
    const original = md.renderer.rules.image;

    md.renderer.rules.image = (...args) => original?.(...args).replace('<img', '<img loading="lazy"') ?? '';

    expect(render('![](/a.jpg)', zones, md)).toContain(`<img loading="lazy" src="${zone}/a.jpg?width=1280"`);
  });
});
