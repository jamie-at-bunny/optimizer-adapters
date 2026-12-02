import {
  buildBunnyUrl,
  createHtmlImageOptimizer,
  getResizeParams,
  type HtmlImageAttributes,
  type HtmlImageOptions,
  mergeParams,
  normalizeZones,
  resolveSourceUrl,
  SIZE_PARAMS,
  withoutParams,
} from '@bunny.net/optimizer-core';
import posthtml, { type Node } from 'posthtml';

export type EleventyBunnyOptimizerOptions = HtmlImageOptions;

/** Add this attribute to an `<img>` to leave it as it is. It's removed from the output. */
export const IGNORE_ATTRIBUTE = 'bunny:ignore';

const TRANSFORM_NAME = '@bunny.net/eleventy-optimizer';

interface TransformContext {
  page?: { url?: string | false; outputPath?: string | false };
}

/** The parts of Eleventy's config the plugin uses. */
interface EleventyConfig {
  pathPrefix?: string;
  addTransform(name: string, transform: (this: TransformContext, content: string) => unknown): void;
  addFilter(name: string, filter: (src: string, width?: number, height?: number) => string): void;
}

type ImageNode = Node & { attrs?: Record<string, string | boolean | undefined> };

/** Serves every `<img>` in Eleventy's HTML output through Bunny Optimizer, and adds a `bunnyUrl` filter. */
export default function eleventyBunnyOptimizer(
  eleventyConfig: EleventyConfig,
  options: EleventyBunnyOptimizerOptions = {},
): void {
  const optimize = createHtmlImageOptimizer(options);
  const zones = normalizeZones(options);
  const params = options.params ?? {};

  // A transform rather than an `htmlTransformer` plugin: those run before the HTML <base> plugin's URL rewrites, so
  // images would be resolved without `pathPrefix`. Transforms added here run after it.
  eleventyConfig.addTransform(TRANSFORM_NAME, async function (content) {
    const outputPath = this.page?.outputPath;

    if (typeof outputPath !== 'string' || !outputPath.endsWith('.html')) {
      return content;
    }

    const pageUrl = joinPathPrefix(eleventyConfig.pathPrefix, this.page?.url);
    const dev = isDev();
    const result = await posthtml([
      (tree) => {
        walk(tree, false, (img) => rewrite(img, pageUrl, dev, optimize));
        return tree;
      },
    ]).process(content);

    return result.html;
  });

  eleventyConfig.addFilter('bunnyUrl', (src, width, height) => {
    const local = isLocal(src);
    const path = local ? withPathPrefix(src, eleventyConfig.pathPrefix) : src;

    if (local && isDev()) {
      return path;
    }

    const source = resolveSourceUrl(path, zones);

    if (!source) {
      return src;
    }

    if (source.pathname.toLowerCase().endsWith('.svg')) {
      return buildBunnyUrl(source, {});
    }

    const defaults = withoutParams(params, [...source.searchParams.keys(), ...SIZE_PARAMS]);

    return buildBunnyUrl(source, mergeParams(defaults, getResizeParams({ width, height })));
  });
}

function walk(nodes: Node[] | Node, insidePicture: boolean, visit: (img: ImageNode) => void): void {
  for (const node of Array.isArray(nodes) ? nodes : [nodes]) {
    if (typeof node !== 'object' || node === null || !('tag' in node)) {
      continue;
    }

    if (node.tag === 'img' && !insidePicture) {
      visit(node as ImageNode);
    }

    if (Array.isArray(node.content)) {
      walk(node.content as Node[], insidePicture || node.tag === 'picture', visit);
    }
  }
}

function rewrite(
  img: ImageNode,
  pageUrl: string,
  dev: boolean,
  optimize: (image: Parameters<ReturnType<typeof createHtmlImageOptimizer>>[0]) => HtmlImageAttributes | undefined,
): void {
  const attrs = img.attrs ?? {};

  if (IGNORE_ATTRIBUTE in attrs) {
    delete attrs[IGNORE_ATTRIBUTE];
    return;
  }

  const src = typeof attrs.src === 'string' ? fromPage(attrs.src.replaceAll('&amp;', '&'), pageUrl) : undefined;

  if (dev && src !== undefined && isLocal(src)) {
    return;
  }

  const attributes = optimize({
    src,
    srcset: attrs.srcset,
    sizes: attrs.sizes,
    width: attrs.width,
    height: attrs.height,
  });

  if (!attributes) {
    return;
  }

  img.attrs = {
    ...attrs,
    src: attributes.src,
    ...(attributes.srcset && { srcset: attributes.srcset }),
    ...(attributes.sizes && { sizes: attributes.sizes }),
  };
}

/** Resolves a relative image path against the page's URL, so it can be served from the Pull Zone. */
function fromPage(src: string, pageUrl: string): string {
  if (!src || src.startsWith('/') || src.startsWith('#') || /^[a-z][a-z\d+.-]*:/i.test(src)) {
    return src;
  }

  const url = new URL(src, `https://page.invalid${pageUrl}`);

  return `${url.pathname}${url.search}${url.hash}`;
}

function joinPathPrefix(pathPrefix = '/', url: string | false | undefined): string {
  const path = typeof url === 'string' ? url : '/';

  return `${pathPrefix.replace(/\/+$/, '')}${path}`;
}

/**
 * Adds `pathPrefix` to a root path from the `bunnyUrl` filter, which the HTML <base> plugin doesn't see once it's a
 * Pull Zone URL. Paths that already went through Eleventy's `url` filter keep the prefix they have.
 */
function withPathPrefix(src: string, pathPrefix = '/'): string {
  const prefix = pathPrefix.replace(/\/+$/, '');

  return prefix && !src.startsWith(`${prefix}/`) ? `${prefix}${src}` : src;
}

/** `eleventy --serve` and `--watch` serve local images as they are, since Bunny can't reach your machine. */
function isDev(): boolean {
  const mode = process.env.ELEVENTY_RUN_MODE;

  return mode === 'serve' || mode === 'watch';
}

function isLocal(src: string): boolean {
  return src.startsWith('/') && !src.startsWith('//');
}
