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

import { type LocalImage, type LocalPlaceholders, setLocalPlaceholders } from './asset-files.js';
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
 */
export function setUpLocalPlaceholders(root: string): LocalPlaceholders {
  let sharp: Promise<Sharp | undefined> | undefined;
  const placeholders: LocalPlaceholders = {
    files: new Map(),
    async render(image, options) {
      sharp ??= loadSharp(root);

      const load = await sharp;

      return load ? render(load, image, options) : undefined;
    },
  };

  setLocalPlaceholders(placeholders);

  return placeholders;
}

/** A Vite plugin that records where the build writes imported images, for Astro 5 and 6. Astro 7 gives their paths. */
export function assetFilesPlugin(name: string, files: Map<string, string>) {
  return {
    name: `${name}:asset-files`,
    writeBundle(options: { dir?: string }, bundle: Record<string, { type: string }>) {
      for (const [fileName, output] of Object.entries(bundle)) {
        if (options.dir && output.type === 'asset' && IMAGE_FILE.test(fileName)) {
          files.set(fileName.split('/').pop() as string, join(options.dir, fileName));
        }
      }
    },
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
