---

title: Bunny Optimizer for Eleventy
layout: layout.njk
---

<figure data-case="markdown">

![Landscape](/landscape.jpg)

<figcaption>

**Markdown image, responsive widths**

{% raw %}

```md
![Landscape](/landscape.jpg)
```
{% endraw %}

</figcaption>
</figure>

<figure data-case="html-width">

<img src="/landscape.jpg" width="400" alt="Landscape">

<figcaption>

**HTML with a width, 1x and 2x**

{% raw %}

```md
<img src="/landscape.jpg" width="400" alt="Landscape">
```
{% endraw %}

</figcaption>
</figure>

<figure data-case="crop">

<img src="/landscape.jpg" width="400" height="400" alt="Landscape">

<figcaption>

**Width and height crop to cover**

{% raw %}

```md
<img src="/landscape.jpg" width="400" height="400" alt="Landscape">
```
{% endraw %}

</figcaption>
</figure>

<figure data-case="relative">

<img src="blog/photo.jpg" width="400" alt="Relative">

<figcaption>

**A path relative to the page**

{% raw %}

```md
<img src="blog/photo.jpg" width="400" alt="Relative">
```
{% endraw %}

</figcaption>
</figure>

<figure data-case="query-params">

![Greyscale](/public.jpg?saturation=-100)

<figcaption>

**Bunny parameters in the src query**

{% raw %}

```md
![Greyscale](/public.jpg?saturation=-100)
```
{% endraw %}

</figcaption>
</figure>

<figure data-case="remote-zone">

![Remote](https://{{ domain }}/public.jpg)

<figcaption>

**Remote URL on the Pull Zone**

{% raw %}

```md
![Remote](https://{domain}/public.jpg)
```
{% endraw %}

</figcaption>
</figure>

<figure data-case="remote-other-zone">

![Other zone](https://{{ otherZone }}/public.jpg)

<figcaption>

**Remote URL on another Pull Zone in remoteZones**

{% raw %}

```md
![Other zone](https://{otherZone}/public.jpg)
```
{% endraw %}

</figcaption>
</figure>

<figure data-case="remote-passthrough">

![Picsum](https://picsum.photos/id/1015/600/400)

<figcaption>

**Remote URL elsewhere, left as it is**

{% raw %}

```md
![Picsum](https://picsum.photos/id/1015/600/400)
```
{% endraw %}

</figcaption>
</figure>

<figure data-case="ignore">

<img src="/public.jpg" width="400" bunny:ignore alt="Untouched">

<figcaption>

**bunny:ignore leaves an image alone**

{% raw %}

```md
<img src="/public.jpg" width="400" bunny:ignore alt="Untouched">
```
{% endraw %}

</figcaption>
</figure>

<figure data-case="svg">

![bunny.net](/logo.svg)

<figcaption>

**SVG**

{% raw %}

```md
![bunny.net](/logo.svg)
```
{% endraw %}

</figcaption>
</figure>

<figure data-case="filter">
<div class="background" style="background-image: url({{ '/landscape.jpg' | bunnyUrl: 1200 }})" data-src="{{ '/landscape.jpg' | bunnyUrl: 1200 }}"></div>
<figcaption>

**The bunnyUrl filter, for a CSS background**

{% raw %}

```liquid
{{ '/landscape.jpg' | bunnyUrl: 1200 }}
```
{% endraw %}

</figcaption>
</figure>
