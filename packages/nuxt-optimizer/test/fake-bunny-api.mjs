const realFetch = globalThis.fetch;

globalThis.fetch = async (input, init) => {
  const url = new URL(input instanceof Request ? input.url : input);

  if (url.host !== 'api.bunny.net') {
    return realFetch(input, init);
  }

  return Response.json([
    {
      Id: 1,
      Name: 'demo',
      Hostnames: [{ Value: 'demo.b-cdn.net' }],
      OptimizerEnabled: true,
      OptimizerEnableManipulationEngine: false,
      OptimizerClasses: [{ Name: 'thumbnail' }, { Name: 'hero' }],
    },
  ]);
};
