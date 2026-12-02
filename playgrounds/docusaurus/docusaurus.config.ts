import { bunnyOptimizer } from '@bunny.net/docusaurus-optimizer';
import type * as Preset from '@docusaurus/preset-classic';
import type { Config } from '@docusaurus/types';

const domain = process.env.BUNNY_DOMAIN || 'demo.b-cdn.net';
const otherZone = process.env.BUNNY_OTHER_ZONE || 'other-zone.b-cdn.net';

const bunny = bunnyOptimizer({ domain, remoteZones: [otherZone], sizes: '(min-width: 400px) 400px, 100vw' });

const config: Config = {
  title: 'Bunny Optimizer for Docusaurus',
  tagline: 'Docusaurus images served through Bunny Optimizer',
  url: `https://${domain}`,
  baseUrl: process.env.BASE_URL || '/',
  onBrokenLinks: 'throw',
  // Rspack by default. `DOCUSAURUS_BUNDLER=webpack` builds with webpack, to test both.
  future: { v4: true, faster: process.env.DOCUSAURUS_BUNDLER !== 'webpack' },
  plugins: [bunny.plugin],
  markdown: {
    // Puts the Pull Zone hostnames into the remote image cases.
    preprocessor: ({ fileContent }) =>
      fileContent.replaceAll('BUNNY_DOMAIN', domain).replaceAll('BUNNY_OTHER_ZONE', otherZone),
  },
  presets: [
    [
      'classic',
      {
        docs: { routeBasePath: '/', rehypePlugins: [bunny.rehype] },
        blog: false,
        pages: { rehypePlugins: [bunny.rehype] },
      } satisfies Preset.Options,
    ],
  ],
  themeConfig: {
    navbar: { title: 'Bunny Optimizer', logo: { alt: '', src: 'img/logo.svg' } },
  } satisfies Preset.ThemeConfig,
};

export default config;
