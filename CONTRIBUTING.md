# Contributing

## Setup

You need Node 24 (see `.nvmrc`) and pnpm.

```sh
pnpm install
pnpm test
```

## Layout

| Path                        | What's there                                           |
| --------------------------- | ------------------------------------------------------ |
| `packages/optimizer-core`   | URL building shared by every integration               |
| `packages/astro-optimizer`  | The Astro image service                                |
| `packages/next-optimizer`   | The Next.js image loader                               |
| `playgrounds/astro`, `next` | One example per feature. The build tests use them too. |

## Commands

```sh
pnpm test                # build every package, then run their tests
pnpm lint                # Biome
pnpm typecheck
pnpm check:playgrounds   # type-check the playgrounds against the built packages

pnpm astro:dev           # run a playground
pnpm next:dev
pnpm astro:build         # build a playground with Bunny URLs
pnpm next:build
```

The tests build real Astro and Next.js projects, so they take a minute. CI also runs them against Astro 5.16.6, 6 and 7, and Next.js 15 and 16.

## Testing on a real Pull Zone

1. Deploy a playground's build output anywhere public.
2. Create a Pull Zone with that site as its origin, and turn on Optimizer and the Dynamic Image API.
3. Rebuild with the Pull Zone's hostname and deploy again:

```sh
BUNNY_DOMAIN=my-zone.b-cdn.net pnpm astro:build
NEXT_PUBLIC_BUNNY_DOMAIN=my-zone.b-cdn.net pnpm next:build
```

The test images have labelled corners, so you can check crops by eye.

To check the Astro URLs against a live zone automatically:

```sh
BUNNY_LIVE_IMAGE=https://my-zone.b-cdn.net/photo.jpg pnpm --filter @bunny.net/astro-optimizer test test/live.test.ts
```

## Live playgrounds

Every merge to `main` deploys both playgrounds to bunny.net static sites, once CI passes: [Astro](https://sites-bunny-optimizer-astro-cz7464.b-cdn.net/) and [Next.js](https://sites-bunny-optimizer-next-22ybic.b-cdn.net/). Each site's own Pull Zone optimizes its images, and each playground's "other Pull Zone" example loads from the other site.

The sites already exist. To recreate them:

```sh
bunny sites create bunny-optimizer-astro --no-link
bunny sites create bunny-optimizer-next --no-link
```

Turn on Optimizer and the Dynamic Image API in each site's Pull Zone. Then give CI the API key and each site's hostname, from `bunny sites show <site>`:

```sh
gh secret set BUNNYNET_API_KEY
gh variable set ASTRO_PLAYGROUND_HOST --body sites-bunny-optimizer-astro-cz7464.b-cdn.net
gh variable set NEXT_PLAYGROUND_HOST --body sites-bunny-optimizer-next-22ybic.b-cdn.net
```

The deploy job skips itself until both variables are set.

## Releasing

Run `pnpm changeset` in any pull request that changes a package. Merging to `main` opens a "Version packages" pull request, and merging that publishes to npm once CI passes.
