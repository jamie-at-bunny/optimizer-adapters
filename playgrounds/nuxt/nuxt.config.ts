const domain = process.env.BUNNY_DOMAIN || 'demo.b-cdn.net';
const otherZone = process.env.BUNNY_OTHER_ZONE || 'other-zone.b-cdn.net';

export default defineNuxtConfig({
  modules: ['@bunny.net/nuxt-optimizer'],
  bunnyOptimizer: { domain, remoteZones: [otherZone] },
  runtimeConfig: { public: { domain, otherZone } },
  app: { head: { title: 'Bunny Optimizer for Nuxt' } },
  nitro: { prerender: { routes: ['/api/image'] } },
  devtools: { enabled: false },
  telemetry: false,
  compatibilityDate: '2026-11-01',
});
