import { readFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';

import {
  type Dimensions,
  getImageImportQuery,
  getOrientedSize,
  isImageImport,
  normalizeZones,
} from '@bunny.net/optimizer-core';
import { imageSize } from 'image-size';

import markdownItBunnyOptimizer, { type MarkdownItBunnyOptimizerOptions } from './index.js';

export type VitePressBunnyOptimizerOptions = Omit<MarkdownItBunnyOptimizerOptions, 'relativeImports' | 'isInlined'>;

/** Vite's `build.assetsInlineLimit`: a size in bytes, or a function that decides for each file. */
type InlineLimit = number | ((file: string, content: Buffer) => boolean | undefined);

const DEFAULT_INLINE_LIMIT = 4096;

/** The parts of a Vite plugin this uses, so it fits VitePress's Vite version, whichever it is. */
export interface BunnyVitePlugin {
  name: string;
  enforce: 'pre';
  configResolved(config: { command: string; build?: { assetsInlineLimit?: InlineLimit } }): void;
  load(this: { addWatchFile(id: string): void }, id: string): Promise<string | undefined>;
}

/**
 * Serves VitePress images through Bunny Optimizer, including images with relative paths like `./team.jpg`, which
 * VitePress bundles itself. Use `markdownIt` in `markdown.config` and `vite` in `vite.plugins`.
 */
export function bunnyOptimizer(options: VitePressBunnyOptimizerOptions = {}) {
  const vite = bunnyOptimizerVite(options);
  let limit: InlineLimit | undefined;

  return {
    markdownIt: (md: Parameters<typeof markdownItBunnyOptimizer>[0]) =>
      markdownItBunnyOptimizer(md, {
        ...options,
        relativeImports: true,
        isInlined: (src, env) => isInlined(src, env, limit),
      }),
    vite: {
      ...vite,
      configResolved(config) {
        limit = config.build?.assetsInlineLimit;
        vite.configResolved(config);
      },
    } satisfies BunnyVitePlugin,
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

/** Whether Vite inlines the image as a data URL. VitePress puts the Markdown file's path in markdown-it's `env`. */
function isInlined(src: string, env: unknown, limit: InlineLimit = DEFAULT_INLINE_LIMIT): boolean {
  // With `rewrites`, `path` is where the page ends up, and `realPath` the file its images are relative to.
  const { path, realPath = path } = (env ?? {}) as { path?: string; realPath?: string };

  if (!realPath) {
    return false;
  }

  try {
    const file = resolve(dirname(realPath), decodeURIComponent(src.split(/[?#]/, 1)[0]));
    const content = readFileSync(file);

    if (typeof limit === 'function') {
      return limit(file, content) ?? content.length < DEFAULT_INLINE_LIMIT;
    }

    return content.length < limit;
  } catch {
    return false;
  }
}

/** The image's size, or `undefined` when it can't be read, so an unusual file is still served rather than failing the build. */
function getOriginalSize(buffer: Uint8Array): Dimensions | undefined {
  try {
    const { width, height, orientation } = imageSize(buffer);

    return width && height ? getOrientedSize(width, height, orientation) : undefined;
  } catch {
    return undefined;
  }
}
