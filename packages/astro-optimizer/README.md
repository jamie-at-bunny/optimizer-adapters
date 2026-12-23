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

Images don't default to WebP, as they do with Astro's own image services. Without a `format`, Bunny serves WebP to browsers that accept it, if it's on in your Pull Zone's Optimizer settings, and the original format to the rest. It doesn't pick AVIF by itself. Set `format` on an image, or `params: { format: 'webp' }` for every image, to force one.

Bunny only outputs AVIF up to 4 megapixels, about 2667×1500. Larger images with `format: 'avif'` fall back to WebP or JPEG.

### Placeholders

Add `bunnyPlaceholder` to an `<Image>` or `<Picture>` to show a blurred copy of the image while it loads. It's inlined in the page as a data URL, so it shows at once and adds no requests.

```astro
<Image src={hero} width={800} height={400} bunnyPlaceholder alt="" />
<Picture src={hero} width={800} formats={['avif', 'webp']} bunnyPlaceholder="color" alt="" />
<Image src={hero} width={800} bunnyPlaceholder={{ width: 24, blur: 20 }} alt="" />
```

The placeholder is a 16px wide copy of the image, blurred again the way Next.js blurs its own, and set as the `<img>`'s `background-image`. It follows the image's crop, and with `fit="contain"` it only covers where the image will be. `"color"` uses a single pixel of the image's average colour instead. `width`, `blur` and `quality` tune the blurred one.

Where it comes from:

- Imported images aren't on your Pull Zone until you deploy, so the build makes their placeholders from the files with sharp, as Next.js does. Install `sharp` if your project doesn't have it. This needs Astro 7: Astro 5 and 6 don't give the image service the file, so they ask Bunny, and imported images only get a placeholder once they're deployed.
- Remote images, and imported images on pages rendered on demand, ask Bunny for theirs, about 200 bytes each. Each request gives up after 5 seconds. A failed one is tried again after a minute.
- When neither works, the image has no placeholder, and the build carries on.

Set `domain` for placeholders that come from Bunny, even when the site itself is served through the Pull Zone. Without it, image URLs are relative and can't be fetched, so only placeholders made from files and those for images on `remoteZones` work.

Good to know:

- The image paints over the placeholder once it loads. Without JavaScript the background stays, so a transparent image shows it through. Leave `bunnyPlaceholder` off transparent images.
- It's an inline `style`, so a strict Content Security Policy needs to allow inline styles.
- In `astro dev` there's no placeholder.
- Placeholders made from files keep the image's size and crop position, but not other parameters in the `bunny` prop, such as filters.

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
