import { createHtmlImageOptimizer, type HtmlImageOptions } from '@bunny.net/optimizer-core';

export type MarkdownItBunnyOptimizerOptions = HtmlImageOptions;

/** The parts of a markdown-it `Token` the plugin uses, so it works with markdown-it 13 to 15. */
interface ImageToken {
  attrGet(name: string): string | null;
  attrSet(name: string, value: string): void;
}

// biome-ignore lint/suspicious/noExplicitAny: markdown-it's render rules differ between versions.
type RenderRule = (tokens: any[], index: number, options: any, env: any, self: any) => string;

interface MarkdownIt {
  renderer: { rules: { image?: RenderRule } };
}

/** Serves Markdown images through Bunny Optimizer, with a `srcset` for each. */
export default function markdownItBunnyOptimizer(md: MarkdownIt, options: MarkdownItBunnyOptimizerOptions = {}): void {
  const optimize = createHtmlImageOptimizer(options);
  const renderImage: RenderRule =
    md.renderer.rules.image ??
    ((tokens, index, renderOptions, _env, self) => self.renderToken(tokens, index, renderOptions));

  md.renderer.rules.image = (tokens, index, renderOptions, env, self) => {
    const token: ImageToken = tokens[index];
    const sizes = attr(token, 'sizes');
    const attributes = optimize({
      src: attr(token, 'src'),
      srcset: attr(token, 'srcset'),
      sizes,
      width: attr(token, 'width'),
      height: attr(token, 'height'),
    });

    if (attributes) {
      token.attrSet('src', attributes.src);

      if (attributes.srcset) {
        token.attrSet('srcset', attributes.srcset);
      }

      if (attributes.sizes) {
        token.attrSet('sizes', attributes.sizes);
      }
    }

    return renderImage(tokens, index, renderOptions, env, self);
  };
}

function attr(token: ImageToken, name: string): string | undefined {
  return token.attrGet(name) ?? undefined;
}
