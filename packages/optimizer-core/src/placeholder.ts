import { clampQuality } from './quality.js';
import type { BunnyParams } from './types.js';
import { buildBunnyUrl, mergeParams, withoutParams } from './url.js';

/**
 * `blur` is a tiny, blurred WebP copy of the image. `color` is a single PNG pixel: Bunny averages the image down to
 * one colour when it resizes it to 1x1.
 */
export type PlaceholderType = 'blur' | 'color';

export interface PlaceholderOptions {
  /** `blur` (the default) or `color`. */
  type?: PlaceholderType;
  /** Width of a `blur` placeholder in pixels, from 8 to 64. Defaults to 16. */
  width?: number;
  /** Bunny `blur`, from 0 to 100. Defaults to 5. Bunny blurs after resizing, so small values go a long way. */
  blur?: number;
  /** Bunny `quality`, from 1 to 100. Defaults to 50. Lower values tint the colours more than they save bytes. */
  quality?: number;
}

export interface FetchPlaceholderOptions {
  /** Defaults to the global `fetch`. */
  fetch?: typeof fetch;
  /** Milliseconds before giving up. Defaults to 5000. */
  timeout?: number;
}

/**
 * Small enough to inline, as Bunny should make it: 16px of WebP is about 200 bytes. A bigger response means the Pull
 * Zone served the original, e.g. with the Dynamic Image API off, and isn't worth putting in every page.
 */
export const MAX_PLACEHOLDER_BYTES = 4096;

export const PLACEHOLDER_DEFAULTS = { width: 16, blur: 5, quality: 50 } as const;

/** Parameters the placeholder sets itself, so the image's own values for them are dropped. */
const PLACEHOLDER_PARAMS = ['width', 'height', 'quality', 'blur', 'upscaling', 'format'];

const MIN_WIDTH = 8;
const MAX_WIDTH = 64;
const DEFAULT_TIMEOUT = 5000;

/** The type ends up inside markup and CSS, so anything but a plain one is refused. */
const IMAGE_TYPE = /^image\/[\w.+-]+$/;

/** Bunny parameters for a placeholder. Size, quality, blur and format only, so it can be merged over an image's own. */
export function getPlaceholderParams({ type = 'blur', width, blur, quality }: PlaceholderOptions = {}): BunnyParams {
  if (type === 'color') {
    return { width: 1, height: 1, format: 'png' };
  }

  return {
    width: clamp(Math.round(width ?? PLACEHOLDER_DEFAULTS.width), MIN_WIDTH, MAX_WIDTH),
    blur: clamp(Math.round(blur ?? PLACEHOLDER_DEFAULTS.blur), 0, 100),
    quality: clampQuality(quality ?? PLACEHOLDER_DEFAULTS.quality),
    format: 'webp',
  };
}

/**
 * A placeholder URL for an image. `params` are the image's own parameters: crops and filters carry over, so the
 * placeholder matches the image, and its size, quality, blur and format are replaced.
 */
export function getPlaceholderUrl(source: URL, params: BunnyParams = {}, options: PlaceholderOptions = {}): string {
  return buildBunnyUrl(source, mergeParams(withoutParams(params, PLACEHOLDER_PARAMS), getPlaceholderParams(options)));
}

/**
 * Fetches a placeholder and returns it as a `data:` URL to inline. Returns `undefined` instead of throwing when the
 * request fails, times out, or doesn't return a small image, so a build never fails or hangs on a placeholder.
 */
export async function fetchPlaceholderDataUrl(
  url: string,
  { fetch: fetchImage = globalThis.fetch, timeout = DEFAULT_TIMEOUT }: FetchPlaceholderOptions = {},
): Promise<string | undefined> {
  try {
    const response = await fetchImage(url, { signal: AbortSignal.timeout(timeout) });
    const type = response.headers.get('content-type')?.split(';', 1)[0].trim().toLowerCase();

    if (!response.ok || !type || !IMAGE_TYPE.test(type)) {
      await response.body?.cancel();

      return undefined;
    }

    const bytes = await readSmallBody(response);

    return bytes?.length ? toDataUrl(type, bytes) : undefined;
  } catch {
    return undefined;
  }
}

/** The body, or `undefined` past `MAX_PLACEHOLDER_BYTES`, without downloading the rest of an original. */
async function readSmallBody(response: Response): Promise<Uint8Array | undefined> {
  const reader = response.body?.getReader();
  const bytes = new Uint8Array(MAX_PLACEHOLDER_BYTES);
  let length = 0;

  while (reader) {
    const { done, value } = await reader.read();

    if (done) {
      break;
    }

    if (length + value.length > MAX_PLACEHOLDER_BYTES) {
      await reader.cancel();

      return undefined;
    }

    bytes.set(value, length);
    length += value.length;
  }

  return bytes.subarray(0, length);
}

export type PlaceholderCache = (key: string, load: () => Promise<string | undefined>) => Promise<string | undefined>;

/**
 * Remembers placeholders by key, so an image used on several pages, or rendered again by a long-running server, is
 * only made once. A failure is remembered for `retryAfter` milliseconds, so a slow Pull Zone costs one timeout per
 * image rather than one per page, and a server still tries again later. Past `max` entries, the oldest is dropped.
 * It times with `performance.now()`, since Next.js fails a prerender with Cache Components that reads `Date.now()`.
 */
export function createPlaceholderCache({ max = 500, retryAfter = 60_000 } = {}): PlaceholderCache {
  const cache = new Map<string, { value: Promise<string | undefined>; expires?: number }>();

  return (key, load) => {
    const cached = cache.get(key);

    if (cached && (cached.expires === undefined || cached.expires > performance.now())) {
      return cached.value;
    }

    cache.delete(key);

    if (cache.size >= max) {
      cache.delete(cache.keys().next().value as string);
    }

    const entry: { value: Promise<string | undefined>; expires?: number } = { value: load() };

    entry.value.then((value) => {
      if (value === undefined) {
        entry.expires = performance.now() + retryAfter;
      }
    });
    cache.set(key, entry);

    return entry.value;
  };
}

/** A base64 `data:` URL, with `btoa` so it runs in Node, browsers and edge runtimes alike. */
export function toDataUrl(type: string, bytes: Uint8Array): string {
  let binary = '';

  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }

  return `data:${type};base64,${btoa(binary)}`;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}
