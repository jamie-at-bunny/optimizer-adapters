// svelte-package drops triple-slash references, so `?bunny` imports would lose their types.
import { readFile, writeFile } from 'node:fs/promises';

const file = new URL('../dist/index.d.ts', import.meta.url);
const types = await readFile(file, 'utf8');
const reference = '/// <reference path="./ambient.d.ts" />\n';

if (!types.startsWith(reference)) {
  await writeFile(file, reference + types);
}
