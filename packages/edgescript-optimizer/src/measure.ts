import type { Dimensions } from '@bunny.net/optimizer-core';
import { getImageSize } from '@bunny.net/optimizer-core/image-file';
import { imageSize } from 'image-size';

/** Set on the middleware's own requests, so a page that lists itself as an image isn't rewritten again and again. */
export const MEASURE_HEADER = 'x-bunny-optimizer-measure';

/** Most formats keep their size in the first few KB, but a JPEG's EXIF data and colour profile come before it. */
const MAX_BYTES = 256 * 1024;

/** Edge Scripting allows 50 requests for each page, and the site's own middleware may need some. */
const MAX_IMAGES = 25;

/** The rewriter holds the page back while an image is measured, so a slow origin can only delay it this long. */
const PAGE_BUDGET = 2000;

/**
 * Returns a function that reads the original size of a page's images from the start of each file, or `undefined` when
 * it can't. Only images on `hosts`, the site's own Pull Zones, are requested, whatever a page links to. It stops
 * looking after 25 images or two seconds, so call it once for each page.
 */
export function createMeasurer(hosts: readonly string[]): (url: string) => Promise<Dimensions | undefined> {
  const sizes = new Map<string, Promise<Dimensions | undefined>>();
  let remaining = PAGE_BUDGET;

  return async (url) => {
    let size = sizes.get(url);

    if (!size) {
      const { protocol, host } = new URL(url);

      if (protocol !== 'https:' || !hosts.includes(host) || sizes.size >= MAX_IMAGES || remaining <= 0) {
        return undefined;
      }

      const start = Date.now();

      size = measure(url, remaining).finally(() => {
        remaining -= Date.now() - start;
      });
      sizes.set(url, size);
    }

    return size;
  };
}

async function measure(url: string, timeout: number): Promise<Dimensions | undefined> {
  try {
    const response = await fetch(url, {
      headers: { accept: 'image/*', range: `bytes=0-${MAX_BYTES - 1}`, [MEASURE_HEADER]: '1' },
      // A redirect could lead to a host that isn't one of the site's Pull Zones.
      redirect: 'manual',
      signal: AbortSignal.timeout(timeout),
    });

    if (!response.ok || !response.body || !response.headers.get('content-type')?.startsWith('image/')) {
      await response.body?.cancel();
      return undefined;
    }

    return getImageSize(await readStart(response.body), imageSize);
  } catch {
    return undefined;
  }
}

/** Reads up to `MAX_BYTES`, since an origin can ignore the range and send the whole file. */
async function readStart(body: ReadableStream<Uint8Array>): Promise<Uint8Array> {
  const reader = body.getReader();
  const bytes = new Uint8Array(MAX_BYTES);
  let length = 0;

  while (length < MAX_BYTES) {
    const { done, value } = await reader.read();

    if (done) {
      break;
    }

    const chunk = value.subarray(0, MAX_BYTES - length);

    bytes.set(chunk, length);
    length += chunk.length;
  }

  await reader.cancel();

  return bytes.subarray(0, length);
}
