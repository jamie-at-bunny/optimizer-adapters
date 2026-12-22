---
'@bunny.net/angular-optimizer': minor
'@bunny.net/astro-optimizer': minor
'@bunny.net/next-optimizer': minor
'@bunny.net/nuxt-optimizer': minor
'@bunny.net/optimizer-core': minor
'@bunny.net/eleventy-optimizer': minor
'@bunny.net/markdown-it-optimizer': minor
'@bunny.net/rehype-optimizer': minor
'@bunny.net/sveltekit-optimizer': minor
'@bunny.net/unpic-optimizer': minor
'@bunny.net/react-native-optimizer': minor
'@bunny.net/docusaurus-optimizer': minor
'@bunny.net/edgescript-optimizer': minor
---

First experimental release.

- `@bunny.net/astro-optimizer` serves `astro:assets` images through Bunny Optimizer: resizing, cover crops positioned with keywords or percentages, quality presets, output formats, global `params`, and a typed per-image `bunny` prop. It supports same-origin sites and extra `remoteZones`, and `astro dev` keeps the project's own image service. The `bunnyPlaceholder` prop adds an inline blurred or average-colour placeholder. With `BUNNYNET_API_KEY` and the optional `@bunny.net/api-client-zod-core`, it checks the Pull Zone's Optimizer settings and types `class` with the zone's Image Classes.
- `@bunny.net/next-optimizer` is a `next/image` loader for the same Pull Zones, including static exports. `createBunnyPlaceholder` makes inline blurred or average-colour placeholders for remote and `public/` images.
- `@bunny.net/angular-optimizer` is an `NgOptimizedImage` loader for the same Pull Zones, with per-image `loaderParams` and low quality placeholders.
- `@bunny.net/nuxt-optimizer` is a Nuxt module that makes Bunny the default Nuxt Image provider: resizing, cover crops with keyword positions, formats, quality, typed Bunny modifiers, and the same Pull Zone check and typed Image Classes as Astro.
- `@bunny.net/sveltekit-optimizer` is an `<Image>` component and Vite plugin for SvelteKit on the same Pull Zones: 1x and 2x or responsive `srcset`s, cover crops with keyword positions, formats, quality, priority preloads, and `?bunny` imports that carry the original size for exact crops. `bunnyImage()` returns the same attributes without the component.
- `@bunny.net/rehype-optimizer` is a rehype plugin for Markdown, MDX and HTML images on the same Pull Zones: a responsive `srcset` for Markdown images, 1x and 2x for HTML images with a `width`, cover crops with a `height`, and Bunny parameters from the `src` query or global `params`.
- `@bunny.net/markdown-it-optimizer` does the same for markdown-it, with widths and crops from markdown-it-attrs. Its VitePress entry point adds a Vite plugin, so images VitePress bundles from relative paths are optimized too, with exact crops.
- `@bunny.net/eleventy-optimizer` rewrites every `<img>` in Eleventy's HTML output, from Markdown, templates or HTML, after the HTML `<base>` plugin so `pathPrefix` is kept. It resolves paths relative to the page, skips images marked `bunny:ignore`, serves local images as they are under `--serve`, and adds a `bunnyUrl` filter.
- `@bunny.net/unpic-optimizer` is an image transformer for Unpic, so SolidJS, Qwik, Lit, Preact and every other Unpic framework serve images from the same Pull Zones: resizing, cover crops with keyword positions, quality, Bunny parameters from `operations` or the `src` query, and global `params`.
- `@bunny.net/react-native-optimizer` builds `source` arrays for expo-image and React Native's `<Image>`, with a Bunny URL at each width, so iOS, Android and the web load the size each screen needs: cover crops with keyword positions, quality, formats, low quality placeholders and global `params`. It works with React Native's built-in `URL`, so it needs no polyfill.
- `@bunny.net/docusaurus-optimizer` is a Docusaurus plugin and rehype plugin for docs, blog and MDX pages on the same Pull Zones. Markdown images Docusaurus bundles from relative paths or `static/` get a `srcset` up to their own width, `<img>` tags with a `width` get 1x and 2x with exact crops, and it works with Rspack and webpack. `docusaurus start` serves local images as they are.
- `@bunny.net/edgescript-optimizer` is a Bunny Edge Scripting middleware that rewrites every `<img>` in the HTML passing through a Pull Zone, so any site's images are resized at the edge, with a `srcset` for those with a `width` without changes on the origin. Root paths, paths relative to the page and absolute URLs on the site's own hostname are all optimized, relative paths keep working with `<base href>`, and images marked `bunny:ignore` are skipped.
- `@bunny.net/optimizer-core` holds what the integrations share: URL building, the mapping from width, height, fit and position to Bunny's resize and crop parameters, the `<img>` rewriting shared by the rehype, markdown-it, Eleventy and Docusaurus plugins and the Edge Scripting middleware, the image imports bundler plugins turn into Bunny URLs, and the Pull Zone check.
