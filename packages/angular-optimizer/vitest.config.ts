import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    // @angular/common is partially compiled. Apps link it at build time; the tests compile it on load.
    setupFiles: ['@angular/compiler'],
    testTimeout: 120_000,
    hookTimeout: 120_000,
  },
});
