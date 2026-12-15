# @bunny.net/next-optimizer

Serve `next/image` through [Bunny Optimizer](https://bunny.net/optimizer/). Images are resized and converted at the edge, and it works with static exports.

**[Live demo](https://sites-bunny-optimizer-next-22ybic.b-cdn.net/)**

> [!WARNING]
> Experimental and a work in progress. Pin an exact version.

## Quickstart

1. In the [bunny.net dashboard](https://dash.bunny.net), create a Pull Zone with your deployed site as its origin.
2. Open the Pull Zone's **Optimizer** tab, enable it, and turn on **Dynamic Image API**.
3. Install the loader and point Next.js at it:

```sh
npm install @bunny.net/next-optimizer
```

```ts
// bunny-loader.ts
import { createBunnyLoader } from '@bunny.net/next-optimizer';

export default createBunnyLoader({ domain: 'my-zone.b-cdn.net' });
```

```ts
// next.config.ts
import type { NextConfig } from 'next';

const config: NextConfig = {
  images: {
    loader: 'custom',
    loaderFile: './bunny-loader.ts',
    unoptimized: process.env.NODE_ENV === 'development',
  },
};

export default config;
```

Build and deploy. Your images now load from the Pull Zone:

```html
<img src="https://my-zone.b-cdn.net/_next/static/media/hero.a1b2c3.jpg?width=1920" ... />
```

If the site itself is served through the Pull Zone, leave out `domain`.

## Usage

Use `next/image` as normal. `width`, and `quality` when you set one, are sent to Bunny for every `srcset` candidate. Without `quality`, Bunny uses your Pull Zone's quality setting.

```tsx
<Image src={hero} sizes="100vw" alt="" />
```

Add other [Bunny parameters](https://bunny.net/docs/optimizer/dynamic-images) to the `src` query:

```tsx
<Image src="/team.jpg?blur=20&sharpen=true" width={600} height={400} alt="" />
```

Remote images are optimized when they're on `domain` or a Pull Zone listed in `remoteZones`. Mark any other remote image `unoptimized`.

## Placeholders

`createBunnyPlaceholder` takes the loader's options and returns a blurred placeholder for any image, made by Bunny. Nothing is processed at build time. Export it next to your loader:

```ts
// bunny-loader.ts
import { createBunnyLoader, createBunnyPlaceholder } from '@bunny.net/next-optimizer';

const options = { domain: 'my-zone.b-cdn.net' };

export default createBunnyLoader(options);
export const bunnyPlaceholder = createBunnyPlaceholder(options);
```

Then pass it to the image's `style`:

```tsx
import { bunnyPlaceholder } from '../bunny-loader';

<Image src={hero} alt="" style={bunnyPlaceholder(hero)} />
<Image src="/team.jpg" width={600} height={400} alt="" style={bunnyPlaceholder('/team.jpg', { type: 'color' })} />
```

It sets a `background-image` of a 24px wide, blurred copy of the image, and the image paints over it once it loads. `{ type: 'color' }` uses a single pixel of the image's average colour instead. `width`, `blur` and `quality` tune the blurred one, per image or for every image with `createBunnyPlaceholder({ ...options, placeholder: { blur: 10 } })`.

It's a style rather than `placeholder="blur"` because Next.js only accepts a data URL there. `blurDataURL` is drawn inside an SVG, and an SVG used as an image can't load a remote URL. Making a data URL means fetching each placeholder at build time, and your imported images aren't on the Pull Zone until you deploy.

It returns `undefined` for images Bunny can't optimize, for SVGs, and in `next dev`. A transparent image shows the placeholder through it.

## Options

| Option        | Description                                                                                             |
| ------------- | ------------------------------------------------------------------------------------------------------- |
| `domain`      | Your Pull Zone's hostname. Leave it out when the site is served through the zone.                       |
| `remoteZones` | Other Pull Zones whose remote images should be optimized.                                               |
| `params`      | Default Bunny parameters for every image, e.g. `{ sharpen: true }`.                                     |
| `assetPrefix` | Your `assetPrefix`, when it's another host. Imported images served from it are optimized from `domain`. |

## Good to know

- The loader runs in the browser too, so read options from `NEXT_PUBLIC_` environment variables.
- `unoptimized` in development serves your original images, since Bunny can't reach your machine.
- Bunny picks the output format from your Pull Zone settings. Force one with `params: { format: 'webp' }`.
- Next.js 16 only allows `quality={75}` unless you list others in `images.qualities`, e.g. `qualities: [50, 75]`, and warns about the rest.
- Size parameters (`width`, `height`, `aspect_ratio`, `crop`, `crop_gravity`) are set per image, so they're ignored in `params`.
- A loader only knows the width, so crops happen in CSS. Add `aspect_ratio` to the `src` query to crop at the edge.
- Mark SVGs `unoptimized`.
