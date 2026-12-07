import { spawnSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { beforeAll, describe, expect, test } from 'vitest';

import { imageSnapshot, snapshotFile } from '../../optimizer-core/test/image-snapshot.js';

const playground = resolve(import.meta.dirname, '../../../playgrounds/sveltekit');
const vite = join(dirname(createRequire(join(playground, 'package.json')).resolve('vite/package.json')), 'bin/vite.js');
const zone = 'https://my-zone.b-cdn.net';

const env = {
  ...Object.fromEntries(
    Object.entries(process.env).filter(([key]) => !key.startsWith('VITEST') && key !== 'TEST' && key !== 'NODE_ENV'),
  ),
  BUNNY_DOMAIN: 'my-zone.b-cdn.net',
  BUNNY_OTHER_ZONE: 'uploads.b-cdn.net',
};

function figure(html: string, id: string): string {
  const match = html.match(new RegExp(`<figure[^>]*data-case="${id}"[^>]*>([\\s\\S]*?)</figure>`))?.[1];

  if (!match) {
    throw new Error(`No case "${id}"`);
  }

  return match.replaceAll('&amp;', '&');
}

function image(html: string, id: string): string {
  return figure(html, id).match(/<img\b[^>]*>/)?.[0] ?? '';
}

function attr(tag: string, name: string): string | undefined {
  return tag.match(new RegExp(`\\s${name}="([^"]*)"`))?.[1];
}

describe('vite build', () => {
  let html: string;
  let asset: string;

  beforeAll(() => {
    const result = spawnSync(process.execPath, [vite, 'build'], { cwd: playground, env, encoding: 'utf8' });

    expect(result.status, result.stderr || result.stdout).toBe(0);
    html = readFileSync(join(playground, 'build/index.html'), 'utf8');

    const name = readdirSync(join(playground, 'build/_app/immutable/assets')).find((file) =>
      file.startsWith('landscape.'),
    );
    asset = `${zone}/_app/immutable/assets/${name}`;
  });

  test('renders the same images as the snapshot', async () => {
    await expect(imageSnapshot(html)).toMatchFileSnapshot(snapshotFile('build'));
  });

  test('imported images use their original size, without a 2x larger than the original', () => {
    const img = image(html, 'imported');

    expect(attr(img, 'src')).toBe(`${asset}?width=800`);
    expect(attr(img, 'srcset')).toBe(`${asset}?width=800 1x`);
    expect(attr(img, 'width')).toBe('800');
    expect(attr(img, 'height')).toBe('419');
  });

  test('priority images load eagerly with a preload', () => {
    const img = image(html, 'imported');

    expect(attr(img, 'loading')).toBe('eager');
    expect(attr(img, 'fetchpriority')).toBe('high');
    expect(html.replaceAll('&amp;', '&')).toContain(`<link rel="preload" as="image" href="${asset}?width=800"`);
    expect(attr(image(html, 'static'), 'loading')).toBe('lazy');
  });

  test('responsive widths stop at the original', () => {
    const img = image(html, 'responsive');
    const widths = (attr(img, 'srcset') ?? '').split(', ').map((candidate) => candidate.split(' ')[1]);

    expect(widths).toEqual(['640w', '750w', '828w', '1080w', '1200w', '1568w']);
    expect(attr(img, 'sizes')).toBe('(min-width: 400px) 400px, 100vw');
  });

  test('imported images crop exactly', () => {
    expect(attr(image(html, 'crop'), 'src')).toBe(`${asset}?crop=822,822&width=400`);
    expect(attr(image(html, 'crop-right'), 'src')).toBe(`${asset}?crop=822,822&crop_gravity=east&width=400`);
    expect(attr(image(html, 'crop-percentage'), 'src')).toBe(`${asset}?crop=822,822,187,0&width=400`);
  });

  test('static files', () => {
    expect(attr(image(html, 'static'), 'src')).toBe(`${zone}/landscape.jpg?aspect_ratio=4:3&width=400`);
    expect(attr(image(html, 'contain'), 'src')).toBe(`${zone}/landscape.jpg?width=400&height=400`);
    expect(attr(image(html, 'format'), 'src')).toBe(`${zone}/landscape.jpg?width=640&quality=50&format=webp`);
  });

  test('Bunny parameters', () => {
    expect(attr(image(html, 'params'), 'src')).toBe(
      `${zone}/public.jpg?aspect_ratio=3:2&width=600&blur=20&sharpen=true`,
    );
    expect(attr(image(html, 'query-params'), 'src')).toBe(`${zone}/public.jpg?saturation=-100&width=600`);
  });

  test('remote images', () => {
    expect(attr(image(html, 'remote-zone'), 'src')).toBe(`${zone}/public.jpg?width=600`);
    expect(attr(image(html, 'remote-other-zone'), 'src')).toBe('https://uploads.b-cdn.net/public.jpg?width=600');
    expect(attr(image(html, 'remote-passthrough'), 'src')).toBe('https://picsum.photos/id/1015/600/400');
    expect(attr(image(html, 'remote-passthrough'), 'srcset')).toBeUndefined();
  });

  test('SVGs', () => {
    expect(attr(image(html, 'svg'), 'src')).toBe(`${zone}/logo.svg`);
    expect(attr(image(html, 'svg'), 'srcset')).toBeUndefined();
  });

  test('bunnyImage()', () => {
    expect(attr(figure(html, 'helper'), 'data-src')).toBe(`${asset}?width=1200`);
  });
});
