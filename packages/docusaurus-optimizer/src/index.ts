import { fileURLToPath } from 'node:url';

import { type HtmlImageOptions, IMAGE_IMPORT_QUERY, normalizeZones } from '@bunny.net/optimizer-core';

import type { BunnyLoaderOptions } from './loader.js';
import { createRehypePlugin, type RehypeBunnyOptimizer } from './rehype.js';

export type { BunnyFormat, BunnyGravity, BunnyParams, BunnyParamValue } from '@bunny.net/optimizer-core';
export type { MarkdownFile, RehypeBunnyOptimizer } from './rehype.js';

export type DocusaurusBunnyOptimizerOptions = HtmlImageOptions;

/** The webpack and Rspack rule the plugin adds, for images imported with `?bunny-optimizer`. */
export type BunnyLoaderRule = {
  test: RegExp;
  resourceQuery: RegExp;
  enforce: 'post';
  use: { loader: string; options: BunnyLoaderOptions }[];
};

/** The parts of a Docusaurus plugin this is, so it fits whichever Docusaurus 3 version you use. */
export interface BunnyDocusaurusPlugin {
  name: string;
  configureWebpack(): { module: { rules: BunnyLoaderRule[] } };
}

export interface DocusaurusBunnyOptimizer {
  /** Add to `plugins`. Its loader turns the images the rehype plugin marks into Bunny URLs. */
  plugin: () => BunnyDocusaurusPlugin;
  /** Add to `rehypePlugins` for docs, the blog and pages. */
  rehype: RehypeBunnyOptimizer;
}

const NAME = '@bunny.net/docusaurus-optimizer';

/**
 * Serves Docusaurus's Markdown and MDX images through Bunny Optimizer, including images Docusaurus bundles from relative
 * paths like `./team.jpg` and `/img/team.jpg`. Add `plugin` to `plugins` and `rehype` to each preset's `rehypePlugins`.
 */
export function bunnyOptimizer(options: DocusaurusBunnyOptimizerOptions = {}): DocusaurusBunnyOptimizer {
  const { domain } = normalizeZones(options);
  const rule: BunnyLoaderRule = {
    test: /\.(?:jpe?g|png|gif|webp|avif)$/i,
    resourceQuery: new RegExp(`[?&]${IMAGE_IMPORT_QUERY}(?:[&=]|$)`),
    enforce: 'post',
    use: [
      {
        loader: fileURLToPath(new URL('./loader.js', import.meta.url)),
        options: { origin: domain ? `https://${domain}` : '', params: options.params ?? {} },
      },
    ],
  };

  return {
    plugin: () => ({
      name: NAME,
      configureWebpack: () => ({ module: { rules: [rule] } }),
    }),
    rehype: createRehypePlugin(options),
  };
}
