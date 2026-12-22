import { statSync } from 'node:fs';
import { dirname, resolve } from 'node:path';

import {
  createHtmlImageOptimizer,
  DEFAULT_HTML_WIDTHS,
  fitWidths,
  getServedSize,
  type HtmlImageOptions,
  type HtmlImageSize,
  isPercentage,
  isRootRelative,
  isSvg,
  limitSizes,
  normalizeWidths,
  parseSize,
  toImageImport,
} from '@bunny.net/optimizer-core';
import { readImageSize } from '@bunny.net/optimizer-core/image-file';
import { parse } from 'acorn';
import type { Element, Nodes, Root } from 'hast';
import { imageSize } from 'image-size';
import type {
  MdxJsxAttribute,
  MdxJsxAttributeValueExpression,
  MdxJsxFlowElementHast,
  MdxJsxTextElementHast,
} from 'mdast-util-mdx-jsx';

type JsxElement = MdxJsxFlowElementHast | MdxJsxTextElementHast;

/** The parts of a unified `VFile` the plugin uses. */
export interface MarkdownFile {
  path?: string;
}

export type RehypeBunnyOptimizer = () => (tree: Root, file: MarkdownFile) => void;

const DEFAULT_SIZES = '100vw';
const DENSITIES = [1, 2];

/** `require("…").default`, as Docusaurus writes it for Markdown images, with an optional `+ '#hash'` after it. */
const REQUIRE = /^require\((["'])(.+?)\1\)\.default(.*)$/s;

/** Docusaurus's url-loader inlines images up to this size as data URLs, which every width would repeat. */
const URL_LOADER_LIMIT = Number(process.env.WEBPACK_URL_LOADER_LIMIT ?? 10_000);

/**
 * A rehype plugin for Docusaurus's MDX. Markdown images, which Docusaurus bundles with `require()`, get a `srcset` of
 * imports the plugin's loader turns into Bunny URLs. Images with a literal `src` are rewritten like in
 * `@bunny.net/rehype-optimizer`. `docusaurus start` leaves local images alone, since Bunny can't reach your machine.
 */
export function createRehypePlugin(options: HtmlImageOptions = {}): RehypeBunnyOptimizer {
  const optimize = createHtmlImageOptimizer(options);
  const widths = normalizeWidths(options.widths ?? DEFAULT_HTML_WIDTHS);
  const sizes = options.sizes ?? DEFAULT_SIZES;
  const params = options.params ?? {};

  return () => (tree, file) => {
    const dev = process.env.NODE_ENV === 'development';

    walk(tree, false, (img) => (img.type === 'element' ? rewriteElement(img, dev) : rewriteJsx(img, file.path, dev)));
  };

  function rewriteElement(img: Element, dev: boolean): void {
    const { src, srcSet, sizes: imageSizes, width, height } = img.properties;

    if (dev && typeof src === 'string' && isRootRelative(src)) {
      return;
    }

    const attributes = optimize({ src, srcset: srcSet, sizes: imageSizes, width, height });

    if (attributes) {
      img.properties.src = attributes.src;

      if (attributes.srcset) {
        img.properties.srcSet = attributes.srcset;
      }

      if (attributes.sizes) {
        img.properties.sizes = attributes.sizes;
      }
    }
  }

  function rewriteJsx(img: JsxElement, path: string | undefined, dev: boolean): void {
    const src = getAttribute(img, 'src')?.value;

    if (!src || getAttribute(img, 'srcSet') || getAttribute(img, 'srcset')) {
      return;
    }

    if (typeof src === 'string') {
      rewriteLiteral(img, src, dev);
    } else if (!dev) {
      rewriteRequire(img, src.value, path);
    }
  }

  function rewriteLiteral(img: JsxElement, src: string, dev: boolean): void {
    if (dev && isRootRelative(src)) {
      return;
    }

    const attributes = optimize({
      src,
      sizes: getAttribute(img, 'sizes') ? (getLiteral(img, 'sizes') ?? '') : undefined,
      width: getLiteral(img, 'width'),
      height: getLiteral(img, 'height'),
    });

    if (attributes) {
      setAttribute(img, 'src', attributes.src);
      setAttribute(img, 'srcSet', attributes.srcset);
      setAttribute(img, 'sizes', attributes.sizes);
    }
  }

  function rewriteRequire(img: JsxElement, code: string, path: string | undefined): void {
    const match = REQUIRE.exec(code);

    if (!match) {
      return;
    }

    const [, quote, request, hash] = match;
    const loaders = request.slice(0, request.lastIndexOf('!') + 1);
    const file = request.slice(loaders.length);

    if (isSvg(file) || isInlined(file, path)) {
      return;
    }

    const url = (size: HtmlImageSize) => `require(${quote}${loaders}${toImageImport(file, size)}${quote}).default`;
    const width = parseSize(getLiteral(img, 'width'));
    const height = parseSize(getLiteral(img, 'height'));
    const percentage = isPercentage(getLiteral(img, 'width'));
    // Docusaurus's own requires start with its inline loaders, and their `width` and `height` are the image's size.
    const markdownImage = loaders.startsWith('!');
    let candidates: [string, string][];

    if (width && !markdownImage) {
      candidates = DENSITIES.map((density) => [
        url({ width: width * density, height: height && height * density }),
        `${density}x`,
      ]);
    } else {
      // An image nothing else sizes is shown at the size its `srcset` labels claim, so they can't be larger than it is.
      const original =
        width ?? getServedSize(file, params, () => readImageSize(getSourceFile(file, path) ?? '', imageSize))?.width;

      if (!percentage && !original) {
        setAttribute(img, 'src', expression(`${url({ width: widths[widths.length - 1] })}${hash}`));
        return;
      }

      let fitting = original ? fitWidths(widths, original) : widths;

      if (markdownImage && width) {
        fitting = [...widths.filter((candidate) => candidate < width), width];
      }

      candidates = fitting.map((candidate) => [url({ width: candidate }), `${candidate}w`]);

      const own = getAttribute(img, 'sizes') ? getLiteral(img, 'sizes') : sizes;

      // Docusaurus writes `width` and `height` on its own images, which already keep them at their size.
      if (own !== undefined) {
        setAttribute(img, 'sizes', original && !markdownImage ? limitSizes(own, original) : own);
      }
    }

    const [src] = candidates[markdownImage || !width ? candidates.length - 1 : 0];
    const srcSet = candidates.map(([candidate, descriptor]) => `${candidate} + ${JSON.stringify(` ${descriptor}`)}`);

    setAttribute(img, 'src', expression(`${src}${hash}`));
    setAttribute(img, 'srcSet', expression(`[${srcSet.join(', ')}].join(", ")`));
  }
}

function walk(node: Nodes, insidePicture: boolean, visit: (img: Element | JsxElement) => void): void {
  if (!('children' in node)) {
    return;
  }

  for (const child of node.children) {
    const name = child.type === 'element' ? child.tagName : isJsx(child) ? child.name : undefined;

    if (name === 'img' && !insidePicture) {
      visit(child as Element | JsxElement);
    }

    walk(child, insidePicture || name === 'picture', visit);
  }
}

function isJsx(node: Nodes): node is JsxElement {
  return node.type === 'mdxJsxFlowElement' || node.type === 'mdxJsxTextElement';
}

function getAttribute(img: JsxElement, name: string): MdxJsxAttribute | undefined {
  return img.attributes.find(
    (attribute): attribute is MdxJsxAttribute => attribute.type === 'mdxJsxAttribute' && attribute.name === name,
  );
}

/** An attribute's value when it's a string, like `width="400"`, or a literal in braces, like `width={400}`. */
function getLiteral(img: JsxElement, name: string): string | undefined {
  const value = getAttribute(img, name)?.value;

  if (typeof value === 'string') {
    return value;
  }

  const literal = value?.value.trim().match(/^(?:"([^"]*)"|'([^']*)'|(\d+(?:\.\d+)?))$/);

  return literal ? (literal[1] ?? literal[2] ?? literal[3]) : undefined;
}

function setAttribute(img: JsxElement, name: string, value: MdxJsxAttribute['value'] | undefined): void {
  if (value === undefined) {
    return;
  }

  const attribute = getAttribute(img, name);

  if (attribute) {
    attribute.value = value;
  } else {
    img.attributes.push({ type: 'mdxJsxAttribute', name, value });
  }
}

/** MDX compiles an expression attribute from its estree, so the code is parsed rather than passed as a string. */
function expression(code: string): MdxJsxAttributeValueExpression {
  const estree = parse(code, { ecmaVersion: 'latest', sourceType: 'module' });

  return {
    type: 'mdxJsxAttributeValueExpression',
    value: code,
    data: { estree } as MdxJsxAttributeValueExpression['data'],
  };
}

/** The file a relative import points at, or `undefined` for one Docusaurus resolves itself, like `@site/…`. */
function getSourceFile(file: string, path: string | undefined): string | undefined {
  return path && resolve(dirname(path), file.split('?', 1)[0]);
}

/** Whether url-loader inlines the image as a data URL, which is the same at every width. */
function isInlined(file: string, path: string | undefined): boolean {
  const source = getSourceFile(file, path);

  if (!source) {
    return false;
  }

  try {
    return statSync(source).size <= URL_LOADER_LIMIT;
  } catch {
    return false;
  }
}
