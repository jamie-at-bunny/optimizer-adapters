import flowRemoveTypes from 'flow-remove-types';
import { defineConfig } from 'vitest/config';

// The tests run against React Native's own `URL`, which is written in Flow.
const REACT_NATIVE_LIBRARIES = /[\\/]react-native[\\/](Libraries|src)[\\/]/;

export default defineConfig({
  plugins: [
    {
      name: 'flow-remove-types',
      enforce: 'pre',
      transform(code, id) {
        return REACT_NATIVE_LIBRARIES.test(id) ? flowRemoveTypes(code).toString() : undefined;
      },
    },
  ],
  test: {
    server: { deps: { inline: [REACT_NATIVE_LIBRARIES] } },
  },
});
