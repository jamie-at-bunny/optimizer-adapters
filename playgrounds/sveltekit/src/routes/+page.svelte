<script lang="ts">
import { bunnyImage, Image } from '@bunny.net/sveltekit-optimizer';

import hero from '#lib/assets/landscape.jpg?bunny';

const background = bunnyImage({ src: hero, width: 1200 });
</script>

<header>
  <h1>Bunny Optimizer for SvelteKit</h1>
</header>
<main>
  <figure data-case="imported">
    <Image src={hero} width={800} priority alt="Landscape" />
    <figcaption>
      <strong>Imported with ?bunny, exact size</strong>
      <pre><code>{"<Image src={hero} width={800} priority alt=\"Landscape\" />"}</code></pre>
    </figcaption>
  </figure>

  <figure data-case="responsive">
    <Image src={hero} sizes="(min-width: 400px) 400px, 100vw" alt="Landscape" />
    <figcaption>
      <strong>Responsive sizes</strong>
      <pre><code>{"<Image src={hero} sizes=\"(min-width: 400px) 400px, 100vw\" alt=\"Landscape\" />"}</code></pre>
    </figcaption>
  </figure>

  <figure data-case="crop">
    <Image src={hero} width={400} height={400} alt="Landscape" />
    <figcaption>
      <strong>Square crop (cover is the default)</strong>
      <pre><code>{"<Image src={hero} width={400} height={400} alt=\"Landscape\" />"}</code></pre>
    </figcaption>
  </figure>

  <figure data-case="crop-right">
    <Image src={hero} width={400} height={400} position="right" alt="Landscape" />
    <figcaption>
      <strong>Crop anchored right</strong>
      <pre><code>{"<Image src={hero} width={400} height={400} position=\"right\" alt=\"Landscape\" />"}</code></pre>
    </figcaption>
  </figure>

  <figure data-case="crop-percentage">
    <Image src={hero} width={400} height={400} position="25% 50%" alt="Landscape" />
    <figcaption>
      <strong>Crop at a percentage, exact because the size is known</strong>
      <pre><code>{"<Image src={hero} width={400} height={400} position=\"25% 50%\" alt=\"Landscape\" />"}</code></pre>
    </figcaption>
  </figure>

  <figure data-case="contain">
    <Image src="/landscape.jpg" width={400} height={400} fit="contain" alt="Landscape" />
    <figcaption>
      <strong>Fit inside the box</strong>
      <pre><code>{"<Image src=\"/landscape.jpg\" width={400} height={400} fit=\"contain\" alt=\"Landscape\" />"}</code></pre>
    </figcaption>
  </figure>

  <figure data-case="static">
    <Image src="/landscape.jpg" width={400} height={300} alt="Landscape" />
    <figcaption>
      <strong>Static file with a width and height</strong>
      <pre><code>{"<Image src=\"/landscape.jpg\" width={400} height={300} alt=\"Landscape\" />"}</code></pre>
    </figcaption>
  </figure>

  <figure data-case="format">
    <Image src="/landscape.jpg" width={640} format="webp" quality={50} alt="Landscape" />
    <figcaption>
      <strong>Format and quality</strong>
      <pre><code>{"<Image src=\"/landscape.jpg\" width={640} format=\"webp\" quality={50} alt=\"Landscape\" />"}</code></pre>
    </figcaption>
  </figure>

  <figure data-case="params">
    <Image src="/public.jpg" width={600} height={400} params={{ blur: 20, sharpen: true }} alt="Blurred" />
    <figcaption>
      <strong>Bunny parameters</strong>
      <pre><code>{"<Image src=\"/public.jpg\" width={600} height={400} params={{ blur: 20, sharpen: true }} alt=\"Blurred\" />"}</code></pre>
    </figcaption>
  </figure>

  <figure data-case="query-params">
    <Image src="/public.jpg?saturation=-100" width={600} alt="Greyscale" />
    <figcaption>
      <strong>Bunny parameters in the src query</strong>
      <pre><code>{"<Image src=\"/public.jpg?saturation=-100\" width={600} alt=\"Greyscale\" />"}</code></pre>
    </figcaption>
  </figure>

  <figure data-case="remote-zone">
    <Image src={`https://${__BUNNY_DOMAIN__}/public.jpg`} width={600} alt="Remote" />
    <figcaption>
      <strong>Remote URL on the Pull Zone</strong>
      <pre><code>{"<Image src=\"https://{domain}/public.jpg\" width={600} alt=\"Remote\" />"}</code></pre>
    </figcaption>
  </figure>

  <figure data-case="remote-other-zone">
    <Image src={`https://${__BUNNY_OTHER_ZONE__}/public.jpg`} width={600} alt="Other zone" />
    <figcaption>
      <strong>Remote URL on another Pull Zone in remoteZones</strong>
      <pre><code>{"<Image src=\"https://{otherZone}/public.jpg\" width={600} alt=\"Other zone\" />"}</code></pre>
    </figcaption>
  </figure>

  <figure data-case="remote-passthrough">
    <Image src="https://picsum.photos/id/1015/600/400" width={600} alt="Picsum" />
    <figcaption>
      <strong>Remote URL elsewhere, left as it is</strong>
      <pre><code>{"<Image src=\"https://picsum.photos/id/1015/600/400\" width={600} alt=\"Picsum\" />"}</code></pre>
    </figcaption>
  </figure>

  <figure data-case="svg">
    <Image src="/logo.svg" width={160} height={48} alt="bunny.net" />
    <figcaption>
      <strong>SVG</strong>
      <pre><code>{"<Image src=\"/logo.svg\" width={160} height={48} alt=\"bunny.net\" />"}</code></pre>
    </figcaption>
  </figure>

  <figure data-case="helper">
    <div class="background" style:background-image="url({background.src})" data-src={background.src}></div>
    <figcaption>
      <strong>bunnyImage() for a CSS background</strong>
      <pre><code>{"bunnyImage({ src: hero, width: 1200 }).src"}</code></pre>
    </figcaption>
  </figure>
</main>
<style>
:global(body) {
  font-family: system-ui, sans-serif;
  margin: 0 auto;
  max-width: 1200px;
  padding: 0 2rem 4rem;
  background: #e1f2ff;
  color: #183d6d;
}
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
.background {
  aspect-ratio: 3 / 2;
  background-size: cover;
}
figure :global(img) {
  display: block;
  max-width: 100%;
  height: auto;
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
</style>
