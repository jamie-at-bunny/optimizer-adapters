import { type ChildProcess, spawn, spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { createServer } from 'node:net';
import { dirname, join, resolve } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { pathToFileURL } from 'node:url';
import { afterAll, beforeAll, describe, expect, test } from 'vitest';

import { imageSnapshot, snapshotFile } from '../../optimizer-core/test/image-snapshot.js';

const playground = resolve(import.meta.dirname, '../../../playgrounds/nuxt');
const nuxt = join(
  dirname(createRequire(join(playground, 'package.json')).resolve('nuxt/package.json')),
  'bin/nuxt.mjs',
);

const env = {
  ...Object.fromEntries(
    Object.entries(process.env).filter(([key]) => !key.startsWith('VITEST') && key !== 'TEST' && key !== 'NODE_ENV'),
  ),
  NUXT_TELEMETRY_DISABLED: '1',
};

async function freePort(): Promise<number> {
  const server = createServer();

  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
  const { port } = server.address() as { port: number };
  await new Promise((done) => server.close(done));

  return port;
}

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

function srcset(img: string): string[] {
  return (attr(img, 'srcset') ?? '').split(', ').filter(Boolean);
}

function sources(html: string, id: string): string[] {
  const figure = html.match(new RegExp(`<figure[^>]*data-case="${id}"[^>]*>([\\s\\S]*?)</figure>`))?.[1] ?? '';

  return [...figure.matchAll(/<source\b[^>]*>/g)].map(([source]) => source.replaceAll('&amp;', '&'));
}

describe('nuxt generate', () => {
  let html: string;

  beforeAll(() => {
    const result = spawnSync('node', [nuxt, 'generate'], { cwd: playground, encoding: 'utf8', env });

    if (result.status !== 0) {
      throw new Error(`nuxt generate failed:\n${result.stdout}\n${result.stderr}`);
    }

    html = readFileSync(join(playground, '.output/public/index.html'), 'utf8');
  });

  test('renders the same images as the snapshot', async () => {
    await expect(imageSnapshot(html)).toMatchFileSnapshot(snapshotFile('generate'));
  });

  test('fixed images get 1x and 2x widths, cropped to their aspect ratio', () => {
    const img = image(html, 'fixed');

    expect(attr(img, 'src')).toBe('https://demo.b-cdn.net/landscape.jpg?aspect_ratio=800:419&width=800');
    expect(srcset(img)).toEqual([
      'https://demo.b-cdn.net/landscape.jpg?aspect_ratio=800:419&width=800 1x',
      'https://demo.b-cdn.net/landscape.jpg?aspect_ratio=800:419&width=1600 2x',
    ]);
  });

  test('responsive sizes produce width descriptors', () => {
    const entries = srcset(image(html, 'responsive'));

    expect(entries.length).toBeGreaterThan(4);
    expect(entries.every((entry) => /[?&]width=(\d+) \1w$/.test(entry))).toBe(true);
  });

  test('crops, positions and fit', () => {
    expect(attr(image(html, 'crop'), 'src')).toBe('https://demo.b-cdn.net/landscape.jpg?aspect_ratio=1:1&width=400');
    expect(attr(image(html, 'crop-right'), 'src')).toBe(
      'https://demo.b-cdn.net/landscape.jpg?aspect_ratio=1:1&crop_gravity=east&width=400',
    );
    expect(attr(image(html, 'contain'), 'src')).toBe('https://demo.b-cdn.net/landscape.jpg?width=400&height=400');
  });

  test('format and quality', () => {
    expect(attr(image(html, 'format'), 'src')).toBe(
      'https://demo.b-cdn.net/landscape.jpg?width=640&quality=50&format=webp',
    );
  });

  test('NuxtPicture gets a source per format', () => {
    const [avif, webp] = sources(html, 'picture');

    expect(attr(avif, 'type')).toBe('image/avif');
    expect(srcset(avif).every((entry) => entry.includes('&format=avif '))).toBe(true);
    expect(attr(webp, 'type')).toBe('image/webp');
    expect(srcset(webp).every((entry) => entry.includes('&format=webp '))).toBe(true);
  });

  test('Bunny parameters from modifiers and the src query stay on every candidate', () => {
    expect(srcset(image(html, 'modifiers'))).toEqual([
      'https://demo.b-cdn.net/public.jpg?aspect_ratio=3:2&width=600&blur=20&sharpen=true 1x',
      'https://demo.b-cdn.net/public.jpg?aspect_ratio=3:2&width=1200&blur=20&sharpen=true 2x',
    ]);
    expect(attr(image(html, 'query-params'), 'src')).toBe(
      'https://demo.b-cdn.net/public.jpg?saturation=-100&width=600',
    );
  });

  test('remote images', () => {
    expect(attr(image(html, 'remote-zone'), 'src')).toBe('https://demo.b-cdn.net/public.jpg?width=600');
    expect(attr(image(html, 'remote-other-zone'), 'src')).toBe('https://other-zone.b-cdn.net/public.jpg?width=600');
    expect(attr(image(html, 'remote-passthrough'), 'src')).toBe('https://picsum.photos/id/1015/600/400');
  });

  test("$img() works after an await during server rendering, where Nuxt's context is gone", () => {
    expect(attr(image(html, 'after-await'), 'src')).toBe('https://demo.b-cdn.net/landscape.jpg?width=200');
  });

  test('useImage() works in server routes', () => {
    const json = JSON.parse(readFileSync(join(playground, '.output/public/api/image'), 'utf8'));

    expect(json.url).toBe('https://demo.b-cdn.net/landscape.jpg?aspect_ratio=40:21&width=1200');
  });

  test('SVGs go through the Pull Zone without parameters', () => {
    expect(attr(image(html, 'svg'), 'src')).toBe('https://demo.b-cdn.net/logo.svg');
  });
});

describe('nuxt dev', () => {
  let server: ChildProcess;
  let origin: string;
  let html: string;

  beforeAll(async () => {
    const port = await freePort();

    origin = `http://127.0.0.1:${port}`;
    server = spawn('node', [nuxt, 'dev', '--port', String(port), '--host', '127.0.0.1'], {
      cwd: playground,
      env,
      stdio: 'ignore',
    });

    for (let attempt = 0; attempt < 600 && !html?.includes('data-case'); attempt++) {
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
    const src = attr(image(html, 'crop'), 'src') as string;

    expect(src).toBe('/landscape.jpg');
    expect((await fetch(new URL(src, origin))).status).toBe(200);
  });

  test('remote images on a Pull Zone still use Bunny', () => {
    expect(attr(image(html, 'remote-other-zone'), 'src')).toBe('https://other-zone.b-cdn.net/public.jpg?width=600');
  });
});

describe('with BUNNYNET_API_KEY', () => {
  test('warns about Pull Zone settings and types modifiers with the Image Classes', () => {
    const result = spawnSync('node', [nuxt, 'prepare'], {
      cwd: playground,
      encoding: 'utf8',
      env: {
        ...env,
        BUNNYNET_API_KEY: 'test-key',
        // The fake API only knows demo.b-cdn.net, and classes are only typed when every zone is found.
        BUNNY_OTHER_ZONE: 'demo.b-cdn.net',
        NODE_OPTIONS: `--import ${pathToFileURL(resolve(import.meta.dirname, 'fake-bunny-api.mjs'))}`,
      },
    });
    const output = `${result.stdout}${result.stderr}`;

    try {
      expect(result.status).toBe(0);
      expect(output).toContain('The Dynamic Image API is off on Pull Zone "demo"');
      expect(readFileSync(join(playground, '.nuxt/types/bunny-optimizer.d.ts'), 'utf8')).toContain(
        'classes: "hero" | "thumbnail";',
      );
    } finally {
      spawnSync('node', [nuxt, 'prepare'], { cwd: playground, env });
    }
  });
});
