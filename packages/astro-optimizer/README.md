# @bunny.net/astro-optimizer

Serve your Astro images through [Bunny Optimizer](https://bunny.net/optimizer/). Every `<Image />`, `<Picture />`, `getImage()` and Markdown image is resized, cropped and converted at the edge. Nothing is resized at build time.

**[Live demo](https://sites-bunny-optimizer-astro-cz7464.b-cdn.net/)**

> [!WARNING]
> Experimental and a work in progress. Pin an exact version.

## Quickstart

1. In the [bunny.net dashboard](https://dash.bunny.net), create a Pull Zone with your deployed site as its origin.
2. Open the Pull Zone's **Optimizer** tab, enable it, and turn on **Dynamic Image API**.
3. Add the integration with your Pull Zone's hostname:

```sh
npx astro add @bunny.net/astro-optimizer
```

```js
// astro.config.mjs
import bunnyOptimizer from '@bunny.net/astro-optimizer';
import { defineConfig } from 'astro/config';

export default defineConfig({
  integrations: [bunnyOptimizer({ domain: 'my-zone.b-cdn.net' })],
});
```

Build and deploy. Your images now load from the Pull Zone:

```html
<img src="https://my-zone.b-cdn.net/_astro/hero.CiUmLlUG.jpg?width=800" ... />
```

If the site itself is served through the Pull Zone, such as with bunny.net static hosting, leave out `domain`.

## Usage

Write images the way you already do:

```astro
---
import { Image, Picture } from 'astro:assets';
import hero from '../assets/hero.jpg';
---

<Image src={hero} alt="" />
<Image src={hero} width={400} height={400} position="top" alt="" />
<Image src={hero} width={400} height={400} position="75% 50%" alt="" />
<Picture src={hero} width={800} formats={['avif', 'webp']} alt="" />
```

`width`, `height`, `fit`, `position`, `quality` and `format` become Bunny parameters. Responsive layouts, `srcset` and `sizes` work as normal.

### Bunny parameters

Pass any [Bunny Optimizer parameter](https://bunny.net/docs/optimizer/dynamic-images) with the `bunny` prop. Your editor completes the parameter names and shows the values each one accepts.

```astro
<Image src={hero} width={600} bunny={{ blur: 20, sharpen: true }} alt="" />
```

Set defaults for every image with `params`. An image's own options, and parameters in a remote image's `src` query, win over them. Size parameters (`width`, `height`, `aspect_ratio`, `crop`, `crop_gravity`) are set per image, so they're ignored in `params`.

```js
bunnyOptimizer({ domain: 'my-zone.b-cdn.net', params: { quality: 75 } });
```

Images don't default to WebP, as they do with Astro's own image services. Without a `format`, Bunny serves each browser the best format it accepts, as set in your Pull Zone's Optimizer settings. Set `format` on an image, or `params: { format: 'webp' }` for every image, to force one.

Bunny only outputs AVIF up to 4 megapixels, about 2667×1500. Larger images with `format: 'avif'` fall back to WebP or JPEG.

### Placeholders

Add `bunnyPlaceholder` to an `<Image>` or `<Picture>` to show a blurred copy of the image while it loads. Bunny makes it from the image's own crop and parameters, so nothing is processed at build time.

```astro
<Image src={hero} width={800} height={400} bunnyPlaceholder alt="" />
<Picture src={hero} width={800} formats={['avif', 'webp']} bunnyPlaceholder="color" alt="" />
<Image src={hero} width={800} bunnyPlaceholder={{ width: 16, blur: 20 }} alt="" />
```

The placeholder is a 24px wide image set as the `<img>`'s `background-image`, sized and positioned like the image, and the image paints over it once it loads. `"color"` uses a single pixel of the image's average colour instead. `width`, `blur` and `quality` tune the blurred one.

It's an inline `style`, so a strict Content Security Policy needs to allow inline styles. A transparent image shows the placeholder through it. In `astro dev` there's no placeholder, since Bunny can't reach your machine.

To use a placeholder elsewhere, such as behind a `<div>`, `getImage` gives you the URL:

```astro
---
const placeholder = await getImage({ src: hero, width: 24, quality: 50, bunny: { blur: 5 } });
---
<div style={`background-image: url(${placeholder.src})`}>...</div>
```

### Remote images

Remote images are optimized when they're on `domain` or a Pull Zone listed in `remoteZones`. Any other URL is left as it is.

```js
bunnyOptimizer({ domain: 'my-zone.b-cdn.net', remoteZones: ['uploads.b-cdn.net'] });
```

Your Pull Zones are added to `image.domains`, so `inferSize` works on their images.

### Typed Image Classes

Install the bunny.net API client and set `BUNNYNET_API_KEY`:

```sh
npm install -D @bunny.net/api-client-zod-core zod
```

`bunny={{ class: '...' }}` is then typed with your Pull Zone's Image Classes, and the integration warns you if Optimizer or the Dynamic Image API is turned off.

### Starlight

Starlight uses `astro:assets`, so add the integration after `starlight()`:

```js
export default defineConfig({
  integrations: [starlight({ title: 'Docs' }), bunnyOptimizer({ domain: 'my-zone.b-cdn.net' })],
});
```

Images in your docs, `<Image>` and the splash page's `hero.image` are served through Bunny. In Markdown, use relative paths like `![](../../assets/team.jpg)`, since Astro leaves `public/` paths as they are. Starlight renders `logo` as a plain `<img>` that skips the integration, so use an SVG.

## Options

| Option        | Description                                                                       |
| ------------- | --------------------------------------------------------------------------------- |
| `domain`      | Your Pull Zone's hostname. Leave it out when the site is served through the zone. |
| `remoteZones` | Other Pull Zones whose remote images should be optimized.                         |
| `params`      | Default Bunny parameters for every image, e.g. `{ quality: 75 }`.                 |

## Good to know

- `astro dev` uses Astro's own image service, since Bunny can't reach your machine.
- `fit="fill"`, `"outside"` and `"none"` fall back to `cover`.
- Astro doesn't know the size of remote images, so they're cropped with `aspect_ratio`. Keyword positions like `top` still apply, and percentages are ignored.
- SVGs are served as they are.
- Bunny doesn't upscale unless you pass `bunny={{ upscaling: 'resampling' }}`.
