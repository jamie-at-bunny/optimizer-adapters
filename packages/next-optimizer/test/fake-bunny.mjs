// Preloaded into `next build`, so placeholders are fetched from a Pull Zone that isn't there. Next.js wraps this fetch.
const realFetch = globalThis.fetch;

globalThis.fetch = async (input, init) => {
  const url = new URL(input instanceof Request ? input.url : input);

  if (url.host !== 'demo.b-cdn.net') {
    return realFetch(input, init);
  }

  return url.pathname === '/missing.jpg'
    ? new Response('Not found', { status: 404 })
    : new Response(new Uint8Array([82, 73, 70, 70]), { headers: { 'content-type': 'image/webp' } });
};
