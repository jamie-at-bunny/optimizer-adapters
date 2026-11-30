import { fileURLToPath } from 'node:url';
import type { AstroConfig } from 'astro';

const DEV_SERVICE_PREFIX = 'virtual:bunny-optimizer/dev-service?';

type ImageServiceSetting = AstroConfig['image']['service'];

export function toDevService(service: ImageServiceSetting): ImageServiceSetting {
  if ('entrypoint' in service) {
    return { ...service, entrypoint: `${DEV_SERVICE_PREFIX}${service.entrypoint}` };
  }

  return { build: toDevService(service.build), runtime: toDevService(service.runtime) } as ImageServiceSetting;
}

export function devServicePlugin(name: string) {
  const wrapper = fileURLToPath(new URL('./dev-service.js', import.meta.url));

  return {
    name: `${name}:dev-service`,
    resolveId(id: string) {
      return id.startsWith(DEV_SERVICE_PREFIX) ? `\0${id}` : undefined;
    },
    async load(this: { resolve(id: string): Promise<{ id: string } | null> }, id: string) {
      if (!id.startsWith(`\0${DEV_SERVICE_PREFIX}`)) {
        return undefined;
      }

      const entrypoint = id.slice(DEV_SERVICE_PREFIX.length + 1);
      const resolved = await this.resolve(entrypoint);

      if (!resolved) {
        throw new Error(`${name}: could not resolve the image service "${entrypoint}".`);
      }

      return [
        `import service from ${JSON.stringify(resolved.id)};`,
        `import { wrapDevService } from ${JSON.stringify(wrapper)};`,
        'export default wrapDevService(service);',
      ].join('\n');
    },
  };
}
