import eleventyBunnyOptimizer from '@bunny.net/eleventy-optimizer';

const domain = process.env.BUNNY_DOMAIN || 'demo.b-cdn.net';
const otherZone = process.env.BUNNY_OTHER_ZONE || 'other-zone.b-cdn.net';

export default function (eleventyConfig) {
  eleventyConfig.addPassthroughCopy({ 'src/public': '/' });
  eleventyConfig.addPassthroughCopy('src/blog/*.jpg');
  eleventyConfig.addGlobalData('domain', domain);
  eleventyConfig.addGlobalData('otherZone', otherZone);

  eleventyConfig.addPlugin(eleventyBunnyOptimizer, {
    domain,
    remoteZones: [otherZone],
    sizes: '(min-width: 400px) 400px, 100vw',
  });
}

export const config = { dir: { input: 'src' } };
