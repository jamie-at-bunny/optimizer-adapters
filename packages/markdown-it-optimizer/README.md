# @bunny.net/markdown-it-optimizer

Serve Markdown images through [Bunny Optimizer](https://bunny.net/optimizer/). This [markdown-it](https://github.com/markdown-it/markdown-it) plugin gives every image a `srcset` resized at the edge, in VitePress or anything else built on markdown-it.

**[Live demo](https://sites-bunny-optimizer-markdown-it-6qqk2y.b-cdn.net/)**

> [!WARNING]
> Experimental and a work in progress. Pin an exact version.

## Quickstart

1. In the [bunny.net dashboard](https://dash.bunny.net), create a Pull Zone with your deployed site as its origin.
2. Open the Pull Zone's **Optimizer** tab, enable it, and turn on **Dynamic Image API**.
3. Add the plugin with your Pull Zone's hostname:

```sh
npm install @bunny.net/markdown-it-optimizer
```

```js
import MarkdownIt from 'markdown-it';
import markdownItBunnyOptimizer from '@bunny.net/markdown-it-optimizer';

const md = new MarkdownIt().use(markdownItBunnyOptimizer, { domain: 'my-zone.b-cdn.net' });
```

Build and deploy. Your images now load from the Pull Zone:

```md
![Team](/photos/team.jpg)
```

```html
<img
  src="https://my-zone.b-cdn.net/photos/team.jpg?width=1920"
  alt="Team"
  srcset="https://my-zone.b-cdn.net/photos/team.jpg?width=640 640w, ..., https://my-zone.b-cdn.net/photos/team.jpg?width=1920 1920w"
  sizes="100vw"
/>
```

If the site itself is served through the Pull Zone, leave out `domain`.

### VitePress

Use the VitePress entry point. It adds a Vite plugin next to the markdown-it plugin, so images with relative paths like `./team.jpg`, which VitePress bundles itself, are optimized too:

```ts
// .vitepress/config.mts
import { bunnyOptimizer } from '@bunny.net/markdown-it-optimizer/vitepress';
import { defineConfig } from 'vitepress';

const bunny = bunnyOptimizer({ domain: 'my-zone.b-cdn.net', sizes: '(min-width: 688px) 688px, 100vw' });

export default defineConfig({
  markdown: {
    config(md) {
      md.use(bunny.markdownIt);
    },
  },
  vite: { plugins: [bunny.vite] },
});
```

```md
![Team](./team.jpg)
![Team](/team.jpg)
```

The Vite plugin reads the size of each bundled image, so a `width` and `height` crop exactly. Images in `public/`, linked from the root, work as well. `vitepress dev` serves your original images, since Bunny can't reach your machine.

## Usage

Images get a `srcset` across `widths`, and `sizes` unless they set their own. Set `sizes` to your content column so browsers don't fetch more than they need.

With [markdown-it-attrs](https://github.com/arve0/markdown-it-attrs), an image with a `width` gets a 1x and 2x `srcset` instead. With a `height` too, it's cropped to cover the box:

```js
md.use(markdownItAttrs).use(markdownItBunnyOptimizer, { domain: 'my-zone.b-cdn.net' });
```

```md
![Team](/team.jpg){width=400}
![Team](/team.jpg){width=400 height=300}
![Team](/team.jpg){sizes="50vw"}
```

### Bunny parameters

Add any [Bunny Optimizer parameter](https://bunny.net/docs/optimizer/dynamic-images) to an image's `src` query:

```md
![Grayscale](/team.jpg?saturation=-100)
```

Set defaults for every image with `params`. Parameters in the `src` query win over them. Size parameters (`width`, `height`, `aspect_ratio`, `crop`, `crop_gravity`) are set per image, so they're ignored in `params`.

```js
md.use(markdownItBunnyOptimizer, { domain: 'my-zone.b-cdn.net', params: { quality: 75, sharpen: true } });
```

### Remote images

Remote images are optimized when they're on `domain` or a Pull Zone listed in `remoteZones`. Any other URL is left as it is.

```js
md.use(markdownItBunnyOptimizer, { domain: 'my-zone.b-cdn.net', remoteZones: ['uploads.b-cdn.net'] });
```

## Options

| Option        | Description                                                                         |
| ------------- | ----------------------------------------------------------------------------------- |
| `domain`      | Your Pull Zone's hostname. Leave it out when the site is served through the zone.   |
| `remoteZones` | Other Pull Zones whose remote images should be optimized.                           |
| `params`      | Default Bunny parameters for every image, e.g. `{ sharpen: true }`.                 |
| `widths`      | `srcset` widths for images without a `width`. Defaults to `[640, 960, 1280, 1920]`. |
| `sizes`       | `sizes` for images without a `width` or `sizes`. Defaults to `100vw`.               |

## Good to know

- Only root-relative paths (`/team.jpg`) and URLs on your Pull Zones are rewritten. Relative paths are left alone. The VitePress entry point hands them to Vite to bundle and optimize.
- If your site has a base path, include it in image paths, like `/docs/team.jpg`. The plugin doesn't know your site's base path.
- Raw HTML `<img>` tags in Markdown are left alone, because markdown-it doesn't parse them. On Eleventy, use [`@bunny.net/eleventy-optimizer`](https://www.npmjs.com/package/@bunny.net/eleventy-optimizer) to rewrite every image in the built HTML.
- The plugin can't see the original image size, so crops are centered and widths larger than the original are served at the original size.
- SVGs are moved to the Pull Zone without parameters.
- On VitePress, small images that Vite inlines as data URLs are left as they are.
- Works with markdown-it 14 and 15, and runs alongside image rules from other plugins, such as VitePress's.
