import type { HtmlImageSize } from './html.js';
import { type Dimensions, getResizeParams, parseSize, SIZE_PARAMS } from './transform.js';
import type { BunnyParams } from './types.js';
import { buildBunnyQuery, mergeParams, withoutParams } from './url.js';

/**
 * Marks the image imports a bundler plugin serves through Bunny, like `./team.jpg?bunny-optimizer&width=640`. Markdown
 * plugins write them for images the bundler handles, and the bundler plugin turns them into Bunny URLs.
 */
export const IMAGE_IMPORT_QUERY = 'bunny-optimizer';

/** `team.jpg?blur=5` at 640 wide becomes `team.jpg?bunny-optimizer&width=640&blur=5`. A fragment is dropped. */
export function toImageImport(path: string, { width, height }: HtmlImageSize): string {
  const [file, query] = path.split('#', 1)[0].split('?', 2);
  const size = `width=${Math.round(width)}${height ? `&height=${Math.round(height)}` : ''}`;

  return `${file}?${IMAGE_IMPORT_QUERY}&${size}${query ? `&${query}` : ''}`;
}

/** Whether a module's query, like `bunny-optimizer&width=640`, marks an image import. */
export function isImageImport(query: string): boolean {
  return new URLSearchParams(query).has(IMAGE_IMPORT_QUERY);
}

/**
 * The Bunny query, like `?width=640&blur=5`, for an image import's query. Parameters in it win over `params`, the
 * global defaults, and the image's `original` size makes crops exact.
 */
export function getImageImportQuery(query: string, params: BunnyParams, original?: Dimensions): string {
  const search = new URLSearchParams(query);
  const width = parseSize(search.get('width'));
  const height = parseSize(search.get('height'));

  for (const name of [IMAGE_IMPORT_QUERY, 'width', 'height']) {
    search.delete(name);
  }

  const own: BunnyParams = Object.fromEntries(search);
  const defaults = withoutParams(params, [...Object.keys(own), ...SIZE_PARAMS]);

  return buildBunnyQuery(mergeParams(defaults, own, getResizeParams({ width, height }, original)));
}
