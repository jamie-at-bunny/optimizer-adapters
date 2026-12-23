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
  type PlaceholderOptions,
  resolveAssetUrl,
  resolveSourceUrl,
} from '@bunny.net/optimizer-core';
import type { ExternalImageService, ImageTransform } from 'astro';
import { baseService } from 'astro/assets';
import { isESMImportedImage } from 'astro/assets/utils';

import { getPlaceholderStyle } from './placeholder.js';
import type { BunnyPlaceholderProp, BunnyServiceConfig } from './types.js';

type BunnyImageTransform = ImageTransform & { bunny?: BunnyParams; bunnyPlaceholder?: BunnyPlaceholderProp };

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

  // Every Astro version we support awaits getHTMLAttributes.
  async getHTMLAttributes(options: BunnyImageTransform, imageConfig, logger) {
    const { bunny, bunnyPlaceholder, ...rest } = options;
    const attributes = base.getHTMLAttributes(rest, imageConfig, logger) as Record<string, unknown>;
    const placeholder = bunnyPlaceholder
      ? await getPlaceholder(options, attributes, imageConfig.service.config, bunnyPlaceholder)
      : undefined;

    return placeholder ? { ...attributes, style: withStyle(attributes.style, placeholder) } : attributes;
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

    return buildBunnyUrl(source, getImageParams(options, config, source));
  },
};

// Astro 7 makes a remote image's format, from `inferSize`, its output format. Bunny chooses between WebP and the
// original format when the URL doesn't name one, so it's dropped. SVGs keep theirs, so they're served as they are. Astro 5's
// base service has no `getRemoteSize`, and Astro 5 never calls one.
if (baseService.getRemoteSize) {
  service.getRemoteSize = async (url, imageConfig, logger) => {
    const size = await base.getRemoteSize(url, imageConfig, logger);

    return size.format === 'svg' ? size : { ...size, format: undefined as unknown as typeof size.format };
  };
}

export default service;

function getImageParams(options: BunnyImageTransform, config: BunnyServiceConfig, source: URL): BunnyParams {
  const original = isESMImportedImage(options.src) ? options.src : undefined;
  const imageParams = { ...getResizeParams(options, original), ...getEncodeParams(options.format, options.quality) };
  const defaults = getDefaultParams(config.params, source, imageParams);

  return mergeParams(imageParams, defaults, options.bunny);
}

/** A placeholder from the image's own crop and parameters, for images on a Pull Zone. */
function getPlaceholder(
  options: BunnyImageTransform,
  attributes: Record<string, unknown>,
  config: BunnyServiceConfig,
  prop: BunnyPlaceholderProp,
): Promise<Record<string, string> | undefined> | undefined {
  const source = resolveImageSource(options.src, config);

  if (!source || options.format === 'svg' || isSvg(options.src)) {
    return undefined;
  }

  const placeholderOptions: PlaceholderOptions =
    typeof prop === 'string' ? { type: prop } : typeof prop === 'object' ? prop : {};
  const original = isESMImportedImage(options.src) ? options.src : undefined;

  return getPlaceholderStyle(
    {
      source,
      params: getImageParams(options, config, source),
      file: original && (original as { fsPath?: string }).fsPath,
      width: Number(attributes.width),
      height: Number(attributes.height),
      original,
      fit: options.fit,
      position: options.position,
    },
    placeholderOptions,
  );
}

/** Adds declarations to a `style` attribute, given as a string or an object like Astro accepts. */
function withStyle(style: unknown, declarations: Record<string, string>): string | Record<string, unknown> {
  if (style && typeof style === 'object') {
    return { ...style, ...declarations };
  }

  const css = Object.entries(declarations)
    .map(([property, value]) => `${property}:${value}`)
    .join(';');
  const existing = typeof style === 'string' ? style.trim().replace(/;$/, '') : '';

  return existing ? `${existing};${css}` : css;
}

function resolveImageSource(src: ImageTransform['src'], config: BunnyServiceConfig): URL | undefined {
  return typeof src === 'string' ? resolveSourceUrl(src, config) : resolveAssetUrl(src.src, config);
}

/**
 * Astro gives every image without a format its default, WebP. Bunny chooses between WebP and the original
 * format for each browser when the URL doesn't name one, so the default is dropped.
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
