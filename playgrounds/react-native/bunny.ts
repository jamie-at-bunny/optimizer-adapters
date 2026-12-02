import { createBunnySource } from '@bunny.net/react-native-optimizer';
import Constants from 'expo-constants';

// Set from BUNNY_DOMAIN and BUNNY_OTHER_ZONE in app.config.ts.
const extra: { domain?: string; otherZone?: string } = Constants.expoConfig?.extra ?? {};

export const domain = extra.domain ?? 'demo.b-cdn.net';
export const otherZone = extra.otherZone ?? 'other-zone.b-cdn.net';

export const bunny = createBunnySource({ domain, remoteZones: [otherZone] });
