import {
  createHtmlImageOptimizer,
  type Dimensions,
  type HtmlImageOptions,
  type HtmlImageSize,
  IMAGE_IMPORT_QUERY,
  isRelativePath,
  isRootRelative,
  toImageImport,
} from '@bunny.net/optimizer-core';
import { readImageSize, resolveImageFile } from '@bunny.net/optimizer-core/image-file';
import { imageSize } from 'image-size';

export interface MarkdownItBunnyOptimizerOptions extends HtmlImageOptions {
  /**
   * The folder your site serves from its root, relative to the working directory. The plugin reads the size of root
   * paths like `/team.jpg` from it, to give them a `srcset`. Defaults to `public`.
   */
  publicDir?: string;
  /**
   * Turns relative paths like `./team.jpg` into imports for the Vite plugin from
   * `@bunny.net/markdown-it-optimizer/vitepress`, which serves them through Bunny. Set by `bunnyOptimizer()` there.
   */
  relativeImports?: boolean;
  /**
   * Whether the bundler inlines a relative image as a data URL, which is the same at every width, so it's left alone.
   * `env` is markdown-it's. Set by `bunnyOptimizer()` in `@bunny.net/markdown-it-optimizer/vitepress`.
   */
  isInlined?: (src: string, env: unknown) => boolean;
  /**
   * Finds an image's original size, in place of looking in `publicDir`. `env` is markdown-it's. Set by
   * `bunnyOptimizer()` in `@bunny.net/markdown-it-optimizer/vitepress`.
   */
  getOriginalSize?: (src: string, env: unknown) => Dimensions | undefined;
}

/** Marks the image imports the Vite plugin serves through Bunny. */
export const RELATIVE_IMPORT_QUERY = IMAGE_IMPORT_QUERY;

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
  const { publicDir = 'public', getOriginalSize = (src) => readPublicImageSize(publicDir, src) } = options;
  const optimize = createHtmlImageOptimizer(options, {
    relativeUrl: options.relativeImports ? toRelativeImport : undefined,
  });
  const renderImage: RenderRule =
    md.renderer.rules.image ??
    ((tokens, index, renderOptions, _env, self) => self.renderToken(tokens, index, renderOptions));

  md.renderer.rules.image = (tokens, index, renderOptions, env, self) => {
    const token: ImageToken = tokens[index];
    const src = attr(token, 'src');

    if (src !== undefined && isRelativePath(src) && options.isInlined?.(src, env)) {
      return renderImage(tokens, index, renderOptions, env, self);
    }

    const attributes = optimize({
      src,
      srcset: attr(token, 'srcset'),
      sizes: attr(token, 'sizes'),
      width: attr(token, 'width'),
      height: attr(token, 'height'),
      original: () => (src === undefined ? undefined : getOriginalSize(src, env)),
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

/** The size of a root path like `/team.jpg`, read from the site's public folder. */
export function readPublicImageSize(publicDir: string, src: string): Dimensions | undefined {
  const file = isRootRelative(src) ? resolveImageFile(publicDir, src) : undefined;

  return file ? readImageSize(file, imageSize) : undefined;
}

/**
 * `team.jpg?blur=5` at 640 wide becomes `./team.jpg?bunny-optimizer&width=640&blur=5`. Vue only bundles `srcset`
 * URLs that start with `.`, so bare paths get the `./` VitePress gives their `src`.
 */
function toRelativeImport(src: string, size: HtmlImageSize): string {
  return `${src.startsWith('.') ? '' : './'}${toImageImport(src, size)}`;
}

function attr(token: ImageToken, name: string): string | undefined {
  return token.attrGet(name) ?? undefined;
}
