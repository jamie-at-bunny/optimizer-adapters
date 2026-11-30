import bunnyOptimizer from '@bunny.net/astro-optimizer';
import { defineConfig } from 'astro/config';

import { domain, otherZone } from './zones.mjs';

export default defineConfig({
  integrations: [
    bunnyOptimizer({
      domain,
      remoteZones: [otherZone],
    }),
  ],
  image: {
    domains: ['images.unsplash.com'],
  },
});
