# @bunny.net/rehype-optimizer

Serve Markdown and HTML images through [Bunny Optimizer](https://bunny.net/optimizer/). This [rehype](https://github.com/rehypejs/rehype) plugin gives every `<img>` a `srcset` resized at the edge, and works with unified pipelines, MDX, and anything else that takes rehype plugins.

**[Live demo](https://sites-bunny-optimizer-rehype-c5a5v0.b-cdn.net/)**

> [!WARNING]
> Experimental and a work in progress. Pin an exact version.

## Quickstart

1. In the [bunny.net dashboard](https://dash.bunny.net), create a Pull Zone with your deployed site as its origin.
2. Open the Pull Zone's **Optimizer** tab, enable it, and turn on **Dynamic Image API**.
3. Add the plugin with your Pull Zone's hostname:

```sh
npm install @bunny.net/rehype-optimizer
```

```js
import rehypeBunnyOptimizer from '@bunny.net/rehype-optimizer';

unified()
  .use(remarkParse)
  .use(remarkRehype)
  .use(rehypeBunnyOptimizer, { domain: 'my-zone.b-cdn.net' })
  .use(rehypeStringify);
```

Build and deploy. Your images now load from the Pull Zone:

```md
![Team](/photos/team.jpg)
```

```html
<img
  src="https://my-zone.b-cdn.net/photos/team.jpg?width=1600"
  srcset="https://my-zone.b-cdn.net/photos/team.jpg?width=640 640w, ..., https://my-zone.b-cdn.net/photos/team.jpg?width=1600 1600w"
  sizes="min(100vw, 1600px)"
  alt="Team"
/>
```

If the site itself is served through the Pull Zone, leave out `domain`.

## Usage

Images without a `width` get a `srcset` across `widths`, up to their original width, and `sizes` unless they set their own. Set `sizes` to your content column so browsers don't fetch more than they need, and no narrower, since images without their own CSS size are shown at that width:

```js
.use(rehypeBunnyOptimizer, { domain: 'my-zone.b-cdn.net', sizes: '(min-width: 48rem) 48rem, 100vw' })
```

The plugin reads the original's size from `public`, or the folder you set as `publicDir`, and stops `srcset` and `sizes` there, so small images aren't stretched. It can't read remote images, or files it doesn't find there. Browsers would show a small image at the wrong size if its `srcset` listed widths it doesn't have, so these get one `src` resized to the largest of `widths` instead.

HTML images with a `width` get a 1x and 2x `srcset`. With a `height` too, they're cropped to cover the box:

```html
<img src="/hero.jpg" width="400" height="300" alt="" />
```

Images that already have a `srcset` are left as they are, and so are images inside `<picture>`.

### Bunny parameters

Add any [Bunny Optimizer parameter](https://bunny.net/docs/optimizer/dynamic-images) to an image's `src` query:

```md
![Grayscale](/team.jpg?saturation=-100)
```

Set defaults for every image with `params`. Parameters in the `src` query win over them. Size parameters (`width`, `height`, `aspect_ratio`, `crop`, `crop_gravity`) are set per image, so they're ignored in `params`.

```js
.use(rehypeBunnyOptimizer, { domain: 'my-zone.b-cdn.net', params: { quality: 75, sharpen: true } })
```

### Remote images

Remote images are optimized when they're on `domain` or a Pull Zone listed in `remoteZones`. Any other URL is left as it is.

```js
.use(rehypeBunnyOptimizer, { domain: 'my-zone.b-cdn.net', remoteZones: ['uploads.b-cdn.net'] })
```

### MDX

```js
import { compile } from '@mdx-js/mdx';

await compile(source, { rehypePlugins: [[rehypeBunnyOptimizer, { domain: 'my-zone.b-cdn.net' }]] });
```

Markdown images are optimized, including inside components. `<img>` written as JSX is not, because it isn't an HTML element by the time rehype runs.

## Options

| Option        | Description                                                                                  |
| ------------- | -------------------------------------------------------------------------------------------- |
| `domain`      | Your Pull Zone's hostname. Leave it out when the site is served through the zone.            |
| `remoteZones` | Other Pull Zones whose remote images should be optimized.                                    |
| `params`      | Default Bunny parameters for every image, e.g. `{ sharpen: true }`.                          |
| `widths`      | `srcset` widths for images without a `width`. Defaults to `[640, 960, 1280, 1920]`.          |
| `publicDir`   | The folder your site serves from its root, where image sizes are read. Defaults to `public`. |
| `sizes`       | `sizes` for images without a `width` or `sizes`. Defaults to `100vw`.                        |

## Good to know

- Only root-relative paths (`/team.jpg`) and URLs on your Pull Zones are rewritten. Relative paths like `./team.jpg` are left alone, because your bundler hasn't decided their final URL yet when rehype runs.
- Crops are centered. Widths larger than the original are served at the original size.
- With a base path like `/docs`, the plugin looks for `/docs/team.jpg` at `public/docs/team.jpg`, and doesn't find it. Give those images a `width`.
- In a browser or an edge runtime there are no files to read, so only images with a `width` get a `srcset`.
- SVGs are moved to the Pull Zone without parameters.
- Bunny picks the output format from your Pull Zone settings unless you set `format` in `params` or the `src` query.
- On Astro, use `@bunny.net/astro-optimizer` instead. It already covers Markdown images, and knows their original size.
