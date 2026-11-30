declare const BUNNY_DOMAIN: string | undefined;
declare const BUNNY_OTHER_ZONE: string | undefined;

// `pnpm build` sets these from the environment with `ng build --define`.
export const domain = (typeof BUNNY_DOMAIN === 'string' && BUNNY_DOMAIN) || 'demo.b-cdn.net';
export const otherZone = (typeof BUNNY_OTHER_ZONE === 'string' && BUNNY_OTHER_ZONE) || 'other-zone.b-cdn.net';
