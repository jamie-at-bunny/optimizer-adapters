// biome-ignore lint/suspicious/noReactNativeDeepImports: the tests run against React Native's own URL polyfill.
declare module 'react-native/Libraries/Blob/URL' {
  export const URL: typeof globalThis.URL;
}

declare module 'flow-remove-types' {
  export default function flowRemoveTypes(source: string): { toString(): string };
}
