import { type ApplicationConfig, provideZonelessChangeDetection } from '@angular/core';
import { provideClientHydration } from '@angular/platform-browser';
import { provideBunnyLoader } from '@bunny.net/angular-optimizer';

import { domain, otherZone } from './zones';

export const appConfig: ApplicationConfig = {
  providers: [
    provideZonelessChangeDetection(),
    provideClientHydration(),
    provideBunnyLoader({ domain, remoteZones: [otherZone] }),
  ],
};
