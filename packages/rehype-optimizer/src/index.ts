import { createHtmlImageOptimizer, type HtmlImageOptions } from '@bunny.net/optimizer-core';
import type { Element, Parents, Root } from 'hast';

export type RehypeBunnyOptimizerOptions = HtmlImageOptions;

/** Serves `<img>` elements through Bunny Optimizer, with a `srcset` for each. */
export default function rehypeBunnyOptimizer(options: RehypeBunnyOptimizerOptions = {}) {
  const optimize = createHtmlImageOptimizer(options);

  return (tree: Root) => {
    walk(tree, (img) => {
      const { src, srcSet, sizes, width, height } = img.properties;
      const attributes = optimize({ src, srcset: srcSet, sizes, width, height });

      if (attributes) {
        img.properties.src = attributes.src;
        img.properties.srcSet = attributes.srcset;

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
