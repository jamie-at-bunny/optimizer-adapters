// `useImage()` in a server route, e.g. for Open Graph images or JSON APIs.
export default defineEventHandler((event) => ({
  url: useImage(event)('/landscape.jpg', { width: 1200, height: 630 }),
}));
