---
'@bunny.net/astro-optimizer': minor
'@bunny.net/next-optimizer': minor
'@bunny.net/optimizer-core': minor
---

First experimental release.

- `@bunny.net/astro-optimizer` serves `astro:assets` images through Bunny Optimizer: resizing, cover crops positioned with keywords or percentages, quality presets, output formats, global `params`, and a typed per-image `bunny` prop. It supports same-origin sites, extra `remoteZones`, and `@bunny.net/astro-adapter`, and `astro dev` keeps the project's own image service. With `BUNNYNET_API_KEY` and the optional `@bunny.net/api-client-zod-core`, it checks the Pull Zone's Optimizer settings and types `class` with the zone's Image Classes.
- `@bunny.net/next-optimizer` is a `next/image` loader for the same Pull Zones, including static exports.
- `@bunny.net/optimizer-core` holds the framework-agnostic URL building the integrations share.
