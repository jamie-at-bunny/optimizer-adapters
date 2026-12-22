import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { beforeAll, describe, expect, test } from 'vitest';

import { imageSnapshot, snapshotFile } from '../../optimizer-core/test/image-snapshot.js';

const playground = resolve(import.meta.dirname, '../../../playgrounds/eleventy');
// Eleventy doesn't export its package.json, so resolve its binary through the playground's own install.
const eleventy = join(playground, 'node_modules/@11ty/eleventy/cmd.cjs');
const zone = 'https://my-zone.b-cdn.net';

function figure(html: string, id: string): string {
  const match = html.match(new RegExp(`<figure[^>]*data-case="${id}"[^>]*>([\\s\\S]*?)</figure>`))?.[1];

  if (!match) {
    throw new Error(`No case "${id}"`);
  }

  return match.replaceAll('&amp;', '&');
}

function attr(html: string, id: string, name: string): string | undefined {
  const tag = figure(html, id).match(/<(?:img|div)\b[^>]*>/)?.[0] ?? '';

  return tag.match(new RegExp(`\\s${name}="([^"]*)"`))?.[1];
}

describe('eleventy build', () => {
  let html: string;

  beforeAll(() => {
    const result = spawnSync(process.execPath, [eleventy, '--quiet'], {
      cwd: playground,
      env: { ...process.env, BUNNY_DOMAIN: 'my-zone.b-cdn.net', BUNNY_OTHER_ZONE: 'uploads.b-cdn.net' },
      encoding: 'utf8',
    });

    expect(result.status, result.stderr || result.stdout).toBe(0);
    html = readFileSync(join(playground, '_site/index.html'), 'utf8');
  });

  test('renders the same images as the snapshot', async () => {
    await expect(imageSnapshot(html)).toMatchFileSnapshot(snapshotFile('playground'));
  });

  test('Markdown images get a responsive srcset', () => {
    expect(attr(html, 'markdown', 'src')).toBe(`${zone}/landscape.jpg?width=1568`);
    expect(attr(html, 'markdown', 'sizes')).toBe('(min-width: 400px) min(400px, 1568px), min(100vw, 1568px)');
  });

  test('HTML images', () => {
    expect(attr(html, 'html-width', 'srcset')).toBe(
      `${zone}/landscape.jpg?width=400 1x, ${zone}/landscape.jpg?width=800 2x`,
    );
    expect(attr(html, 'crop', 'src')).toBe(`${zone}/landscape.jpg?aspect_ratio=1:1&width=400`);
  });

  test('relative paths resolve against the page, and the file is copied', () => {
    expect(attr(html, 'relative', 'src')).toBe(`${zone}/blog/photo.jpg?width=400`);
    expect(existsSync(join(playground, '_site/blog/photo.jpg'))).toBe(true);
  });

  test('query params and remote images', () => {
    expect(attr(html, 'query-params', 'src')).toBe(`${zone}/public.jpg?saturation=-100&width=1200`);
    expect(attr(html, 'remote-zone', 'src')).toBe(`${zone}/public.jpg?width=1920`);
    expect(attr(html, 'remote-other-zone', 'src')).toBe('https://uploads.b-cdn.net/public.jpg?width=1920');
    expect(attr(html, 'remote-passthrough', 'src')).toBe('https://picsum.photos/id/1015/600/400');
  });

  test('bunny:ignore and SVGs', () => {
    expect(figure(html, 'ignore')).toContain('<img src="/public.jpg" width="400" alt="Untouched">');
    expect(attr(html, 'svg', 'src')).toBe(`${zone}/logo.svg`);
  });

  test('the bunnyUrl filter', () => {
    expect(attr(html, 'filter', 'data-src')).toBe(`${zone}/landscape.jpg?width=1200`);
    expect(html.replaceAll('&amp;', '&')).toContain(
      `<meta property="og:image" content="${zone}/landscape.jpg?aspect_ratio=40:21&width=1200">`,
    );
  });
});
