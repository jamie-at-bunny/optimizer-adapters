import { readFile } from 'node:fs/promises';

import {
  type BunnyParams,
  buildBunnyUrl,
  getResizeParams,
  mergeParams,
  normalizeZones,
  SIZE_PARAMS,
  withoutParams,
} from '@bunny.net/optimizer-core';
import { imageSize } from 'image-size';

import markdownItBunnyOptimizer, { type MarkdownItBunnyOptimizerOptions, RELATIVE_IMPORT_QUERY } from './index.js';

export type VitePressBunnyOptimizerOptions = Omit<MarkdownItBunnyOptimizerOptions, 'relativeImports'>;

/** The parts of a Vite plugin this uses, so it fits VitePress's Vite version, whichever it is. */
export interface BunnyVitePlugin {
  name: string;
  enforce: 'pre';
  configResolved(config: { command: string }): void;
  load(this: { addWatchFile(id: string): void }, id: string): Promise<string | undefined>;
}

/** EXIF orientations that turn the image a quarter, so its width and height swap. */
const QUARTER_TURNS = new Set([5, 6, 7, 8]);
const SAME_ORIGIN = 'https://same-origin.invalid/';

/**
 * Serves VitePress images through Bunny Optimizer, including images with relative paths like `./team.jpg`, which
 * VitePress bundles itself. Use `markdownIt` in `markdown.config` and `vite` in `vite.plugins`.
 */
export function bunnyOptimizer(options: VitePressBunnyOptimizerOptions = {}) {
  return {
    markdownIt: (md: Parameters<typeof markdownItBunnyOptimizer>[0]) =>
      markdownItBunnyOptimizer(md, { ...options, relativeImports: true }),
    vite: bunnyOptimizerVite(options),
  };
}

/**
 * Resolves the image imports the markdown-it plugin writes for relative paths to Bunny URLs. It reads each image's
 * size, so crops are exact. `vitepress dev` serves the originals, since Bunny can't reach your machine.
 */
export function bunnyOptimizerVite({
  params = {},
  widths: _widths,
  sizes: _sizes,
  ...zoneOptions
}: VitePressBunnyOptimizerOptions = {}): BunnyVitePlugin {
  const { domain } = normalizeZones(zoneOptions);
  const origin = domain ? `https://${domain}` : '';
  let dev = false;

  return {
    name: 'bunny-optimizer-vitepress',
    enforce: 'pre',

    configResolved(config) {
      dev = config.command === 'serve';
    },

    async load(id) {
      const [file, query = ''] = id.split('?', 2);
      const search = new URLSearchParams(query);

      if (!search.has(RELATIVE_IMPORT_QUERY)) {
        return undefined;
      }

      const asset = JSON.stringify(`${file}?url`);

      if (dev) {
        return `export { default } from ${asset};`;
      }

      this.addWatchFile(file);

      const original = getOriginalSize(await readFile(file));
      const width = toSize(search.get('width'));
      const height = toSize(search.get('height'));

      for (const name of [RELATIVE_IMPORT_QUERY, 'width', 'height']) {
        search.delete(name);
      }

      const own: BunnyParams = Object.fromEntries(search);
      const defaults = withoutParams(params, [...Object.keys(own), ...SIZE_PARAMS]);
      const bunnyQuery = buildBunnyUrl(
        new URL(SAME_ORIGIN),
        mergeParams(defaults, own, getResizeParams({ width, height }, original)),
      ).slice(1);

      // Small images can be inlined as data URLs, which stay as they are.
      return `import url from ${asset};\nexport default url.startsWith('/') ? ${JSON.stringify(origin)} + url + ${JSON.stringify(bunnyQuery)} : url;`;
    },
  };
}

function getOriginalSize(buffer: Uint8Array): { width: number; height: number } | undefined {
  const { width, height, orientation } = imageSize(buffer);

  if (!width || !height) {
    return undefined;
  }

  return orientation && QUARTER_TURNS.has(orientation) ? { width: height, height: width } : { width, height };
}

function toSize(value: string | null): number | undefined {
  const size = Number(value);

  return size > 0 ? size : undefined;
}
