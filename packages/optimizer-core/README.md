# @bunny.net/optimizer-core

Framework-agnostic helpers for building [Bunny Optimizer](https://bunny.net/optimizer/) image URLs. It powers [`@bunny.net/astro-optimizer`](https://www.npmjs.com/package/@bunny.net/astro-optimizer), [`@bunny.net/next-optimizer`](https://www.npmjs.com/package/@bunny.net/next-optimizer), [`@bunny.net/angular-optimizer`](https://www.npmjs.com/package/@bunny.net/angular-optimizer), [`@bunny.net/nuxt-optimizer`](https://www.npmjs.com/package/@bunny.net/nuxt-optimizer), [`@bunny.net/sveltekit-optimizer`](https://www.npmjs.com/package/@bunny.net/sveltekit-optimizer), [`@bunny.net/rehype-optimizer`](https://www.npmjs.com/package/@bunny.net/rehype-optimizer), [`@bunny.net/markdown-it-optimizer`](https://www.npmjs.com/package/@bunny.net/markdown-it-optimizer) and [`@bunny.net/eleventy-optimizer`](https://www.npmjs.com/package/@bunny.net/eleventy-optimizer).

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

## Rewriting `<img>` elements

`createHtmlImageOptimizer` is for plugins that work on HTML or Markdown. Give it an image's attributes as written, and it returns the `src`, `srcset` and `sizes` to set. Images without a `width` get a `srcset` across `widths`, images with one get 1x and 2x, and a `height` crops them. It returns `undefined` for images to leave alone.

```ts
import { createHtmlImageOptimizer } from '@bunny.net/optimizer-core';

const optimize = createHtmlImageOptimizer({ domain: 'my-zone.b-cdn.net', widths: [640, 1280] });

optimize({ src: '/team.jpg', width: '400' });
// { src: 'https://my-zone.b-cdn.net/team.jpg?width=400', srcset: '... 1x, ... 2x' }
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
