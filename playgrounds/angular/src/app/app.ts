import { NgOptimizedImage } from '@angular/common';
import { Component } from '@angular/core';

import { domain, otherZone } from './zones';

@Component({
  selector: 'app-root',
  imports: [NgOptimizedImage],
  styles: `
    header {
      text-align: center;
      padding: 4rem 0 3rem;
    }
    h1 {
      margin: 0;
      font-size: 2.25rem;
    }
    main {
      display: grid;
      gap: 2rem;
      grid-template-columns: repeat(auto-fill, minmax(340px, 1fr));
    }
    figure {
      margin: 0;
      background: #fff;
      border: 1px solid #b0e4ff;
      border-radius: 12px;
      overflow: hidden;
    }
    figure > div {
      position: relative;
    }
    figure img {
      display: block;
      width: 100%;
      height: auto;
    }
    .fill {
      aspect-ratio: 16 / 9;
    }
    .fill img {
      object-fit: cover;
    }
    figcaption {
      padding: 1rem;
      font-size: 0.85rem;
    }
    pre {
      white-space: pre-wrap;
      overflow-wrap: anywhere;
      background: #eaf6ff;
      padding: 0.5rem;
      border-radius: 6px;
    }
  `,
  template: `
    <header>
      <h1>Bunny Optimizer for Angular</h1>
    </header>
    <main>
      @for (example of examples; track example.id) {
        <figure [attr.data-case]="example.id">
          <div [class.fill]="example.fill">
            @if (example.fill) {
              <img [ngSrc]="example.src" fill [sizes]="example.sizes ?? '100vw'" [alt]="example.title" />
            } @else {
              <img
                [ngSrc]="example.src"
                [width]="example.width"
                [height]="example.height"
                [sizes]="example.sizes"
                [priority]="example.priority ?? false"
                [placeholder]="example.placeholder ?? false"
                [loaderParams]="example.loaderParams"
                [disableOptimizedSrcset]="example.disableOptimizedSrcset ?? false"
                [alt]="example.title"
              />
            }
          </div>
          <figcaption>
            <strong>{{ example.title }}</strong>
            <pre><code>{{ example.code }}</code></pre>
          </figcaption>
        </figure>
      }
    </main>
  `,
})
export class App {
  protected readonly examples: Example[] = [
    {
      id: 'fixed',
      title: 'Fixed size, 1x and 2x',
      code: '<img ngSrc="/landscape.jpg" width="800" height="534" priority />',
      src: '/landscape.jpg',
      width: 800,
      height: 534,
      priority: true,
    },
    {
      id: 'responsive',
      title: 'Responsive sizes',
      code: '<img ngSrc="/landscape.jpg" width="1600" height="1067" sizes="100vw" />',
      src: '/landscape.jpg',
      width: 1600,
      height: 1067,
      sizes: '100vw',
    },
    {
      id: 'fill',
      title: 'Fill mode',
      code: '<img ngSrc="/landscape.jpg" fill sizes="(min-width: 800px) 33vw, 100vw" />',
      src: '/landscape.jpg',
      fill: true,
      sizes: '(min-width: 800px) 33vw, 100vw',
    },
    {
      id: 'relative',
      title: 'Relative path',
      code: '<img ngSrc="public.jpg" width="600" height="400" />',
      src: 'public.jpg',
      width: 600,
      height: 400,
    },
    {
      id: 'loader-params',
      title: 'Bunny parameters in loaderParams',
      code: '<img ngSrc="/public.jpg" width="600" height="400" [loaderParams]="{ blur: 20, sharpen: true }" />',
      src: '/public.jpg',
      width: 600,
      height: 400,
      loaderParams: { blur: 20, sharpen: true },
    },
    {
      id: 'query-params',
      title: 'Bunny parameters in the ngSrc query',
      code: '<img ngSrc="/public.jpg?saturation=-100" width="600" height="400" />',
      src: '/public.jpg?saturation=-100',
      width: 600,
      height: 400,
    },
    {
      id: 'placeholder',
      title: 'Blurred placeholder',
      code: '<img ngSrc="/landscape.jpg" width="800" height="534" placeholder />',
      src: '/landscape.jpg',
      width: 800,
      height: 534,
      placeholder: true,
    },
    {
      id: 'remote-zone',
      title: 'Remote URL on the Pull Zone',
      code: `<img ngSrc="https://${domain}/public.jpg" width="600" height="400" />`,
      src: `https://${domain}/public.jpg`,
      width: 600,
      height: 400,
    },
    {
      id: 'remote-other-zone',
      title: 'Remote URL on another Pull Zone in remoteZones',
      code: `<img ngSrc="https://${otherZone}/public.jpg" width="600" height="400" />`,
      src: `https://${otherZone}/public.jpg`,
      width: 600,
      height: 400,
    },
    {
      id: 'remote-passthrough',
      title: 'Remote URL elsewhere, left as it is',
      code: '<img ngSrc="https://picsum.photos/id/1015/600/400" width="600" height="400" disableOptimizedSrcset />',
      src: 'https://picsum.photos/id/1015/600/400',
      width: 600,
      height: 400,
      disableOptimizedSrcset: true,
    },
    {
      id: 'svg',
      title: 'SVG',
      code: '<img ngSrc="/logo.svg" width="160" height="48" disableOptimizedSrcset />',
      src: '/logo.svg',
      width: 160,
      height: 48,
      disableOptimizedSrcset: true,
    },
  ];
}

interface Example {
  id: string;
  title: string;
  code: string;
  src: string;
  width?: number;
  height?: number;
  sizes?: string;
  fill?: boolean;
  priority?: boolean;
  placeholder?: boolean;
  loaderParams?: Record<string, string | number | boolean>;
  disableOptimizedSrcset?: boolean;
}
