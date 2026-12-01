<script>
import { bunnyImage, Image } from '@bunny.net/sveltekit-optimizer';
import { base } from '$app/paths';

import hero from '$lib/assets/landscape.jpg?bunny';

const background = bunnyImage({ src: hero, width: 1200 });
</script>

<figure data-case="imported"><Image src={hero} width={800} priority alt="" /></figure>
<figure data-case="crop"><Image src={hero} width={400} height={400} position="right" alt="" /></figure>
<figure data-case="responsive"><Image src={hero} sizes="100vw" widths={[640, 1080, 1920]} alt="" /></figure>
<figure data-case="static"><Image src="{base}/landscape.jpg" width={400} height={300} alt="" /></figure>
<figure data-case="remote"><Image src="https://uploads.b-cdn.net/a.jpg" width={400} alt="" /></figure>
<figure data-case="helper"><div data-src={background.src}></div></figure>
