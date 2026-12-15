/** Shared by the build tests of every integration. Lives here, where its own test runs, and is never published. */
/** The attributes an integration controls, in the order a snapshot lists them. */
const ATTRIBUTES = [
  'src',
  'srcset',
  'sizes',
  'width',
  'height',
  'loading',
  'decoding',
  'fetchpriority',
  'type',
  'media',
  'data-src',
  'data-background',
  'style',
];

/** Only these carry image URLs, so an element without one of them is left out. */
const URL_ATTRIBUTES = new Set(['src', 'srcset', 'data-src', 'data-background']);

const IMAGE_EXTENSIONS = 'jpe?g|png|gif|webp|avif|svg';
const HASHED_FILE = new RegExp(`\\b([A-Za-z0-9_]+)([.-])([A-Za-z0-9_-]{6,})\\.(${IMAGE_EXTENSIONS})\\b`, 'g');

function decodeEntities(value: string): string {
  return value
    .replaceAll('&quot;', '"')
    .replaceAll('&#39;', "'")
    .replaceAll('&#x27;', "'")
    .replaceAll('&#38;', '&')
    .replaceAll('&#x26;', '&')
    .replaceAll('&amp;', '&');
}

/**
 * Bundlers name emitted files after a hash of their contents, and the hash changes with the bundler's version.
 * A hash has a digit or a capital in it, which keeps names like `my-landscape.jpg` as they are.
 */
function normaliseHashes(value: string): string {
  return value.replace(HASHED_FILE, (match, name: string, separator: string, hash: string, extension: string) =>
    /[0-9A-Z]/.test(hash) ? `${name}${separator}[hash].${extension}` : match,
  );
}

/** Raster placeholders inlined as data URLs. Their bytes depend on the encoder's version, so only the type is kept. */
const RASTER_DATA_URL = /\bdata:image\/(png|webp|jpeg|avif|gif);base64,[A-Za-z0-9+/=]+/g;

function normaliseDataUrls(value: string): string {
  return value.replace(RASTER_DATA_URL, 'data:image/$1;base64,[data]');
}

function parseAttributes(source: string): Map<string, string> {
  const attributes = new Map<string, string>();

  for (const [, name, doubleQuoted, singleQuoted, bare] of source.matchAll(
    /([^\s"'<>/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g,
  )) {
    attributes.set(name.toLowerCase(), doubleQuoted ?? singleQuoted ?? bare ?? '');
  }

  return attributes;
}

function describeElement(name: string, attributes: Map<string, string>): string | undefined {
  const lines = [name];
  let hasUrl = false;

  for (const attribute of ATTRIBUTES) {
    const raw = attributes.get(attribute);

    // Only a style with an image in it is ours, like a placeholder's background.
    if (raw === undefined || (attribute === 'style' && !raw.includes('url('))) {
      continue;
    }

    hasUrl ||= URL_ATTRIBUTES.has(attribute);

    const value = normaliseHashes(normaliseDataUrls(decodeEntities(raw)));

    if (attribute === 'srcset') {
      const [first, ...rest] = value.split(/,\s+/);

      lines.push(`  srcset: ${first}`, ...rest.map((candidate) => `          ${candidate}`));
    } else {
      lines.push(`  ${attribute}: ${value}`);
    }
  }

  return hasUrl ? lines.join('\n') : undefined;
}

function describeImages(html: string): string[] {
  const elements: string[] = [];

  for (const [, name, attributes] of html.matchAll(/<([a-zA-Z][\w-]*)\b([^>]*)>/g)) {
    if (name.toLowerCase() === 'script') {
      continue;
    }

    const description = describeElement(name.toLowerCase(), parseAttributes(attributes));

    if (description) {
      elements.push(description);
    }
  }

  return elements;
}

/**
 * Describes the images in rendered HTML for a file snapshot: each element's URLs, sizes and loading hints, and
 * nothing a framework adds around them. A page whose cases are `<figure data-case="…">` elements is described case
 * by case, in page order; any other page as a whole.
 */
export function imageSnapshot(html: string): string {
  const figures = [...html.matchAll(/<figure\b([^>]*)>([\s\S]*?)<\/figure>/g)]
    .map(([, attributes, body]) => ({ id: parseAttributes(attributes).get('data-case'), body }))
    .filter((figure): figure is { id: string; body: string } => figure.id !== undefined);

  if (figures.length === 0) {
    return `${describeImages(html).join('\n\n')}\n`;
  }

  return `${figures
    .map(({ id, body }) => {
      const images = describeImages(body);

      return `# ${id}\n${images.length > 0 ? images.join('\n\n') : '(no images)'}`;
    })
    .join('\n\n')}\n`;
}

/**
 * The file a build test's snapshot lives in, relative to the test. A CI job that builds against an older framework
 * version which renders images differently sets `SNAPSHOT_VARIANT`, and gets its own folder of snapshots.
 */
export function snapshotFile(name: string): string {
  // optimizer-core is typed without Node, though its tests, like everyone's, run on it.
  const { process } = globalThis as { process?: { env: Record<string, string | undefined> } };
  const variant = process?.env.SNAPSHOT_VARIANT;

  return `__snapshots__/${variant ? `${variant}/` : ''}${name}.txt`;
}
