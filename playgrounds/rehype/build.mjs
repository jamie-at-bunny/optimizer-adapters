import { cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';

import rehypeBunnyOptimizer from '@bunny.net/rehype-optimizer';
import rehypeRaw from 'rehype-raw';
import rehypeStringify from 'rehype-stringify';
import remarkParse from 'remark-parse';
import remarkRehype from 'remark-rehype';
import { unified } from 'unified';

const domain = process.env.BUNNY_DOMAIN || 'demo.b-cdn.net';
const otherZone = process.env.BUNNY_OTHER_ZONE || 'other-zone.b-cdn.net';

const here = new URL('.', import.meta.url);
const out = new URL('dist/', here);

const markdown = (await readFile(new URL('content.md', here), 'utf8'))
  .replaceAll('{{domain}}', domain)
  .replaceAll('{{otherZone}}', otherZone);

const body = await unified()
  .use(remarkParse)
  .use(remarkRehype, { allowDangerousHtml: true })
  .use(rehypeRaw)
  .use(rehypeBunnyOptimizer, { domain, remoteZones: [otherZone], sizes: '(min-width: 400px) 400px, 100vw' })
  .use(rehypeStringify)
  .process(markdown);

const template = await readFile(new URL('template.html', here), 'utf8');

await rm(out, { recursive: true, force: true });
await mkdir(out, { recursive: true });
await cp(new URL('public/', here), out, { recursive: true });
await writeFile(new URL('index.html', out), template.replace('<!-- content -->', String(body)));

console.log(`Built dist/index.html with images on ${domain}`);
