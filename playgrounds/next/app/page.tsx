import Image from 'next/image';
import type { ReactNode } from 'react';

import landscape from '../assets/landscape.jpg';
import logo from '../assets/logo.svg';
import { domain, otherZone } from '../bunny-loader';
import { bunnyPlaceholder } from '../bunny-placeholder';

function Case({ id, title, code, children }: { id: string; title: string; code: string; children: ReactNode }) {
  return (
    <figure
      data-case={id}
      style={{ margin: 0, background: '#fff', border: '1px solid #b0e4ff', borderRadius: 12, overflow: 'hidden' }}
    >
      <div style={{ position: 'relative' }}>{children}</div>
      <figcaption style={{ padding: '1rem', fontSize: '0.85rem' }}>
        <strong>{title}</strong>
        <pre
          style={{
            whiteSpace: 'pre-wrap',
            background: '#eaf6ff',
            padding: '0.5rem',
            borderRadius: 6,
            overflowWrap: 'anywhere',
          }}
        >
          <code>{code}</code>
        </pre>
      </figcaption>
    </figure>
  );
}

const fill = { width: '100%', height: 'auto' } as const;

export default async function Page() {
  const [blur, color] = await Promise.all([
    bunnyPlaceholder('/public.jpg'),
    bunnyPlaceholder('/public.jpg', { type: 'color' }),
  ]);

  return (
    <>
      <Case id="static" title="Static import" code="<Image src={landscape} alt='' />">
        <Image src={landscape} alt="Landscape" style={fill} />
      </Case>

      <Case id="sized" title="Width and height" code="<Image src={landscape} width={800} height={419} alt='' />">
        <Image src={landscape} width={800} height={419} alt="Landscape" style={fill} />
      </Case>

      <Case id="responsive" title="Responsive sizes" code="<Image src={landscape} sizes='100vw' alt='' />">
        <Image src={landscape} sizes="100vw" alt="Landscape" style={fill} />
      </Case>

      <Case id="quality" title="Quality" code="<Image src={landscape} width={640} quality={50} alt='' />">
        <Image src={landscape} width={640} quality={50} alt="Landscape" style={fill} />
      </Case>

      <Case
        id="placeholder"
        title="Blurred placeholder from Bunny"
        code="<Image src='/public.jpg' width={600} height={400} {...await bunnyPlaceholder('/public.jpg')} alt='' />"
      >
        <Image src="/public.jpg" width={600} height={400} {...blur} alt="Public" style={fill} />
      </Case>

      <Case
        id="placeholder-color"
        title="Average colour placeholder from Bunny"
        code="<Image ... {...await bunnyPlaceholder('/public.jpg', { type: 'color' })} />"
      >
        <Image src="/public.jpg" width={600} height={400} {...color} alt="Public" style={fill} />
      </Case>

      <Case id="public" title="public/ folder image" code="<Image src='/public.jpg' width={600} height={400} alt='' />">
        <Image src="/public.jpg" width={600} height={400} alt="Public" style={fill} />
      </Case>

      <Case
        id="params"
        title="Bunny parameters in the src query"
        code="<Image src='/public.jpg?blur=20&sharpen=true' ... />"
      >
        <Image src="/public.jpg?blur=20&sharpen=true" width={600} height={400} alt="Blurred" style={fill} />
      </Case>

      <Case
        id="remote-zone"
        title="Remote URL on the Pull Zone"
        code={`<Image src='https://${domain}/public.jpg' width={600} height={400} alt='' />`}
      >
        <Image src={`https://${domain}/public.jpg`} width={600} height={400} alt="Remote" style={fill} />
      </Case>

      <Case
        id="remote-other-zone"
        title="Remote URL on another Pull Zone in remoteZones"
        code={`<Image src='https://${otherZone}/public.jpg' width={600} height={400} alt='' />`}
      >
        <Image src={`https://${otherZone}/public.jpg`} width={600} height={400} alt="Other zone" style={fill} />
      </Case>

      <Case
        id="remote-passthrough"
        title="Remote URL elsewhere, marked unoptimized"
        code="<Image src='https://picsum.photos/id/1015/600/400' width={600} height={400} unoptimized alt='' />"
      >
        <Image
          src="https://picsum.photos/id/1015/600/400"
          width={600}
          height={400}
          unoptimized
          alt="Picsum"
          style={fill}
        />
      </Case>

      <Case id="svg" title="SVG, marked unoptimized" code="<Image src={logo} unoptimized alt='' />">
        <Image src={logo} unoptimized alt="bunny.net" />
      </Case>
    </>
  );
}
