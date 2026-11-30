import node from '@astrojs/node';
import bunnyOptimizer from '@bunny.net/astro-optimizer';
import { defineConfig } from 'astro/config';

export default defineConfig({
  output: 'server',
  adapter: node({ mode: 'standalone' }),
  integrations: [bunnyOptimizer({ domain: 'demo.b-cdn.net' })],
});
