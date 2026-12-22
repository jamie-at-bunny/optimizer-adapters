import { describe, expect, test, vi } from 'vitest';

import {
  getZoneHosts,
  isRelativePath,
  isRootRelative,
  isSvg,
  normalizeDomain,
  normalizeZones,
  resolveAssetUrl,
  resolveSourceUrl,
  trimUrl,
  withBasePath,
} from '../src/source.js';
import { buildBunnyUrl } from '../src/url.js';

const DOMAIN = 'demo.b-cdn.net';

const zones = (remoteZones: string[] = []) => ({ domain: DOMAIN, remoteZones });

describe('normalizeDomain', () => {
  test.each([
    ['demo.b-cdn.net', 'demo.b-cdn.net'],
    ['https://demo.b-cdn.net', 'demo.b-cdn.net'],
    ['http://demo.b-cdn.net/', 'demo.b-cdn.net'],
    ['  cdn.example.com  ', 'cdn.example.com'],
    ['cdn.example.com:8443', 'cdn.example.com:8443'],
    ['My-Zone.B-CDN.net', 'my-zone.b-cdn.net'],
    ['HTTPS://My-Zone.b-cdn.net/', 'my-zone.b-cdn.net'],
  ])('%p -> %p', (input, expected) => {
    expect(normalizeDomain(input)).toBe(expected);
  });

  test.each(['', '   ', 'https://', 'demo.b-cdn.net/images', 'demo.b-cdn.net?x=1', '*.b-cdn.net'])(
    'rejects %p',
    (input) => {
      expect(() => normalizeDomain(input)).toThrow('`domain` must be a Pull Zone hostname');
    },
  );

  test('names the option in the error', () => {
    expect(() => normalizeDomain('zone.b-cdn.net/x', 'remoteZones')).toThrow('`remoteZones` must be');
  });

  test('no domain means same-origin', () => {
    expect(normalizeDomain(undefined)).toBeUndefined();
  });
});

describe('normalizeZones', () => {
  test('normalises the domain and every remote zone', () => {
    expect(normalizeZones({ domain: 'https://Demo.b-cdn.net/', remoteZones: ['Other.b-cdn.net'] })).toEqual({
      domain: 'demo.b-cdn.net',
      remoteZones: ['other.b-cdn.net'],
    });
  });

  test('defaults to same-origin with no remote zones', () => {
    expect(normalizeZones()).toEqual({ domain: undefined, remoteZones: [] });
  });

  test('rejects a remote zone that is not a hostname', () => {
    expect(() => normalizeZones({ remoteZones: ['zone.b-cdn.net/images'] })).toThrow('`remoteZones` must be');
  });
});

describe('resolveAssetUrl', () => {
  test('resolves a build asset against the Pull Zone', () => {
    expect(resolveAssetUrl('/_astro/hero.Bx1.jpg', zones()).href).toBe('https://demo.b-cdn.net/_astro/hero.Bx1.jpg');
  });

  test('keeps the site base path', () => {
    expect(resolveAssetUrl('/docs/_astro/hero.Bx1.jpg', zones()).href).toBe(
      'https://demo.b-cdn.net/docs/_astro/hero.Bx1.jpg',
    );
  });

  test('an absolute asset prefix keeps only the path', () => {
    expect(resolveAssetUrl('https://assets.example.com/_astro/hero.Bx1.jpg', zones()).href).toBe(
      'https://demo.b-cdn.net/_astro/hero.Bx1.jpg',
    );
  });

  test('a path that starts with two slashes stays on the Pull Zone', () => {
    expect(resolveAssetUrl('/.//evil.com/a.jpg', { domain: 'demo.b-cdn.net' }).href).toBe(
      'https://demo.b-cdn.net//evil.com/a.jpg',
    );
  });

  test('drops dev query strings', () => {
    expect(resolveAssetUrl('/_astro/hero.jpg?origWidth=1600', zones()).href).toBe(
      'https://demo.b-cdn.net/_astro/hero.jpg',
    );
  });
});

describe('resolveSourceUrl', () => {
  test('public folder path resolves against the Pull Zone', () => {
    expect(resolveSourceUrl('/images/team.png', zones())?.href).toBe('https://demo.b-cdn.net/images/team.png');
  });

  test('remote URL on the Pull Zone is used as is', () => {
    expect(resolveSourceUrl('https://demo.b-cdn.net/uploads/a.jpg?v=2', zones())?.href).toBe(
      'https://demo.b-cdn.net/uploads/a.jpg?v=2',
    );
  });

  test('http URL on a Pull Zone is upgraded to https, to avoid mixed content', () => {
    expect(resolveSourceUrl('http://demo.b-cdn.net/uploads/a.jpg', zones())?.href).toBe(
      'https://demo.b-cdn.net/uploads/a.jpg',
    );
    expect(resolveSourceUrl('http://other.b-cdn.net/a.jpg', zones(['other.b-cdn.net']))?.href).toBe(
      'https://other.b-cdn.net/a.jpg',
    );
  });

  test('a scheme or host in any case is still a Pull Zone URL', () => {
    expect(resolveSourceUrl('HTTPS://Demo.B-CDN.net/uploads/a.jpg', zones())?.href).toBe(
      'https://demo.b-cdn.net/uploads/a.jpg',
    );
    expect(resolveSourceUrl('HTTP://demo.b-cdn.net/a.jpg', zones())?.href).toBe('https://demo.b-cdn.net/a.jpg');
  });

  test("http URL is upgraded without setting protocol, which React Native's URL can't do", () => {
    class ReadOnlyProtocolURL extends URL {
      override get protocol(): string {
        return super.protocol;
      }

      override set protocol(_value: string) {
        throw new TypeError('Cannot set property protocol, which has only a getter');
      }
    }

    vi.stubGlobal('URL', ReadOnlyProtocolURL);

    try {
      expect(resolveSourceUrl('http://demo.b-cdn.net/a.jpg', zones())?.href).toBe('https://demo.b-cdn.net/a.jpg');
    } finally {
      vi.unstubAllGlobals();
    }
  });

  test('http URL with an explicit port is kept as it is', () => {
    expect(
      resolveSourceUrl('http://cdn.example.com:8080/a.jpg', { domain: 'cdn.example.com:8080', remoteZones: [] })?.href,
    ).toBe('http://cdn.example.com:8080/a.jpg');
  });

  test('protocol-relative URL on the Pull Zone is upgraded to https', () => {
    expect(resolveSourceUrl('//demo.b-cdn.net/uploads/a.jpg', zones())?.href).toBe(
      'https://demo.b-cdn.net/uploads/a.jpg',
    );
  });

  test('remote URL on another host is passed through', () => {
    expect(resolveSourceUrl('https://images.example.com/a.jpg', zones())).toBeUndefined();
  });

  test('remote URL on one of remoteZones is transformed on its own host', () => {
    expect(resolveSourceUrl('https://other-zone.b-cdn.net/a.jpg', zones(['other-zone.b-cdn.net']))?.href).toBe(
      'https://other-zone.b-cdn.net/a.jpg',
    );
  });

  test('remoteZones match whole hostnames only', () => {
    const remote = ['zone.b-cdn.net'];

    expect(resolveSourceUrl('https://sub.zone.b-cdn.net/a.jpg', zones(remote))).toBeUndefined();
    expect(resolveSourceUrl('https://zone.b-cdn.net.evil.com/a.jpg', zones(remote))).toBeUndefined();
  });

  test.each(['/\\evil.com/a.jpg', '/\t/evil.com/a.jpg', '/\n\\evil.com/a.jpg'])(
    'a path the browser reads as another host is not on the Pull Zone: %j',
    (src) => {
      expect(resolveSourceUrl(src, normalizeZones({ domain: 'demo.b-cdn.net' }))).toBeUndefined();
      expect(resolveSourceUrl(src, normalizeZones())).toBeUndefined();
      expect(resolveSourceUrl(src, normalizeZones({ remoteZones: ['evil.com'] }))?.href).toBe('https://evil.com/a.jpg');
    },
  );

  test('does not match a host that only contains the domain', () => {
    expect(resolveSourceUrl('https://demo.b-cdn.net.evil.com/a.jpg', zones())).toBeUndefined();
  });

  test.each(['data:image/png;base64,AAAA', 'blob:https://x/1', 'ftp://demo.b-cdn.net/a.jpg'])(
    'passes through %p',
    (src) => {
      expect(resolveSourceUrl(src, zones([DOMAIN]))).toBeUndefined();
    },
  );

  test.each(['/\\', 'https://[bad/a.jpg', '//[bad/a.jpg', 'https://demo.b-cdn.net:99999/a.jpg'])(
    'passes through the malformed URL %p instead of throwing',
    (src) => {
      expect(resolveSourceUrl(src, zones())).toBeUndefined();
    },
  );
});

describe('same-origin (no domain)', () => {
  const sameOrigin = (src: string, remoteZones: string[] = []) => {
    const url = resolveSourceUrl(src, { domain: undefined, remoteZones });

    return url && buildBunnyUrl(url, { width: 400 });
  };

  test('a build asset becomes a root-relative URL', () => {
    expect(buildBunnyUrl(resolveAssetUrl('/docs/_astro/hero.Bx1.jpg', { domain: undefined }), { width: 400 })).toBe(
      '/docs/_astro/hero.Bx1.jpg?width=400',
    );
  });

  test('public folder path stays root-relative', () => {
    expect(sameOrigin('/images/team.png')).toBe('/images/team.png?width=400');
  });

  test('remote URLs are only transformed on remoteZones', () => {
    expect(sameOrigin('https://demo.b-cdn.net/a.jpg')).toBeUndefined();
    expect(sameOrigin('https://demo.b-cdn.net/a.jpg', [DOMAIN])).toBe('https://demo.b-cdn.net/a.jpg?width=400');
  });
});

test.each([
  ['/a.jpg', true],
  ['//cdn.example.com/a.jpg', false],
  ['a.jpg', false],
  ['https://cdn.example.com/a.jpg', false],
])('isRootRelative(%p) is %p', (src, expected) => {
  expect(isRootRelative(src)).toBe(expected);
});

test.each([
  ['/logo.svg', true],
  ['https://cdn.example.com/LOGO.SVG?v=2#top', true],
  ['/logo.svg.jpg', false],
  ['/a.jpg?file=logo.svg', false],
])('isSvg(%p) is %p', (src, expected) => {
  expect(isSvg(src)).toBe(expected);
});

test.each([
  ['team.jpg', true],
  ['./team.jpg', true],
  ['../img/team.jpg', true],
  ['', false],
  ['#top', false],
  ['/team.jpg', false],
  ['//cdn.example.com/team.jpg', false],
  ['https://cdn.example.com/team.jpg', false],
  ['data:image/png;base64,AAAA', false],
])('isRelativePath(%p) is %p', (src, expected) => {
  expect(isRelativePath(src)).toBe(expected);
});

test.each([
  ['/hero.jpg', undefined, '/hero.jpg'],
  ['/hero.jpg', '/', '/hero.jpg'],
  ['/hero.jpg', '/docs', '/docs/hero.jpg'],
  ['/hero.jpg', '/docs/', '/docs/hero.jpg'],
  ['/docs/hero.jpg', '/docs/', '/docs/hero.jpg'],
  ['/docsite/hero.jpg', '/docs', '/docs/docsite/hero.jpg'],
])('withBasePath(%p, %p) is %p', (path, base, expected) => {
  expect(withBasePath(path, base)).toBe(expected);
});

test('getZoneHosts lists the domain first, without duplicates', () => {
  expect(getZoneHosts({ domain: 'a.b-cdn.net', remoteZones: ['b.b-cdn.net', 'a.b-cdn.net'] })).toEqual([
    'a.b-cdn.net',
    'b.b-cdn.net',
  ]);
  expect(getZoneHosts({ domain: undefined, remoteZones: [] })).toEqual([]);
});

describe('whitespace and control characters browsers ignore', () => {
  test.each([
    [' /a.jpg ', '/a.jpg'],
    ['\n\t/a\n.jpg\r', '/a.jpg'],
    ['\u0000\u001f/a.jpg\u0001', '/a.jpg'],
    ['/my photo.jpg', '/my photo.jpg'],
    [' \n ', ''],
  ])('trimUrl(%j)', (src, trimmed) => {
    expect(trimUrl(src)).toBe(trimmed);
  });

  test('resolveSourceUrl ignores them', () => {
    expect(resolveSourceUrl(' https://demo.b-cdn.net/a.jpg\n', zones())?.href).toBe('https://demo.b-cdn.net/a.jpg');
  });

  test.each([' https://[x', 'ht\ttps://[x', ' //[x', '\u0001data:image/png;base64,AAAA', ' '])(
    '%j is not a relative path',
    (src) => {
      expect(isRelativePath(src)).toBe(false);
      expect(resolveSourceUrl(src, zones())).toBeUndefined();
    },
  );
});

test.each(['http://demo.b-cdn.net:80/a.jpg', 'http://demo.b-cdn.net/a.jpg'])(
  '%s moves to HTTPS on its own port',
  (src) => {
    expect(resolveSourceUrl(src, zones())?.href).toBe('https://demo.b-cdn.net/a.jpg');
  },
);
