<figure data-case="markdown">

![Landscape](/landscape.jpg)

<figcaption>

**Markdown image, responsive widths**

```md
![Landscape](/landscape.jpg)
```

</figcaption>
</figure>

<figure data-case="html-width">

<img src="/landscape.jpg" width="400" alt="Landscape">

<figcaption>

**HTML with a width, 1x and 2x**

```md
<img src="/landscape.jpg" width="400" alt="Landscape">
```

</figcaption>
</figure>

<figure data-case="crop">

<img src="/landscape.jpg" width="400" height="400" alt="Landscape">

<figcaption>

**Width and height crop to cover**

```md
<img src="/landscape.jpg" width="400" height="400" alt="Landscape">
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

![Remote](https://{{domain}}/public.jpg)

<figcaption>

**Remote URL on the Pull Zone**

```md
![Remote](https://{{domain}}/public.jpg)
```

</figcaption>
</figure>

<figure data-case="remote-other-zone">

![Other zone](https://{{otherZone}}/public.jpg)

<figcaption>

**Remote URL on another Pull Zone in remoteZones**

```md
![Other zone](https://{{otherZone}}/public.jpg)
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

<figure data-case="srcset">

<img src="/public.jpg" srcset="/public.jpg 1x" alt="Untouched">

<figcaption>

**An existing srcset, left as it is**

```md
<img src="/public.jpg" srcset="/public.jpg 1x" alt="Untouched">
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
