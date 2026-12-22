export const SAME_ORIGIN_HOST = 'same-origin.invalid';

/** The character code of a space. Every one below it is a control character. */
const SPACE = 0x20;

export interface BunnyZoneOptions {
  /** Your Pull Zone's hostname, e.g. `my-zone.b-cdn.net`. Leave it out when the site is served through the zone. */
  domain?: string;
  /** Other Pull Zones whose remote images should be optimized. */
  remoteZones?: string[];
}

export interface BunnyZones {
  domain: string | undefined;
  remoteZones: string[];
}

export function normalizeZones({ domain, remoteZones = [] }: BunnyZoneOptions = {}): BunnyZones {
  return {
    domain: normalizeDomain(domain),
    remoteZones: remoteZones.map((zone) => normalizeDomain(zone, 'remoteZones') as string),
  };
}

/** The zones' hostnames, `domain` first, without duplicates. */
export function getZoneHosts({ domain, remoteZones }: BunnyZones): string[] {
  return [...new Set([domain, ...remoteZones].filter((host) => host !== undefined))];
}

export function normalizeDomain(domain?: string, option = 'domain'): string | undefined {
  if (domain === undefined) {
    return undefined;
  }

  const host = String(domain)
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .replace(/\/+$/, '');

  if (!host || /[/?#*\s]/.test(host)) {
    throw new Error(
      `Bunny Optimizer: \`${option}\` must be a Pull Zone hostname like "my-zone.b-cdn.net", received "${domain}".`,
    );
  }

  return host;
}

export function resolveSourceUrl(input: string, zones: BunnyZones): URL | undefined {
  const src = trimUrl(input);

  if (src.startsWith('//')) {
    return resolveSourceUrl(`https:${src}`, zones);
  }

  if (src.startsWith('/')) {
    const url = parseUrl(src, siteOrigin(zones));

    // Browsers read a backslash as a slash and skip tabs and newlines, so `/\host/x.jpg` is on another host too.
    return url && (url.host === new URL(siteOrigin(zones)).host || isPullZone(url.host, zones)) ? url : undefined;
  }

  if (!/^https?:\/\//i.test(src)) {
    return undefined;
  }

  const url = parseUrl(src);

  // A malformed URL in content shouldn't fail the build, so it's left as it is, like any other unknown host.
  if (!url || !isPullZone(url.host, zones)) {
    return undefined;
  }

  // Pull Zones serve HTTPS, and an `http://` image would be blocked as mixed content on an HTTPS page. The URL is
  // parsed again rather than setting `protocol`, which React Native's `URL` can't do.
  if (url.protocol === 'http:' && !url.port) {
    return new URL(`https://${src.slice('http://'.length).replace(/^([^/?#]*):80(?=[/?#]|$)/, '$1')}`);
  }

  return url;
}

/** A `src` without what browsers ignore: spaces and control characters around it, and tabs and newlines anywhere. */
export function trimUrl(src: string): string {
  let start = 0;
  let end = src.length;

  while (start < end && src.charCodeAt(start) <= SPACE) {
    start++;
  }

  while (end > start && src.charCodeAt(end - 1) <= SPACE) {
    end--;
  }

  return src.slice(start, end).replace(/[\t\n\r]/g, '');
}

/** A path from the site root, like `/hero.jpg`, which Bunny can't reach on a dev server. */
export function isRootRelative(src: string): boolean {
  return src.startsWith('/') && !src.startsWith('//');
}

/**
 * A path relative to the page, like `team.jpg` or `../team.jpg`: not root-relative, a fragment or a URL with a scheme.
 * Browsers read a leading backslash as a slash, so those aren't relative either.
 */
export function isRelativePath(input: string): boolean {
  const src = trimUrl(input);

  return src !== '' && !/^[/\\#]/.test(src) && !/^[a-z][a-z\d+.-]*:/i.test(src);
}

/**
 * Puts a base path like `/docs` in front of a root path like `/hero.jpg`. Paths that already start with it, e.g.
 * from the framework's own URL helper, are left as they are.
 */
export function withBasePath(path: string, base = '/'): string {
  const prefix = base.replace(/\/+$/, '');

  return prefix && !path.startsWith(`${prefix}/`) ? `${prefix}${path}` : path;
}

/** Whether a path or URL is an SVG, which Bunny serves as it is, without parameters. */
export function isSvg(path: string): boolean {
  return path.split(/[?#]/, 1)[0].toLowerCase().endsWith('.svg');
}

export function resolveAssetUrl(src: string, zones: Pick<BunnyZones, 'domain'>): URL {
  const path = new URL(src, siteOrigin(zones)).pathname;

  // Joined rather than resolved, since a path like `//host/x.jpg` would resolve to another host.
  return new URL(`${siteOrigin(zones)}${path}`);
}

function parseUrl(src: string, base?: string): URL | undefined {
  try {
    return new URL(src, base);
  } catch {
    return undefined;
  }
}

function isPullZone(host: string, { domain, remoteZones }: BunnyZones): boolean {
  return host === domain || remoteZones.includes(host);
}

function siteOrigin({ domain }: Pick<BunnyZones, 'domain'>): string {
  return `https://${domain ?? SAME_ORIGIN_HOST}`;
}
