import { createBunnyPlaceholder } from '@bunny.net/next-optimizer';

import { options } from './bunny-loader';

// Kept out of bunny-loader.ts, which Next.js also bundles for the browser.
export const bunnyPlaceholder = createBunnyPlaceholder(options);
