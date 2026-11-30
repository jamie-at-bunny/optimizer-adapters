# @bunny.net/optimizer-core

Framework-agnostic helpers for building [Bunny Optimizer](https://bunny.net/optimizer/) image URLs. It powers [`@bunny.net/astro-optimizer`](https://www.npmjs.com/package/@bunny.net/astro-optimizer) and [`@bunny.net/next-optimizer`](https://www.npmjs.com/package/@bunny.net/next-optimizer).

> [!WARNING]
> Experimental, and its API may change in any release. Use one of the integrations unless you're building your own.

## Quickstart

```sh
npm install @bunny.net/optimizer-core
```

```ts
import { buildBunnyUrl, normalizeZones, resolveSourceUrl } from '@bunny.net/optimizer-core';

const zones = normalizeZones({ domain: 'my-zone.b-cdn.net' });
const source = resolveSourceUrl('/team.jpg', zones);

if (source) {
  buildBunnyUrl(source, { width: 800, format: 'webp' });
  // https://my-zone.b-cdn.net/team.jpg?width=800&format=webp
}
```

`resolveSourceUrl` returns `undefined` for images Bunny can't optimize, such as remote URLs outside your Pull Zones. `BunnyParams` types every documented parameter.

It has no dependencies and runs in Node, Deno, Bun, edge runtimes and browsers.
