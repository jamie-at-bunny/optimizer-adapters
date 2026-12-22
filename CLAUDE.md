# Bunny Optimizer integrations

A pnpm monorepo of npm packages that serve a framework's images through [Bunny Optimizer](https://bunny.net/optimizer/), resized and converted at the edge. Everything is experimental, so breaking changes are expected.

## Layout

- `packages/optimizer-core`: URL building, resizing, cropping and Pull Zone checks. Every other package depends on it.
- `packages/*-optimizer`: one thin integration per framework (Astro, Next.js, Angular, Nuxt, SvelteKit, rehype, markdown-it, Eleventy, Docusaurus, Edge Scripting, Unpic, React Native).
- `playgrounds/*`: an example app per integration. Most build tests build these too, and all but React Native deploy as live demos.
- `scripts/check-playgrounds.mjs`: fetches every image on the deployed playgrounds.

## Commands

Use the Node version in `.nvmrc` and pnpm.

```sh
pnpm install
pnpm test                # build every package, then run all tests (slow, builds real projects)
pnpm lint                # Biome; pnpm format fixes
pnpm typecheck
pnpm check:playgrounds   # type-check the playgrounds
pnpm build && pnpm --filter @bunny.net/astro-optimizer test   # one package
```

Integrations import the built `optimizer-core`, so run `pnpm build` after changing it.

## How it works

- `domain` is the site's Pull Zone hostname. Leave it out when the site itself is served through the zone, and URLs stay relative. `remoteZones` lists other Pull Zones to optimize.
- `resolveSourceUrl` returns `undefined` for images Bunny can't reach. Integrations leave those images alone.
- An image's own parameters win over the global `params`.
- rehype, markdown-it, Eleventy, Docusaurus and Edge Scripting share `createHtmlImageOptimizer` from core.

## Conventions

- Put logic that more than one integration needs in `optimizer-core`. Keep it free of dependencies and Node APIs, since it also runs in browsers, edge runtimes and React Native.
- Build tests snapshot every rendered image. If one changes on purpose, update it with `pnpm --filter <package> exec vitest run -u` and read the diff.
- Add a changeset with `pnpm changeset` when a pull request changes a package.
- Dependencies are pinned to exact versions, except peer dependencies and the published packages' own `dependencies`.
- When an integration's behavior changes, update its README and playground too.

Merging to `main` deploys the playgrounds and opens or updates the "Version packages" pull request. Merging that one publishes to npm.

See [CONTRIBUTING.md](./CONTRIBUTING.md) for snapshot variants, live testing, deploys and releases.
