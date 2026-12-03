import { bunnyOptimizer } from '@bunny.net/edgescript-optimizer';
import * as BunnySDK from '@bunny.net/edgescript-sdk';

declare const OTHER_ZONE: string;

BunnySDK.net.http
  .servePullZone()
  .onOriginResponse(bunnyOptimizer({ remoteZones: [OTHER_ZONE], sizes: '(min-width: 400px) 400px, 100vw' }));
