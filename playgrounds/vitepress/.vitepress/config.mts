import { bunnyOptimizer } from '@bunny.net/markdown-it-optimizer/vitepress';
import markdownItAttrs from 'markdown-it-attrs';
import { defineConfig } from 'vitepress';

const domain = process.env.BUNNY_DOMAIN || 'demo.b-cdn.net';
const otherZone = process.env.BUNNY_OTHER_ZONE || 'other-zone.b-cdn.net';

const bunny = bunnyOptimizer({ domain, remoteZones: [otherZone], sizes: '(min-width: 400px) 400px, 100vw' });

export default defineConfig({
  title: 'Bunny Optimizer for markdown-it',
  description: 'VitePress pages with images served through Bunny Optimizer',
  vite: {
    plugins: [
      bunny.vite,
      {
        // Puts the Pull Zone hostnames into the remote image cases before VitePress renders the Markdown.
        name: 'playground-hosts',
        enforce: 'pre',
        transform: (code, id) =>
          id.endsWith('.md')
            ? code.replaceAll('BUNNY_DOMAIN', domain).replaceAll('BUNNY_OTHER_ZONE', otherZone)
            : undefined,
      },
    ],
  },
  markdown: {
    config(md) {
      md.use(markdownItAttrs).use(bunny.markdownIt);
    },
  },
});
