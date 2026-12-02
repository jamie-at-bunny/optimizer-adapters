import {
  type BunnyParams,
  buildBunnyUrl,
  getDefaultParams,
  getEncodeParams,
  getResizeParams,
  isSupportedFit,
  isSupportedFormat,
  isSvg as isSvgPath,
  mergeParams,
  resolveAssetUrl,
  resolveSourceUrl,
} from '@bunny.net/optimizer-core';
import type { ExternalImageService, ImageTransform } from 'astro';
import { baseService } from 'astro/assets';
import { isESMImportedImage } from 'astro/assets/utils';

import type { BunnyServiceConfig } from './types.js';

type BunnyImageTransform = ImageTransform & { bunny?: BunnyParams };

type Logger = Parameters<ExternalImageService['getURL']>[2];

const base = baseService as Required<typeof baseService>;

const warned = new Set<string>();
/** Warnings name the image's `fit` or `format`, which on-demand pages could take from requests, so keep a bounded set. */
const MAX_WARNINGS = 50;

const service: ExternalImageService<BunnyServiceConfig> = {
  validateOptions(options, imageConfig, logger) {
    const format = options.format ?? (isSvg(options.src) ? undefined : imageConfig.service.config.params.format);
    const validated = base.validateOptions(format ? { ...options, format } : options, imageConfig, logger);

    if (format) {
      return validated;
    }

    return validated instanceof Promise ? validated.then(withoutDefaultFormat) : withoutDefaultFormat(validated);
  },
  getSrcSet: base.getSrcSet,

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
    const imageParams = { ...getResizeParams(options, original), ...getEncodeParams(options.format, options.quality) };
    const defaults = getDefaultParams(config.params, source, imageParams);

    return buildBunnyUrl(source, mergeParams(imageParams, defaults, options.bunny));
  },
};

// Astro 7 makes a remote image's format, from `inferSize`, its output format. Bunny serves the best format each browser
// accepts when the URL doesn't name one, so it's dropped. SVGs keep theirs, so they're served as they are. Astro 5's
// base service has no `getRemoteSize`, and Astro 5 never calls one.
if (baseService.getRemoteSize) {
  service.getRemoteSize = async (url, imageConfig, logger) => {
    const size = await base.getRemoteSize(url, imageConfig, logger);

    return size.format === 'svg' ? size : { ...size, format: undefined as unknown as typeof size.format };
  };
}

export default service;

function resolveImageSource(src: ImageTransform['src'], config: BunnyServiceConfig): URL | undefined {
  return typeof src === 'string' ? resolveSourceUrl(src, config) : resolveAssetUrl(src.src, config);
}

/**
 * Astro gives every image without a format its default, WebP. Bunny serves the best format each browser accepts
 * when the URL doesn't name one, so the default is dropped.
 */
function withoutDefaultFormat(options: ImageTransform): ImageTransform {
  if (options.format === 'svg') {
    return options;
  }

  const { format: _default, ...rest } = options;

  return rest;
}

function isSvg(src: ImageTransform['src']): boolean {
  if (typeof src !== 'string') {
    return src.format === 'svg';
  }

  return isSvgPath(src);
}

function warnOnce(logger: Logger | undefined, message: string): void {
  if (!warned.has(message) && warned.size < MAX_WARNINGS) {
    warned.add(message);
    logger?.warn(message);
  }
}
