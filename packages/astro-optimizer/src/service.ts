import {
  type BunnyParams,
  buildBunnyUrl,
  getResizeParams,
  isSupportedFit,
  isSupportedFormat,
  mergeParams,
  resolveAssetUrl,
  resolveSourceUrl,
  SIZE_PARAMS,
  withoutParams,
} from '@bunny.net/optimizer-core';
import type { ExternalImageService, ImageTransform } from 'astro';
import { baseService } from 'astro/assets';
import { isESMImportedImage } from 'astro/assets/utils';

import { getEncodeParams } from './transform.js';
import type { BunnyServiceConfig } from './types.js';

type BunnyImageTransform = ImageTransform & { bunny?: BunnyParams };

type Logger = Parameters<ExternalImageService['getURL']>[2];

const base = baseService as Required<typeof baseService>;

const warned = new Set<string>();
/** Warnings name the image's `fit` or `format`, which on-demand pages could take from requests, so keep a bounded set. */
const MAX_WARNINGS = 50;

const service: ExternalImageService<BunnyServiceConfig> = {
  validateOptions(options, imageConfig, logger) {
    // Astro gives every image without a format its default, which would always win over a global `params.format`.
    const format = options.format ?? (isSvg(options.src) ? undefined : imageConfig.service.config.params.format);

    return base.validateOptions(format ? { ...options, format } : options, imageConfig, logger);
  },
  getSrcSet: base.getSrcSet,
  getRemoteSize: base.getRemoteSize,

  getHTMLAttributes(options: BunnyImageTransform, imageConfig, logger) {
    const { bunny, ...rest } = options;

    return base.getHTMLAttributes(rest, imageConfig, logger);
  },

  getURL(options: BunnyImageTransform, imageConfig, logger) {
    const { config } = imageConfig.service;
    const source = resolveImageSource(options.src, config);

    if (!source) {
      return typeof options.src === 'string' ? options.src : options.src.src;
    }

    // Astro 5 only marks imported SVGs as `svg`, and gives remote ones its default format.
    if (options.format === 'svg' || isSvg(options.src)) {
      return buildBunnyUrl(source, {});
    }

    if (options.fit && !isSupportedFit(options.fit)) {
      warnOnce(logger, `Bunny Optimizer does not support fit="${options.fit}", falling back to "cover".`);
    }

    if (options.format && !isSupportedFormat(options.format)) {
      warnOnce(logger, `Bunny Optimizer cannot output format="${options.format}", serving the format Bunny picks.`);
    }

    const original = isESMImportedImage(options.src) ? options.src : undefined;
    const imageParams = { ...getResizeParams(options, original), ...getEncodeParams(options) };
    const defaults = withoutParams(config.params, [...Object.keys(imageParams), ...SIZE_PARAMS]);

    return buildBunnyUrl(source, mergeParams(imageParams, defaults, options.bunny));
  },
};

export default service;

function resolveImageSource(src: ImageTransform['src'], config: BunnyServiceConfig): URL | undefined {
  return typeof src === 'string' ? resolveSourceUrl(src, config) : resolveAssetUrl(src.src, config);
}

function isSvg(src: ImageTransform['src']): boolean {
  if (typeof src !== 'string') {
    return src.format === 'svg';
  }

  return new URL(src, 'https://site.invalid').pathname.toLowerCase().endsWith('.svg');
}

function warnOnce(logger: Logger | undefined, message: string): void {
  if (!warned.has(message) && warned.size < MAX_WARNINGS) {
    warned.add(message);
    logger?.warn(message);
  }
}
