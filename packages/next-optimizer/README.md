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

For statically imported images, use Next.js's own `placeholder="blur"`. It works with this loader, and Next.js makes the placeholder from the file at build time.

```tsx
<Image src={hero} placeholder="blur" alt="" />
```

For remote, CMS and `public/` images already on your Pull Zone, `createBunnyPlaceholder` asks Bunny for a 16px blurred copy and inlines it as a data URL, about 250 characters. It takes the loader's options. Create it in its own file, not in your `loaderFile`: Next.js bundles the loader for the browser too.

```ts
// bunny-loader.ts
import { createBunnyLoader } from '@bunny.net/next-optimizer';

export const options = { domain: 'my-zone.b-cdn.net' };

export default createBunnyLoader(options);
```

```ts
// bunny-placeholder.ts
import { createBunnyPlaceholder } from '@bunny.net/next-optimizer';

import { options } from './bunny-loader';

export const bunnyPlaceholder = createBunnyPlaceholder(options);
```

Set `domain` here even when the site itself is served through the Pull Zone. Without it, image URLs are relative and can't be fetched on the server, so `public/` images get no placeholder.

Call it in a Server Component and spread the result on the image. It sets `placeholder="blur"` and `blurDataURL`, so Next.js blurs it further and removes it once the image loads:

```tsx
import { bunnyPlaceholder } from '../bunny-placeholder';

export default async function Team() {
  return <Image src="/team.jpg" width={600} height={400} {...await bunnyPlaceholder('/team.jpg')} alt="" />;
}
```

Pass it a statically imported image and it returns the placeholder Next.js already made, so you can use it for every image.

`bunnyPlaceholder(src, { type: 'color' })` uses a single pixel of the image's average colour instead, and `width`, `blur` and `quality` tune the blurred one. Set them for every image with `createBunnyPlaceholder({ ...options, placeholder: { type: 'color' } })`.

The placeholder is fetched on the server, at build time for static pages and at render time for dynamic ones. Each placeholder is fetched once and kept in Next.js's Data Cache, including between builds that keep `.next/cache`, so give a changed image a new URL. A fetch gives up after 5 seconds (`timeout`), and a failed one is tried again after a minute. The image renders without a placeholder when the fetch fails, when Bunny can't optimize the image, for SVGs, and for local images in `next dev`. It works with Cache Components. If you pass your own `fetch`, it decides how placeholders are cached.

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
