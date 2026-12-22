import {
  buildBunnyUrl,
  createHtmlImageOptimizer,
  type Dimensions,
  decodeEntities,
  encodeAmpersands,
  getDefaultParams,
  getResizeParams,
  type HtmlImage,
  type HtmlImageAttributes,
  type HtmlImageOptions,
  isRelativePath,
  isRootRelative,
  isSvg,
  mergeParams,
  normalizeZones,
  parseSize,
  resolveSourceUrl,
  withBasePath,
} from '@bunny.net/optimizer-core';
import { readImageSize, resolveImageFile } from '@bunny.net/optimizer-core/image-file';
import { imageSize } from 'image-size';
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
  directories?: { input?: string; output?: string };
  passthroughCopies?: Record<string, { outputPath?: string | boolean }>;
  addTransform(name: string, transform: (this: TransformContext, content: string) => unknown): void;
  addFilter(name: string, filter: (src: string, width?: unknown, height?: unknown) => string): void;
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

  function getOriginalSize(src: string): Dimensions | undefined {
    for (const file of getSourceFiles(src, eleventyConfig)) {
      const size = readImageSize(file, imageSize);

      if (size) {
        return size;
      }
    }

    return undefined;
  }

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
        walk(tree, false, (img) => rewrite(img, pageUrl, dev, optimize, getOriginalSize));
        return tree;
      },
    ]).process(content);

    return result.html;
  });

  eleventyConfig.addFilter('bunnyUrl', (src, width, height) => {
    if (typeof src !== 'string') {
      return src;
    }

    // The HTML <base> plugin doesn't see a root path once it's a Pull Zone URL, so `pathPrefix` is added here.
    const local = isRootRelative(src);
    const path = local ? withBasePath(src, eleventyConfig.pathPrefix) : src;

    if (local && isDev()) {
      return path;
    }

    const source = resolveSourceUrl(path, zones);

    if (!source) {
      return src;
    }

    if (isSvg(source.pathname)) {
      return buildBunnyUrl(source, {});
    }

    const size = getResizeParams({ width: parseSize(width), height: parseSize(height) });

    return buildBunnyUrl(source, mergeParams(getDefaultParams(params, source), size));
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
  optimize: (image: HtmlImage) => HtmlImageAttributes | undefined,
  getOriginalSize: (src: string) => Dimensions | undefined,
): void {
  const attrs = img.attrs ?? {};

  if (IGNORE_ATTRIBUTE in attrs) {
    delete attrs[IGNORE_ATTRIBUTE];
    return;
  }

  const src = typeof attrs.src === 'string' ? fromPage(decodeEntities(attrs.src), pageUrl) : undefined;

  if (dev && src !== undefined && isRootRelative(src)) {
    return;
  }

  const attributes = optimize({
    src,
    srcset: attrs.srcset,
    sizes: attrs.sizes,
    width: attrs.width,
    height: attrs.height,
    original: () => (src === undefined ? undefined : getOriginalSize(src)),
  });

  if (!attributes) {
    return;
  }

  img.attrs = {
    ...attrs,
    // posthtml writes attributes as they are.
    src: encodeAmpersands(attributes.src),
    ...(attributes.srcset && { srcset: encodeAmpersands(attributes.srcset) }),
    ...(attributes.sizes && { sizes: attributes.sizes }),
  };
}

/**
 * The files a root path like `/img/team.jpg` could have been copied from, most likely first. Eleventy copies files
 * while it renders pages, so an image may not be in the output yet.
 */
function getSourceFiles(src: string, { pathPrefix, directories, passthroughCopies }: EleventyConfig): string[] {
  if (!isRootRelative(src)) {
    return [];
  }

  const prefix = joinPathPrefix(pathPrefix, '/');
  const path = src.startsWith(prefix) ? `/${src.slice(prefix.length)}` : src;
  const files: (string | undefined)[] = [];

  // `addPassthroughCopy({ 'src/public': '/' })` copies a file or folder somewhere else in the output.
  for (const [input, { outputPath }] of Object.entries(passthroughCopies ?? {})) {
    if (typeof outputPath !== 'string') {
      continue;
    }

    const target = `/${outputPath.replace(/^\.?\/+|^\.$|\/+$/g, '')}`;

    if (path.split(/[?#]/, 1)[0] === target) {
      files.push(input);
    } else if (path.startsWith(target === '/' ? target : `${target}/`)) {
      files.push(resolveImageFile(input, target === '/' ? path : path.slice(target.length)));
    }
  }

  // `addPassthroughCopy('src/img')` keeps the path, from the input folder or the project's.
  for (const directory of [directories?.input ?? '.', '.', directories?.output ?? '_site']) {
    files.push(resolveImageFile(directory, path));
  }

  return files.filter((file) => file !== undefined);
}

/** Resolves a relative image path against the page's URL, so it can be served from the Pull Zone. */
function fromPage(src: string, pageUrl: string): string {
  if (!isRelativePath(src)) {
    return src;
  }

  const url = new URL(src, `https://page.invalid${pageUrl}`);

  return `${url.pathname}${url.search}${url.hash}`;
}

function joinPathPrefix(pathPrefix = '/', url: string | false | undefined): string {
  const path = typeof url === 'string' ? url : '/';

  return `${pathPrefix.replace(/\/+$/, '')}${path}`;
}

/** `eleventy --serve` and `--watch` serve local images as they are, since Bunny can't reach your machine. */
function isDev(): boolean {
  const mode = process.env.ELEVENTY_RUN_MODE;

  return mode === 'serve' || mode === 'watch';
}
