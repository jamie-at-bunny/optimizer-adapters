import { Image, Source } from '@unpic/solid/base';
import type { JSX } from 'solid-js';

import { bunny, domain, otherZone } from './bunny';

function Case(props: { id: string; title: string; code: string; children: JSX.Element }) {
  return (
    <figure data-case={props.id}>
      {props.children}
      <figcaption>
        <strong>{props.title}</strong>
        <pre>
          <code>{props.code}</code>
        </pre>
      </figcaption>
    </figure>
  );
}

export function App() {
  const background = bunny('/landscape.jpg', { width: 1200 });

  return (
    <>
      <header>
        <h1>Bunny Optimizer for Unpic</h1>
        <p>SolidJS with @unpic/solid. The same transformer works with every Unpic framework.</p>
      </header>
      <main>
        <Case
          id="fixed"
          title="Fixed layout, 1x and 2x"
          code={'<Image src="/landscape.jpg" width={400} height={300} layout="fixed" transformer={bunny} />'}
        >
          <Image src="/landscape.jpg" width={400} height={300} layout="fixed" transformer={bunny} alt="Landscape" />
        </Case>

        <Case
          id="constrained"
          title="Constrained layout"
          code={'<Image src="/landscape.jpg" width={800} height={500} transformer={bunny} />'}
        >
          <Image src="/landscape.jpg" width={800} height={500} transformer={bunny} priority alt="Landscape" />
        </Case>

        <Case
          id="full-width"
          title="Full width"
          code={'<Image src="/landscape.jpg" layout="fullWidth" height={400} transformer={bunny} />'}
        >
          <Image src="/landscape.jpg" layout="fullWidth" height={400} transformer={bunny} alt="Landscape" />
        </Case>

        <Case
          id="crop-right"
          title="Square crop anchored right"
          code={
            '<Image src="/landscape.jpg" width={400} height={400} transformer={bunny} operations={{ position: "right" }} />'
          }
        >
          <Image
            src="/landscape.jpg"
            width={400}
            height={400}
            transformer={bunny}
            operations={{ position: 'right' }}
            alt="Landscape"
          />
        </Case>

        <Case
          id="contain"
          title="Fit inside the box"
          code={
            '<Image src="/landscape.jpg" width={400} height={400} transformer={bunny} operations={{ fit: "contain" }} />'
          }
        >
          <Image
            src="/landscape.jpg"
            width={400}
            height={400}
            objectFit="contain"
            transformer={bunny}
            operations={{ fit: 'contain' }}
            alt="Landscape"
          />
        </Case>

        <Case
          id="quality"
          title="Quality"
          code={
            '<Image src="/landscape.jpg" width={640} height={400} transformer={bunny} operations={{ quality: 50 }} />'
          }
        >
          <Image
            src="/landscape.jpg"
            width={640}
            height={400}
            transformer={bunny}
            operations={{ quality: 50 }}
            alt="Landscape"
          />
        </Case>

        <Case
          id="picture"
          title="<picture> with an AVIF source"
          code={
            '<picture>\n  <Source src="/landscape.jpg" width={600} height={400} type="image/avif" transformer={bunny} />\n  <Image src="/landscape.jpg" width={600} height={400} transformer={bunny} />\n</picture>'
          }
        >
          <picture>
            <Source src="/landscape.jpg" width={600} height={400} type="image/avif" transformer={bunny} />
            <Image src="/landscape.jpg" width={600} height={400} transformer={bunny} alt="Landscape" />
          </picture>
        </Case>

        <Case
          id="params"
          title="Bunny parameters"
          code={
            '<Image src="/public.jpg" width={600} height={400} transformer={bunny} operations={{ blur: 20, sharpen: true }} />'
          }
        >
          <Image
            src="/public.jpg"
            width={600}
            height={400}
            transformer={bunny}
            operations={{ blur: 20, sharpen: true }}
            alt="Blurred"
          />
        </Case>

        <Case
          id="query-params"
          title="Bunny parameters in the src query"
          code={'<Image src="/public.jpg?saturation=-100" width={600} height={400} transformer={bunny} />'}
        >
          <Image src="/public.jpg?saturation=-100" width={600} height={400} transformer={bunny} alt="Greyscale" />
        </Case>

        <Case
          id="remote-zone"
          title="Remote URL on the Pull Zone"
          code={'<Image src="https://{domain}/public.jpg" width={600} height={400} transformer={bunny} />'}
        >
          <Image src={`https://${domain}/public.jpg`} width={600} height={400} transformer={bunny} alt="Remote" />
        </Case>

        <Case
          id="remote-other-zone"
          title="Remote URL on another Pull Zone in remoteZones"
          code={'<Image src="https://{otherZone}/public.jpg" width={600} height={400} transformer={bunny} />'}
        >
          <Image
            src={`https://${otherZone}/public.jpg`}
            width={600}
            height={400}
            transformer={bunny}
            alt="Other zone"
          />
        </Case>

        <Case
          id="remote-passthrough"
          title="Remote URL elsewhere, left as it is"
          code={'<Image src="https://picsum.photos/id/1015/600/400" width={600} height={400} transformer={bunny} />'}
        >
          <Image
            src="https://picsum.photos/id/1015/600/400"
            width={600}
            height={400}
            transformer={bunny}
            alt="Picsum"
          />
        </Case>

        <Case
          id="svg"
          title="SVG"
          code={'<Image src="/logo.svg" width={160} height={48} layout="fixed" transformer={bunny} />'}
        >
          <Image src="/logo.svg" width={160} height={48} layout="fixed" transformer={bunny} alt="bunny.net" />
        </Case>

        <Case
          id="helper"
          title="The transformer on its own, for a CSS background"
          code="bunny('/landscape.jpg', { width: 1200 })"
        >
          <div class="background" style={{ 'background-image': `url(${background})` }} data-src={background} />
        </Case>
      </main>
    </>
  );
}
