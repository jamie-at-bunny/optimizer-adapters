import { type Dimensions, getOrientedSize } from './transform.js';

/** `imageSize` from the `image-size` package. Integrations pass their own, since core has no dependencies. */
export type ImageSize = (bytes: Uint8Array) => { width?: number; height?: number; orientation?: number };

/** The parts of `node:fs` and `node:path` this uses. */
interface NodeFs {
  openSync(path: string, flags: string): number;
  fstatSync(fd: number): { isFile(): boolean; size: number };
  readSync(fd: number, buffer: Uint8Array, offset: number, length: number, position: number): number;
  closeSync(fd: number): void;
}

interface NodePath {
  sep: string;
  resolve(...paths: string[]): string;
}

/** Image formats keep their size near the start of the file. This is as much as `image-size` reads itself. */
const MAX_HEADER_BYTES = 512 * 1024;

/** An image's displayed size from its bytes, or `undefined` when it can't be read, so unusual files are still served. */
export function getImageSize(bytes: Uint8Array, imageSize: ImageSize): Dimensions | undefined {
  try {
    const { width, height, orientation } = imageSize(bytes);

    return width && height ? getOrientedSize(width, height, orientation) : undefined;
  } catch {
    return undefined;
  }
}

/** The size of the image file at `path`, or `undefined` when there's no readable image there. */
export function readImageSize(path: string, imageSize: ImageSize): Dimensions | undefined {
  const fs = getBuiltin<NodeFs>('node:fs');

  if (!fs) {
    return undefined;
  }

  try {
    const fd = fs.openSync(path, 'r');

    try {
      const stats = fs.fstatSync(fd);

      if (!stats.isFile()) {
        return undefined;
      }

      const bytes = new Uint8Array(Math.min(stats.size, MAX_HEADER_BYTES));

      return getImageSize(bytes.subarray(0, fs.readSync(fd, bytes, 0, bytes.length, 0)), imageSize);
    } finally {
      fs.closeSync(fd);
    }
  } catch {
    return undefined;
  }
}

/**
 * The file in `directory` that a URL path like `/img/my%20photo.jpg?blur=5` or `./photo.jpg` points at, or `undefined`
 * when the path leads out of the directory.
 */
export function resolveImageFile(directory: string, urlPath: string): string | undefined {
  const path = getBuiltin<NodePath>('node:path');

  if (!path) {
    return undefined;
  }

  try {
    const root = path.resolve(directory);
    const file = path.resolve(root, `.${path.sep}${decodeURIComponent(urlPath.split(/[?#]/, 1)[0])}`);

    return file.startsWith(root.endsWith(path.sep) ? root : root + path.sep) ? file : undefined;
  } catch {
    return undefined;
  }
}

/** Loaded at run time rather than imported, so the packages using this still bundle for browsers and edge runtimes. */
function getBuiltin<Module>(id: string): Module | undefined {
  const { process } = globalThis as { process?: { getBuiltinModule?: (id: string) => Module | undefined } };

  return process?.getBuiltinModule?.(id);
}
