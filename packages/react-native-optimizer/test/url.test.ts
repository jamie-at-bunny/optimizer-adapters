import { afterEach, describe, expect, test, vi } from 'vitest';

import { createBunnySource } from '../src/index.js';

// React Native's `URL` reads blob settings from a native module, which isn't there outside an app. Its `exports`
// hide the module, so it's mocked by its path.
const { nativeBlobModule } = vi.hoisted(() => ({
  nativeBlobModule: new URL(
    '../../src/private/specs_DEPRECATED/modules/NativeBlobModule.js',
    import.meta.resolve('react-native/Libraries/Blob/URL'),
  ).pathname,
}));

vi.mock(nativeBlobModule, () => ({ default: null }));

// biome-ignore lint/suspicious/noReactNativeDeepImports: it's the URL polyfill bare React Native apps run with.
const { URL: ReactNativeURL } = await import('react-native/Libraries/Blob/URL');
const { URL: ExpoURL } = await import('whatwg-url-minimum');

const bunny = createBunnySource({ domain: 'demo.b-cdn.net', remoteZones: ['other.b-cdn.net'], widths: [640] });

const SOURCES = [
  'https://demo.b-cdn.net/a.jpg',
  'https://demo.b-cdn.net/a.jpg?blur=5&v=2',
  'https://demo.b-cdn.net/a.jpg#top',
  '/img/a.jpg',
  '//demo.b-cdn.net/a.jpg',
  'http://demo.b-cdn.net/a.jpg',
  'http://other.b-cdn.net/a.jpg',
  'https://demo.b-cdn.net:8443/a.jpg',
  'https://example.com/a.jpg',
  '/logo.svg',
];

function urls(): string[] {
  return SOURCES.map((src) => bunny(src, { aspectRatio: 16 / 9, params: { quality: 80 } })[0].uri);
}

const expected = urls();

afterEach(() => {
  vi.unstubAllGlobals();
});

// Hermes has no `URL`. Bare React Native apps get the polyfill from react-native/Libraries/Blob/URL.js, and Expo
// replaces it with whatwg-url-minimum.
describe.each([
  ['React Native', ReactNativeURL],
  ['Expo', ExpoURL],
])("under %s's URL", (_name, Implementation) => {
  test('builds the same sources as a standard URL', () => {
    vi.stubGlobal('URL', Implementation);

    expect(urls()).toEqual(expected);
  });
});
