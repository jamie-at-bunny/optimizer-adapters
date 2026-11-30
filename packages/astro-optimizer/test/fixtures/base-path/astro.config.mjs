import bunnyOptimizer from '@bunny.net/astro-optimizer';
import { defineConfig } from 'astro/config';

export default defineConfig({
  base: '/docs',
  integrations: [bunnyOptimizer({ domain: 'https://cdn.example.com/', params: { sharpen: true } })],
  image: {
    layout: 'constrained',
    responsiveStyles: true,
  },
});
