# @bunny.net/angular-optimizer

Serve Angular's `NgOptimizedImage` through [Bunny Optimizer](https://bunny.net/optimizer/). Images are resized at the edge, and it works with prerendered, server-rendered and client-only apps.

**[Live demo](https://sites-bunny-optimizer-angular-2hml44.b-cdn.net/)**

> [!WARNING]
> Experimental and a work in progress. Pin an exact version.

## Quickstart

1. In the [bunny.net dashboard](https://dash.bunny.net), create a Pull Zone with your deployed site as its origin.
2. Open the Pull Zone's **Optimizer** tab, enable it, and turn on **Dynamic Image API**.
3. Install the loader and provide it:

```sh
npm install @bunny.net/angular-optimizer
```

```ts
// app.config.ts
import type { ApplicationConfig } from '@angular/core';
import { provideBunnyLoader } from '@bunny.net/angular-optimizer';

export const appConfig: ApplicationConfig = {
  providers: [provideBunnyLoader({ domain: 'my-zone.b-cdn.net' })],
};
```

Build and deploy. Your images now load from the Pull Zone:

```html
<img src="https://my-zone.b-cdn.net/hero.jpg" srcset="https://my-zone.b-cdn.net/hero.jpg?width=800 1x, ..." />
```

If the site itself is served through the Pull Zone, leave out `domain`.

## Usage

Use `NgOptimizedImage` as normal. Angular's `width` is sent to Bunny for every `srcset` candidate.

```html
<img ngSrc="/hero.jpg" width="800" height="534" priority />
<img ngSrc="/hero.jpg" fill sizes="(min-width: 800px) 33vw, 100vw" />
```

Add other [Bunny parameters](https://bunny.net/docs/optimizer/dynamic-images) with `loaderParams` or the `ngSrc` query:

```html
<img ngSrc="/team.jpg" width="600" height="400" [loaderParams]="{ blur: 20, sharpen: true }" />
<img ngSrc="/team.jpg?saturation=-100" width="600" height="400" />
```

`placeholder` images ask Bunny for a small, low quality version.

Remote images are optimized when they're on `domain` or a Pull Zone listed in `remoteZones`. Any other URL is left as it is, so add `disableOptimizedSrcset` to them.

## Options

| Option        | Description                                                                                            |
| ------------- | ------------------------------------------------------------------------------------------------------ |
| `domain`      | Your Pull Zone's hostname. Leave it out when the site is served through the zone.                      |
| `remoteZones` | Other Pull Zones whose remote images should be optimized.                                              |
| `params`      | Default Bunny parameters for every image, e.g. `{ sharpen: true }`.                                    |
| `baseHref`    | What relative paths resolve against. Defaults to the app's base href, or `/` with `createBunnyLoader`. |

`loaderParams` win over the `ngSrc` query, and the query wins over `params`. Angular's `width` always wins. Size parameters (`width`, `height`, `aspect_ratio`, `crop`, `crop_gravity`) are set per image, so they're ignored in `params`.

To provide `IMAGE_LOADER` yourself, use `createBunnyLoader(options)`.

## Good to know

- Relative paths like `assets/hero.jpg` resolve against the app's base href, as they would without a loader. `provideBunnyLoader` reads it from `APP_BASE_HREF` or the document's `<base href>`.
- In dev mode, local images are served as they are, since Bunny can't reach your machine.
- Bunny picks the output format from your Pull Zone settings. Force one with `params: { format: 'webp' }`.
- A loader only knows the width, so crops happen in CSS. Add `aspect_ratio` to `loaderParams` to crop at the edge.
- The `src` fallback is the full-size original. Browsers that support `srcset` never load it.
- Tested with Angular 20, 21 and 22.
