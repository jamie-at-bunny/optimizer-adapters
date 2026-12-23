import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { getImageSize, readImageSize, resolveImageFile } from '@bunny.net/optimizer-core/image-file';
import { afterAll, afterEach, describe, expect, test, vi } from 'vitest';

const dir = mkdtempSync(join(tmpdir(), 'bunny-image-file-'));
const file = join(dir, 'photo.jpg');
writeFileSync(file, Buffer.alloc(1_000_000));
mkdirSync(join(dir, 'folder.jpg'));

afterAll(() => rmSync(dir, { recursive: true, force: true }));
afterEach(() => vi.unstubAllGlobals());

const imageSize = () => ({ width: 800, height: 600 });

describe('readImageSize', () => {
  test('reads only the start of the file', () => {
    const read = vi.fn(imageSize);

    expect(readImageSize(file, read)).toEqual({ width: 800, height: 600 });
    expect(read).toHaveBeenCalledWith(expect.objectContaining({ length: 512 * 1024 }));
  });

  test('a missing file or a folder has no size', () => {
    expect(readImageSize(join(dir, 'missing.jpg'), imageSize)).toBeUndefined();
    expect(readImageSize(join(dir, 'folder.jpg'), imageSize)).toBeUndefined();
  });

  test('without Node, nothing is read', () => {
    vi.stubGlobal('process', undefined);

    expect(resolveImageFile(dir, '/photo.jpg')).toBeUndefined();
    expect(readImageSize(file, imageSize)).toBeUndefined();
  });
});

describe('getImageSize', () => {
  test('turns the size for an EXIF orientation', () => {
    expect(getImageSize(new Uint8Array(), () => ({ width: 800, height: 600, orientation: 6 }))).toEqual({
      width: 600,
      height: 800,
    });
  });

  test('an unreadable image has no size', () => {
    const fail = () => {
      throw new Error('unsupported file type');
    };

    expect(getImageSize(new Uint8Array(), fail)).toBeUndefined();
  });
});

describe('resolveImageFile', () => {
  test.each(['/img/my%20photo.jpg?blur=5#top', './img/my%20photo.jpg', 'img/my photo.jpg'])('%s', (path) => {
    expect(resolveImageFile(dir, path)).toBe(join(dir, 'img/my photo.jpg'));
  });

  test.each(['/../secret.jpg', '/..%2F..%2Fsecret.jpg', '/%E0%A4%A.jpg', '/'])('%s is not in the folder', (path) => {
    expect(resolveImageFile(dir, path)).toBeUndefined();
  });
});
