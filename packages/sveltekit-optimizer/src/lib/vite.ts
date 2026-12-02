import { readFile } from 'node:fs/promises';

import { type BunnyParams, type BunnyZoneOptions, normalizeZones } from '@bunny.net/optimizer-core';
import { imageSize } from 'image-size';
import type { Plugin } from 'vite';

import type { BunnyImageConfig } from './attributes.js';

export interface BunnyOptimizerOptions extends BunnyZoneOptions {
  /** Default Bunny parameters for every image. An image's own parameters win over them. */
  params?: BunnyParams;
}

const NAME = '@bunny.net/sveltekit-optimizer';
const CONFIG_ID = 'virtual:bunny-optimizer/config';
const RESOLVED_CONFIG_ID = `\0${CONFIG_ID}`;
/** EXIF orientations that turn the image a quarter, so its width and height swap. */
const QUARTER_TURNS = new Set([5, 6, 7, 8]);

/** Serves `<Image>` and `bunnyImage()` through Bunny Optimizer. Add it to `vite.config` after `sveltekit()`. */
export function bunnyOptimizer({ params = {}, ...zoneOptions }: BunnyOptimizerOptions = {}): Plugin {
  const zones = normalizeZones(zoneOptions);
  let config: BunnyImageConfig;

  return {
    name: 'bunny-optimizer',
    enforce: 'pre',

    config: () => ({
      optimizeDeps: { exclude: [NAME] },
      ssr: { noExternal: [NAME] },
    }),

    configResolved(resolved) {
      config = { ...zones, params, dev: resolved.command === 'serve', base: getKitBase(resolved.plugins) };
    },

    resolveId(id) {
      return id === CONFIG_ID ? RESOLVED_CONFIG_ID : undefined;
    },

    async load(id) {
      if (id === RESOLVED_CONFIG_ID) {
        return `export default ${JSON.stringify(config)};`;
      }

      const [file, query] = id.split('?', 2);

      if (query !== 'bunny') {
        return undefined;
      }

      this.addWatchFile(file);
      const { width, height, orientation } = imageSize(await readFile(file));

      if (!width || !height) {
        this.error(`Bunny Optimizer: couldn't read the size of ${file}.`);
      }

      const size = orientation && QUARTER_TURNS.has(orientation) ? { width: height, height: width } : { width, height };

      return `import src from ${JSON.stringify(`${file}?url`)};\nexport default { src, ...${JSON.stringify(size)} };`;
    },
  };
}

/**
 * SvelteKit's `paths.base`. Kit 2 and 3 both expose their config on this plugin, whether it came from `svelte.config.js`
 * or `sveltekit()`. `base` from `$app/paths` can't stand in for it: with `paths.relative` it's a relative path like `..`.
 */
function getKitBase(plugins: readonly Plugin[]): string {
  const kit = plugins.find((plugin) => plugin.name === 'vite-plugin-sveltekit-setup') as
    | { api?: { options?: { kit?: { paths?: { base?: string } } } } }
    | undefined;

  return kit?.api?.options?.kit?.paths?.base ?? '';
}
