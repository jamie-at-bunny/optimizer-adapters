import { defineConfig } from 'vite';
import solid from 'vite-plugin-solid';

const domain = process.env.BUNNY_DOMAIN || 'demo.b-cdn.net';
const otherZone = process.env.BUNNY_OTHER_ZONE || 'other-zone.b-cdn.net';

export default defineConfig({
  plugins: [solid()],
  define: { __BUNNY_DOMAIN__: JSON.stringify(domain), __BUNNY_OTHER_ZONE__: JSON.stringify(otherZone) },
});
