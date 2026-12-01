<script setup lang="ts">
const { domain, otherZone } = useRuntimeConfig().public;

// `$img()` called later, outside setup, like in an event handler.
const img = useImage();
const deferred = ref('');

// `$img()` after an `await` during server rendering, where Nuxt has lost its context.
const { data: afterAwait } = await useAsyncData('after-await', async () => {
  await new Promise((resolve) => setTimeout(resolve, 1));
  return img('/landscape.jpg', { width: 200 });
});

onMounted(() => {
  setTimeout(() => {
    deferred.value = img('/landscape.jpg', { width: 300 });
  });
});
</script>

<template>
  <header>
    <h1>Bunny Optimizer for Nuxt</h1>
  </header>
  <main>
    <figure data-case="fixed">
      <NuxtImg src="/landscape.jpg" width="800" height="534" densities="x1 x2" alt="Landscape" />
      <figcaption>
        <strong>Fixed size, 1x and 2x</strong>
        <pre><code>&lt;NuxtImg src="/landscape.jpg" width="800" height="534" densities="x1 x2" /&gt;</code></pre>
      </figcaption>
    </figure>

    <figure data-case="responsive">
      <NuxtImg src="/landscape.jpg" width="1600" height="1067" sizes="sm:100vw md:50vw lg:400px" alt="Landscape" />
      <figcaption>
        <strong>Responsive sizes</strong>
        <pre><code>&lt;NuxtImg src="/landscape.jpg" width="1600" height="1067" sizes="sm:100vw md:50vw lg:400px" /&gt;</code></pre>
      </figcaption>
    </figure>

    <figure data-case="crop">
      <NuxtImg src="/landscape.jpg" width="400" height="400" alt="Landscape" />
      <figcaption>
        <strong>Square crop (cover is the default)</strong>
        <pre><code>&lt;NuxtImg src="/landscape.jpg" width="400" height="400" /&gt;</code></pre>
      </figcaption>
    </figure>

    <figure data-case="crop-right">
      <NuxtImg src="/landscape.jpg" width="400" height="400" :modifiers="{ position: 'right' }" alt="Landscape" />
      <figcaption>
        <strong>Crop anchored right</strong>
        <pre><code>&lt;NuxtImg ... width="400" height="400" :modifiers="{ position: 'right' }" /&gt;</code></pre>
      </figcaption>
    </figure>

    <figure data-case="contain">
      <NuxtImg src="/landscape.jpg" width="400" height="400" fit="contain" alt="Landscape" />
      <figcaption>
        <strong>Fit inside the box</strong>
        <pre><code>&lt;NuxtImg src="/landscape.jpg" width="400" height="400" fit="contain" /&gt;</code></pre>
      </figcaption>
    </figure>

    <figure data-case="format">
      <NuxtImg src="/landscape.jpg" width="640" format="webp" quality="50" alt="Landscape" />
      <figcaption>
        <strong>Format and quality</strong>
        <pre><code>&lt;NuxtImg src="/landscape.jpg" width="640" format="webp" quality="50" /&gt;</code></pre>
      </figcaption>
    </figure>

    <figure data-case="picture">
      <NuxtPicture src="/landscape.jpg" width="640" format="avif,webp" alt="Landscape" />
      <figcaption>
        <strong>Picture with AVIF and WebP</strong>
        <pre><code>&lt;NuxtPicture src="/landscape.jpg" width="640" format="avif,webp" /&gt;</code></pre>
      </figcaption>
    </figure>

    <figure data-case="modifiers">
      <NuxtImg src="/public.jpg" width="600" height="400" :modifiers="{ blur: 20, sharpen: true }" alt="Blurred" />
      <figcaption>
        <strong>Bunny parameters as modifiers</strong>
        <pre><code>&lt;NuxtImg src="/public.jpg" width="600" height="400" :modifiers="{ blur: 20, sharpen: true }" /&gt;</code></pre>
      </figcaption>
    </figure>

    <figure data-case="query-params">
      <NuxtImg src="/public.jpg?saturation=-100" width="600" alt="Greyscale" />
      <figcaption>
        <strong>Bunny parameters in the src query</strong>
        <pre><code>&lt;NuxtImg src="/public.jpg?saturation=-100" width="600" /&gt;</code></pre>
      </figcaption>
    </figure>

    <figure data-case="remote-zone">
      <NuxtImg :src="`https://${domain}/public.jpg`" width="600" alt="Remote" />
      <figcaption>
        <strong>Remote URL on the Pull Zone</strong>
        <pre><code>&lt;NuxtImg src="https://{{ domain }}/public.jpg" width="600" /&gt;</code></pre>
      </figcaption>
    </figure>

    <figure data-case="remote-other-zone">
      <NuxtImg :src="`https://${otherZone}/public.jpg`" width="600" alt="Other zone" />
      <figcaption>
        <strong>Remote URL on another Pull Zone in remoteZones</strong>
        <pre><code>&lt;NuxtImg src="https://{{ otherZone }}/public.jpg" width="600" /&gt;</code></pre>
      </figcaption>
    </figure>

    <figure data-case="remote-passthrough">
      <NuxtImg src="https://picsum.photos/id/1015/600/400" width="600" alt="Picsum" />
      <figcaption>
        <strong>Remote URL elsewhere, left as it is</strong>
        <pre><code>&lt;NuxtImg src="https://picsum.photos/id/1015/600/400" width="600" /&gt;</code></pre>
      </figcaption>
    </figure>

    <figure data-case="deferred">
      <img v-if="deferred" :src="deferred" data-deferred alt="Deferred" />
      <figcaption>
        <strong>$img() outside setup, after mount</strong>
        <pre><code>setTimeout(() => img('/landscape.jpg', { width: 300 }))</code></pre>
      </figcaption>
    </figure>

    <figure data-case="after-await">
      <img :src="afterAwait ?? ''" alt="After await" />
      <figcaption>
        <strong>$img() after an await in useAsyncData</strong>
        <pre><code>useAsyncData(async () => { await ...; return img('/landscape.jpg', { width: 200 }) })</code></pre>
      </figcaption>
    </figure>

    <figure data-case="svg">
      <NuxtImg src="/logo.svg" width="160" height="48" alt="bunny.net" />
      <figcaption>
        <strong>SVG</strong>
        <pre><code>&lt;NuxtImg src="/logo.svg" width="160" height="48" /&gt;</code></pre>
      </figcaption>
    </figure>
  </main>
</template>

<style>
body {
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
figure img {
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
