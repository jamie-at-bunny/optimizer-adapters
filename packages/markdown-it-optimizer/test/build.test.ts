import { spawnSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { beforeAll, describe, expect, test } from 'vitest';

import { imageSnapshot, snapshotFile } from '../../optimizer-core/test/image-snapshot.js';

const playground = resolve(import.meta.dirname, '../../../playgrounds/vitepress');
const vitepress = join(
  dirname(createRequire(join(playground, 'package.json')).resolve('vitepress/package.json')),
  'bin/vitepress.js',
);
const zone = 'https://my-zone.b-cdn.net';

const env = {
  ...Object.fromEntries(
    Object.entries(process.env).filter(([key]) => !key.startsWith('VITEST') && key !== 'TEST' && key !== 'NODE_ENV'),
  ),
  BUNNY_DOMAIN: 'my-zone.b-cdn.net',
  BUNNY_OTHER_ZONE: 'uploads.b-cdn.net',
};

function image(html: string, id: string): string {
  const figure = html.match(new RegExp(`<figure[^>]*data-case="${id}"[^>]*>([\\s\\S]*?)</figure>`))?.[1];
  const img = figure?.match(/<img\b[^>]*>/)?.[0];

  if (!img) {
    throw new Error(`No image for case "${id}"`);
  }

  return img.replaceAll('&amp;', '&');
}

function attr(img: string, name: string): string | undefined {
  return img.match(new RegExp(`\\s${name}="([^"]*)"`))?.[1];
}

describe('vitepress build', () => {
  let html: string;

  beforeAll(() => {
    const result = spawnSync(process.execPath, [vitepress, 'build'], { cwd: playground, env, encoding: 'utf8' });

    expect(result.status, result.stderr || result.stdout).toBe(0);
    html = readFileSync(join(playground, '.vitepress/dist/index.html'), 'utf8');
  });

  test('renders the same images as the snapshot', async () => {
    await expect(imageSnapshot(html)).toMatchFileSnapshot(snapshotFile('vitepress'));
  });

  test('Markdown images get a responsive srcset', () => {
    const img = image(html, 'markdown');

    expect(attr(img, 'src')).toBe(`${zone}/landscape.jpg?width=1568`);
    expect(attr(img, 'srcset')).toContain(`${zone}/landscape.jpg?width=640 640w`);
    expect(attr(img, 'sizes')).toBe('(min-width: 400px) min(400px, 1568px), min(100vw, 1568px)');
  });

  test('widths from markdown-it-attrs', () => {
    expect(attr(image(html, 'width'), 'srcset')).toBe(
      `${zone}/landscape.jpg?width=400 1x, ${zone}/landscape.jpg?width=800 2x`,
    );
    expect(attr(image(html, 'crop'), 'src')).toBe(`${zone}/landscape.jpg?aspect_ratio=1:1&width=400`);
  });

  test('relative paths, which VitePress bundles, go through Bunny with exact crops', () => {
    const asset = attr(image(html, 'relative'), 'src')?.match(/^(.*\/assets\/photo\.[\w-]+\.jpg)\?/)?.[1];

    expect(asset).toMatch(new RegExp(`^${zone}/assets/photo\\.`));
    expect(attr(image(html, 'relative'), 'srcset')).toContain(`${asset}?width=640 640w`);
    expect(attr(image(html, 'relative-bare'), 'srcset')).toBe(`${asset}?width=400 1x, ${asset}?width=800 2x`);
    expect(attr(image(html, 'relative-crop'), 'src')).toBe(`${asset}?crop=822,822&width=400`);
    expect(attr(image(html, 'relative-params'), 'srcset')).toBe(
      `${asset}?saturation=-100&width=400 1x, ${asset}?saturation=-100&width=800 2x`,
    );
  });

  test('client navigation gets the same URLs, since the page chunk builds them too', () => {
    const chunks = readdirSync(join(playground, '.vitepress/dist/assets')).filter((file) =>
      /^index\.md\..*\.js$/.test(file),
    );

    expect(chunks.length).toBeGreaterThan(0);
    expect(readFileSync(join(playground, '.vitepress/dist/assets', chunks[0]), 'utf8')).toContain(
      'crop=822,822&width=400',
    );
  });

  test('query params', () => {
    expect(attr(image(html, 'query-params'), 'src')).toBe(`${zone}/public.jpg?saturation=-100&width=1200`);
  });

  test('remote images', () => {
    expect(attr(image(html, 'remote-zone'), 'src')).toBe(`${zone}/public.jpg?width=1920`);
    expect(attr(image(html, 'remote-other-zone'), 'src')).toBe('https://uploads.b-cdn.net/public.jpg?width=1920');
    expect(attr(image(html, 'remote-passthrough'), 'src')).toBe('https://picsum.photos/id/1015/600/400');
    expect(attr(image(html, 'remote-passthrough'), 'srcset')).toBeUndefined();
  });

  test('SVGs', () => {
    expect(attr(image(html, 'svg'), 'src')).toBe(`${zone}/logo.svg`);
  });
});
