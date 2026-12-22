import { readFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';

import {
  type Dimensions,
  getImageImportQuery,
  isImageImport,
  isRelativePath,
  isRootRelative,
  normalizeZones,
} from '@bunny.net/optimizer-core';
import { getImageSize, readImageSize } from '@bunny.net/optimizer-core/image-file';
import { imageSize } from 'image-size';

import markdownItBunnyOptimizer, { type MarkdownItBunnyOptimizerOptions, readPublicImageSize } from './index.js';

export type VitePressBunnyOptimizerOptions = Omit<
  MarkdownItBunnyOptimizerOptions,
  'relativeImports' | 'isInlined' | 'getOriginalSize'
>;

/** Vite's `build.assetsInlineLimit`: a size in bytes, or a function that decides for each file. */
type InlineLimit = number | ((file: string, content: Buffer) => boolean | undefined);

const DEFAULT_INLINE_LIMIT = 4096;

/** The parts of a Vite plugin this uses, so it fits VitePress's Vite version, whichever it is. */
export interface BunnyVitePlugin {
  name: string;
  enforce: 'pre';
  configResolved(config: {
    command: string;
    base?: string;
    publicDir?: string;
    build?: { assetsInlineLimit?: InlineLimit };
  }): void;
  load(this: { addWatchFile(id: string): void }, id: string): Promise<string | undefined>;
}

/**
 * Serves VitePress images through Bunny Optimizer, including images with relative paths like `./team.jpg`, which
 * VitePress bundles itself. Use `markdownIt` in `markdown.config` and `vite` in `vite.plugins`.
 */
export function bunnyOptimizer(options: VitePressBunnyOptimizerOptions = {}) {
  const vite = bunnyOptimizerVite(options);
  let limit: InlineLimit | undefined;
  let base = '/';
  let publicDir = options.publicDir ?? 'public';

  function getOriginalSize(src: string, env: unknown): Dimensions | undefined {
    if (isRootRelative(src)) {
      // Image paths include the site's base path, which isn't a folder in `publicDir`.
      return readPublicImageSize(publicDir, src.startsWith(base) ? `/${src.slice(base.length)}` : src);
    }

    const file = isRelativePath(src) ? getSourceFile(src, env) : undefined;

    return file ? readImageSize(file, imageSize) : undefined;
  }

  return {
    markdownIt: (md: Parameters<typeof markdownItBunnyOptimizer>[0]) =>
      markdownItBunnyOptimizer(md, {
        ...options,
        relativeImports: true,
        isInlined: (src, env) => isInlined(src, env, limit),
        getOriginalSize,
      }),
    vite: {
      ...vite,
      configResolved(config) {
        limit = config.build?.assetsInlineLimit;
        base = config.base?.startsWith('/') ? config.base : '/';
        publicDir = options.publicDir ?? (config.publicDir || publicDir);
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
  publicDir: _publicDir,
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

      const bunnyQuery = getImageImportQuery(query, params, getImageSize(await readFile(file), imageSize));

      // Small images can be inlined as data URLs, which stay as they are.
      return `import url from ${asset};\nexport default url.startsWith('/') ? ${JSON.stringify(origin)} + url + ${JSON.stringify(bunnyQuery)} : url;`;
    },
  };
}

/** The file a relative path points at. VitePress puts the Markdown file's path in markdown-it's `env`. */
function getSourceFile(src: string, env: unknown): string | undefined {
  // With `rewrites`, `path` is where the page ends up, and `realPath` the file its images are relative to.
  const { path, realPath = path } = (env ?? {}) as { path?: string; realPath?: string };

  try {
    return realPath && resolve(dirname(realPath), decodeURIComponent(src.split(/[?#]/, 1)[0]));
  } catch {
    return undefined;
  }
}

/** Whether Vite inlines the image as a data URL. */
function isInlined(src: string, env: unknown, limit: InlineLimit = DEFAULT_INLINE_LIMIT): boolean {
  const file = getSourceFile(src, env);

  if (!file) {
    return false;
  }

  try {
    const content = readFileSync(file);

    if (typeof limit === 'function') {
      return limit(file, content) ?? content.length < DEFAULT_INLINE_LIMIT;
    }

    return content.length < limit;
  } catch {
    return false;
  }
}
