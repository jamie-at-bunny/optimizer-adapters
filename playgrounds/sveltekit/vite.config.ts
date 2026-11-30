import { bunnyOptimizer } from '@bunny.net/sveltekit-optimizer/vite';
import adapter from '@sveltejs/adapter-static';
import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig } from 'vite';

const domain = process.env.BUNNY_DOMAIN || 'demo.b-cdn.net';
const otherZone = process.env.BUNNY_OTHER_ZONE || 'other-zone.b-cdn.net';

export default defineConfig({
  plugins: [sveltekit({ adapter: adapter() }), bunnyOptimizer({ domain, remoteZones: [otherZone] })],
  define: { __BUNNY_DOMAIN__: JSON.stringify(domain), __BUNNY_OTHER_ZONE__: JSON.stringify(otherZone) },
});
