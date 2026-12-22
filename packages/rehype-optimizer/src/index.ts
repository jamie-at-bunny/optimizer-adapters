import { createHtmlImageOptimizer, type HtmlImageOptions, isRootRelative } from '@bunny.net/optimizer-core';
import { readImageSize, resolveImageFile } from '@bunny.net/optimizer-core/image-file';
import type { Element, Parents, Root } from 'hast';
import { imageSize } from 'image-size';

export interface RehypeBunnyOptimizerOptions extends HtmlImageOptions {
  /**
   * The folder your site serves from its root, relative to the working directory. The plugin reads the size of root
   * paths like `/team.jpg` from it, to give them a `srcset`. Defaults to `public`.
   */
  publicDir?: string;
}

/** Serves `<img>` elements through Bunny Optimizer, with a `srcset` for each. */
export default function rehypeBunnyOptimizer(options: RehypeBunnyOptimizerOptions = {}) {
  const { publicDir = 'public', ...imageOptions } = options;
  const optimize = createHtmlImageOptimizer(imageOptions);

  function getOriginalSize(src: unknown) {
    const file = typeof src === 'string' && isRootRelative(src) ? resolveImageFile(publicDir, src) : undefined;

    return file ? readImageSize(file, imageSize) : undefined;
  }

  return (tree: Root) => {
    walk(tree, (img) => {
      const { src, srcSet, sizes, width, height } = img.properties;
      const attributes = optimize({
        src,
        srcset: srcSet,
        sizes,
        width,
        height,
        original: () => getOriginalSize(src),
      });

      if (attributes) {
        img.properties.src = attributes.src;

        if (attributes.srcset) {
          img.properties.srcSet = attributes.srcset;
        }

        if (attributes.sizes) {
          img.properties.sizes = attributes.sizes;
        }
      }
    });
  };
}

/** Visits every `<img>` outside a `<picture>`, including those inside MDX components. */
function walk(parent: Parents, visit: (img: Element) => void, insidePicture = false): void {
  for (const node of parent.children) {
    if (!('children' in node)) {
      continue;
    }

    // MDX's JSX elements have a `name` rather than a `tagName`.
    const name = node.type === 'element' ? node.tagName : (node as { name?: string | null }).name;

    if (node.type === 'element' && name === 'img' && !insidePicture) {
      visit(node);
    }

    const children = node.type === 'element' && name === 'template' && node.content ? node.content : node;

    walk(children, visit, insidePicture || name === 'picture');
  }
}
