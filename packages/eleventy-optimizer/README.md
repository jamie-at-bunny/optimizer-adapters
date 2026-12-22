# @bunny.net/eleventy-optimizer

Serve Eleventy images through [Bunny Optimizer](https://bunny.net/optimizer/). Every `<img>` in your built HTML gets a `srcset` resized at the edge, whether it was written in Markdown, Nunjucks, Liquid or plain HTML.

**[Live demo](https://sites-bunny-optimizer-eleventy-498wtu.b-cdn.net/)**

> [!WARNING]
> Experimental and a work in progress. Pin an exact version.

## Quickstart

1. In the [bunny.net dashboard](https://dash.bunny.net), create a Pull Zone with your deployed site as its origin.
2. Open the Pull Zone's **Optimizer** tab, enable it, and turn on **Dynamic Image API**.
3. Add the plugin with your Pull Zone's hostname:

```sh
npm install @bunny.net/eleventy-optimizer
```

```js
// eleventy.config.js
import eleventyBunnyOptimizer from '@bunny.net/eleventy-optimizer';

export default function (eleventyConfig) {
  eleventyConfig.addPlugin(eleventyBunnyOptimizer, { domain: 'my-zone.b-cdn.net' });
}
```

Build and deploy. Your images now load from the Pull Zone:

```md
![Team](/photos/team.jpg)
```

```html
<img
  src="https://my-zone.b-cdn.net/photos/team.jpg?width=1600"
  alt="Team"
  srcset="https://my-zone.b-cdn.net/photos/team.jpg?width=640 640w, ..., https://my-zone.b-cdn.net/photos/team.jpg?width=1600 1600w"
  sizes="min(100vw, 1600px)"
/>
```

If the site itself is served through the Pull Zone, leave out `domain`.

## Usage

Images without a `width` get a `srcset` across `widths`, up to their original width, and `sizes` unless they set their own. Set `sizes` to your content column so browsers don't fetch more than they need, and no narrower, since images without their own CSS size are shown at that width:

```js
eleventyConfig.addPlugin(eleventyBunnyOptimizer, {
  domain: 'my-zone.b-cdn.net',
  sizes: '(min-width: 48rem) 48rem, 100vw',
});
```

The plugin reads the original's size from the files Eleventy copies to your output and stops `srcset` and `sizes` there, so small images aren't stretched. It can't read remote images, or files copied with a glob to a different folder. Browsers would show a small image at the wrong size if its `srcset` listed widths it doesn't have, so these get one `src` resized to the largest of `widths` instead.

Images with a `width` get a 1x and 2x `srcset`. With a `height` too, they're cropped to cover the box:

```html
<img src="/hero.jpg" width="400" height="300" alt="" />
```

Paths relative to the page, like `photo.jpg` on `/blog/post/`, are resolved to `/blog/post/photo.jpg`. Make sure the file is copied to your output, for example with `addPassthroughCopy`.

Images that already have a `srcset` are left as they are, and so are images inside `<picture>`. Add `bunny:ignore` to leave any other image alone. The attribute is removed from the output.

```html
<img src="/hero.jpg" bunny:ignore alt="" />
```

### The `bunnyUrl` filter

For URLs outside an `<img>`, like CSS backgrounds or Open Graph images, use the `bunnyUrl` filter with an optional width and height:

```njk
<meta property="og:image" content="{{ ('https://my-zone.b-cdn.net/hero.jpg') | bunnyUrl(1200, 630) }}" />
<div style="background-image: url({{ '/hero.jpg' | bunnyUrl(1600) }})"></div>
```

In Liquid, that's `{{ '/hero.jpg' | bunnyUrl: 1600 }}`. Root paths get your `pathPrefix`, so there's no need to run them through `url` first.

### Bunny parameters

Add any [Bunny Optimizer parameter](https://bunny.net/docs/optimizer/dynamic-images) to an image's `src` query:

```md
![Grayscale](/team.jpg?saturation=-100)
```

Set defaults for every image with `params`. Parameters in the `src` query win over them. Size parameters (`width`, `height`, `aspect_ratio`, `crop`, `crop_gravity`) are set per image, so they're ignored in `params` for `<img>` elements.

```js
eleventyConfig.addPlugin(eleventyBunnyOptimizer, { domain: 'my-zone.b-cdn.net', params: { quality: 75 } });
```

### Remote images

Remote images are optimized when they're on `domain` or a Pull Zone listed in `remoteZones`. Any other URL is left as it is.

```js
eleventyConfig.addPlugin(eleventyBunnyOptimizer, { domain: 'my-zone.b-cdn.net', remoteZones: ['uploads.b-cdn.net'] });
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

- The plugin runs as a transform after Eleventy's own HTML transforms, so it sees the final URLs, including the `pathPrefix` added by the HTML `<base>` plugin. Only `.html` output is changed.
- `eleventy --serve` and `--watch` serve your original local images, since Bunny can't reach your machine. Remote images on your Pull Zones still go through Bunny.
- Crops are centered. Widths larger than the original are served at the original size.
- SVGs are moved to the Pull Zone without parameters.
- If you also use Eleventy Image's HTML transform, this plugin leaves the `<picture>` elements it outputs alone.
- Requires Eleventy 3.
