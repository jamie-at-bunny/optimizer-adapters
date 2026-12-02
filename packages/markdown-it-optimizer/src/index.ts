import { createHtmlImageOptimizer, type HtmlImageOptions, type HtmlImageSize } from '@bunny.net/optimizer-core';

export interface MarkdownItBunnyOptimizerOptions extends HtmlImageOptions {
  /**
   * Turns relative paths like `./team.jpg` into imports for the Vite plugin from
   * `@bunny.net/markdown-it-optimizer/vitepress`, which serves them through Bunny. Set by `bunnyOptimizer()` there.
   */
  relativeImports?: boolean;
}

/** Marks the image imports the Vite plugin serves through Bunny. */
export const RELATIVE_IMPORT_QUERY = 'bunny-optimizer';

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

/** Marks a markdown-it instance the plugin is on, so using it twice doesn't wrap the image rule twice. */
const INSTALLED = Symbol.for('@bunny.net/markdown-it-optimizer');

/** Serves Markdown images through Bunny Optimizer, with a `srcset` for each. */
export default function markdownItBunnyOptimizer(md: MarkdownIt, options: MarkdownItBunnyOptimizerOptions = {}): void {
  const marked = md as MarkdownIt & { [INSTALLED]?: true };

  if (marked[INSTALLED]) {
    return;
  }

  marked[INSTALLED] = true;
  const optimize = createHtmlImageOptimizer(options, {
    relativeUrl: options.relativeImports ? toRelativeImport : undefined,
  });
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

/**
 * `team.jpg?blur=5` at 640 wide becomes `./team.jpg?bunny-optimizer&width=640&blur=5`. Vue only bundles `srcset`
 * URLs that start with `.`, so bare paths get the `./` VitePress gives their `src`.
 */
function toRelativeImport(src: string, { width, height }: HtmlImageSize): string {
  const [path, query] = src.split('#', 1)[0].split('?', 2);
  const size = `width=${Math.round(width)}${height ? `&height=${Math.round(height)}` : ''}`;

  return `${path.startsWith('.') ? '' : './'}${path}?${RELATIVE_IMPORT_QUERY}&${size}${query ? `&${query}` : ''}`;
}

function attr(token: ImageToken, name: string): string | undefined {
  return token.attrGet(name) ?? undefined;
}
