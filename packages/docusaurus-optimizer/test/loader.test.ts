import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterAll, describe, expect, test } from 'vitest';

import bunnyImageLoader, { type BunnyLoaderOptions } from '../src/loader.js';

const dir = mkdtempSync(join(tmpdir(), 'bunny-docusaurus-loader-'));
// A 1600x1000 PNG header is enough for image-size.
const photo = join(dir, 'photo.png');
const png = Buffer.alloc(33);
png.write('\x89PNG\r\n\x1a\n', 0, 'latin1');
png.writeUInt32BE(13, 8);
png.write('IHDR', 12, 'latin1');
png.writeUInt32BE(1600, 16);
png.writeUInt32BE(1000, 20);
writeFileSync(photo, png);

afterAll(() => rmSync(dir, { recursive: true, force: true }));

const URL_LOADER_OUTPUT = 'export default __webpack_public_path__ + "assets/images/photo-abc123.png";';

function load(
  resourceQuery: string,
  { source = URL_LOADER_OUTPUT, mode = 'production', options = {} }: Record<string, unknown> = {},
): string {
  const context = {
    resourcePath: photo,
    resourceQuery,
    mode: mode as string,
    getOptions: (): BunnyLoaderOptions => ({ origin: 'https://demo.b-cdn.net', params: {}, ...(options as object) }),
  };

  return bunnyImageLoader.call(context, source as string);
}

/** Runs the loader's output the way the bundle would, with `__webpack_public_path__` set. */
function run(code: string, publicPath = '/'): string {
  const body = code.replace(/^export default /m, 'return ');

  return new Function('__webpack_public_path__', body)(publicPath);
}

describe('the loader', () => {
  test('turns the bundled URL into a Bunny URL at the size', () => {
    expect(run(load('?bunny-optimizer&width=640'))).toBe(
      'https://demo.b-cdn.net/assets/images/photo-abc123.png?width=640',
    );
  });

  test("keeps Docusaurus's base URL", () => {
    expect(run(load('?bunny-optimizer&width=640'), '/docs/')).toBe(
      'https://demo.b-cdn.net/docs/assets/images/photo-abc123.png?width=640',
    );
  });

  test('crops exactly with the original size, after defaults and the import own parameters', () => {
    const code = load('?bunny-optimizer&width=400&height=400&blur=5', {
      options: { params: { quality: 80, blur: 10, width: 999 } },
    });

    expect(run(code)).toBe(
      'https://demo.b-cdn.net/assets/images/photo-abc123.png?quality=80&blur=5&crop=1000,1000&width=400',
    );
  });

  test('without a domain, the URL stays on the site', () => {
    expect(run(load('?bunny-optimizer&width=640', { options: { origin: '' } }))).toBe(
      '/assets/images/photo-abc123.png?width=640',
    );
  });

  test('leaves data URLs alone', () => {
    const source = 'export default "data:image/png;base64,AAAA"';

    expect(run(load('?bunny-optimizer&width=640', { source }))).toBe('data:image/png;base64,AAAA');
  });

  test('handles CommonJS output', () => {
    const code = load('?bunny-optimizer&width=640', {
      source: 'module.exports = __webpack_public_path__ + "assets/images/photo-abc123.png";',
    });

    expect(code).toContain('module.exports = __bunnyUrl.startsWith');
  });

  test('leaves other imports, and everything in development, as they are', () => {
    expect(load('')).toBe(URL_LOADER_OUTPUT);
    expect(load('?url')).toBe(URL_LOADER_OUTPUT);
    expect(load('?bunny-optimizer&width=640', { mode: 'development' })).toBe(URL_LOADER_OUTPUT);
  });
});
