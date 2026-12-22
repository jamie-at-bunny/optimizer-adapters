# @bunny.net/docusaurus-optimizer

Serve [Docusaurus](https://docusaurus.io/) images through [Bunny Optimizer](https://bunny.net/optimizer/). Images in your docs, blog and MDX pages get a `srcset` resized at the edge, including the ones Docusaurus bundles from relative paths like `./team.jpg`.

**[Live demo](https://sites-bunny-optimizer-docusaurus-9xmdpf.b-cdn.net/)**

> [!WARNING]
> Experimental and a work in progress. Pin an exact version.

## Quickstart

1. In the [bunny.net dashboard](https://dash.bunny.net), create a Pull Zone with your deployed site as its origin.
2. Open the Pull Zone's **Optimizer** tab, enable it, and turn on **Dynamic Image API**.
3. Add the plugin and the rehype plugin with your Pull Zone's hostname:

```sh
npm install @bunny.net/docusaurus-optimizer
```

```ts
// docusaurus.config.ts
import { bunnyOptimizer } from '@bunny.net/docusaurus-optimizer';
import type { Config } from '@docusaurus/types';

const bunny = bunnyOptimizer({ domain: 'my-zone.b-cdn.net' });

const config: Config = {
  plugins: [bunny.plugin],
  presets: [
    [
      'classic',
      {
        docs: { rehypePlugins: [bunny.rehype] },
        blog: { rehypePlugins: [bunny.rehype] },
        pages: { rehypePlugins: [bunny.rehype] },
      },
    ],
  ],
  // ...
};

export default config;
```

Build and deploy. Your images now load from the Pull Zone:

```md
![Team](./team.jpg)
```

```html
<img
  src="https://my-zone.b-cdn.net/assets/images/team-a1b2c3.jpg?width=1568"
  alt="Team"
  srcset="https://my-zone.b-cdn.net/assets/images/team-a1b2c3.jpg?width=640 640w, ..., https://my-zone.b-cdn.net/assets/images/team-a1b2c3.jpg?width=1568 1568w"
  sizes="100vw"
  width="1568"
  height="822"
/>
```

If the site itself is served through the Pull Zone, leave out `domain`.

`plugin` and `rehype` work together. Docusaurus turns Markdown images into `require()` calls, which the rehype plugin marks with the size of each `srcset` candidate, and the plugin's loader turns them into Bunny URLs once Docusaurus has bundled them. Both work with Rspack, the default with `future.v4`, and webpack.

## Usage

Markdown images get a `srcset` across `widths`, up to the image's own width, and `sizes` unless they set their own. Set `sizes` to your content column so browsers don't fetch more than they need:

```ts
const bunny = bunnyOptimizer({ domain: 'my-zone.b-cdn.net', sizes: '(min-width: 996px) 75vw, 100vw' });
```

Relative paths and paths in `static/`, like `![Team](/img/team.jpg)`, both work, since Docusaurus bundles both. The bundled URL includes your `baseUrl`.

Remote images on your Pull Zones, and root paths in an MDX `<img>`, have no size to read. Browsers would show a small image at the wrong size if its `srcset` listed widths it doesn't have, so these get one `src` resized to the largest of `widths` instead.

In MDX, an `<img>` with a `width` gets a 1x and 2x `srcset` instead. With a `height` too, it's cropped to cover the box. When Docusaurus bundles the image, the loader reads its size, so the crop is exact:

```mdx
<img src={require('./team.jpg').default} width="400" height="400" alt="Team" />
<img src="/img/team.jpg" width="400" alt="Team" />
```

### Bunny parameters

Add any [Bunny Optimizer parameter](https://bunny.net/docs/optimizer/dynamic-images) to an image's query:

```md
![Grayscale](./team.jpg?saturation=-100)
```

Set defaults for every image with `params`. Parameters in the query win over them. Size parameters (`width`, `height`, `aspect_ratio`, `crop`, `crop_gravity`) are set per image, so they're ignored in `params`.

```ts
bunnyOptimizer({ domain: 'my-zone.b-cdn.net', params: { quality: 75, sharpen: true } });
```

### Remote images

Remote images are optimized when they're on `domain` or a Pull Zone listed in `remoteZones`. Any other URL is left as it is.

```ts
bunnyOptimizer({ domain: 'my-zone.b-cdn.net', remoteZones: ['uploads.b-cdn.net'] });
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

- `docusaurus start` serves your original images, since Bunny can't reach your machine. Images on a Pull Zone still load through Bunny.
- An `<img>` with a literal root path, like `src="/img/team.jpg"`, is used as written, the way Docusaurus itself leaves it, so include your `baseUrl` in it. Markdown images and `require()` don't need to.
- SVGs, images inside a `<picture>`, and images under 10 KB, which Docusaurus inlines as data URLs, are left as they are.
- React pages, the navbar logo and the social card image aren't rewritten. Only MDX content is.
