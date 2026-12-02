import { readFileSync } from 'node:fs';

import {
  type BunnyParams,
  type Dimensions,
  getImageImportQuery,
  getOrientedSize,
  isImageImport,
} from '@bunny.net/optimizer-core';
import { imageSize } from 'image-size';

export type BunnyLoaderOptions = {
  /** `https://` and the Pull Zone's hostname, or an empty string when the site is served through the zone. */
  origin: string;
  params: BunnyParams;
};

/** The parts of the webpack and Rspack loader context the loader uses. */
interface LoaderContext {
  resourcePath: string;
  resourceQuery: string;
  mode?: string;
  getOptions(): BunnyLoaderOptions;
}

/** url-loader's and file-loader's output: `export default __webpack_public_path__ + "assets/images/…";`. */
const EXPORT = /^(export default|module\.exports =)/m;

/**
 * Runs after url-loader on images imported with `?bunny-optimizer&width=…`, and turns the URL it exports into a Bunny
 * URL at that size. It reads the image's size, so crops are exact. Images small enough to be inlined as data URLs stay
 * as they are, and so does everything in development, since Bunny can't reach your machine.
 */
export default function bunnyImageLoader(this: LoaderContext, source: string): string {
  const query = this.resourceQuery.slice(1);
  const match = source.match(EXPORT);

  if (!match || !isImageImport(query) || (this.mode ?? process.env.NODE_ENV) === 'development') {
    return source;
  }

  const { origin, params } = this.getOptions();
  const bunnyQuery = getImageImportQuery(query, params, getOriginalSize(readFileSync(this.resourcePath)));
  const url = `__bunnyUrl.startsWith('/') ? ${JSON.stringify(origin)} + __bunnyUrl + ${JSON.stringify(bunnyQuery)} : __bunnyUrl`;

  return `${source.replace(EXPORT, 'const __bunnyUrl =')}\n${match[1]} ${url};\n`;
}

function getOriginalSize(buffer: Uint8Array): Dimensions | undefined {
  try {
    const { width, height, orientation } = imageSize(buffer);

    return width && height ? getOrientedSize(width, height, orientation) : undefined;
  } catch {
    return undefined;
  }
}
