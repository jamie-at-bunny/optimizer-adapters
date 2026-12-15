import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

import {
  getPlaceholderParams,
  isSupportedFit,
  type PlaceholderOptions,
  parsePosition,
  toDataUrl,
} from '@bunny.net/optimizer-core';

import { type LocalImage, type LocalPlaceholders, setLocalPlaceholders } from './local-registry.js';
import { toSharpPosition } from './position.js';

type Pipeline = {
  rotate(): Pipeline;
  resize(width: number, height?: number, options?: { fit?: string; position?: string }): Pipeline;
  webp(options: { quality: number }): Pipeline;
  png(): Pipeline;
  toBuffer(): Promise<Uint8Array>;
};

type Sharp = (input: string) => Pipeline;

const IMAGE_FILE = /\.(jpe?g|png|webp|avif|gif|tiff?)$/i;

/**
 * Imported images aren't on the Pull Zone until the site is deployed, so the build makes their placeholders from the
 * files with sharp, as Next.js does for its own. Without sharp, they're fetched from Bunny like any other.
 *
 * Astro 7 gives the image service each image's source file. Astro 5 and 6 don't, so the returned Vite plugin records
 * the copies the build writes. Astro moves them to `outDirs` before rendering pages, so those are searched too.
 */
export function setUpLocalPlaceholders(root: string, outDirs: string[] = []) {
  const written = new Map<string, { dir: string; fileName: string }>();
  let sharp: Promise<Sharp | undefined> | undefined;

  const placeholders: LocalPlaceholders = {
    findFile(name) {
      const entry = written.get(name);

      return entry && [entry.dir, ...outDirs].map((dir) => join(dir, entry.fileName)).find((file) => existsSync(file));
    },
    async render(image, options) {
      sharp ??= loadSharp(root);

      const load = await sharp;

      return load ? render(load, image, options) : undefined;
    },
  };

  setLocalPlaceholders(placeholders);

  return {
    placeholders,
    plugin: (name: string) => ({
      name: `${name}:asset-files`,
      writeBundle(options: { dir?: string }, bundle: Record<string, { type: string }>) {
        for (const [fileName, output] of Object.entries(bundle)) {
          if (options.dir && output.type === 'asset' && IMAGE_FILE.test(fileName)) {
            written.set(fileName.split('/').pop() as string, { dir: options.dir, fileName });
          }
        }
      },
    }),
  };
}

/** The same placeholder Bunny makes, from the file. Bunny's own crop and filter parameters aren't applied. */
async function render(sharp: Sharp, image: LocalImage, options: PlaceholderOptions): Promise<string | undefined> {
  try {
    const params = getPlaceholderParams(options);
    const pipeline = sharp(image.file).rotate();

    if (options.type === 'color') {
      return toDataUrl('image/png', await pipeline.resize(1, 1, { fit: 'fill' }).png().toBuffer());
    }

    const width = params.width as number;
    const contain = image.fit !== undefined && image.fit !== 'cover' && isSupportedFit(image.fit);
    const anchor = image.position ? parsePosition(image.position) : undefined;
    const resized = contain
      ? pipeline.resize(width)
      : pipeline.resize(width, Math.max(1, Math.round((width * image.height) / image.width)), {
          fit: 'cover',
          position: anchor ? toSharpPosition(anchor) : 'centre',
        });

    return toDataUrl('image/webp', await resized.webp({ quality: params.quality as number }).toBuffer());
  } catch {
    return undefined;
  }
}

/** sharp, from the project or from Astro, which depends on it. */
async function loadSharp(root: string): Promise<Sharp | undefined> {
  const fromRoot = createRequire(join(root, 'package.json'));
  const astro = resolveFrom(fromRoot, 'astro');
  const path = resolveFrom(fromRoot, 'sharp') ?? (astro && resolveFrom(createRequire(astro), 'sharp'));

  if (!path) {
    return undefined;
  }

  try {
    const module = await import(pathToFileURL(path).href);

    return (module.default ?? module) as Sharp;
  } catch {
    return undefined;
  }
}

function resolveFrom(require: NodeJS.Require, id: string): string | undefined {
  try {
    return require.resolve(id);
  } catch {
    return undefined;
  }
}
