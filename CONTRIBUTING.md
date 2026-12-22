# Contributing

## Setup

Use the Node version in `.nvmrc` (`nvm use`) and the pnpm version in `packageManager`. CI runs the same Node version, and `pnpm install` refuses other Node majors.

Dependencies are pinned to exact versions, and `pnpm add` saves them that way. Peer dependency ranges and the published packages' own `dependencies` stay as ranges, so they dedupe in your users' projects.

`pnpm-workspace.yaml` also holds back versions younger than three days, refuses a version with less provenance than an earlier release of the same package, and fails on any new dependency with an install script until it's added to `onlyBuiltDependencies` or `ignoredBuiltDependencies`. If `pnpm install` fails with `ERR_PNPM_IGNORED_BUILDS` for a package that's already listed, your `node_modules` predates the setting: run `pnpm install --force` once.

```sh
pnpm install
pnpm test
```

## Layout

| Path                                                                                                                                | What's there                                           |
| ----------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------ |
| `packages/optimizer-core`                                                                                                           | URL building shared by every integration               |
| `packages/astro-optimizer`                                                                                                          | The Astro image service                                |
| `packages/next-optimizer`                                                                                                           | The Next.js image loader                               |
| `packages/angular-optimizer`                                                                                                        | The Angular image loader                               |
| `packages/nuxt-optimizer`                                                                                                           | The Nuxt Image module                                  |
| `packages/sveltekit-optimizer`                                                                                                      | The SvelteKit image component and Vite plugin          |
| `packages/markdown-it-optimizer`                                                                                                    | The markdown-it plugin, for VitePress                  |
| `packages/eleventy-optimizer`                                                                                                       | The Eleventy plugin                                    |
| `packages/rehype-optimizer`                                                                                                         | The rehype plugin for Markdown, MDX and HTML           |
| `packages/unpic-optimizer`                                                                                                          | The Unpic transformer, for SolidJS, Qwik, Lit and more |
| `packages/react-native-optimizer`                                                                                                   | Image sources for React Native and expo-image          |
| `packages/docusaurus-optimizer`                                                                                                     | The Docusaurus plugin and rehype plugin                |
| `packages/edgescript-optimizer`                                                                                                     | The Edge Scripting middleware, for any site            |
| `playgrounds/astro`, `next`, `angular`, `nuxt`, `sveltekit`, `rehype`, `vitepress`, `eleventy`, `unpic`, `docusaurus`, `edgescript` | One example per feature. The build tests use them too. |
| `playgrounds/react-native`                                                                                                          | An Expo app, for the iOS simulator, Expo Go or the web |

## Commands

```sh
pnpm test                # build every package, then run their tests
pnpm lint                # Biome
pnpm typecheck
pnpm check:playgrounds   # type-check the playgrounds against the built packages

pnpm astro:dev           # run a playground
pnpm next:dev
pnpm angular:dev
pnpm nuxt:dev
pnpm sveltekit:dev
pnpm unpic:dev
pnpm react-native:dev    # Expo: press i for the iOS simulator, w for the web
pnpm docusaurus:dev
pnpm astro:build         # build a playground with Bunny URLs
pnpm next:build
pnpm angular:build
pnpm nuxt:build
pnpm sveltekit:build
pnpm rehype:build
pnpm markdown-it:build
pnpm unpic:build
pnpm react-native:build  # export the Expo app for the web
pnpm docusaurus:build
```

The tests build real Astro, Next.js, Angular, Nuxt and SvelteKit projects, so they take a minute. CI also runs them against Astro 5.16.6, 6 and 7, Next.js 15 and 16, Angular 20, 21 and 22, and Nuxt 4.4 with Nuxt Image 2.0.

### Snapshots

Each build test also records every image the playground renders in `test/__snapshots__/*.txt`, using `packages/optimizer-core/test/image-snapshot.ts`: its URLs, one `srcset` candidate per line, and its sizes and loading hints, case by case. Hashed file names read `[hash]`, and nothing else the framework renders is kept, so the snapshot only changes when an image does. A change to an integration, or a framework release that renders images differently, fails the test until the snapshot is updated:

```sh
pnpm --filter @bunny.net/astro-optimizer exec vitest run -u
```

Read the diff before committing it. CI never writes snapshots, so a missing one fails there too.

A matrix job on an older framework version that renders images differently sets `SNAPSHOT_VARIANT`, and keeps its snapshots in `__snapshots__/<variant>/`. Astro 5, Astro 6 and Nuxt Image 2.0.0 have one; every other version must match the main snapshots. To update a variant, install that version as the job in `ci.yml` does and run the tests with the variable set.

## Testing on a real Pull Zone

1. Deploy a playground's build output anywhere public.
2. Create a Pull Zone with that site as its origin, and turn on Optimizer and the Dynamic Image API.
3. Rebuild with the Pull Zone's hostname and deploy again:

```sh
BUNNY_DOMAIN=my-zone.b-cdn.net pnpm astro:build
NEXT_PUBLIC_BUNNY_DOMAIN=my-zone.b-cdn.net pnpm next:build
BUNNY_DOMAIN=my-zone.b-cdn.net pnpm angular:build
BUNNY_DOMAIN=my-zone.b-cdn.net pnpm nuxt:build
BUNNY_DOMAIN=my-zone.b-cdn.net pnpm sveltekit:build
BUNNY_DOMAIN=my-zone.b-cdn.net pnpm rehype:build
BUNNY_DOMAIN=my-zone.b-cdn.net pnpm eleventy:build
BUNNY_DOMAIN=my-zone.b-cdn.net pnpm markdown-it:build
BUNNY_DOMAIN=my-zone.b-cdn.net pnpm unpic:build
```

The test images have labeled corners, so you can check crops by eye.

To check the Astro URLs against a live zone automatically:

```sh
BUNNY_LIVE_IMAGE=https://my-zone.b-cdn.net/photo.jpg pnpm --filter @bunny.net/astro-optimizer test test/live.test.ts
```

## Live playgrounds

Once CI passes, every merge to `main` deploys the playgrounds, apart from React Native, to bunny.net static sites. The [README](./README.md) links each one. Each site's own Pull Zone optimizes its images. The Astro and Next.js "other Pull Zone" examples load from each other, and the rest load from the Astro site.

The sites already exist. To recreate them:

```sh
bunny sites create bunny-optimizer-astro --no-link
bunny sites create bunny-optimizer-next --no-link
bunny sites create bunny-optimizer-angular --no-link
bunny sites create bunny-optimizer-nuxt --no-link
bunny sites create bunny-optimizer-sveltekit --no-link
bunny sites create bunny-optimizer-rehype --no-link
bunny sites create bunny-optimizer-eleventy --no-link
bunny sites create bunny-optimizer-markdown-it --no-link
bunny sites create bunny-optimizer-unpic --no-link
bunny sites create bunny-optimizer-docusaurus --no-link
bunny sites create bunny-optimizer-edgescript --no-link
```

Turn on Optimizer and the Dynamic Image API in each site's Pull Zone. Then give CI the API key and each site's hostname, from `bunny sites show <site>`:

```sh
gh secret set BUNNYNET_API_KEY
gh variable set ASTRO_PLAYGROUND_HOST --body sites-bunny-optimizer-astro-cz7464.b-cdn.net
gh variable set NEXT_PLAYGROUND_HOST --body sites-bunny-optimizer-next-22ybic.b-cdn.net
gh variable set ANGULAR_PLAYGROUND_HOST --body sites-bunny-optimizer-angular-2hml44.b-cdn.net
gh variable set NUXT_PLAYGROUND_HOST --body sites-bunny-optimizer-nuxt-efodan.b-cdn.net
gh variable set SVELTEKIT_PLAYGROUND_HOST --body sites-bunny-optimizer-sveltekit-tw9vtx.b-cdn.net
gh variable set REHYPE_PLAYGROUND_HOST --body sites-bunny-optimizer-rehype-c5a5v0.b-cdn.net
gh variable set ELEVENTY_PLAYGROUND_HOST --body sites-bunny-optimizer-eleventy-498wtu.b-cdn.net
gh variable set MARKDOWN_IT_PLAYGROUND_HOST --body sites-bunny-optimizer-markdown-it-6qqk2y.b-cdn.net
gh variable set UNPIC_PLAYGROUND_HOST --body sites-bunny-optimizer-unpic-bnje2u.b-cdn.net
gh variable set DOCUSAURUS_PLAYGROUND_HOST --body sites-bunny-optimizer-docusaurus-9xmdpf.b-cdn.net
gh variable set EDGESCRIPT_PLAYGROUND_HOST --body sites-bunny-optimizer-edgescript-eji3sa.b-cdn.net
```

The Edge Scripting playground also needs a middleware Edge Script connected to its site's Pull Zone, with cache slicing turned off, as in the [edgescript-optimizer quickstart](./packages/edgescript-optimizer#quickstart). Give CI the script's ID with `gh variable set EDGESCRIPT_PLAYGROUND_SCRIPT_ID`.

The deploy job skips itself until the Astro and Next.js variables are set, and each other playground's steps until its own variable is.

After deploying, CI loads each playground and fetches every image on it through its Pull Zone, failing on anything but a `200` image of the format, size and shape asked for, or a page without Optimizer URLs. The [Live workflow](./.github/workflows/live.yml) runs the same check and `live.test.ts` every morning, so a change on the Optimizer side shows up without a push, and opens an issue when either fails. To run the check yourself:

```sh
ASTRO_PLAYGROUND_HOST=sites-bunny-optimizer-astro-cz7464.b-cdn.net node scripts/check-playgrounds.mjs
```

## Releasing

Run `pnpm changeset` in any pull request that changes a package. Merging to `main` opens a "Version packages" pull request, and merging that publishes to npm once CI passes.
