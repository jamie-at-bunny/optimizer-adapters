import {
  type BunnyParams,
  buildBunnyUrl,
  createHtmlImageOptimizer,
  getDefaultParams,
  getResizeParams,
  type HtmlImage,
  type HtmlImageAttributes,
  type HtmlImageOptions,
  type HtmlImageSize,
  isRelativePath,
  isRootRelative,
  mergeParams,
} from '@bunny.net/optimizer-core';

export type EdgeScriptBunnyOptimizerOptions = HtmlImageOptions;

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
  on(selector: string, handlers: { element(element: RewriterElement): void }): Rewriter;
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
export function bunnyOptimizer(
  options: EdgeScriptBunnyOptimizerOptions = {},
): (context: OriginResponseContext) => Promise<Response> {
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

    return rewriteImages(createRewriter(), host, optimize).transform(response);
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

  return `${src.split(/[?#]/, 1)[0]}${url.slice(source.origin.length + source.pathname.length)}`;
}

function rewriteImages(rewriter: Rewriter, host: string, optimize: Optimize): Rewriter {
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
        const attributes = optimize({
          src: toSource(src, base, host),
          srcset: element.getAttribute('srcset') ?? undefined,
          sizes: element.getAttribute('sizes') ?? undefined,
          width: element.getAttribute('width') ?? undefined,
          height: element.getAttribute('height') ?? undefined,
        });

        if (!attributes) {
          return;
        }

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
      },
    });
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

const NAMED_ENTITIES: Record<string, string> = { amp: '&', quot: '"', apos: "'", lt: '<', gt: '>' };

/**
 * HTMLRewriter returns attribute values as written, with their entities. WordPress writes `&` in URLs as `&#038;`,
 * so numeric entities are decoded as well as the named ones a URL can hold.
 */
function decodeEntities(value: string): string {
  return value.replace(/&(?:#(\d+)|#x([\da-f]+)|(amp|quot|apos|lt|gt));/gi, (entity, decimal, hex, name) => {
    if (name) {
      return NAMED_ENTITIES[name.toLowerCase()] ?? entity;
    }

    const codePoint = decimal ? Number(decimal) : Number.parseInt(hex, 16);

    return codePoint > 0 && codePoint <= 0x10ffff ? String.fromCodePoint(codePoint) : entity;
  });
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
