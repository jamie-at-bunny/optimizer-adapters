import { spawnSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { beforeAll, describe, expect, test } from 'vitest';

import { imageSnapshot, snapshotFile } from '../../optimizer-core/test/image-snapshot.js';

/** SvelteKit 2 on Vite 7, with `svelte.config.js`, `$lib` and a base path. The playground covers SvelteKit 3. */
const fixture = resolve(import.meta.dirname, 'fixtures/kit2');
const vite = join(fixture, 'node_modules/vite/bin/vite.js');
const zone = 'https://my-zone.b-cdn.net';

const env = Object.fromEntries(
  Object.entries(process.env).filter(([key]) => !key.startsWith('VITEST') && key !== 'TEST' && key !== 'NODE_ENV'),
);

function tag(html: string, id: string): string {
  const figure = html.match(new RegExp(`<figure[^>]*data-case="${id}"[^>]*>([\\s\\S]*?)</figure>`))?.[1];
  const element = figure?.match(/<(?:img|div)\b[^>]*>/)?.[0];

  if (!element) {
    throw new Error(`No case "${id}"`);
  }

  return element.replaceAll('&amp;', '&');
}

function attr(element: string, name: string): string | undefined {
  return element.match(new RegExp(`\\s${name}="([^"]*)"`))?.[1];
}

describe('SvelteKit 2', () => {
  let html: string;
  let asset: string;

  beforeAll(() => {
    const result = spawnSync(process.execPath, [vite, 'build'], { cwd: fixture, env, encoding: 'utf8' });

    expect(result.status, result.stderr || result.stdout).toBe(0);
    html = readFileSync(join(fixture, 'build/index.html'), 'utf8');

    const name = readdirSync(join(fixture, 'build/_app/immutable/assets')).find((file) =>
      file.startsWith('landscape.'),
    );
    asset = `${zone}/docs/_app/immutable/assets/${name}`;
  });

  test('renders the same images as the snapshot', async () => {
    await expect(imageSnapshot(html)).toMatchFileSnapshot(snapshotFile('kit2'));
  });

  test('imported images keep the base path and their original size', () => {
    const img = tag(html, 'imported');

    expect(attr(img, 'srcset')).toBe(`${asset}?width=800 1x, ${asset}?width=1600 2x`);
    expect(attr(img, 'height')).toBe('534');
    expect(html.replaceAll('&amp;', '&')).toContain(`<link rel="preload" as="image" href="${asset}?width=800"`);
  });

  test('exact crops', () => {
    expect(attr(tag(html, 'crop'), 'src')).toBe(`${asset}?crop=1067,1067&crop_gravity=east&width=400`);
  });

  test('responsive widths stop at the original', () => {
    expect(attr(tag(html, 'responsive'), 'srcset')).toBe(
      `${asset}?width=640 640w, ${asset}?width=1080 1080w, ${asset}?width=1600 1600w`,
    );
  });

  test('static files from {base}, which paths.relative makes relative, resolve from the base path', () => {
    expect(attr(tag(html, 'static'), 'src')).toBe(`${zone}/docs/landscape.jpg?aspect_ratio=4:3&width=400`);
  });

  test('remote zones and bunnyImage()', () => {
    expect(attr(tag(html, 'remote'), 'src')).toBe('https://uploads.b-cdn.net/a.jpg?width=400');
    expect(attr(tag(html, 'helper'), 'data-src')).toBe(`${asset}?width=1200`);
  });
});
