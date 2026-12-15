import { createBunnyLoader, createBunnyPlaceholder } from '@bunny.net/next-optimizer';

export const domain = process.env.NEXT_PUBLIC_BUNNY_DOMAIN || 'demo.b-cdn.net';
export const otherZone = process.env.NEXT_PUBLIC_BUNNY_OTHER_ZONE || 'other-zone.b-cdn.net';

const options = { domain, remoteZones: [otherZone] };

export default createBunnyLoader(options);

export const bunnyPlaceholder = createBunnyPlaceholder(options);
