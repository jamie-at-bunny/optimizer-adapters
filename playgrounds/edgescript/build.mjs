import { cp, readdir, readFile, rm, writeFile } from 'node:fs/promises';

import { build } from 'esbuild';

const host = process.env.BUNNY_DOMAIN || 'demo.b-cdn.net';
const otherZone = process.env.BUNNY_OTHER_ZONE || 'other-zone.b-cdn.net';

const here = new URL('.', import.meta.url);
const out = new URL('dist/', here);
const site = new URL('site/', out);

await rm(out, { recursive: true, force: true });

// The origin: hand-written HTML, deployed as it is. The Edge Script rewrites it on the way out of the Pull Zone.
await cp(new URL('site/', here), site, { recursive: true });

for (const file of await readdir(site, { recursive: true })) {
  if (file.endsWith('.html')) {
    const path = new URL(file, site);
    const html = await readFile(path, 'utf8');
    await writeFile(path, html.replaceAll('{{host}}', host).replaceAll('{{otherZone}}', otherZone));
  }
}

// The middleware, bundled into one file for `bunny scripts deploy`.
await build({
  entryPoints: [new URL('src/script.ts', here).pathname],
  outfile: new URL('script.js', out).pathname,
  bundle: true,
  format: 'esm',
  platform: 'neutral',
  mainFields: ['module', 'main'],
  define: { OTHER_ZONE: JSON.stringify(otherZone) },
  logLevel: 'warning',
});

console.log(`Built dist/site for ${host} and dist/script.js`);
