---
'@bunny.net/angular-optimizer': minor
'@bunny.net/astro-optimizer': minor
'@bunny.net/next-optimizer': minor
'@bunny.net/nuxt-optimizer': minor
'@bunny.net/optimizer-core': minor
---

First experimental release.

- `@bunny.net/astro-optimizer` serves `astro:assets` images through Bunny Optimizer: resizing, cover crops positioned with keywords or percentages, quality presets, output formats, global `params`, and a typed per-image `bunny` prop. It supports same-origin sites and extra `remoteZones`, and `astro dev` keeps the project's own image service. With `BUNNYNET_API_KEY` and the optional `@bunny.net/api-client-zod-core`, it checks the Pull Zone's Optimizer settings and types `class` with the zone's Image Classes.
- `@bunny.net/next-optimizer` is a `next/image` loader for the same Pull Zones, including static exports.
- `@bunny.net/angular-optimizer` is an `NgOptimizedImage` loader for the same Pull Zones, with per-image `loaderParams` and low quality placeholders.
- `@bunny.net/nuxt-optimizer` is a Nuxt module that makes Bunny the default Nuxt Image provider: resizing, cover crops with keyword positions, formats, quality, typed Bunny modifiers, and the same Pull Zone check and typed Image Classes as Astro.
- `@bunny.net/optimizer-core` holds what the integrations share: URL building, the mapping from width, height, fit and position to Bunny's resize and crop parameters, and the Pull Zone check.
