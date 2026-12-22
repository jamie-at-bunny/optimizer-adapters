import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { beforeAll, describe, expect, test } from 'vitest';

import { imageSnapshot, snapshotFile } from '../../optimizer-core/test/image-snapshot.js';

const playground = resolve(import.meta.dirname, '../../../playgrounds/rehype');

function image(html: string, id: string): string {
  const figure = html.match(new RegExp(`<figure[^>]*data-case="${id}"[^>]*>([\\s\\S]*?)</figure>`))?.[1];
  const img = figure?.match(/<img\b[^>]*>/)?.[0];

  if (!img) {
    throw new Error(`No image for case "${id}"`);
  }

  return img.replaceAll('&#x26;', '&').replaceAll('&amp;', '&');
}

function attr(img: string, name: string): string | undefined {
  return img.match(new RegExp(`\\s${name}="([^"]*)"`))?.[1];
}

describe('playground build', () => {
  let html: string;

  beforeAll(() => {
    const result = spawnSync(process.execPath, ['build.mjs'], {
      cwd: playground,
      env: { ...process.env, BUNNY_DOMAIN: 'my-zone.b-cdn.net', BUNNY_OTHER_ZONE: 'uploads.b-cdn.net' },
      encoding: 'utf8',
    });

    expect(result.status, result.stderr).toBe(0);
    html = readFileSync(join(playground, 'dist/index.html'), 'utf8');
  });

  test('renders the same images as the snapshot', async () => {
    await expect(imageSnapshot(html)).toMatchFileSnapshot(snapshotFile('playground'));
  });

  test('Markdown images get a responsive srcset', () => {
    const img = image(html, 'markdown');

    expect(attr(img, 'src')).toBe('https://my-zone.b-cdn.net/landscape.jpg?width=1568');
    expect(attr(img, 'srcset')).toContain('https://my-zone.b-cdn.net/landscape.jpg?width=640 640w');
    expect(attr(img, 'sizes')).toBe('(min-width: 400px) min(400px, 1568px), min(100vw, 1568px)');
  });

  test('HTML images with a width get 1x and 2x', () => {
    expect(attr(image(html, 'html-width'), 'srcset')).toBe(
      'https://my-zone.b-cdn.net/landscape.jpg?width=400 1x, https://my-zone.b-cdn.net/landscape.jpg?width=800 2x',
    );
  });

  test('width and height crop', () => {
    expect(attr(image(html, 'crop'), 'src')).toBe('https://my-zone.b-cdn.net/landscape.jpg?aspect_ratio=1:1&width=400');
  });

  test('query params are kept', () => {
    expect(attr(image(html, 'query-params'), 'src')).toBe(
      'https://my-zone.b-cdn.net/public.jpg?saturation=-100&width=1200',
    );
  });

  test('remote zones are optimized and other hosts are not', () => {
    expect(attr(image(html, 'remote-other-zone'), 'src')).toBe('https://uploads.b-cdn.net/public.jpg?width=1920');
    expect(image(html, 'remote-passthrough')).not.toContain('srcset');
  });

  test('existing srcsets and SVGs', () => {
    expect(attr(image(html, 'srcset'), 'srcset')).toBe('/public.jpg 1x');
    expect(attr(image(html, 'svg'), 'src')).toBe('https://my-zone.b-cdn.net/logo.svg');
  });

  test('public images are copied for the Pull Zone to pull', () => {
    expect(() => readFileSync(join(playground, 'dist/landscape.jpg'))).not.toThrow();
  });
});
