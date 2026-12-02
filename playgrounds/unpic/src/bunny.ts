import { createBunnyTransformer } from '@bunny.net/unpic-optimizer';

export const domain = __BUNNY_DOMAIN__;
export const otherZone = __BUNNY_OTHER_ZONE__;

export const bunny = createBunnyTransformer({ domain, remoteZones: [otherZone], dev: import.meta.env.DEV });
