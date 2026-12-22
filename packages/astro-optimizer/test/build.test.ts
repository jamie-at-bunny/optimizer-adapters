import { type ChildProcess, spawn, spawnSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { createServer } from 'node:net';
import { join, resolve } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { pathToFileURL } from 'node:url';
import { afterAll, beforeAll, describe, expect, test } from 'vitest';

import { imageSnapshot, snapshotFile } from '../../optimizer-core/test/image-snapshot.js';

const playground = resolve(import.meta.dirname, '../../../playgrounds/astro');
const basePathFixture = resolve(import.meta.dirname, 'fixtures/base-path');
const ssrFixture = resolve(import.meta.dirname, 'fixtures/ssr');
const sameOriginFixture = resolve(import.meta.dirname, 'fixtures/same-origin');
const bunnyAdapterFixture = resolve(import.meta.dirname, 'fixtures/bunny-adapter');
const zoneCheckFixture = resolve(import.meta.dirname, 'fixtures/zone-check');
const runner = resolve(import.meta.dirname, 'astro.mjs');

const astroMajor = Number(createRequire(import.meta.url)('astro/package.json').version.split('.')[0]);
const hasDeno = spawnSync('deno', ['--version']).status === 0;

const envWithoutVitest = Object.fromEntries(
  Object.entries(process.env).filter(([key]) => !key.startsWith('VITEST') && key !== 'TEST' && key !== 'NODE_ENV'),
);

async function freePort(): Promise<number> {
  const server = createServer();

  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
  const { port } = server.address() as { port: number };
  await new Promise((done) => server.close(done));

  return port;
}

function astro(command: 'build' | 'dev' | 'sync', root: string, extraEnv: Record<string, string> = {}): string {
  const result = spawnSync('node', [runner, command, root], {
    encoding: 'utf8',
    env: { ...envWithoutVitest, ...extraEnv },
  });

  if (result.status !== 0) {
    throw new Error(`astro ${command} failed for ${root}:\n${result.stderr}`);
  }

  return `${result.stdout}${result.stderr}`;
}

function decodeAmpersands(html: string): string {
  return html.replaceAll('&amp;', '&').replaceAll('&#38;', '&');
}

function figure(html: string, id: string): string {
  const match = html.match(new RegExp(`<figure data-case="${id}"[^>]*>([\\s\\S]*?)</figure>`));

  if (!match) {
    throw new Error(`No figure for case "${id}"`);
  }

  return decodeAmpersands(match[1]);
}

function query(url: string | undefined): string | undefined {
  return url?.slice(url.indexOf('?') + 1);
}

function attr(markup: string, name: string, tag = 'img'): string | undefined {
  const element = markup.match(new RegExp(`<${tag}\\b[^>]*>`))?.[0] ?? '';

  return element.match(new RegExp(`\\s${name}="([^"]*)"`))?.[1];
}

function srcset(markup: string, tag = 'img'): string[] {
  return (attr(markup, 'srcset', tag) ?? '').split(', ').filter(Boolean);
}

describe('playground build', () => {
  let html: string;
  let markdown: string;
  let assets: string[];

  beforeAll(() => {
    astro('build', playground);
    html = readFileSync(join(playground, 'dist/index.html'), 'utf8');
    markdown = decodeAmpersands(readFileSync(join(playground, 'dist/markdown/index.html'), 'utf8'));
    assets = readdirSync(join(playground, 'dist/_astro'));
  });

  test('renders the same images as the snapshot', async () => {
    await expect(imageSnapshot(html)).toMatchFileSnapshot(snapshotFile('playground'));
  });

  test('renders the same Markdown images as the snapshot', async () => {
    await expect(imageSnapshot(markdown)).toMatchFileSnapshot(snapshotFile('playground-markdown'));
  });

  test('keeps the original images in the output so the Pull Zone can fetch them', () => {
    expect(assets.some((file) => /^landscape\.[\w-]+\.jpg$/.test(file))).toBe(true);
    expect(assets.some((file) => /^desk\.[\w-]+\.png$/.test(file))).toBe(true);
    expect(assets.some((file) => /^logo\.[\w-]+\.svg$/.test(file))).toBe(true);
    expect(existsSync(join(playground, 'dist/public.jpg'))).toBe(true);
  });

  test('does not generate local image variants', () => {
    expect(assets.filter((file) => /\.(webp|avif)$/.test(file))).toEqual([]);
    expect(existsSync(join(playground, 'dist/_image'))).toBe(false);
  });

  test('every rendered src that should be optimised points at the Pull Zone', () => {
    const sources = [...decodeAmpersands(html).matchAll(/\ssrc="([^"]+)"/g)].map(([, src]) => src);
    const notBunny = sources.filter((src) => !src.startsWith('https://demo.b-cdn.net/'));

    expect(notBunny).toEqual([
      'https://other-zone.b-cdn.net/public.jpg?aspect_ratio=3:2&width=600',
      'https://images.unsplash.com/photo-1506905925346-21bda4d32df4',
      'https://picsum.photos/id/1015/600/400',
    ]);
  });

  test('default image', () => {
    expect(attr(figure(html, 'default'), 'src')).toMatch(
      /^https:\/\/demo\.b-cdn\.net\/_astro\/landscape\.[\w-]+\.jpg\?width=1568$/,
    );
    expect(attr(figure(html, 'default'), 'width')).toBe('1568');
    expect(attr(figure(html, 'default'), 'height')).toBe('822');
  });

  test.runIf(astroMajor >= 7)(
    'placeholders are inlined behind Image and Picture, made from the files before a deploy',
    () => {
      const style = (id: string) =>
        (attr(figure(html, id), 'style') ?? '')
          .replace(/&quot;/g, '"')
          .replace(/url\("([^"]*)"\)/, (_, url) => `url("${decodeURIComponent(url)}")`);

      expect(style('placeholder')).toMatch(
        /^background-image:url\("data:image\/svg\+xml;charset=utf-8,<svg [^"]*viewBox='0 0 400 400' preserveAspectRatio='xMidYMid slice'>.*<image [^"]*href='data:image\/webp;base64,[\w+/=]+'\/><\/svg>"\);background-size:100% 100%;background-repeat:no-repeat$/,
      );
      expect(style('placeholder-color')).toMatch(
        /viewBox='0 0 800 419' preserveAspectRatio='xMidYMid slice'><image [^"]*href='data:image\/png;base64,[\w+/=]+'/,
      );
      expect(attr(figure(html, 'placeholder'), 'bunnyplaceholder')).toBeUndefined();
    },
  );

  test.runIf(astroMajor < 7)(
    'Astro 5 and 6 fetch placeholders for imported images from Bunny, and build without them before a deploy',
    () => {
      expect(attr(figure(html, 'placeholder'), 'style')).toBeUndefined();
      expect(attr(figure(html, 'placeholder'), 'bunnyplaceholder')).toBeUndefined();
    },
  );

  test('width only keeps the aspect ratio in the HTML', () => {
    const markup = figure(html, 'width');

    expect(query(attr(markup, 'src'))).toBe('width=800');
    expect(attr(markup, 'height')).toBe('419');
  });

  test('cover crops', () => {
    expect(query(attr(figure(html, 'crop-center'), 'src'))).toBe('crop=822,822&width=400');
    expect(query(attr(figure(html, 'crop-top'), 'src'))).toBe('crop=1568,523&crop_gravity=north&width=600');
    expect(query(attr(figure(html, 'crop-bottom-right'), 'src'))).toBe('crop=822,822&crop_gravity=east&width=400');
  });

  test('percentage position crops at exact offsets', () => {
    expect(query(attr(figure(html, 'crop-percent'), 'src'))).toBe('crop=822,822,560,0&width=400');
  });

  test('contain fits inside the box', () => {
    expect(query(attr(figure(html, 'contain'), 'src'))).toBe('width=400&height=400');
  });

  test('quality preset and format', () => {
    expect(query(attr(figure(html, 'quality-format'), 'src'))).toBe('width=800&quality=25&format=avif');
  });

  test('constrained layout builds a srcset without stray crops', () => {
    const markup = figure(html, 'constrained');
    const entries = srcset(markup);

    expect(entries.length).toBeGreaterThan(3);
    expect(query(entries.at(-1))).toBe('width=1280 1280w');
    expect(entries.filter((entry) => entry.includes('crop='))).toEqual([]);
    expect(attr(markup, 'sizes')).toBe('(min-width: 800px) 800px, 100vw');
  });

  test('full-width layout', () => {
    const markup = figure(html, 'full-width');

    expect(attr(markup, 'sizes')).toBe('100vw');
    expect(srcset(markup).length).toBeGreaterThan(3);
    expect(srcset(markup).every((entry) => /\?width=\d+ \d+w$/.test(entry))).toBe(true);
  });

  test('fixed layout crops every density', () => {
    expect(srcset(figure(html, 'fixed')).map((entry) => entry.split('?')[1])).toEqual([
      'crop=1233,822&width=300 300w',
      'crop=1233,822&width=600 600w',
    ]);
  });

  test('densities', () => {
    expect(srcset(figure(html, 'densities')).map((entry) => entry.split('?')[1])).toEqual([
      'width=600 1.5x',
      'width=800 2x',
    ]);
  });

  test('picture sources and fallback', () => {
    const markup = figure(html, 'picture');
    const sources = [...markup.matchAll(/<source srcset="([^"]+)" type="([^"]+)"/g)].map(([, set, type]) => [
      set.split('?')[1],
      type,
    ]);

    expect(sources).toEqual([
      ['width=800&format=avif', 'image/avif'],
      ['width=800&format=webp', 'image/webp'],
    ]);
    expect(query(attr(markup, 'src'))).toBe('width=800&format=jpeg');
  });

  test('bunny prop becomes query params, not an HTML attribute', () => {
    const markup = figure(html, 'bunny-prop');

    expect(query(attr(markup, 'src'))).toBe('width=600&blur=20&sharpen=true');
    expect(attr(markup, 'bunny')).toBeUndefined();
    expect(markup.match(/<img\b[^>]*>/)?.[0]).not.toContain('bunny');
  });

  test('svg is served without params', () => {
    expect(attr(figure(html, 'svg'), 'src')).toMatch(/^https:\/\/demo\.b-cdn\.net\/_astro\/logo\.[\w-]+\.svg$/);
  });

  test('public and remote images', () => {
    expect(attr(figure(html, 'public'), 'src')).toBe('https://demo.b-cdn.net/public.jpg?aspect_ratio=3:2&width=600');
    expect(attr(figure(html, 'remote-zone'), 'src')).toBe(
      'https://demo.b-cdn.net/public.jpg?aspect_ratio=3:1&width=600',
    );
    expect(attr(figure(html, 'remote-other-zone'), 'src')).toBe(
      'https://other-zone.b-cdn.net/public.jpg?aspect_ratio=3:2&width=600',
    );
    expect(attr(figure(html, 'remote-passthrough'), 'src')).toBe('https://picsum.photos/id/1015/600/400');
  });

  test('image.domains does not opt a host in, only remoteZones do', () => {
    expect(attr(figure(html, 'remote-allowed'), 'src')).toBe(
      'https://images.unsplash.com/photo-1506905925346-21bda4d32df4',
    );
  });

  test('getImage()', () => {
    expect(query(figure(html, 'get-image').match(/data-background="([^"]+)"/)?.[1])).toBe(
      'crop=1568,392&crop_gravity=south&width=1200&format=avif',
    );
  });

  test('markdown images', () => {
    expect(attr(markdown, 'src')).toMatch(/^https:\/\/demo\.b-cdn\.net\/_astro\/landscape\.[\w-]+\.jpg\?width=1568$/);
  });
});

describe('base path, global params and global layout', () => {
  let html: string;
  let markdown: string;

  beforeAll(() => {
    astro('build', basePathFixture);
    html = decodeAmpersands(readFileSync(join(basePathFixture, 'dist/index.html'), 'utf8'));
    markdown = decodeAmpersands(readFileSync(join(basePathFixture, 'dist/post/index.html'), 'utf8'));
  });

  test('renders the same images as the snapshot', async () => {
    await expect(imageSnapshot(html)).toMatchFileSnapshot(snapshotFile('base-path'));
  });

  test('renders the same Markdown images as the snapshot', async () => {
    await expect(imageSnapshot(markdown)).toMatchFileSnapshot(snapshotFile('base-path-markdown'));
  });

  test('keeps the base path and normalises the domain', () => {
    expect(attr(html, 'src')).toMatch(
      /^https:\/\/cdn\.example\.com\/docs\/_astro\/landscape\.[\w-]+\.jpg\?width=800&sharpen=true$/,
    );
  });

  test('global layout produces a srcset with global params on every entry', () => {
    const entries = srcset(html);

    expect(entries.length).toBeGreaterThan(3);
    expect(entries.every((entry) => entry.includes('&sharpen=true '))).toBe(true);
  });

  test('crop with position in a responsive layout', () => {
    const cropped = html.match(/<img\b[^>]*alt="Cropped"[^>]*>/)?.[0] ?? '';

    expect(query(attr(cropped, 'src'))).toBe('crop=1067,1067&crop_gravity=west&width=400&sharpen=true');
    expect(srcset(cropped).length).toBeGreaterThan(1);
    expect(srcset(cropped).every((entry) => entry.includes('crop=1067,1067&crop_gravity=west'))).toBe(true);
  });

  test('markdown images get the global layout and params', () => {
    expect(attr(markdown, 'src')).toContain('https://cdn.example.com/docs/_astro/landscape.');
    expect(srcset(markdown).length).toBeGreaterThan(3);
    expect(srcset(markdown).every((entry) => entry.includes('&sharpen=true '))).toBe(true);
  });
});

describe('same-origin, no domain', () => {
  let html: string;

  beforeAll(() => {
    astro('build', sameOriginFixture);
    html = decodeAmpersands(readFileSync(join(sameOriginFixture, 'dist/index.html'), 'utf8'));
  });

  test('renders the same images as the snapshot', async () => {
    await expect(imageSnapshot(html)).toMatchFileSnapshot(snapshotFile('same-origin'));
  });

  function src(alt: string): string | undefined {
    return attr(html.match(new RegExp(`<img\\b[^>]*alt="${alt}"[^>]*>`))?.[0] ?? '', 'src');
  }

  test('imported and public images get root-relative Bunny URLs', () => {
    expect(src('Imported')).toMatch(/^\/_astro\/landscape\.[\w-]+\.jpg\?crop=1067,1067,133,0&width=400$/);
    expect(src('Public')).toBe('/public.jpg?aspect_ratio=3:2&width=600');
  });

  test('remote images are left alone', () => {
    expect(src('Remote')).toBe('https://demo.b-cdn.net/remote.jpg');
  });
});

describe('dev server', () => {
  let html: string;

  beforeAll(() => {
    html = decodeAmpersands(astro('dev', playground));
  });

  test('keeps the default image service so images work without a public origin', () => {
    expect(attr(figure(html, 'default'), 'src')).toMatch(/^\/_image\?href=/);
    expect(html).not.toContain('https://demo.b-cdn.net/_astro/');
  });

  test('strips the bunny prop from the default service attributes', () => {
    expect(figure(html, 'bunny-prop').match(/<img\b[^>]*>/)?.[0]).not.toMatch(/\sbunny=/);
  });
});

describe('on-demand rendering with the Node adapter', () => {
  let port: number;
  let server: ChildProcess;

  async function render(path: string): Promise<string> {
    for (let attempt = 0; attempt < 50; attempt++) {
      try {
        return decodeAmpersands(await (await fetch(`http://127.0.0.1:${port}${path}`)).text());
      } catch {
        await sleep(100);
      }
    }

    throw new Error('SSR server did not start');
  }

  beforeAll(async () => {
    astro('build', ssrFixture);
    port = await freePort();
    server = spawn('node', [join(ssrFixture, 'dist/server/entry.mjs')], {
      env: { ...envWithoutVitest, HOST: '127.0.0.1', PORT: String(port) },
      stdio: 'ignore',
    });
  });

  afterAll(() => {
    server?.kill();
  });

  test('renders Bunny URLs at request time', async () => {
    const html = await render('/?width=320');

    expect(attr(html, 'src')).toMatch(
      /^https:\/\/demo\.b-cdn\.net\/_astro\/landscape\.[\w-]+\.jpg\?crop=1067,1067&crop_gravity=west&width=320$/,
    );
  });

  test('ships the original to the client assets for the Pull Zone', () => {
    expect(readdirSync(join(ssrFixture, 'dist/client/_astro')).some((file) => file.startsWith('landscape.'))).toBe(
      true,
    );
  });
});

describe.skipIf(astroMajor < 7)('with @bunny.net/astro-adapter', () => {
  const bundle = join(bunnyAdapterFixture, 'dist/index.js');

  beforeAll(() => {
    astro('build', bunnyAdapterFixture);
  });

  test("replaces the adapter's own image service on prerendered pages", () => {
    const html = decodeAmpersands(readFileSync(join(bunnyAdapterFixture, 'dist/client/static/index.html'), 'utf8'));

    expect(attr(html, 'src')).toMatch(/^https:\/\/demo\.b-cdn\.net\/_astro\/landscape\.[\w-]+\.jpg\?width=400$/);
  });

  test('is bundled into the Edge Script without sharp', () => {
    const script = readFileSync(bundle, 'utf8');

    expect(script).toContain('crop_gravity');
    expect(script).not.toContain('assets/services/noop');
    expect(script).not.toMatch(/\bsharp\b/);
  });

  test.skipIf(!hasDeno)('renders Bunny URLs on demand inside the Edge Script', async () => {
    const port = await freePort();
    const server = spawn('deno', ['run', '-A', bundle], {
      env: { ...envWithoutVitest, PORT: String(port) },
      stdio: 'ignore',
    });

    try {
      let html = '';

      for (let attempt = 0; attempt < 50 && !html; attempt++) {
        html = await fetch(`http://127.0.0.1:${port}/?width=320`)
          .then((response) => response.text())
          .catch(() => sleep(100).then(() => ''));
      }

      expect(attr(decodeAmpersands(html), 'src')).toMatch(
        /^https:\/\/demo\.b-cdn\.net\/_astro\/landscape\.[\w-]+\.jpg\?crop=1067,1067&crop_gravity=west&width=320$/,
      );
    } finally {
      server.kill();
    }
  });
});

describe('Pull Zone check with BUNNYNET_API_KEY', () => {
  const types = join(zoneCheckFixture, '.astro/integrations/_bunny.net_astro-optimizer/types.d.ts');
  let output: string;

  beforeAll(() => {
    output = astro('sync', zoneCheckFixture, {
      BUNNYNET_API_KEY: 'test-key',
      NODE_OPTIONS: `--import ${pathToFileURL(resolve(import.meta.dirname, 'fake-bunny-api.mjs'))}`,
    });
  });

  test("types the bunny prop's class with the zone's Image Classes", () => {
    expect(readFileSync(types, 'utf8')).toContain(`BunnyParams<"hero" | "thumbnail">`);
  });

  test('reports settings that break optimized images', () => {
    expect(output).toContain('The Dynamic Image API is off on Pull Zone "demo"');
  });

  test('without a key the type stays open', () => {
    astro('sync', zoneCheckFixture);

    expect(readFileSync(types, 'utf8')).toContain(`bunny?: import('@bunny.net/astro-optimizer').BunnyParams;`);
  });
});
