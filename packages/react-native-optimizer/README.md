# @bunny.net/react-native-optimizer

Serve images in React Native and Expo through [Bunny Optimizer](https://bunny.net/optimizer/), at the size each screen needs. It works with [expo-image](https://docs.expo.dev/versions/latest/sdk/image/) and React Native's own `<Image>`, on iOS, Android and the web, in Expo Go and bare apps.

> [!WARNING]
> Experimental and a work in progress. Pin an exact version.

## Quickstart

1. In the [bunny.net dashboard](https://dash.bunny.net), create a Pull Zone in front of the server your images come from.
2. Open the Pull Zone's **Optimizer** tab, enable it, and turn on **Dynamic Image API**.
3. Install the package, and create a source builder with your Pull Zone's hostname:

```sh
npm install @bunny.net/react-native-optimizer
```

```ts
// bunny.ts
import { createBunnySource } from '@bunny.net/react-native-optimizer';

export const bunny = createBunnySource({ domain: 'my-zone.b-cdn.net' });
```

```tsx
import { Image } from 'expo-image';

import { bunny } from './bunny';

<Image source={bunny('/hero.jpg', { aspectRatio: 16 / 9 })} style={{ width: 300, height: 169 }} />;
```

`bunny()` returns a `source` array with a Bunny URL at each width:

```ts
[
  { uri: 'https://my-zone.b-cdn.net/hero.jpg?aspect_ratio=16:9&width=320', width: 320, height: 180 },
  { uri: 'https://my-zone.b-cdn.net/hero.jpg?aspect_ratio=16:9&width=640', width: 640, height: 360 },
  // ...960, 1280, 1920 and 2560
];
```

The image picks the source closest to its size on screen in pixels, so a 300pt image on a 3x iPhone loads the 960 wide URL, and on the web the browser picks from a `srcset`.

## Usage

Every image needs its shape, as an `aspectRatio` (width / height) or the `width` and `height` of the box it fills. iOS and Android compare each source's size with the box's, and pick the first source when sizes are missing. The URLs are cropped to that shape, so no bytes are spent on parts `contentFit="cover"` would cut off.

```tsx
<Image source={bunny(photo, { width: 200, height: 200, position: 'top' })} style={{ width: 200, height: 200 }} />
```

| Option        | Description                                                                                                             |
| ------------- | ----------------------------------------------------------------------------------------------------------------------- |
| `aspectRatio` | The box's width / height, e.g. `16 / 9`.                                                                                |
| `width`       | With `height`, the box's size. Use these or `aspectRatio`.                                                              |
| `position`    | Anchors the crop. `top`, `left`, `bottom right` and other keywords, like CSS `object-position`.                         |
| `fit`         | `cover` (the default) crops. `contain`, `inside` and `scale-down` fit the image inside the box.                         |
| `quality`     | 1 to 100, or `low`, `mid`, `high` or `max`. Without it, Bunny uses your Pull Zone's setting.                            |
| `format`      | `webp`, `avif`, `jpeg`, `png` or `gif`. Without it, Bunny serves WebP if the device accepts it, or the original format. |
| `widths`      | Widths in pixels for this image.                                                                                        |
| `params`      | [Bunny parameters](https://bunny.net/docs/optimizer/dynamic-images) for this image, like `blur`.                        |

Bunny parameters in the URL's query work too, e.g. `/hero.jpg?blur=20`.

### React Native's `<Image>`

React Native's own `<Image>` picks from a `source` array the same way:

```tsx
import { Image } from 'react-native';

<Image source={bunny('/hero.jpg', { aspectRatio: 16 / 9 })} style={{ width: 300, height: 169 }} />;
```

### Placeholders

A single tiny, low quality source makes a placeholder that loads straight away:

```tsx
<Image
  source={bunny('/hero.jpg', { aspectRatio: 16 / 9 })}
  placeholder={bunny('/hero.jpg', { aspectRatio: 16 / 9, widths: [32], quality: 'low' })}
  style={{ width: 300, height: 169 }}
/>
```

### Remote and bundled images

Root paths like `/hero.jpg` are served from `domain`. Full URLs are optimized when they're on `domain` or a Pull Zone listed in `remoteZones`. Other URLs come back as a single source with their own URL.

Images you `require()` or import are bundled with the app, where Bunny can't reach them, so they're returned as they are:

```tsx
<Image source={bunny(require('./assets/logo.png'), { aspectRatio: 1 })} />
```

### Without `createBunnySource`

`bunnySource()` takes the Pull Zone options with the image's:

```ts
import { bunnySource } from '@bunny.net/react-native-optimizer';

bunnySource('/hero.jpg', { domain: 'my-zone.b-cdn.net', aspectRatio: 16 / 9 });
```

## Options

| Option        | Description                                                                       |
| ------------- | --------------------------------------------------------------------------------- |
| `domain`      | Your Pull Zone's hostname. Root paths like `/hero.jpg` are served from it.        |
| `remoteZones` | Other Pull Zones whose images should be optimized.                                |
| `params`      | Default Bunny parameters for every image, e.g. `{ sharpen: true }`.               |
| `widths`      | Widths in pixels for every image. Defaults to 320, 640, 960, 1280, 1920 and 2560. |

## Good to know

- Widths and sizes are in pixels. A 300pt image is 900 pixels wide on a 3x screen.
- An image's own options and parameters in its URL's query win over `params`.
- Size parameters (`width`, `height`, `aspect_ratio`, `crop`, `crop_gravity`) are set per image, so they're ignored in `params`.
- SVGs are served from the Pull Zone without parameters.
- It works with React Native's built-in `URL` and with Expo's, so there's no polyfill to install.
