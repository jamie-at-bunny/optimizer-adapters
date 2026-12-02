import { readFile } from 'node:fs/promises';

import {
  type Dimensions,
  getImageImportQuery,
  getOrientedSize,
  isImageImport,
  normalizeZones,
} from '@bunny.net/optimizer-core';
import { imageSize } from 'image-size';

import markdownItBunnyOptimizer, { type MarkdownItBunnyOptimizerOptions } from './index.js';

export type VitePressBunnyOptimizerOptions = Omit<MarkdownItBunnyOptimizerOptions, 'relativeImports'>;

/** The parts of a Vite plugin this uses, so it fits VitePress's Vite version, whichever it is. */
export interface BunnyVitePlugin {
  name: string;
  enforce: 'pre';
  configResolved(config: { command: string }): void;
  load(this: { addWatchFile(id: string): void }, id: string): Promise<string | undefined>;
}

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

      if (!isImageImport(query)) {
        return undefined;
      }

      const asset = JSON.stringify(`${file}?url`);

      if (dev) {
        return `export { default } from ${asset};`;
      }

      this.addWatchFile(file);

      const bunnyQuery = getImageImportQuery(query, params, getOriginalSize(await readFile(file)));

      // Small images can be inlined as data URLs, which stay as they are.
      return `import url from ${asset};\nexport default url.startsWith('/') ? ${JSON.stringify(origin)} + url + ${JSON.stringify(bunnyQuery)} : url;`;
    },
  };
}

function getOriginalSize(buffer: Uint8Array): Dimensions | undefined {
  const { width, height, orientation } = imageSize(buffer);

  return width && height ? getOrientedSize(width, height, orientation) : undefined;
}
