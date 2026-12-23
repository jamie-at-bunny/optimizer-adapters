import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import type { HtmlImageOptions } from '@bunny.net/optimizer-core';
import { compile } from '@mdx-js/mdx';
import { afterAll, afterEach, describe, expect, test, vi } from 'vitest';

import { createRehypePlugin } from '../src/rehype.js';

const dir = mkdtempSync(join(tmpdir(), 'bunny-docusaurus-'));
// Only the file size matters to the plugin: url-loader inlines images up to 10 KB.
writeFileSync(join(dir, 'desk.jpg'), Buffer.alloc(20_000));
writeFileSync(join(dir, 'icon.png'), Buffer.alloc(500));

// A 1000x500 PNG header, padded past the inline limit, is enough for image-size.
const photo = Buffer.alloc(20_000);
photo.write('\x89PNG\r\n\x1a\n', 0, 'latin1');
photo.writeUInt32BE(13, 8);
photo.write('IHDR', 12, 'latin1');
photo.writeUInt32BE(1000, 16);
photo.writeUInt32BE(500, 20);
writeFileSync(join(dir, 'photo.png'), photo);

afterAll(() => rmSync(dir, { recursive: true, force: true }));

afterEach(() => {
  vi.unstubAllEnvs();
});

/** The inline loaders Docusaurus puts in front of a Markdown image's path. */
const LOADERS = '!/site/node_modules/url-loader/dist/cjs.js?limit=10000&name=assets/images/[name]-[contenthash].[ext]!';

const zones = { domain: 'demo.b-cdn.net', remoteZones: ['other-zone.b-cdn.net'], widths: [400, 800, 1200] };

/** Compiles MDX with the plugin to JSX, so the test sees the code MDX generates from the estrees. */
async function render(mdx: string, options: HtmlImageOptions = zones): Promise<string> {
  const file = await compile(
    { value: mdx, path: join(dir, 'page.mdx') },
    { jsx: true, rehypePlugins: [createRehypePlugin(options)] },
  );

  return String(file);
}

function markdownImage(path: string, size = 'width="1568" height="822"'): string {
  return `<img alt="Desk" src={require("${LOADERS}${path}").default} ${size} />`;
}

describe("Docusaurus's Markdown images", () => {
  test('get a srcset of imports up to the original width', async () => {
    const code = await render(markdownImage('./desk.jpg'));
    const at = (width: number) => `require("${LOADERS}./desk.jpg?bunny-optimizer&width=${width}").default`;

    expect(code).toContain(`src={${at(1568)}}`);
    expect(code).toContain(
      `srcSet={[${at(400)} + " 400w", ${at(800)} + " 800w", ${at(1200)} + " 1200w", ${at(1568)} + " 1568w"].join(", ")}`,
    );
    expect(code).toContain('sizes="100vw"');
    expect(code).toContain('width="1568" height="822"');
  });

  test('stop at the original width when it is smaller than the widths', async () => {
    const code = await render(markdownImage('./desk.jpg', 'width="600" height="400"'));

    expect(code).toContain('./desk.jpg?bunny-optimizer&width=400").default + " 400w"');
    expect(code).toContain('./desk.jpg?bunny-optimizer&width=600").default + " 600w"');
    expect(code).not.toContain('width=800');
  });

  test('keep Bunny parameters from the query, and the hash on src', async () => {
    const code = await render(
      `<img alt="" src={require("${LOADERS}./desk.jpg?blur=5").default + '#top'} width="1568" height="822" />`,
    );

    expect(code).toContain(`src={require("${LOADERS}./desk.jpg?bunny-optimizer&width=1568&blur=5").default + '#top'}`);
  });

  test('use the sizes option and keep a sizes attribute', async () => {
    expect(await render(markdownImage('./desk.jpg'), { ...zones, sizes: '50vw' })).toContain('sizes="50vw"');
    expect(await render(markdownImage('./desk.jpg', 'width="1568" sizes="33vw"'))).toContain('sizes="33vw"');
  });

  test('leave SVGs, images url-loader inlines, and images with a srcset alone', async () => {
    for (const mdx of [
      markdownImage('./logo.svg'),
      markdownImage('./icon.png'),
      `<img src={require("${LOADERS}./desk.jpg").default} srcSet="a.jpg 1x" />`,
    ]) {
      expect(await render(mdx)).not.toContain('bunny-optimizer');
    }
  });

  test('are left alone by docusaurus start', async () => {
    vi.stubEnv('NODE_ENV', 'development');

    expect(await render(markdownImage('./desk.jpg'))).not.toContain('bunny-optimizer');
  });
});

describe('required images in JSX', () => {
  test('with a width get 1x and 2x, and a height crops them', async () => {
    const code = await render(`<img src={require('./desk.jpg').default} width="400" height={300} alt="" />`);
    const at = (size: string) => `require('./desk.jpg?bunny-optimizer&${size}').default`;

    expect(code).toContain(`src={${at('width=400&height=300')}}`);
    expect(code).toContain(
      `srcSet={[${at('width=400&height=300')} + " 1x", ${at('width=800&height=600')} + " 2x"].join(", ")}`,
    );
    expect(code).not.toContain('sizes=');
  });

  test("without a width, and with a size that can't be read, get one resized src", async () => {
    const code = await render(`<img src={require('./desk.jpg').default} alt="" />`);

    expect(code).toContain(`src={require('./desk.jpg?bunny-optimizer&width=1200').default}`);
    expect(code).not.toContain('srcSet');
  });

  test('without a width get the widths up to the original', async () => {
    const code = await render(`<img src={require('./photo.png').default} alt="" />`);

    expect(code).toContain(`src={require('./photo.png?bunny-optimizer&width=1000').default}`);
    expect(code).toContain(`require('./photo.png?bunny-optimizer&width=1000').default + " 1000w"`);
    expect(code).toContain('sizes="min(100vw, 1000px)"');
  });

  test('with a percentage width get the widths, and keep it', async () => {
    const code = await render(`<img src={require('./photo.png').default} width="100%" />`);

    expect(code).toContain('" 1000w"');
    expect(code).toContain('width="100%"');
  });
});

describe('images with a literal src', () => {
  test('JSX images on a Pull Zone or the site root go through Bunny', async () => {
    const code = await render('<img src="/img/team.jpg" width="400" alt="" />');

    expect(code).toContain('src="https://demo.b-cdn.net/img/team.jpg?width=400"');
    expect(code).toContain(
      'srcSet="https://demo.b-cdn.net/img/team.jpg?width=400 1x, https://demo.b-cdn.net/img/team.jpg?width=800 2x"',
    );
  });

  test('Markdown images on a Pull Zone get one resized src', async () => {
    const code = await render('![Team](https://other-zone.b-cdn.net/team.jpg)');

    expect(code).toContain('src="https://other-zone.b-cdn.net/team.jpg?width=1200"');
    expect(code).not.toContain('srcSet');
  });

  test('other hosts stay as they are', async () => {
    expect(await render('![](https://example.com/team.jpg)')).toContain('src="https://example.com/team.jpg"');
  });

  test('root paths are left alone by docusaurus start, but Pull Zone URLs still use Bunny', async () => {
    vi.stubEnv('NODE_ENV', 'development');

    expect(await render('<img src="/img/team.jpg" width="400" />')).toContain('src="/img/team.jpg"');
    expect(await render('![](https://demo.b-cdn.net/team.jpg)')).toContain('?width=1200');
  });
});

test('images in a <picture> are left alone', async () => {
  const code = await render(`<picture>\n  <source srcSet="/a.avif" />\n  ${markdownImage('./desk.jpg')}\n</picture>`);

  expect(code).not.toContain('bunny-optimizer');
});
