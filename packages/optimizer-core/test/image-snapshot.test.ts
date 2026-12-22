import { describe, expect, test } from 'vitest';

import { imageSnapshot } from './image-snapshot.js';

describe('imageSnapshot', () => {
  test('describes each case with its image attributes, one srcset candidate per line', () => {
    const html = `
      <figure data-case="default" class="x"><img alt="A" class="y" src="/a.jpg?width=800&amp;quality=50"
        srcset="/a.jpg?width=400 1x, /a.jpg?width=800 2x" width="800" height="419" loading="lazy"></figure>
      <figure data-case=bare><img src=/b.jpg></figure>
      <figure data-case="empty"><p>None</p></figure>`;

    expect(imageSnapshot(html)).toBe(
      [
        '# default',
        'img',
        '  src: /a.jpg?width=800&quality=50',
        '  srcset: /a.jpg?width=400 1x',
        '          /a.jpg?width=800 2x',
        '  width: 800',
        '  height: 419',
        '  loading: lazy',
        '',
        '# bare',
        'img',
        '  src: /b.jpg',
        '',
        '# empty',
        '(no images)',
        '',
      ].join('\n'),
    );
  });

  test('replaces content hashes and keeps names without one', () => {
    const html = `<img src="/_astro/landscape.Cb0OMae8.jpg?width=1"><img src="/assets/desk-3f2a1b4c.png">
      <img src="/my-landscape.jpg"><img srcSet="/x.jpg 1x">`;

    expect(imageSnapshot(html)).toBe(
      `${[
        'img\n  src: /_astro/landscape.[hash].jpg?width=1',
        'img\n  src: /assets/desk-[hash].png',
        'img\n  src: /my-landscape.jpg',
        'img\n  srcset: /x.jpg 1x',
      ].join('\n\n')}\n`,
    );
  });

  test('keeps a style only when it holds an image, and skips scripts and elements without one', () => {
    const html = `<figure data-case="p"><img src="/a.jpg" style="color:transparent"><div style="background-image: url(&quot;/p.jpg&quot;)" data-src="/d.jpg"></div><script src="/x.js"></script><span class="z"></span></figure>`;

    expect(imageSnapshot(html)).toBe(
      [
        '# p',
        'img',
        '  src: /a.jpg',
        '',
        'div',
        '  data-src: /d.jpg',
        '  style: background-image: url("/p.jpg")',
        '',
      ].join('\n'),
    );
  });

  test('keeps only the type of raster data URLs, and SVG data URLs whole', () => {
    const html = `<img src="data:image/svg+xml;base64,PHN2Zz4=" style="background-image:url(&quot;data:image/webp;base64,UklGR+/=&quot;)">`;

    expect(imageSnapshot(html)).toBe(
      'img\n  src: data:image/svg+xml;base64,PHN2Zz4=\n  style: background-image:url("data:image/webp;base64,[data]")\n',
    );
  });
});
