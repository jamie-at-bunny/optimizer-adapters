import type { NextConfig } from 'next';

const config: NextConfig = {
  output: 'export',
  images: {
    loader: 'custom',
    loaderFile: './bunny-loader.ts',
    unoptimized: process.env.NODE_ENV === 'development',
  },
};

export default config;
