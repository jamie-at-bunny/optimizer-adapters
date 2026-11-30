import { build, dev, sync } from 'astro';

const [command, root] = process.argv.slice(2);
const logLevel = 'error';

if (command === 'build') {
  await build({ root, logLevel });
} else if (command === 'sync') {
  await sync({ root, logLevel: 'warn' });
} else if (command === 'dev') {
  const server = await dev({ root, logLevel, server: { port: 0 } });
  const origin = `http://localhost:${server.address.port}`;
  const html = await (await fetch(new URL('/', origin))).text();

  const urls = [...html.replaceAll('&amp;', '&').matchAll(/\/_image\?[^"'\s,)]+/g)].map(([url]) => url);
  const localImages = new Set(
    urls.filter((url) => !/^https?:/.test(new URL(url, origin).searchParams.get('href') ?? '')),
  );
  const failed = [];

  for (const url of localImages) {
    const response = await fetch(new URL(url, origin));

    if (!response.ok) {
      failed.push(`${response.status} ${url}`);
    }
  }

  await server.stop();

  if (failed.length > 0) {
    throw new Error(`Dev image requests failed:\n${failed.join('\n')}`);
  }

  process.stdout.write(html);
} else {
  throw new Error(`Unknown command "${command}"`);
}
