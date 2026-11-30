import {
  type BunnyParams,
  type BunnyZoneOptions,
  type BunnyZones,
  buildBunnyUrl,
  getResizeParams,
  mergeParams,
  normalizeZones,
  resolveSourceUrl,
  withoutParams,
} from '@bunny.net/optimizer-core';
import type { Element, Parents, Root } from 'hast';

export interface RehypeBunnyOptimizerOptions extends BunnyZoneOptions {
  /** Default Bunny parameters for every image. Parameters in an image's `src` query win over them. */
  params?: BunnyParams;
  /** `srcset` widths for images without a `width` attribute. */
  widths?: number[];
  /** `sizes` for images without a `width` or `sizes` attribute. */
  sizes?: string;
}

const DEFAULT_WIDTHS = [640, 960, 1280, 1920];
const DEFAULT_SIZES = '100vw';
const DENSITIES = [1, 2];
/** Each image sets its own size, so these are never taken from `params`. */
const SIZE_PARAMS = ['width', 'height', 'aspect_ratio', 'crop', 'crop_gravity'];

/** Serves `<img>` elements through Bunny Optimizer, with a `srcset` for each. */
export default function rehypeBunnyOptimizer(options: RehypeBunnyOptimizerOptions = {}) {
  const { params = {}, widths = DEFAULT_WIDTHS, sizes = DEFAULT_SIZES, ...zoneOptions } = options;
  const zones = normalizeZones(zoneOptions);
  const candidates = [...new Set(widths.map(Math.round))].filter((width) => width > 0).sort((a, b) => a - b);

  if (candidates.length === 0) {
    throw new Error('Bunny Optimizer: `widths` must include at least one positive width.');
  }

  const config: Config = { zones, params, widths: candidates, sizes };

  return (tree: Root) => {
    walk(tree, config);
  };
}

interface Config {
  zones: BunnyZones;
  params: BunnyParams;
  widths: number[];
  sizes: string;
}

function walk(parent: Parents, config: Config): void {
  for (const node of parent.children) {
    if (node.type !== 'element') {
      continue;
    }

    if (node.tagName === 'img' && !(parent.type === 'element' && parent.tagName === 'picture')) {
      optimize(node, config);
    }

    walk(node.tagName === 'template' && node.content ? node.content : node, config);
  }
}

function optimize(img: Element, { zones, params, widths, sizes }: Config): void {
  const { src } = img.properties;

  if (typeof src !== 'string' || img.properties.srcSet !== undefined) {
    return;
  }

  const source = resolveSourceUrl(src, zones);

  if (!source) {
    return;
  }

  if (source.pathname.toLowerCase().endsWith('.svg')) {
    img.properties.src = buildBunnyUrl(source, {});
    return;
  }

  const defaults = withoutParams(params, [...source.searchParams.keys(), ...SIZE_PARAMS]);
  const url = (resize: BunnyParams) => buildBunnyUrl(source, mergeParams(defaults, resize));
  const width = toSize(img.properties.width);
  const height = toSize(img.properties.height);

  if (width) {
    const urls = DENSITIES.map((density) =>
      url(getResizeParams({ width: width * density, height: height && height * density })),
    );

    img.properties.src = urls[0];
    img.properties.srcSet = urls.map((candidate, index) => `${candidate} ${DENSITIES[index]}x`).join(', ');
    return;
  }

  img.properties.src = url({ width: widths[widths.length - 1] });
  img.properties.srcSet = widths.map((candidate) => `${url({ width: candidate })} ${candidate}w`).join(', ');
  img.properties.sizes ??= sizes;
}

function toSize(value: unknown): number | undefined {
  const size = typeof value === 'string' && /^\d+(\.\d+)?$/.test(value.trim()) ? Number(value) : value;

  return typeof size === 'number' && size > 0 ? size : undefined;
}
