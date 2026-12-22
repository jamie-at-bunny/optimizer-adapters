import {
  type BunnyParams,
  buildBunnyUrl,
  createHtmlImageOptimizer,
  decodeEntities,
  getDefaultParams,
  getResizeParams,
  getZoneHosts,
  type HtmlImage,
  type HtmlImageAttributes,
  type HtmlImageOptions,
  type HtmlImageSize,
  isRelativePath,
  isRootRelative,
  mergeParams,
  normalizeZones,
} from '@bunny.net/optimizer-core';

import { createMeasurer, MEASURE_HEADER } from './measure.js';

export interface EdgeScriptBunnyOptimizerOptions extends HtmlImageOptions {
  /**
   * Reads the original size of images without a `width` from the start of each file, so they get a `srcset`. It makes
   * a request for each one when the page isn't cached. Defaults to `false`.
   */
  measure?: boolean;
}

/** Add this attribute to an `<img>` to leave it as it is. It's removed from the output. */
export const IGNORE_ATTRIBUTE = 'bunny:ignore';

/** What `onOriginResponse` passes to its middleware. */
export interface OriginResponseContext {
  request: Request;
  response: Response;
}

/** The parts of Edge Scripting's `HTMLRewriter` the middleware uses. */
interface RewriterElement {
  getAttribute(name: string): string | null;
  hasAttribute(name: string): boolean;
  setAttribute(name: string, value: string): unknown;
  removeAttribute(name: string): unknown;
  onEndTag(handler: () => void): void;
}

interface Rewriter {
  on(selector: string, handlers: { element(element: RewriterElement): void | Promise<void> }): Rewriter;
  transform(response: Response): Response;
}

type Optimize = (image: HtmlImage) => HtmlImageAttributes | undefined;

/** Resolves relative paths only to read their query, so the host is never used. */
const RELATIVE_BASE = 'https://relative.invalid/';

/**
 * Returns an `onOriginResponse` middleware that serves every `<img>` in an HTML response through Bunny Optimizer.
 * The script runs on the Pull Zone that serves the site, so root paths, relative paths and URLs on the hostname
 * visitors use are optimized without setting `domain`.
 */
export function bunnyOptimizer({
  measure = false,
  ...options
}: EdgeScriptBunnyOptimizerOptions = {}): (context: OriginResponseContext) => Promise<Response> {
  const optimizers = new Map<string, Optimize>();
  // Without a `domain`, relative paths are on this Pull Zone, so they keep their path and gain Bunny parameters.
  const hooks = options.domain
    ? {}
    : { relativeUrl: (src: string, size: HtmlImageSize) => relativeUrl(src, size, options.params) };

  return async ({ request, response }) => {
    if (!isHtml(response)) {
      return response;
    }

    const host = visitorHost(request);
    let optimize = optimizers.get(host);

    if (!optimize) {
      // Themes and CMSs often write absolute URLs to the site itself, which are on this Pull Zone too.
      optimize = createHtmlImageOptimizer({ ...options, remoteZones: [...(options.remoteZones ?? []), host] }, hooks);
      optimizers.set(host, optimize);
    }

    if (!measure) {
      return rewriteImages(createRewriter(), host, optimize).transform(response);
    }

    if (request.headers.has(MEASURE_HEADER)) {
      // The page lists itself as an image. Measuring again would never end, and this copy shouldn't be cached.
      const rewritten = rewriteImages(createRewriter(), host, optimize).transform(response);

      rewritten.headers.set('cache-control', 'no-store');
      return rewritten;
    }

    const hosts = [host, ...getZoneHosts(normalizeZones(options))];

    return rewriteImages(createRewriter(), host, optimize, createMeasurer(hosts)).transform(response);
  };
}

/**
 * The hostname visitors use, the one a site writes into its absolute URLs. In a middleware, `request.url` points at
 * the Pull Zone's origin, so it's only in the `Host` header.
 */
function visitorHost(request: Request): string {
  return request.headers.get('host') ?? new URL(request.url).host;
}

/**
 * A relative path keeps its path, so the browser resolves it against the page and its `<base href>` as it always
 * has. The middleware can't do that itself: `request.url` is the origin's path, which on Bunny Storage starts with
 * the storage zone's own folders.
 */
function relativeUrl(src: string, size: HtmlImageSize, params: BunnyParams = {}): string {
  const source = new URL(src, RELATIVE_BASE);
  const url = buildBunnyUrl(source, mergeParams(getDefaultParams(params, source), getResizeParams(size)));

  // A space would end the URL in a `srcset`. Browsers ignore the whitespace around a `src`, and tabs and newlines in it.
  const path = src
    .split(/[?#]/, 1)[0]
    .trim()
    .replace(/[\t\n\r]/g, '')
    .replaceAll(' ', '%20');

  return `${path}${url.slice(source.origin.length + source.pathname.length)}`;
}

function rewriteImages(
  rewriter: Rewriter,
  host: string,
  optimize: Optimize,
  measure?: ReturnType<typeof createMeasurer>,
): Rewriter {
  let base: URL | undefined;
  let pictures = 0;

  return rewriter
    .on('base', {
      element(element) {
        const href = element.getAttribute('href');

        // Browsers use the first <base> with an href, so a <base target> before it doesn't count.
        if (href !== null) {
          base ??= resolve(decodeEntities(href), new URL(`https://${host}/`));
        }
      },
    })
    .on('picture', {
      element(element) {
        pictures++;
        element.onEndTag(() => {
          pictures--;
        });
      },
    })
    .on('img', {
      element(element) {
        if (element.hasAttribute(IGNORE_ATTRIBUTE)) {
          element.removeAttribute(IGNORE_ATTRIBUTE);
          return;
        }

        // A <picture>'s sources already choose the image, so its <img> fallback is left alone.
        if (pictures > 0) {
          return;
        }

        const src = element.getAttribute('src');
        let unsized = false;
        const image: HtmlImage = {
          src: toSource(src, base, host),
          srcset: element.getAttribute('srcset') ?? undefined,
          sizes: element.getAttribute('sizes') ?? undefined,
          width: element.getAttribute('width') ?? undefined,
          height: element.getAttribute('height') ?? undefined,
          // Only called for images that need it. The size can't be read in time, so they're optimized again with it.
          original: () => {
            unsized = true;
            return undefined;
          },
        };
        const attributes = optimize(image);

        if (!attributes) {
          return;
        }

        const url = unsized && measure ? toImageUrl(attributes.src, base, host) : undefined;

        if (!measure || !url) {
          setAttributes(element, src, attributes);
          return;
        }

        return measure(url).then((size) => {
          setAttributes(element, src, (size && optimize({ ...image, original: () => size })) || attributes);
        });
      },
    });
}

function setAttributes(element: RewriterElement, src: string | null, attributes: HtmlImageAttributes): void {
  // Setting an attribute rewrites the whole tag, so an image that keeps its URL, like an SVG, isn't touched.
  if (attributes.src !== src) {
    element.setAttribute('src', attributes.src);
  }

  if (attributes.srcset) {
    element.setAttribute('srcset', attributes.srcset);
  }

  if (attributes.sizes) {
    element.setAttribute('sizes', attributes.sizes);
  }
}

/**
 * The image's URL as written. A `<base href>` on another host moves root and relative paths there, so they're
 * resolved against it and optimized only when that host is a Pull Zone in `remoteZones`.
 */
function toSource(src: string | null, base: URL | undefined, host: string): string | undefined {
  if (src === null) {
    return undefined;
  }

  const decoded = decodeEntities(src);

  if (base && base.host !== host && (isRelativePath(decoded) || isRootRelative(decoded))) {
    return resolve(decoded, base)?.href ?? decoded;
  }

  return decoded;
}

/**
 * Where to read an image from, without its parameters. A relative path needs a `<base href>`, since only the browser
 * knows the page's path.
 */
function toImageUrl(src: string, base: URL | undefined, host: string): string | undefined {
  if (isRelativePath(src) && !base) {
    return undefined;
  }

  return resolve(src.split(/[?#]/, 1)[0], base ?? new URL(`https://${host}/`))?.href;
}

function resolve(href: string, base: URL): URL | undefined {
  try {
    return new URL(href, base);
  } catch {
    return undefined;
  }
}

/**
 * Only a whole HTML page is rewritten. `HTMLRewriter` can't transform an error response, and a 206 is one slice of a
 * page, from a Pull Zone with cache slicing on, which the Pull Zone reassembles at the origin's byte ranges.
 */
function isHtml(response: Response): boolean {
  return (
    response.status === 200 &&
    response.body !== null &&
    /^text\/html\b/i.test(response.headers.get('content-type')?.trim() ?? '')
  );
}

function createRewriter(): Rewriter {
  const { HTMLRewriter } = globalThis as { HTMLRewriter?: new () => Rewriter };

  if (!HTMLRewriter) {
    throw new Error('Bunny Optimizer: `HTMLRewriter` is not defined. This middleware runs in Bunny Edge Scripting.');
  }

  return new HTMLRewriter();
}
