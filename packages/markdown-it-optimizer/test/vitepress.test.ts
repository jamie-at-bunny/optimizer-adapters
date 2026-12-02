import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import MarkdownIt from 'markdown-it';
import markdownItAttrs from 'markdown-it-attrs';
import { afterAll, describe, expect, test } from 'vitest';

import { bunnyOptimizer, bunnyOptimizerVite } from '../src/vitepress.js';

const dir = mkdtempSync(join(tmpdir(), 'bunny-vitepress-'));
// A 1600x1067 PNG header is enough for image-size.
const photo = join(dir, 'photo.png');
const png = Buffer.alloc(33);
png.write('\x89PNG\r\n\x1a\n', 0, 'latin1');
png.writeUInt32BE(13, 8);
png.write('IHDR', 12, 'latin1');
png.writeUInt32BE(1600, 16);
png.writeUInt32BE(1067, 20);
writeFileSync(photo, png);

afterAll(() => rmSync(dir, { recursive: true, force: true }));

describe('the markdown-it side', () => {
  const { markdownIt } = bunnyOptimizer({ domain: 'demo.b-cdn.net', widths: [640, 1280] });
  const md = new MarkdownIt().use(markdownItAttrs).use(markdownIt);
  const render = (markdown: string) => md.renderInline(markdown).replaceAll('&amp;', '&');

  test('relative paths become imports for the Vite plugin, with every width', () => {
    expect(render('![](./photo.jpg)')).toBe(
      '<img src="./photo.jpg?bunny-optimizer&width=1280" alt="" srcset="./photo.jpg?bunny-optimizer&width=640 640w, ./photo.jpg?bunny-optimizer&width=1280 1280w" sizes="100vw">',
    );
  });

  test('widths, heights and Bunny parameters are carried in the import', () => {
    expect(render('![](img/photo.jpg?blur=5){width=400 height=300}')).toContain(
      'srcset="./img/photo.jpg?bunny-optimizer&width=400&height=300&blur=5 1x, ./img/photo.jpg?bunny-optimizer&width=800&height=600&blur=5 2x"',
    );
  });

  test('root paths and relative SVGs are handled as before', () => {
    expect(render('![](/a.jpg)')).toContain('src="https://demo.b-cdn.net/a.jpg?width=1280"');
    expect(render('![](./logo.svg)')).toBe('<img src="./logo.svg" alt="">');
  });
});

describe('the Vite plugin', () => {
  async function load(id: string, command = 'build', options = {}) {
    const plugin = bunnyOptimizerVite({ domain: 'demo.b-cdn.net', ...options });
    const watched: string[] = [];

    plugin.configResolved({ command });
    const code = await plugin.load.call({ addWatchFile: (file) => watched.push(file) }, id);

    return { code, watched };
  }

  test('ignores other modules', async () => {
    expect((await load(`${photo}?url`)).code).toBeUndefined();
    expect((await load('/src/main.ts')).code).toBeUndefined();
  });

  test('builds the Bunny URL around the bundled asset, cropping exactly from the real size', async () => {
    const { code, watched } = await load(`${photo}?bunny-optimizer&width=400&height=400&blur=5`);

    expect(code).toBe(
      `import url from ${JSON.stringify(`${photo}?url`)};\nexport default url.startsWith('/') ? "https://demo.b-cdn.net" + url + "?blur=5&crop=1067,1067&width=400" : url;`,
    );
    expect(watched).toEqual([photo]);
  });

  test('global params are defaults, without their size parameters', async () => {
    const { code } = await load(`${photo}?bunny-optimizer&width=640`, 'build', {
      params: { quality: 70, aspect_ratio: '1:1' },
    });

    expect(code).toContain('"?quality=70&width=640"');
  });

  test('without a domain, URLs stay on the site', async () => {
    const { code } = await load(`${photo}?bunny-optimizer&width=640`, 'build', { domain: undefined });

    expect(code).toContain('? "" + url + "?width=640"');
  });

  test('dev serves the original', async () => {
    expect((await load(`${photo}?bunny-optimizer&width=640`, 'serve')).code).toBe(
      `export { default } from ${JSON.stringify(`${photo}?url`)};`,
    );
  });
});
