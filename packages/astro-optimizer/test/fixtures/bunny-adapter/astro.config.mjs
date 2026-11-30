import bunny from '@bunny.net/astro-adapter';
import bunnyOptimizer from '@bunny.net/astro-optimizer';
import { defineConfig } from 'astro/config';

export default defineConfig({
  adapter: bunny(),
  integrations: [bunnyOptimizer({ domain: 'demo.b-cdn.net' })],
});
