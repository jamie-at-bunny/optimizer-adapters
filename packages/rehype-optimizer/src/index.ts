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

function walk(parent: Parents, visit: (img: Element) => void): void {
  for (const node of parent.children) {
    if (node.type !== 'element') {
      continue;
    }

    if (node.tagName === 'img' && !(parent.type === 'element' && parent.tagName === 'picture')) {
      visit(node);
    }

    walk(node.tagName === 'template' && node.content ? node.content : node, visit);
  }
}
