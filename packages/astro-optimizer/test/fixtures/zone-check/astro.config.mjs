import bunnyOptimizer from '@bunny.net/astro-optimizer';
import { defineConfig } from 'astro/config';

export default defineConfig({
  integrations: [bunnyOptimizer({ domain: 'demo.b-cdn.net' })],
});
