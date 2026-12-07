import { type ChildProcess, spawn, spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { createServer } from 'node:net';
import { join, resolve } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { afterAll, beforeAll, describe, expect, test } from 'vitest';

import { imageSnapshot, snapshotFile } from '../../optimizer-core/test/image-snapshot.js';

const playground = resolve(import.meta.dirname, '../../../playgrounds/angular');
const ng = createRequire(join(playground, 'package.json')).resolve('@angular/cli/bin/ng.js');

const env = {
  ...Object.fromEntries(
    Object.entries(process.env).filter(([key]) => !key.startsWith('VITEST') && key !== 'TEST' && key !== 'NODE_ENV'),
  ),
  NG_CLI_ANALYTICS: 'false',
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

describe('prerendered build', () => {
  let html: string;

  beforeAll(() => {
    const result = spawnSync('node', [ng, 'build'], { cwd: playground, encoding: 'utf8', env });

    if (result.status !== 0) {
      throw new Error(`ng build failed:\n${result.stdout}\n${result.stderr}`);
    }

    html = readFileSync(join(playground, 'dist/browser/index.html'), 'utf8');
  });

  test('renders the same images as the snapshot', async () => {
    await expect(imageSnapshot(html)).toMatchFileSnapshot(snapshotFile('prerendered'));
  });

  test('fixed images get 1x and 2x widths from the Pull Zone', () => {
    const img = image(html, 'fixed');

    expect(attr(img, 'src')).toBe('https://demo.b-cdn.net/landscape.jpg');
    expect(srcset(img)).toEqual([
      'https://demo.b-cdn.net/landscape.jpg?width=800 1x',
      'https://demo.b-cdn.net/landscape.jpg?width=1600 2x',
    ]);
  });

  test('responsive and fill images get width descriptors', () => {
    for (const id of ['responsive', 'fill']) {
      const entries = srcset(image(html, id));

      expect(entries.length).toBeGreaterThan(4);
      expect(entries.every((entry) => /\?width=(\d+) \1w$/.test(entry))).toBe(true);
    }
  });

  test('relative paths resolve from the site root', () => {
    expect(srcset(image(html, 'relative'))[0]).toBe('https://demo.b-cdn.net/public.jpg?width=600 1x');
  });

  test('Bunny parameters from loaderParams and the ngSrc query stay on every candidate', () => {
    expect(srcset(image(html, 'loader-params'))[0]).toBe(
      'https://demo.b-cdn.net/public.jpg?blur=20&sharpen=true&width=600 1x',
    );
    expect(srcset(image(html, 'query-params'))[0]).toBe(
      'https://demo.b-cdn.net/public.jpg?saturation=-100&width=600 1x',
    );
  });

  test('placeholders are small and low quality', () => {
    expect(attr(image(html, 'placeholder'), 'style')).toContain(
      'background-image: url(&quot;https://demo.b-cdn.net/landscape.jpg?width=30&quality=20&quot;)',
    );
  });

  test('remote images', () => {
    expect(srcset(image(html, 'remote-zone'))[0]).toBe('https://demo.b-cdn.net/public.jpg?width=600 1x');
    expect(srcset(image(html, 'remote-other-zone'))[0]).toBe('https://other-zone.b-cdn.net/public.jpg?width=600 1x');
    expect(attr(image(html, 'remote-passthrough'), 'src')).toBe('https://picsum.photos/id/1015/600/400');
  });

  test('SVGs go through the Pull Zone without parameters', () => {
    expect(attr(image(html, 'svg'), 'src')).toBe('https://demo.b-cdn.net/logo.svg');
  });
});

describe('ng serve', () => {
  let server: ChildProcess;
  let origin: string;
  let html: string;

  beforeAll(async () => {
    const port = await freePort();

    origin = `http://127.0.0.1:${port}`;
    server = spawn('node', [ng, 'serve', '--port', String(port), '--host', '127.0.0.1'], {
      cwd: playground,
      env,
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
    const src = attr(image(html, 'fixed'), 'src') as string;

    expect(src).toBe('/landscape.jpg');
    expect((await fetch(new URL(src, origin))).status).toBe(200);
    expect(attr(image(html, 'relative'), 'src')).toBe('public.jpg');
  });

  test('remote images on a Pull Zone still use Bunny', () => {
    expect(srcset(image(html, 'remote-other-zone'))[0]).toBe('https://other-zone.b-cdn.net/public.jpg?width=600 1x');
  });
});
