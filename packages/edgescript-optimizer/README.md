# @bunny.net/edgescript-optimizer

Serve any site's images through [Bunny Optimizer](https://bunny.net/optimizer/) with a [Bunny Edge Scripting](https://bunny.net/edge-scripting/) middleware. Every `<img>` in the HTML that passes through your Pull Zone is resized at the edge, with a `srcset` for those with a `width`, whatever the site is built with. Nothing changes on your origin.

**[Live demo](https://sites-bunny-optimizer-edgescript-eji3sa.b-cdn.net/)**

> [!WARNING]
> Experimental and a work in progress. Pin an exact version.

## Quickstart

1. In the [bunny.net dashboard](https://dash.bunny.net), put a Pull Zone in front of your site.
2. Open the Pull Zone's **Optimizer** tab, enable it, and turn on **Dynamic Image API**.
3. Turn off cache slicing (`EnableCacheSlice` in the API) on the Pull Zone. Bunny Sites and Bunny Storage Pull Zones have it on, and with it the Pull Zone fetches HTML in byte ranges the middleware can't rewrite.
4. Create a middleware Edge Script, connect it to the Pull Zone, and add the middleware:

```ts
import * as BunnySDK from 'npm:@bunny.net/edgescript-sdk';
import { bunnyOptimizer } from 'npm:@bunny.net/edgescript-optimizer';

BunnySDK.net.http.servePullZone().onOriginResponse(bunnyOptimizer());
```

Your origin keeps sending the HTML it always has:

```html
<img src="/photos/team.jpg" width="800" alt="Team" />
```

Visitors get it with a `srcset`, and Bunny resizes each width the first time it's asked for:

```html
<img
  src="/photos/team.jpg?width=800"
  width="800"
  alt="Team"
  srcset="/photos/team.jpg?width=800 1x, /photos/team.jpg?width=1600 2x"
/>
```

The script runs on the Pull Zone that serves the site, so there's no `domain` to set.

## Usage

Images without a `width` get one `src`, resized to the largest of `widths`. The middleware can't see the original's size, and browsers would show a small image at the wrong size if its `srcset` listed widths it doesn't have. Give images a `width` so phones get smaller files, or turn on `measure`.

### Measuring images

With `measure`, the middleware reads the size of images without a `width` from the start of each file, and gives them a `srcset` across `widths`, up to their original width:

```ts
bunnyOptimizer({ measure: true });
```

It makes one request through your Pull Zone for each image, and holds the page back while it does. That only happens when the page isn't cached. It stops after 25 images or about two seconds, and the rest get one `src`. Edge Scripting allows 50 requests for each page, so leave it off if your own middleware makes more than 25.

Relative paths like `photo.jpg` are only measured when the page has a `<base href>`, since the middleware doesn't know the page's path.

### Percentage widths

A percentage `width`, like `width="100%"`, sets the image's size on the page, so those get a `srcset` across `widths`, and `sizes` unless they set their own. Set `sizes` to your content column so browsers don't fetch more than they need:

```ts
bunnyOptimizer({ sizes: '(min-width: 48rem) 48rem, 100vw' });
```

Images with a `width` in pixels get a 1x and 2x `srcset`. With a `height` too, they're cropped to cover the box:

```html
<img src="/hero.jpg" width="400" height="300" alt="" />
```

Root paths, paths relative to the page, and absolute URLs on the site's own hostname are all optimized. Relative paths stay relative and gain Bunny parameters, so the browser resolves them against the page and its `<base href>` as it always has.

Images that already have a `srcset` are left as they are, and so are images inside `<picture>`. Add `bunny:ignore` to leave any other image alone. The attribute is removed from the output.

```html
<img src="/hero.jpg" bunny:ignore alt="" />
```

### With your own middleware

`bunnyOptimizer()` returns a function that takes `onOriginResponse`'s context and returns the response, so you can call it from your own:

```ts
const optimize = bunnyOptimizer();

BunnySDK.net.http.servePullZone().onOriginResponse(async (context) => {
  const response = await optimize(context);

  response.headers.set('x-optimized-by', 'bunny');

  return response;
});
```

### Bunny parameters

Add any [Bunny Optimizer parameter](https://bunny.net/docs/optimizer/dynamic-images) to an image's `src` query:

```html
<img src="/team.jpg?saturation=-100" alt="" />
```

Set defaults for every image with `params`. Parameters in the `src` query win over them. Size parameters (`width`, `height`, `aspect_ratio`, `crop`, `crop_gravity`) are set per image, so they're ignored in `params`.

```ts
bunnyOptimizer({ params: { quality: 75, sharpen: true } });
```

### Remote images

Images on other hosts are optimized when they're on a Pull Zone listed in `remoteZones`. Any other URL is left as it is.

```ts
bunnyOptimizer({ remoteZones: ['uploads.b-cdn.net'] });
```

## Options

| Option        | Description                                                                                                                     |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| `remoteZones` | Other Pull Zones whose remote images should be optimized.                                                                       |
| `params`      | Default Bunny parameters for every image, e.g. `{ sharpen: true }`.                                                             |
| `widths`      | `srcset` widths for images with a percentage `width`. Images without one get the largest. Defaults to `[640, 960, 1280, 1920]`. |
| `sizes`       | `sizes` for images with a percentage `width` and no `sizes`. Defaults to `100vw`.                                               |
| `measure`     | Reads the size of images without a `width`, to give them a `srcset`. Defaults to `false`.                                       |
| `domain`      | Another Pull Zone to serve root paths from, when images aren't served by this one.                                              |

## Good to know

- The middleware runs when a page comes from your origin, so the rewritten HTML is what your Pull Zone caches. Purge the cache after changing the options.
- Only whole `text/html` pages with a 200 status are rewritten. Everything else, including the 206 slices a Pull Zone with cache slicing fetches, is returned as it is.
- It uses Edge Scripting's `HTMLRewriter`, which rewrites the page as it streams, so the page isn't held in memory.
- The middleware can't see the original image size, so crops are centered and widths larger than the original are served at the original size.
- Only `<img>` elements in the HTML are rewritten. Images added by JavaScript in the browser, lazy-loading attributes like `data-src`, and CSS backgrounds aren't.
- SVGs are left as they are.
- With `domain` set, relative paths are left as they are, since only the browser knows the page's path. In a middleware, `request.url` is the origin's path, which on Bunny Storage starts with the storage zone's own folders.
