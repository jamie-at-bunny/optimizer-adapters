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
<img src="https://my-zone.b-cdn.net/_astro/hero.CiUmLlUG.jpg?width=800&format=webp" ... />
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

Pass any [Bunny Optimizer parameter](https://bunny.net/docs/optimizer/dynamic-images) with the `bunny` prop. It's fully typed.

```astro
<Image src={hero} width={600} bunny={{ blur: 20, sharpen: true }} alt="" />
```

Set defaults for every image with `params`. An image's own options win over them.

```js
bunnyOptimizer({ domain: 'my-zone.b-cdn.net', params: { quality: 75 } });
```

### Remote images

Remote images are optimized when they're on `domain` or a Pull Zone listed in `remoteZones`. Any other URL is left as it is.

```js
bunnyOptimizer({ domain: 'my-zone.b-cdn.net', remoteZones: ['uploads.b-cdn.net'] });
```

### Typed Image Classes

Install the bunny.net API client and set `BUNNYNET_API_KEY`:

```sh
npm install -D @bunny.net/api-client-zod-core zod
```

`bunny={{ class: '...' }}` is then typed with your Pull Zone's Image Classes, and the integration warns you if Optimizer or the Dynamic Image API is turned off.

### With @bunny.net/astro-adapter

It works alongside the [bunny.net adapter](https://www.npmjs.com/package/@bunny.net/astro-adapter). Point `domain` at a Pull Zone whose origin serves your built `/_astro` files, as Optimizer can't read from an Edge Script yet.

## Options

| Option        | Description                                                                       |
| ------------- | --------------------------------------------------------------------------------- |
| `domain`      | Your Pull Zone's hostname. Leave it out when the site is served through the zone. |
| `remoteZones` | Other Pull Zones whose remote images should be optimized.                         |
| `params`      | Default Bunny parameters for every image, e.g. `{ quality: 75 }`.                 |

## Good to know

- `astro dev` uses Astro's own image service, since Bunny can't reach your machine.
- `fit="fill"`, `"outside"` and `"none"` fall back to `cover`.
- Cropped remote images are always centred, because Astro doesn't know their size.
- SVGs are served as they are.
- Bunny doesn't upscale unless you pass `bunny={{ upscaling: 'resampling' }}`.
