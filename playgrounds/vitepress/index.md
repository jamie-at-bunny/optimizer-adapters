# Bunny Optimizer for markdown-it

Every image on this page is written in Markdown. [`@bunny.net/markdown-it-optimizer`](https://github.com/jamie-at-bunny/optimizer-adapters/tree/main/packages/markdown-it-optimizer) serves them through Bunny Optimizer.

<div class="cases">

<figure data-case="markdown">

![Landscape](/landscape.jpg)

<figcaption>

**Markdown image, responsive widths**

```md
![Landscape](/landscape.jpg)
```

</figcaption>
</figure>

<figure data-case="width">

![Landscape](/landscape.jpg){width=400}

<figcaption>

**A width from markdown-it-attrs, 1x and 2x**

```md
![Landscape](/landscape.jpg){width=400}
```

</figcaption>
</figure>

<figure data-case="crop">

![Landscape](/landscape.jpg){width=400 height=400}

<figcaption>

**Width and height crop to cover**

```md
![Landscape](/landscape.jpg){width=400 height=400}
```

</figcaption>
</figure>

<figure data-case="relative">

![Relative](./photo.jpg)

<figcaption>

**A relative path, bundled by VitePress**

```md
![Relative](./photo.jpg)
```

</figcaption>
</figure>

<figure data-case="relative-bare">

![Relative](photo.jpg){width=400}

<figcaption>

**A relative path without `./`**

```md
![Relative](photo.jpg){width=400}
```

</figcaption>
</figure>

<figure data-case="relative-crop">

![Relative](./photo.jpg){width=400 height=400}

<figcaption>

**A relative path, cropped exactly**

```md
![Relative](./photo.jpg){width=400 height=400}
```

</figcaption>
</figure>

<figure data-case="relative-params">

![Greyscale](./photo.jpg?saturation=-100){width=400}

<figcaption>

**A relative path with Bunny parameters**

```md
![Greyscale](./photo.jpg?saturation=-100){width=400}
```

</figcaption>
</figure>
<figure data-case="query-params">

![Greyscale](/public.jpg?saturation=-100)

<figcaption>

**Bunny parameters in the src query**

```md
![Greyscale](/public.jpg?saturation=-100)
```

</figcaption>
</figure>

<figure data-case="remote-zone">

![Remote](https://BUNNY_DOMAIN/public.jpg)

<figcaption>

**Remote URL on the Pull Zone**

```md
![Remote](https://BUNNY_DOMAIN/public.jpg)
```

</figcaption>
</figure>

<figure data-case="remote-other-zone">

![Other zone](https://BUNNY_OTHER_ZONE/public.jpg)

<figcaption>

**Remote URL on another Pull Zone in remoteZones**

```md
![Other zone](https://BUNNY_OTHER_ZONE/public.jpg)
```

</figcaption>
</figure>

<figure data-case="remote-passthrough">

![Picsum](https://picsum.photos/id/1015/600/400)

<figcaption>

**Remote URL elsewhere, left as it is**

```md
![Picsum](https://picsum.photos/id/1015/600/400)
```

</figcaption>
</figure>

<figure data-case="svg">

![bunny.net](/logo.svg)

<figcaption>

**SVG**

```md
![bunny.net](/logo.svg)
```

</figcaption>
</figure>

</div>
