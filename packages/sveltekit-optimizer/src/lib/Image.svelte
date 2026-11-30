<script lang="ts">
import type { HTMLImgAttributes } from 'svelte/elements';

import { type BunnyImageOptions, getImageAttributes } from './attributes.js';
import config from './config.js';

type Props = BunnyImageOptions &
  Omit<HTMLImgAttributes, 'src' | 'srcset' | 'sizes' | 'width' | 'height'> & {
    alt: string;
    /** Load the image straight away, with a preload, for images above the fold. */
    priority?: boolean;
  };

let {
  src,
  width,
  height,
  sizes,
  widths,
  fit,
  position,
  quality,
  format,
  params,
  priority = false,
  ...rest
}: Props = $props();

const image = $derived(
  getImageAttributes({ src, width, height, sizes, widths, fit, position, quality, format, params }, config),
);
</script>

<svelte:head>
  {#if priority}
    <link rel="preload" as="image" href={image.src} imagesrcset={image.srcset} imagesizes={image.sizes} />
  {/if}
</svelte:head>

<img
  loading={priority ? 'eager' : 'lazy'}
  fetchpriority={priority ? 'high' : undefined}
  decoding="async"
  {...rest}
  srcset={image.srcset}
  sizes={image.sizes}
  src={image.src}
  width={image.width}
  height={image.height}
/>
