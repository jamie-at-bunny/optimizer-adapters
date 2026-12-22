import { type ChildProcess, spawn, spawnSync } from 'node:child_process';
import { readFileSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { createServer } from 'node:net';
import { join, resolve } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { pathToFileURL } from 'node:url';
import { afterAll, beforeAll, describe, expect, test } from 'vitest';

import { imageSnapshot, snapshotFile } from '../../optimizer-core/test/image-snapshot.js';

const playground = resolve(import.meta.dirname, '../../../playgrounds/next');
const next = createRequire(join(playground, 'package.json')).resolve('next/dist/bin/next');

const envWithoutVitest = {
  ...Object.fromEntries(
    Object.entries(process.env).filter(([key]) => !key.startsWith('VITEST') && key !== 'TEST' && key !== 'NODE_ENV'),
  ),
  NEXT_TELEMETRY_DISABLED: '1',
};

async function freePort(): Promise<number> {
  const server = createServer();

  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
  const { port } = server.address() as { port: number };
  await new Promise((done) => server.close(done));

  return port;
}

function image(html: string, id: string): string {
  const figure = html.match(new RegExp(`<figure data-case="${id}"[^>]*>([\\s\\S]*?)</figure>`))?.[1];
  const img = figure?.match(/<img\b[^>]*>/)?.[0];

  if (!img) {
    throw new Error(`No image for case "${id}"`);
  }

  return img.replaceAll('&amp;', '&');
}

function attr(img: string, name: string): string | undefined {
  return img.match(new RegExp(`\\s${name}="([^"]*)"`))?.[1];
}

function srcset(img: string): string[] {
  return (attr(img, 'srcSet') ?? attr(img, 'srcset') ?? '').split(', ').filter(Boolean);
}

describe('static export', () => {
  let html: string;

  beforeAll(() => {
    const result = spawnSync('node', [next, 'build'], { cwd: playground, encoding: 'utf8', env: envWithoutVitest });

    if (result.status !== 0) {
      throw new Error(`next build failed:\n${result.stdout}\n${result.stderr}`);
    }

    html = readFileSync(join(playground, 'out/index.html'), 'utf8');
  });

  test('renders the same images as the snapshot', async () => {
    await expect(imageSnapshot(html)).toMatchFileSnapshot(snapshotFile('static-export'));
  });

  test('static imports go through the Pull Zone, one width per candidate', () => {
    const img = image(html, 'static');

    expect(attr(img, 'src')).toMatch(
      /^https:\/\/demo\.b-cdn\.net\/_next\/static\/media\/landscape\.[\w-]+\.jpg\?width=\d+$/,
    );
    expect(srcset(img).map((entry) => entry.split('?')[1])).toEqual(['width=1920 1x', 'width=3840 2x']);
  });

  test('responsive sizes produce width descriptors', () => {
    const entries = srcset(image(html, 'responsive'));

    expect(entries.length).toBeGreaterThan(4);
    expect(entries.every((entry) => /\?width=(\d+) \1w$/.test(entry))).toBe(true);
  });

  test('quality', () => {
    expect(attr(image(html, 'quality'), 'src')).toMatch(/\?width=1920&quality=50$/);
  });

  test('public and remote images', () => {
    expect(attr(image(html, 'public'), 'src')).toBe('https://demo.b-cdn.net/public.jpg?width=1200');
    expect(attr(image(html, 'remote-zone'), 'src')).toBe('https://demo.b-cdn.net/public.jpg?width=1200');
    expect(attr(image(html, 'remote-other-zone'), 'src')).toBe('https://other-zone.b-cdn.net/public.jpg?width=1200');
    expect(attr(image(html, 'remote-passthrough'), 'src')).toBe('https://picsum.photos/id/1015/600/400');
  });

  test('Bunny parameters in the src query come first and stay on every candidate', () => {
    const img = image(html, 'params');

    expect(attr(img, 'src')).toBe('https://demo.b-cdn.net/public.jpg?blur=20&sharpen=true&width=1200');
    expect(srcset(img).every((entry) => entry.includes('?blur=20&sharpen=true&width='))).toBe(true);
  });

  test('unoptimized SVGs keep their own URL', () => {
    expect(attr(image(html, 'svg'), 'src')).toMatch(/^\/_next\/static\/media\/logo\.[\w-]+\.svg$/);
  });

  test("builds without placeholders when they can't be fetched, as from this zone that doesn't exist", () => {
    for (const id of ['placeholder', 'placeholder-color']) {
      const img = image(html, id);

      expect(attr(img, 'src')).toBe('https://demo.b-cdn.net/public.jpg?width=1200');
      expect(attr(img, 'style')).not.toContain('background-image');
    }
  });
});

describe('next dev', () => {
  let server: ChildProcess;
  let origin: string;
  let html: string;

  beforeAll(async () => {
    const port = await freePort();

    origin = `http://127.0.0.1:${port}`;
    server = spawn('node', [next, 'dev', '--port', String(port), '--hostname', '127.0.0.1'], {
      cwd: playground,
      env: envWithoutVitest,
      stdio: 'ignore',
    });

    for (let attempt = 0; attempt < 600 && !html; attempt++) {
      html = await fetch(origin)
        .then((response) => (response.ok ? response.text() : ''))
        .catch(() => sleep(100).then(() => ''));
    }

    html = html.replaceAll('&amp;', '&');
  });

  afterAll(() => {
    server?.kill();
  });

  test('serves the original local images, which load', async () => {
    const src = attr(image(html, 'static'), 'src') as string;

    expect(src).toMatch(/^\/_next\/static\/media\/landscape\.[\w-]+\.jpg$/);
    expect((await fetch(new URL(src, origin))).status).toBe(200);
    expect(attr(image(html, 'public'), 'src')).toBe('/public.jpg');
  });
});

// `cacheComponents` is new in Next.js 16, so the fixture has its own version, whichever one the playground uses.
test('placeholders are prerendered with Cache Components', () => {
  const fixture = resolve(import.meta.dirname, 'fixtures/cache-components');
  const bin = createRequire(join(fixture, 'package.json')).resolve('next/dist/bin/next');
  const preload = pathToFileURL(join(import.meta.dirname, 'fake-bunny.mjs')).href;

  // The Data Cache outlives a build, and would hide a fetch that fails.
  rmSync(join(fixture, '.next'), { recursive: true, force: true });

  const result = spawnSync('node', [bin, 'build'], {
    cwd: fixture,
    encoding: 'utf8',
    env: { ...envWithoutVitest, NODE_OPTIONS: `--import ${preload}` },
  });

  expect(result.status, `${result.stdout}\n${result.stderr}`).toBe(0);

  const html = readFileSync(join(fixture, '.next/server/app/index.html'), 'utf8');
  const style = (alt: string) => attr(html.match(new RegExp(`<img alt="${alt}"[^>]*>`))?.[0] ?? '', 'style');

  expect(style('Found')).toContain('data:image/webp;base64,UklGRg==');
  expect(style('Missing')).not.toContain('background-image');
});
