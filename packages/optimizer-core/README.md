# @bunny.net/optimizer-core

Build [Bunny Optimizer](https://bunny.net/optimizer/) image URLs from any framework. Every `@bunny.net/*-optimizer` integration is built on it.

> [!WARNING]
> Experimental, and its API may change in any release. Use one of the integrations unless you're building your own.

## Quickstart

```sh
npm install @bunny.net/optimizer-core
```

```ts
import { buildBunnyUrl, normalizeZones, resolveSourceUrl } from '@bunny.net/optimizer-core';

const zones = normalizeZones({ domain: 'my-zone.b-cdn.net' });
const source = resolveSourceUrl('/team.jpg', zones);

if (source) {
  buildBunnyUrl(source, { width: 800, format: 'webp' });
  // https://my-zone.b-cdn.net/team.jpg?width=800&format=webp
}
```

`resolveSourceUrl` returns `undefined` for images Bunny can't optimize, such as remote URLs outside your Pull Zones. `BunnyParams` types every documented parameter.

## Resizing and cropping

`getResizeParams` turns a target box into Bunny parameters. `fit` and `position` work like CSS `object-fit` and `object-position`. Pass the original size for exact crops, or leave it out to crop with `aspect_ratio`, where only keyword positions apply.

```ts
import { getResizeParams } from '@bunny.net/optimizer-core';

getResizeParams({ width: 400, height: 400, position: 'top right' }, { width: 1600, height: 1000 });
// { crop: '1000,1000', crop_gravity: 'east', width: 400 }

getResizeParams({ width: 1200, height: 675 });
// { aspect_ratio: '16:9', width: 1200 }
```

## Placeholders

`getPlaceholderUrl` returns a tiny, blurred WebP copy of an image for a low-quality image placeholder (LQIP). Bunny makes it, so there's no image processing in your build. Pass the image's own parameters to keep its crop and filters.

```ts
import { fetchPlaceholderDataUrl, getPlaceholderUrl } from '@bunny.net/optimizer-core';

getPlaceholderUrl(source, { crop: '1000,1000', width: 800 });
// https://my-zone.b-cdn.net/team.jpg?crop=1000,1000&width=16&blur=5&quality=50&format=webp

getPlaceholderUrl(source, {}, { type: 'color' });
// https://my-zone.b-cdn.net/team.jpg?width=1&height=1&format=png

await fetchPlaceholderDataUrl(getPlaceholderUrl(source));
// data:image/webp;base64,UklGRrAAAABXRUJQ...
```

`type: 'color'` asks for one PNG pixel, and Bunny averages the image into it. `width`, `blur` and `quality` change the blurred placeholder.

Inline the placeholder as a data URL rather than linking to it. A blurred placeholder is about 200 bytes, and a linked one would load with the page's other background images, before any lazy-loaded image. `fetchPlaceholderDataUrl` gives up after 5 seconds (`timeout`), and returns `undefined` for errors, non-image responses and anything over 4 KB, which happens when the Pull Zone serves the original. Pass `fetch` to use your own.

## Rewriting `<img>` elements

`createHtmlImageOptimizer` is for plugins that work on HTML or Markdown. Give it an image's attributes as written, and it returns the `src`, `srcset` and `sizes` to set. Images with a `width` get 1x and 2x, and a `height` crops them. Images without one get a `srcset` across `widths` when you pass `original`, a function that returns the original's size, and one resized `src` when you don't. It returns `undefined` for images to leave alone.

```ts
import { createHtmlImageOptimizer } from '@bunny.net/optimizer-core';

const optimize = createHtmlImageOptimizer({ domain: 'my-zone.b-cdn.net', widths: [640, 1280] });

optimize({ src: '/team.jpg', width: '400' });
// { src: 'https://my-zone.b-cdn.net/team.jpg?width=400', srcset: '... 1x, ... 2x' }
```

To read `original` from a file, `@bunny.net/optimizer-core/image-file` works with the [`image-size`](https://www.npmjs.com/package/image-size) package. It returns `undefined` when the file is missing or there's no file system.

```ts
import { readImageSize, resolveImageFile } from '@bunny.net/optimizer-core/image-file';
import { imageSize } from 'image-size';

const file = resolveImageFile('public', '/team.jpg');

optimize({ src: '/team.jpg', original: () => file && readImageSize(file, imageSize) });
// { src: '...?width=1280', srcset: '...?width=640 640w, ...?width=1280 1280w', sizes: 'min(100vw, 1600px)' }
```

## Checking Pull Zones

`@bunny.net/optimizer-core/zone-check` reads your Pull Zones with [`@bunny.net/api-client-zod-core`](https://www.npmjs.com/package/@bunny.net/api-client-zod-core), warns about settings that stop images being optimized, and returns their Image Classes. Pass `loadClient` from your integration so the client resolves from the user's project.

```ts
import { inspectPullZones } from '@bunny.net/optimizer-core/zone-check';

const classes = await inspectPullZones({
  apiKey: process.env.BUNNYNET_API_KEY,
  hosts: ['my-zone.b-cdn.net'],
  params: {},
  logger: console,
  loadClient: () => import('@bunny.net/api-client-zod-core'),
});
```

It has no dependencies and runs in Node, Deno, Bun, edge runtimes and browsers.
