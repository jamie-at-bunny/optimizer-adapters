import type { PlaceholderOptions } from '@bunny.net/optimizer-core';

const KEY = Symbol.for('@bunny.net/astro-optimizer:local-placeholders');

export interface LocalImage {
  file: string;
  /** The size of the `<img>`, to crop a `cover` placeholder to. */
  width: number;
  height: number;
  fit?: string;
  position?: string;
}

/**
 * Set up by the integration in the build's own process, and read by the image service, which runs from the bundled
 * server code. On-demand pages, e.g. in an Edge Script, don't have it, and fetch their placeholders from Bunny.
 */
export interface LocalPlaceholders {
  /** An imported image the build has written, by its file name, like `landscape.Cb0OMae8.jpg`. */
  findFile(name: string): string | undefined;
  /** Renders a placeholder from a file, as a data URL. */
  render(image: LocalImage, options: PlaceholderOptions): Promise<string | undefined>;
}

export function getLocalPlaceholders(): LocalPlaceholders | undefined {
  return (globalThis as { [KEY]?: LocalPlaceholders })[KEY];
}

export function setLocalPlaceholders(placeholders: LocalPlaceholders | undefined): void {
  (globalThis as { [KEY]?: LocalPlaceholders })[KEY] = placeholders;
}
