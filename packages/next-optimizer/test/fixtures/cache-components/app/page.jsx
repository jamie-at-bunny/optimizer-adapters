import { createBunnyPlaceholder } from '@bunny.net/next-optimizer';
import Image from 'next/image';

import { options } from '../bunny-loader';

const bunnyPlaceholder = createBunnyPlaceholder(options);

export default async function Page() {
  return (
    <>
      <Image src="/found.jpg" width={600} height={400} {...(await bunnyPlaceholder('/found.jpg'))} alt="Found" />
      <Image src="/missing.jpg" width={600} height={400} {...(await bunnyPlaceholder('/missing.jpg'))} alt="Missing" />
    </>
  );
}
