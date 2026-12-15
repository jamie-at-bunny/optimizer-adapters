import {
  type BunnyParams,
  CENTER,
  type Dimensions,
  fetchPlaceholderDataUrl,
  getPlaceholderUrl,
  isSupportedFit,
  type PlaceholderOptions,
  parsePosition,
} from '@bunny.net/optimizer-core';

import { getLocalPlaceholders } from './local-registry.js';

export interface PlaceholderImage {
  /** The image on the Pull Zone. */
  source: URL;
  /** The image's own Bunny parameters, so the placeholder keeps its crop and filters. */
  params: BunnyParams;
  /** The imported file, when Astro gives its path. */
  file?: string;
  /** The size of the `<img>`. */
  width: number;
  height: number;
  /** The original size, when known, to place a `contain` placeholder where the image will be. */
  original?: Dimensions;
  fit?: string;
  position?: string;
}

/** `getHTMLAttributes` runs once per `<source>` too, and on-demand pages run it on every request. */
const MAX_CACHED = 500;
const cache = new Map<string, Promise<string | undefined>>();

/**
 * Inline CSS for a placeholder behind an `<img>`, or `undefined` when there's none. The placeholder is drawn in an
 * SVG the size of the image and blurred the way Next.js blurs its own, so it lines up with the image that loads over it.
 */
export async function getPlaceholderStyle(
  image: PlaceholderImage,
  options: PlaceholderOptions,
): Promise<Record<string, string> | undefined> {
  if (!image.width || !image.height) {
    return undefined;
  }

  const dataUrl = await getPlaceholderDataUrl(image, options);

  if (!dataUrl) {
    return undefined;
  }

  return {
    'background-image': `url("${toSvgDataUrl(dataUrl, image, options.type === 'color')}")`,
    'background-size': '100% 100%',
    'background-repeat': 'no-repeat',
  };
}

/** From the imported file when the build can read it, otherwise from Bunny. */
function getPlaceholderDataUrl(image: PlaceholderImage, options: PlaceholderOptions): Promise<string | undefined> {
  const url = getPlaceholderUrl(image.source, image.params, options);
  const local = getLocalPlaceholders();
  const file = image.file ?? local?.findFile(image.source.pathname.split('/').pop() as string);
  const key = file ? `${file}|${url}` : url;
  const cached = cache.get(key);

  if (cached) {
    return cached;
  }

  const pending = (async () => {
    const rendered = file && local ? await local.render({ ...image, file }, options) : undefined;

    return rendered ?? fetchPlaceholderDataUrl(url);
  })();

  if (cache.size >= MAX_CACHED) {
    cache.delete(cache.keys().next().value as string);
  }

  cache.set(key, pending);

  return pending;
}

/**
 * Next.js's blur: a Gaussian blur whose edges stay opaque. The placeholder fills the `<img>`, or with `contain`, the
 * part the image will cover when the original size is known.
 */
function toSvgDataUrl(dataUrl: string, image: PlaceholderImage, color: boolean): string {
  const { width, height } = image;
  const box =
    isContain(image.fit) && image.original ? containBox(image, image.original) : { x: 0, y: 0, width, height };
  const filter = color
    ? ''
    : "<filter id='b' color-interpolation-filters='sRGB'><feGaussianBlur stdDeviation='20'/><feColorMatrix values='1 0 0 0 0 0 1 0 0 0 0 0 1 0 0 0 0 0 100 -1' result='s'/><feFlood x='0' y='0' width='100%' height='100%'/><feComposite operator='out' in='s'/><feComposite in2='SourceGraphic'/><feGaussianBlur stdDeviation='20'/></filter>";
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 ${width} ${height}'>${filter}<image x='${box.x}' y='${box.y}' width='${box.width}' height='${box.height}' preserveAspectRatio='none'${color ? '' : " style='filter: url(#b);'"} href='${dataUrl}'/></svg>`;

  return `data:image/svg+xml;charset=utf-8,${svg.replace(/[%#<>"]/g, (char) => encodeURIComponent(char))}`;
}

function containBox({ width, height, position }: PlaceholderImage, original: Dimensions) {
  const scale = Math.min(width / original.width, height / original.height);
  const boxWidth = Math.round(original.width * scale);
  const boxHeight = Math.round(original.height * scale);
  const anchor = (position && parsePosition(position)) || CENTER;

  return {
    x: Math.round((width - boxWidth) * anchor.x),
    y: Math.round((height - boxHeight) * anchor.y),
    width: boxWidth,
    height: boxHeight,
  };
}

function isContain(fit: string | undefined): boolean {
  return fit !== undefined && fit !== 'cover' && isSupportedFit(fit);
}
