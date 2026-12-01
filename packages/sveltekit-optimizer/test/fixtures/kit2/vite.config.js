import { bunnyOptimizer } from '@bunny.net/sveltekit-optimizer/vite';
import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [sveltekit(), bunnyOptimizer({ domain: 'my-zone.b-cdn.net', remoteZones: ['uploads.b-cdn.net'] })],
});
