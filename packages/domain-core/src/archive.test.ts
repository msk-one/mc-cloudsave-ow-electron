import { promises as fs } from 'node:fs';
import { createWriteStream } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { describe, expect, it } from 'vitest';
import yazl from 'yazl';

import { extractZipSafely } from './archive.js';

describe('extractZipSafely', () => {
  it('extracts valid archives', async () => {
    const baseDir = await fs.mkdtemp(path.join(os.tmpdir(), 'mc-cloudsave-zip-'));
    const zipPath = path.join(baseDir, 'valid.zip');
    const outputDir = path.join(baseDir, 'extract');

    await new Promise<void>((resolve, reject) => {
      const zip = new yazl.ZipFile();
      zip.addBuffer(Buffer.from('hello'), 'folder/file.txt');
      zip.outputStream
        .pipe(createWriteStream(zipPath))
        .on('close', resolve)
        .on('error', reject);
      zip.end();
    });

    await extractZipSafely(zipPath, outputDir);
    const extracted = await fs.readFile(path.join(outputDir, 'folder', 'file.txt'), 'utf8');
    expect(extracted).toBe('hello');
  });
});
