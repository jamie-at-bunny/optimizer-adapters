import { spawnSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { beforeAll, describe, expect, test } from 'vitest';

import { imageSnapshot, snapshotFile } from '../../optimizer-core/test/image-snapshot.js';

const playground = resolve(import.meta.dirname, '../../../playgrounds/docusaurus');
const docusaurus = join(
  dirname(createRequire(join(playground, 'package.json')).resolve('@docusaurus/core/package.json')),
  'bin/docusaurus.mjs',
);
const zone = 'https://my-zone.b-cdn.net';

const env = {
  ...Object.fromEntries(
    Object.entries(process.env).filter(([key]) => !key.startsWith('VITEST') && key !== 'TEST' && key !== 'NODE_ENV'),
  ),
  BUNNY_DOMAIN: 'my-zone.b-cdn.net',
  BUNNY_OTHER_ZONE: 'uploads.b-cdn.net',
};

function run(args: string[], extraEnv: Record<string, string> = {}): void {
  const result = spawnSync(process.execPath, [docusaurus, ...args], {
    cwd: playground,
    env: { ...env, ...extraEnv },
    encoding: 'utf8',
  });

  expect(result.status, result.stderr || result.stdout).toBe(0);
}

function image(html: string, id: string): string {
  const figure = html.match(new RegExp(`<figure data-case="?${id}"?>([\\s\\S]*?)</figure>`))?.[1];
  const img = figure?.match(/<img\b[^>]*>/)?.[0];

  if (!img) {
    throw new Error(`No image for case "${id}"`);
  }

  return img.replaceAll('&amp;', '&');
}

/** Docusaurus's minifier leaves out quotes where it can, so both forms are read. */
function attr(img: string, name: string): string | undefined {
  const match = img.match(new RegExp(`\\s${name}=(?:"([^"]*)"|([^\\s>]+))`));

  return match ? (match[1] ?? match[2]) : undefined;
}

describe('docusaurus build with Rspack', () => {
  let html: string;
  let asset: string;

  beforeAll(() => {
    // Docusaurus caches compiled MDX, so a stale cache could hide changes to the plugin.
    run(['clear']);
    run(['build']);
    html = readFileSync(join(playground, 'build/index.html'), 'utf8');
    asset = `${zone}/assets/images/${readdirSync(join(playground, 'build/assets/images')).find((file) => file.startsWith('desk-'))}`;
  });

  test('renders the same images as the snapshot', async () => {
    await expect(imageSnapshot(html)).toMatchFileSnapshot(snapshotFile('rspack'));
  });

  test('Markdown images with relative paths get a srcset up to the original width', () => {
    const img = image(html, 'relative');

    expect(attr(img, 'src')).toBe(`${asset}?width=1568`);
    expect(attr(img, 'srcset')).toBe(
      [640, 960, 1280, 1568].map((width) => `${asset}?width=${width} ${width}w`).join(', '),
    );
    expect(attr(img, 'sizes')).toBe('(min-width: 400px) 400px, 100vw');
    expect(attr(img, 'width')).toBe('1568');
  });

  test('Markdown images from static/ are bundled and served the same way', () => {
    expect(attr(image(html, 'static'), 'src')).toMatch(
      new RegExp(`^${zone}/assets/images/public-[\\w]+\\.jpg\\?width=1200$`),
    );
  });

  test('Bunny parameters in the query', () => {
    expect(attr(image(html, 'relative-params'), 'src')).toBe(`${asset}?saturation=-100&width=1568`);
  });

  test('required JSX images crop exactly', () => {
    const img = image(html, 'require-crop');

    expect(attr(img, 'src')).toBe(`${asset}?crop=822,822&width=400`);
    expect(attr(img, 'srcset')).toBe(`${asset}?crop=822,822&width=400 1x, ${asset}?crop=822,822&width=800 2x`);
  });

  test('JSX images with a literal root path', () => {
    expect(attr(image(html, 'literal-width'), 'srcset')).toBe(
      `${zone}/img/public.jpg?width=400 1x, ${zone}/img/public.jpg?width=800 2x`,
    );
  });

  test('remote images', () => {
    expect(attr(image(html, 'remote-zone'), 'src')).toBe(`${zone}/img/public.jpg?width=1920`);
    expect(attr(image(html, 'remote-other-zone'), 'src')).toBe('https://uploads.b-cdn.net/public.jpg?width=1920');
    expect(attr(image(html, 'remote-passthrough'), 'src')).toBe('https://picsum.photos/id/1015/600/400');
    expect(attr(image(html, 'remote-passthrough'), 'srcset')).toBeUndefined();
  });

  test('SVGs stay as they are', () => {
    expect(attr(image(html, 'svg'), 'srcset')).toBeUndefined();
    expect(attr(image(html, 'svg'), 'src')).not.toContain('bunny-optimizer');
  });

  test('each image is emitted once, whatever its widths', () => {
    expect(readdirSync(join(playground, 'build/assets/images')).sort()).toEqual([
      expect.stringMatching(/^desk-\w+\.jpg$/),
      expect.stringMatching(/^public-\w+\.jpg$/),
    ]);
  });

  test('the client bundle builds the same URLs, so hydration keeps them', () => {
    const chunks = readdirSync(join(playground, 'build/assets/js'));

    expect(
      chunks.some((file) =>
        readFileSync(join(playground, 'build/assets/js', file), 'utf8').includes('crop=822,822&width=400'),
      ),
    ).toBe(true);
  });
});

describe('docusaurus build with webpack and a base URL', () => {
  let html: string;

  beforeAll(() => {
    run(['clear']);
    // `out` keeps the Rspack build's output, and is ignored like `build`.
    run(['build', '--out-dir', 'out'], { DOCUSAURUS_BUNDLER: 'webpack', BASE_URL: '/docs/' });
    html = readFileSync(join(playground, 'out/index.html'), 'utf8');
  });

  test('renders the same images as the snapshot', async () => {
    await expect(imageSnapshot(html)).toMatchFileSnapshot(snapshotFile('webpack-base-url'));
  });

  test('bundled images keep the base URL', () => {
    expect(attr(image(html, 'relative'), 'src')).toMatch(
      new RegExp(`^${zone}/docs/assets/images/desk-\\w+\\.jpg\\?width=1568$`),
    );
    expect(attr(image(html, 'require-crop'), 'src')).toMatch(/\?crop=822,822&width=400$/);
  });
});
