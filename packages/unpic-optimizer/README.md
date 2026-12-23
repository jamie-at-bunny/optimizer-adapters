# @bunny.net/unpic-optimizer

Serve images through [Bunny Optimizer](https://bunny.net/optimizer/) from [Unpic](https://unpic.pics/img/), in SolidJS, Qwik, Lit, Preact, Svelte, Vue, React (including [React Router](#react-router)) and any other framework Unpic supports. Images are resized and cropped at the edge.

**[Live demo](https://sites-bunny-optimizer-unpic-bnje2u.b-cdn.net/)**

> [!WARNING]
> Experimental and a work in progress. Pin an exact version.

## Quickstart

1. In the [bunny.net dashboard](https://dash.bunny.net), create a Pull Zone with your deployed site as its origin.
2. Open the Pull Zone's **Optimizer** tab, enable it, and turn on **Dynamic Image API**.
3. Install the transformer next to your framework's Unpic component, and pass it as `transformer`:

```sh
npm install @bunny.net/unpic-optimizer @unpic/solid
```

```ts
// bunny.ts
import { createBunnyTransformer } from '@bunny.net/unpic-optimizer';

export const bunny = createBunnyTransformer({ domain: 'my-zone.b-cdn.net', dev: import.meta.env.DEV });
```

```tsx
import { Image } from '@unpic/solid/base';

import { bunny } from './bunny';

<Image src="/hero.jpg" width={800} height={500} transformer={bunny} alt="" />;
```

Build and deploy. Your images now load from the Pull Zone:

```html
<img src="https://my-zone.b-cdn.net/hero.jpg?aspect_ratio=8:5&width=800" srcset="..." ... />
```

If the site itself is served through the Pull Zone, leave out `domain`.

Import `Image` from your framework's `/base` entry point, like `@unpic/solid/base` or `@unpic/lit/base`. It takes a `transformer` and leaves out Unpic's own CDN detection.

## Usage

Unpic picks the `srcset` widths from `layout`, `width` and `height`, and the transformer turns each one into a Bunny URL. With a `width` and `height`, images are cropped to cover both.

Pass Bunny options with `operations`. They apply to every `srcset` candidate:

```tsx
<Image
  src="/team.jpg"
  width={400}
  height={400}
  transformer={bunny}
  operations={{ position: 'top', quality: 60, sharpen: true }}
  alt=""
/>
```

| Operation  | Description                                                                                        |
| ---------- | -------------------------------------------------------------------------------------------------- |
| `position` | Anchors the crop. `top`, `left`, `bottom right` and other keywords, like CSS `object-position`.    |
| `fit`      | `cover` (the default) crops. `contain`, `inside` and `scale-down` fit the image inside both sizes. |
| `quality`  | 1 to 100, or `low`, `mid`, `high` or `max`. Without it, Bunny uses your Pull Zone's setting.       |
| Any other  | A [Bunny parameter](https://bunny.net/docs/optimizer/dynamic-images), like `blur` or `class`.      |

Bunny parameters in the `src` query work too, e.g. `/team.jpg?blur=20`.

Remote images are optimized when they're on `domain` or a Pull Zone listed in `remoteZones`. Other images keep their URL.

### Formats

Without a format, Bunny serves WebP to browsers that accept it, if it's on in your Pull Zone's Optimizer settings, and the original format to the rest. To pick one, such as AVIF, use a `<picture>` with Unpic's `Source`. Unpic drops `format` from `operations` in the `srcset`.

```tsx
<picture>
  <Source src="/hero.jpg" width={800} height={500} type="image/avif" transformer={bunny} />
  <Image src="/hero.jpg" width={800} height={500} transformer={bunny} alt="" />
</picture>
```

### Qwik

[`qwik-image`](https://qwik.dev/docs/integrations/image-optimization/) takes an image transformer of its own:

```tsx
import { $, component$, Slot } from '@builder.io/qwik';
import { type ImageTransformerProps, useImageProvider } from 'qwik-image';

import { bunny } from './bunny';

export const ImageProvider = component$(() => {
  useImageProvider({
    imageTransformer$: $(({ src, width, height }: ImageTransformerProps) => bunny(src, { width, height })),
  });

  return <Slot />;
});
```

### React Router

React Router, formerly Remix, has no image component of its own, so use `@unpic/react`. It renders on the server and in the browser alike.

```sh
npm install @bunny.net/unpic-optimizer @unpic/react
```

```tsx
// app/routes/home.tsx
import { Image } from '@unpic/react/base';

import { bunny } from '../bunny';
import hero from '../hero.jpg';

export default function Home() {
  return <Image src={hero} width={800} height={500} transformer={bunny} alt="" />;
}
```

Vite turns an imported image into a root path like `/assets/hero-a1b2c3.jpg`, so `dev: import.meta.env.DEV` serves it from Vite while developing and from your Pull Zone once deployed. Other React frameworks built on Vite, like TanStack Start, import images the same way.

### Without a component

Call the transformer yourself for CSS backgrounds or Open Graph images:

```ts
bunny('/hero.jpg', { width: 1200, height: 630 });
// https://my-zone.b-cdn.net/hero.jpg?aspect_ratio=40:21&width=1200
```

## Options

| Option        | Description                                                                                                  |
| ------------- | ------------------------------------------------------------------------------------------------------------ |
| `domain`      | Your Pull Zone's hostname. Leave it out when the site is served through the zone.                            |
| `remoteZones` | Other Pull Zones whose remote images should be optimized.                                                    |
| `params`      | Default Bunny parameters for every image, e.g. `{ sharpen: true }`.                                          |
| `dev`         | Serve root paths like `/hero.jpg` as they are, e.g. `import.meta.env.DEV`. Pull Zone images still use Bunny. |

## Good to know

- Bunny can't reach your machine, so set `dev` while developing or local images won't load.
- Parameters in an image's `src` query and in `operations` win over `params`.
- Size parameters (`width`, `height`, `aspect_ratio`, `crop`, `crop_gravity`) are set per image, so they're ignored in `params`.
- Unpic rounds each candidate's height, so a crop can be a pixel off the exact ratio at some widths.
- SVGs are served from the Pull Zone without parameters.
- Unpic's built-in Bunny support detects `*.b-cdn.net` URLs only and can't take your Pull Zone options. This transformer handles custom hostnames, `remoteZones`, `params` and crop positions.
