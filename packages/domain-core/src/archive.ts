import { createHash } from 'node:crypto';
import { createReadStream, createWriteStream } from 'node:fs';
import { promises as fs } from 'node:fs';
import path from 'node:path';
import type { Readable } from 'node:stream';

import yauzl from 'yauzl';
import yazl from 'yazl';

import { resolveWithin } from './path-security.js';

export async function sha256File(filePath: string): Promise<string> {
  return await new Promise((resolve, reject) => {
    const hash = createHash('sha256');
    const stream = createReadStream(filePath);

    stream.on('data', (chunk) => hash.update(chunk));
    stream.on('error', reject);
    stream.on('end', () => resolve(hash.digest('hex')));
  });
}

export async function zipDirectory(sourceDir: string, outputZipPath: string, signal?: AbortSignal): Promise<void> {
  await fs.mkdir(path.dirname(outputZipPath), { recursive: true });

  const zipfile = new yazl.ZipFile();
  const output = createWriteStream(outputZipPath);

  const closeWithError = (error: Error): void => {
    zipfile.end();
    output.destroy(error);
  };

  if (signal) {
    signal.addEventListener('abort', () => closeWithError(new Error('Operation cancelled')));
  }

  const entries = await walkFiles(sourceDir);

  for (const entry of entries) {
    if (signal?.aborted) {
      throw new Error('Operation cancelled');
    }

    const relative = path.relative(sourceDir, entry);
    zipfile.addFile(entry, relative.replace(/\\/g, '/'));
  }

  await new Promise<void>((resolve, reject) => {
    zipfile.outputStream.pipe(output);
    output.on('close', resolve);
    output.on('error', reject);
    zipfile.end();
  });
}

export async function extractZipSafely(zipPath: string, targetDir: string, signal?: AbortSignal): Promise<void> {
  await fs.mkdir(targetDir, { recursive: true });

  const zip = await openZip(zipPath);

  await new Promise<void>((resolve, reject) => {
    zip.readEntry();

    zip.on('entry', (entry: yauzl.Entry) => {
      if (signal?.aborted) {
        zip.close();
        reject(new Error('Operation cancelled'));
        return;
      }

      const isDirectory = /\/$/.test(entry.fileName);
      const outputPath = resolveWithin(targetDir, entry.fileName);

      if (isDirectory) {
        fs.mkdir(outputPath, { recursive: true })
          .then(() => zip.readEntry())
          .catch(reject);
        return;
      }

      fs.mkdir(path.dirname(outputPath), { recursive: true })
        .then(() => {
          zip.openReadStream(entry, (streamErr: Error | null, readStream?: Readable) => {
            if (streamErr || !readStream) {
              reject(streamErr ?? new Error('Failed to open zip entry stream'));
              return;
            }

            const output = createWriteStream(outputPath, { flags: 'w' });
            readStream.on('error', reject);
            output.on('error', reject);
            output.on('close', () => zip.readEntry());
            readStream.pipe(output);
          });
        })
        .catch(reject);
    });

    zip.on('end', resolve);
    zip.on('error', reject);
  });
}

async function walkFiles(rootDir: string): Promise<string[]> {
  const result: string[] = [];
  const queue = [rootDir];

  while (queue.length > 0) {
    const current = queue.pop();
    if (!current) {
      continue;
    }

    const entries = await fs.readdir(current, { withFileTypes: true });

    for (const entry of entries) {
      const fullPath = path.join(current, entry.name);
      if (entry.isDirectory()) {
        queue.push(fullPath);
      } else if (entry.isFile()) {
        result.push(fullPath);
      }
    }
  }

  return result;
}

async function openZip(zipPath: string): Promise<yauzl.ZipFile> {
  return await new Promise<yauzl.ZipFile>((resolve, reject) => {
    yauzl.open(zipPath, { lazyEntries: true }, (error, zipFile) => {
      if (error || !zipFile) {
        reject(error ?? new Error('Failed to open zip file'));
        return;
      }

      resolve(zipFile);
    });
  });
}
