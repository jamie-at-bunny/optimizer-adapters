# @bunny.net/sveltekit-optimizer

Serve SvelteKit images through [Bunny Optimizer](https://bunny.net/optimizer/). The `<Image>` component resizes, crops and converts images at the edge, and crops images imported from your project exactly. It works with prerendered, server-rendered and client-rendered pages.

**[Live demo](https://sites-bunny-optimizer-sveltekit-tw9vtx.b-cdn.net/)**

> [!WARNING]
> Experimental and a work in progress. Pin an exact version.

## Quickstart

1. In the [bunny.net dashboard](https://dash.bunny.net), create a Pull Zone with your deployed site as its origin.
2. Open the Pull Zone's **Optimizer** tab, enable it, and turn on **Dynamic Image API**.
3. Add the Vite plugin with your Pull Zone's hostname:

```sh
npm install @bunny.net/sveltekit-optimizer
```

```ts
// vite.config.ts
import { bunnyOptimizer } from '@bunny.net/sveltekit-optimizer/vite';
import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [sveltekit(), bunnyOptimizer({ domain: 'my-zone.b-cdn.net' })],
});
```

4. Use `<Image>`:

```svelte
<script>
  import { Image } from '@bunny.net/sveltekit-optimizer';
  import hero from '#lib/assets/hero.jpg?bunny';
</script>

<Image src={hero} width={800} alt="Our team" />
```

Build and deploy. Your images now load from the Pull Zone:

```html
<img
  srcset="https://my-zone.b-cdn.net/_app/immutable/assets/hero.CiUmLlUG.jpg?width=800 1x, https://my-zone.b-cdn.net/_app/immutable/assets/hero.CiUmLlUG.jpg?width=1600 2x"
  src="https://my-zone.b-cdn.net/_app/immutable/assets/hero.CiUmLlUG.jpg?width=800"
  width="800"
  height="534"
  loading="lazy"
  decoding="async"
  alt="Our team"
/>
```

If the site itself is served through the Pull Zone, leave out `domain`.

## Usage

### Sources

`src` takes an image imported with `?bunny`, a path to a file in `static/`, or a URL:

```svelte
<Image src={hero} width={800} alt="" />
<Image src="/team.jpg" width={400} height={300} alt="" />
<Image src="https://my-zone.b-cdn.net/uploads/team.jpg" width={400} alt="" />
```

A `?bunny` import gives the component the image's original size. With that size, the component crops exactly, stops the `srcset` at the original width, and fills in a missing `width` or `height` so the browser reserves space for the image. Without a `?bunny` import, crops are made with `aspect_ratio` and are always centered unless you set a keyword `position`.

On SvelteKit 2, write the import as `$lib/assets/hero.jpg?bunny`.

### Sizes

With a `width`, the `srcset` has 1x and 2x versions. Add `sizes` to make the image responsive. The `srcset` then covers `widths` instead, which default to `640, 750, 828, 1080, 1200, 1920, 2048, 3840`, the same as `next/image`, since a full-width image on a large screen needs the bigger sizes. Images without a `width` get the same `srcset`:

```svelte
<Image src={hero} width={800} alt="" />
<Image src={hero} sizes="(min-width: 50rem) 50rem, 100vw" alt="" />
<Image src={hero} sizes="100vw" widths={[640, 1280, 1920]} alt="" />
```

With both `width` and `height`, the image is cropped to cover the box. `position` anchors the crop. `fit="contain"` fits the image inside the box instead:

```svelte
<Image src={hero} width={400} height={400} alt="" />
<Image src={hero} width={400} height={400} position="right" alt="" />
<Image src={hero} width={400} height={400} position="25% 50%" alt="" />
<Image src={hero} width={400} height={400} fit="contain" alt="" />
```

`position` takes keywords like `top` or `right bottom`, or percentages for `?bunny` imports.

### Format and quality

```svelte
<Image src={hero} width={640} format="webp" quality={70} alt="" />
```

Without `format`, Bunny picks the output format from your Pull Zone settings.

Bunny only outputs AVIF up to 4 megapixels, about 2667×1500. Larger images with `format="avif"` fall back to WebP or JPEG.

### Priority images

Images are lazy-loaded. Add `priority` to images above the fold. They then load straight away and are preloaded from `<head>`:

```svelte
<Image src={hero} width={800} priority alt="" />
```

### Bunny parameters

Pass any [Bunny Optimizer parameter](https://bunny.net/docs/optimizer/dynamic-images) with `params`, or in the `src` query:

```svelte
<Image src="/team.jpg" width={600} params={{ blur: 20, sharpen: true }} alt="" />
<Image src="/team.jpg?saturation=-100" width={600} alt="" />
```

Set defaults for every image in the plugin options. Parameters in the `src` query win over them, and an image's `params` win over everything. Size parameters (`width`, `height`, `aspect_ratio`, `crop`, `crop_gravity`) are set per image, so they're ignored in the defaults.

```ts
bunnyOptimizer({ domain: 'my-zone.b-cdn.net', params: { quality: 75 } });
```

### Remote images

Remote images are optimized when they're on `domain` or a Pull Zone listed in `remoteZones`. Any other URL is left as it is.

```ts
bunnyOptimizer({ domain: 'my-zone.b-cdn.net', remoteZones: ['uploads.b-cdn.net'] });
```

### Without the component

`bunnyImage()` returns the `<img>` attributes, for CSS backgrounds, Open Graph tags or your own markup:

```svelte
<script>
  import { bunnyImage } from '@bunny.net/sveltekit-optimizer';
  import hero from '#lib/assets/hero.jpg?bunny';

  const background = bunnyImage({ src: hero, width: 1200 });
</script>

<div style:background-image="url({background.src})"></div>
```

## Options

| Option        | Description                                                                       |
| ------------- | --------------------------------------------------------------------------------- |
| `domain`      | Your Pull Zone's hostname. Leave it out when the site is served through the zone. |
| `remoteZones` | Other Pull Zones whose remote images should be optimized.                         |
| `params`      | Default Bunny parameters for every image, e.g. `{ sharpen: true }`.               |

## Good to know

- `vite dev` serves your original local images, since Bunny can't reach your machine. Remote images on your Pull Zones still go through Bunny.
- Paths from `base` or `asset()` work with `paths.base`, including the relative paths SvelteKit renders with `paths.relative`.
- With `paths.assets` set to another host, imported images load from that host and aren't optimized, unless it's one of your Pull Zones.
- Bunny doesn't enlarge images, so widths past the original are served at the original size.
- SVGs are moved to the Pull Zone without parameters.
- Requires Svelte 5. Tested with SvelteKit 2 on Vite 7, and SvelteKit 3 on Vite 8.
