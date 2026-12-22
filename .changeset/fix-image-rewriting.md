---
'@bunny.net/optimizer-core': patch
'@bunny.net/edgescript-optimizer': patch
'@bunny.net/eleventy-optimizer': patch
'@bunny.net/markdown-it-optimizer': patch
'@bunny.net/rehype-optimizer': patch
'@bunny.net/sveltekit-optimizer': patch
---

Fix images that were skipped or got the wrong URLs.

- rehype optimizes Markdown images inside MDX components.
- Edge Scripting encodes spaces in relative paths, which broke the `srcset`.
- VitePress leaves images Vite inlines alone, and no longer fails the build on an image whose size it can't read.
- SvelteKit only adds the original width to the `srcset` when some `widths` are larger than it.
- `position` accepts `0` without a unit, Eleventy reads numeric entities in image URLs, and a malformed root path like `/\` is left alone instead of throwing.
