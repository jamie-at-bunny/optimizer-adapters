import type { NextConfig } from 'next';

const config: NextConfig = {
  output: 'export',
  images: {
    loader: 'custom',
    loaderFile: './bunny-loader.ts',
    unoptimized: process.env.NODE_ENV === 'development',
    // Next.js 16 only allows 75 unless you list other qualities.
    qualities: [50, 75],
  },
};

export default config;
