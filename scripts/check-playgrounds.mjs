// Loads each deployed playground and fetches every image URL on it from Bunny Optimizer, to catch changes on the
// Optimizer side that the build tests, which never leave the machine, can't see.
//
// Reads the playground hostnames from the *_PLAYGROUND_HOST environment variables CI already has. A playground whose
// variable is unset is skipped.
//
//   ASTRO_PLAYGROUND_HOST=sites-….b-cdn.net node scripts/check-playgrounds.mjs

import { imageSize } from 'image-size';

/** The pages to load on each playground. Unpic is left out: its images are rendered in the browser. */
const PAGES = {
  ASTRO_PLAYGROUND_HOST: ['/', '/markdown/'],
  NEXT_PLAYGROUND_HOST: ['/'],
  ANGULAR_PLAYGROUND_HOST: ['/'],
  NUXT_PLAYGROUND_HOST: ['/'],
  SVELTEKIT_PLAYGROUND_HOST: ['/'],
  REHYPE_PLAYGROUND_HOST: ['/'],
  MARKDOWN_IT_PLAYGROUND_HOST: ['/'],
  ELEVENTY_PLAYGROUND_HOST: ['/'],
  DOCUSAURUS_PLAYGROUND_HOST: ['/'],
  EDGESCRIPT_PLAYGROUND_HOST: ['/'],
};

const FORMATS = { jpeg: 'image/jpeg', jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp', avif: 'image/avif' };
const CONCURRENCY = 8;

const hosts = Object.fromEntries(
  Object.keys(PAGES)
    .map((name) => [name, process.env[name]?.trim()])
    .filter(([, host]) => host),
);
const zones = new Set(Object.values(hosts));

if (zones.size === 0) {
  console.error('No *_PLAYGROUND_HOST variables are set.');
  process.exit(1);
}

function decode(value) {
  return value.replaceAll('&amp;', '&').replaceAll('&#38;', '&').replaceAll('&#x26;', '&').replaceAll('&quot;', '"');
}

/** Every image URL in img and source tags, and in the data-src attributes some playgrounds use for a helper. */
function imageUrls(html, page) {
  const urls = new Set();

  for (const [tag] of html.matchAll(/<(?:img|source|div)\b[^>]*>/gi)) {
    for (const [, name, quoted, bare] of tag.matchAll(/\s(src|srcset|data-src)=(?:"([^"]*)"|([^\s>]+))/gi)) {
      const value = decode(quoted ?? bare);
      const candidates = name.toLowerCase() === 'srcset' ? value.split(/,\s+/).map((c) => c.split(/\s+/)[0]) : [value];

      for (const candidate of candidates) {
        if (candidate && !candidate.startsWith('data:')) {
          urls.add(new URL(candidate, page).href);
        }
      }
    }
  }

  return [...urls];
}

async function fetchWithRetry(url) {
  for (let attempt = 1; ; attempt++) {
    try {
      const response = await fetch(url, { headers: { 'user-agent': 'bunny-optimizer-playground-check' } });

      if (response.status < 500 || attempt === 3) {
        return response;
      }
    } catch (error) {
      if (attempt === 3) {
        throw error;
      }
    }

    await new Promise((done) => setTimeout(done, 2000 * attempt));
  }
}

/**
 * What's wrong with an image's size for the `width`, `height`, `crop` and `aspect_ratio` in its URL, if anything. With
 * Optimizer or the Dynamic Image API off, a Pull Zone ignores them and serves the original with a 200. Bunny doesn't
 * enlarge images, so one can be smaller than asked for, but never larger or another shape.
 */
function sizeProblem(params, { width, height }) {
  const [maxWidth, maxHeight] = ['width', 'height'].map((name) => Number(params.get(name)) || Number.POSITIVE_INFINITY);

  if (width > maxWidth + 1 || height > maxHeight + 1) {
    return `asked for ${params}, got ${width}x${height}`;
  }

  // `aspect_ratio` wins over `crop`.
  const [ratioWidth, ratioHeight] = (
    params.get('aspect_ratio')?.split(':') ??
    params.get('crop')?.split(',') ??
    []
  ).map(Number);

  // Rounding moves either side by up to a pixel.
  if (
    ratioWidth &&
    ratioHeight &&
    Math.abs(height - (width * ratioHeight) / ratioWidth) > 1 + ratioHeight / ratioWidth
  ) {
    return `asked for ${params}, got ${width}x${height}`;
  }
}

async function checkImage(url) {
  const response = await fetchWithRetry(url);
  const type = response.headers.get('content-type') ?? '';
  const bytes = new Uint8Array(await response.arrayBuffer());
  const params = new URL(url).searchParams;
  const format = params.get('format');

  if (response.status !== 200) {
    return `${response.status} ${response.statusText}`;
  }

  if (!type.startsWith('image/')) {
    return `content-type is ${type || 'missing'}`;
  }

  if (bytes.length === 0) {
    return 'empty body';
  }

  if (format && FORMATS[format] && !type.startsWith(FORMATS[format])) {
    return `asked for format=${format}, got ${type}`;
  }

  if (params.size > 0) {
    return sizeProblem(params, imageSize(bytes));
  }
}

async function pool(items, worker) {
  const queue = [...items];

  await Promise.all(
    Array.from({ length: CONCURRENCY }, async () => {
      while (queue.length > 0) {
        await worker(queue.shift());
      }
    }),
  );
}

const failures = [];
const images = new Map();

for (const [name, host] of Object.entries(hosts)) {
  for (const path of PAGES[name]) {
    const page = `https://${host}${path}`;
    const response = await fetchWithRetry(page);

    if (response.status !== 200) {
      failures.push(`${page}: ${response.status} ${response.statusText}`);
      continue;
    }

    const onZones = imageUrls(await response.text(), page).filter((url) => zones.has(new URL(url).host));
    const optimized = onZones.filter((url) => new URL(url).search);

    // A page with no Optimizer URLs means the integration stopped rewriting, which no image request would show.
    if (optimized.length === 0) {
      failures.push(`${page}: no image URLs with Optimizer parameters`);
    }

    console.log(`${page}: ${onZones.length} image URLs, ${optimized.length} with Optimizer parameters`);

    for (const url of onZones) {
      images.set(url, page);
    }
  }
}

await pool(images.keys(), async (url) => {
  try {
    const problem = await checkImage(url);

    if (problem) {
      failures.push(`${url} (on ${images.get(url)}): ${problem}`);
    }
  } catch (error) {
    failures.push(`${url} (on ${images.get(url)}): ${error.message}`);
  }
});

console.log(`Checked ${images.size} image URLs.`);

if (failures.length > 0) {
  console.error(`\n${failures.length} failed:\n${failures.map((failure) => `  ${failure}`).join('\n')}`);
  process.exit(1);
}
