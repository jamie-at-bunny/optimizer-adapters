import type { ExpoConfig } from 'expo/config';

const config: ExpoConfig = {
  name: 'Bunny Optimizer',
  slug: 'bunny-optimizer-react-native',
  version: '1.0.0',
  orientation: 'portrait',
  userInterfaceStyle: 'light',
  plugins: ['expo-image'],
  extra: {
    domain: process.env.BUNNY_DOMAIN || 'demo.b-cdn.net',
    otherZone: process.env.BUNNY_OTHER_ZONE || 'other-zone.b-cdn.net',
  },
};

export default config;
