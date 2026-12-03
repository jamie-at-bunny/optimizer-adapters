# @bunny.net/nuxt-optimizer

Serve [Nuxt Image](https://image.nuxt.com) through [Bunny Optimizer](https://bunny.net/optimizer/). Every `<NuxtImg>`, `<NuxtPicture>` and `$img()` is resized, cropped and converted at the edge, with static generation, server rendering and client-only apps.

**[Live demo](https://sites-bunny-optimizer-nuxt-efodan.b-cdn.net/)**

> [!WARNING]
> Experimental and a work in progress. Pin an exact version.

## Quickstart

1. In the [bunny.net dashboard](https://dash.bunny.net), create a Pull Zone with your deployed site as its origin.
2. Open the Pull Zone's **Optimizer** tab, enable it, and turn on **Dynamic Image API**.
3. Add the module with your Pull Zone's hostname:

```sh
npx nuxt module add @bunny.net/nuxt-optimizer
```

```ts
// nuxt.config.ts
export default defineNuxtConfig({
  modules: ['@bunny.net/nuxt-optimizer'],
  bunnyOptimizer: { domain: 'my-zone.b-cdn.net' },
});
```

The module sets up `@nuxt/image`, which your package manager installs as a peer dependency, and makes Bunny its default provider. Build and deploy. Your images now load from the Pull Zone:

```html
<img src="https://my-zone.b-cdn.net/hero.jpg?aspect_ratio=3:2&width=800" ... />
```

If the site itself is served through the Pull Zone, leave out `domain`.

## Usage

Write images the way you already do:

```vue
<NuxtImg src="/hero.jpg" width="800" height="534" densities="x1 x2" />
<NuxtImg src="/hero.jpg" width="400" height="400" fit="contain" />
<NuxtImg src="/hero.jpg" width="640" format="webp" quality="70" />
<NuxtPicture src="/hero.jpg" width="640" format="avif,webp" />
```

`width`, `height`, `fit`, `format` and `quality` become Bunny parameters, and `sizes` and `densities` work as normal. With both `width` and `height`, the image is cropped to cover the box, like Nuxt's default image provider. `fit="contain"` or `fit="inside"` fits it inside the box instead. Bunny can't stretch or overflow an image, so `fit="fill"` and `fit="outside"` crop to cover too.

Without `format`, Bunny picks the output format from your Pull Zone settings. Bunny only outputs AVIF up to 4 megapixels, about 2667×1500. Larger images with `format="avif"` fall back to WebP or JPEG.

### Bunny parameters

Pass any [Bunny Optimizer parameter](https://bunny.net/docs/optimizer/dynamic-images) as a modifier. Your editor completes the parameter names and shows the values each one accepts.

```vue
<NuxtImg src="/hero.jpg" width="600" :modifiers="{ blur: 20, sharpen: true }" />
<NuxtImg src="/hero.jpg" width="400" height="400" :modifiers="{ position: 'top' }" />
```

`position` takes keywords like `top` or `right bottom`, and anchors the crop.

Set defaults for every image with `params`. An image's own modifiers win over them, and parameters in the `src` query win over `params` too. Size parameters (`width`, `height`, `aspect_ratio`, `crop`, `crop_gravity`) are set per image, so they're ignored in `params`.

```ts
bunnyOptimizer: { domain: 'my-zone.b-cdn.net', params: { quality: 75 } },
```

### Remote images

Remote images are optimized when they're on `domain` or a Pull Zone listed in `remoteZones`. Any other URL is left as it is.

```ts
bunnyOptimizer: { domain: 'my-zone.b-cdn.net', remoteZones: ['uploads.b-cdn.net'] },
```

### Typed Image Classes

Install the bunny.net API client and set `BUNNYNET_API_KEY`:

```sh
npm install -D @bunny.net/api-client-zod-core zod
```

When Nuxt starts, builds or prepares types, the module checks your Pull Zones. It warns when Optimizer or the Dynamic Image API is off, or when the zone forces Image Classes and `params` sets no default class. It also narrows the `class` modifier to your zones' Image Classes:

```vue
<NuxtImg src="/hero.jpg" :modifiers="{ class: 'thumbnail' }" />
```

Without a key, nothing is checked and `class` accepts any string.

## Options

| Option        | Description                                                                       |
| ------------- | --------------------------------------------------------------------------------- |
| `domain`      | Your Pull Zone's hostname. Leave it out when the site is served through the zone. |
| `remoteZones` | Other Pull Zones whose remote images should be optimized.                         |
| `params`      | Default Bunny parameters for every image, e.g. `{ sharpen: true }`.               |

## Good to know

- `nuxt dev` serves your original local images, since Bunny can't reach your machine. Remote images on your Pull Zones still go through Bunny.
- Bunny picks the output format from your Pull Zone settings unless you set `format`.
- Nuxt Image doesn't know the original image's size, so crops are centered unless you set a keyword `position`. Percentage positions are ignored.
- `background` has no Bunny equivalent and is dropped.
- `useImage()` works in server routes too, for Open Graph images or JSON APIs.
- The provider is registered as `bunnyOptimizer`. Set `image.provider` to use another provider by default.
- Requires Nuxt 4.1 or later and `@nuxt/image` 2. Tested with Nuxt 4.4 to 4.7. Nuxt 4.1 to 4.3 can't run `nuxt generate` with current dependencies, for reasons unrelated to this module.
